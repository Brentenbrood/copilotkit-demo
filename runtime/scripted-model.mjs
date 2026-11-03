import { MockLanguageModelV3, simulateReadableStream } from 'ai/test';
import { mkdirSync, writeFileSync } from 'node:fs';

let n = 0;
let textId = 0;
const usage = { inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 0, text: 0, reasoning: 0 } };
const stream = (parts) => ({ stream: simulateReadableStream({ chunks: [{ type: 'stream-start', warnings: [] }, ...parts], chunkDelayInMs: 30 }) });
const text = (answer, id = `text_${Date.now()}_${++textId}`) =>
  stream([
    { type: 'text-start', id },
    ...answer.split(/(?<= )/).map((delta) => ({ type: 'text-delta', id, delta })),
    { type: 'text-end', id },
    { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage },
  ]);
const toolCall = (toolName, input) =>
  stream([
    { type: 'tool-call', toolCallId: `call_${Date.now()}`, toolName, input: JSON.stringify(input) },
    { type: 'finish', finishReason: { unified: 'tool-calls', raw: 'tool_calls' }, usage },
  ]);

// --- understanding descriptions (a real model does this; these rules stand in for it) ---
const FIELD_WORDS = [
  [/revenue/g, 'revenue'],
  [/\bsales\b|\borders?\b/g, 'sales'],
  [/\bvisits?\b|\bviews?\b/g, 'visits'],
  [/conver[st]ion/g, 'conversion'],
];
const REGIONS = ['Europe', 'North America', 'Asia'];
const MAX_DAYS = 90;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const sentences = (text) => text.split(/[.\n]+/).map((s) => s.trim()).filter(Boolean);

/** Fields in the order they are mentioned. */
function fieldsIn(text) {
  const hits = [];
  for (const [re, field] of FIELD_WORDS) for (const m of text.matchAll(re)) hits.push([m.index, field]);
  return [...new Set(hits.sort((a, b) => a[0] - b[0]).map(([, f]) => f))];
}

function daysIn(text) {
  const m = text.match(/(\d+)\s*days?/i);
  return m ? Math.min(MAX_DAYS, Math.max(1, Number(m[1]))) : undefined;
}

function regionIn(text) {
  const lower = text.toLowerCase();
  if (lower.includes('all regions')) return 'All';
  return REGIONS.find((r) => lower.includes(r.toLowerCase()));
}

/** The region and days a sentence names, if any. In a widget sentence they belong to the widget, otherwise to the dashboard. */
function scopeIn(sentence) {
  const scope = {};
  const region = regionIn(sentence);
  const days = daysIn(sentence);
  if (region) scope.region = region;
  if (days) scope.days = days;
  return scope;
}

/** "a revenue card for Europe with the revenue for the past 7 days" → { title, fields, region, days } */
function cardIn(sentence) {
  const m = sentence.match(/(\w+)\s+card\b(.*)$/i);
  if (!m) return null;
  const title = cap(m[1].toLowerCase().replace(/convertion/, 'conversion'));
  const fields = fieldsIn(m[2].toLowerCase());
  return { type: 'card', title, fields: fields.length ? fields : fieldsIn(title.toLowerCase()), ...scopeIn(sentence) };
}

function chartIn(sentence) {
  if (!/chart/i.test(sentence)) return null;
  const metric = fieldsIn(sentence.toLowerCase()).find((f) => f !== 'conversion');
  return metric ? { type: 'chart', metric, ...scopeIn(sentence) } : null;
}

/** Same title (or metric) and same region: "the Revenue card for Europe" and "the Revenue card for Asia" are two widgets. */
const sameWidget = (a, b) =>
  a.type === b.type &&
  (a.type === 'card' ? a.title.toLowerCase() === b.title.toLowerCase() : a.metric === b.metric) &&
  (a.region ?? null) === (b.region ?? null);
/** For removal: a target without a region matches that widget in every region. */
const removes = (target, w) => (target.region ? sameWidget(target, w) : sameWidget({ ...target, region: w.region }, w));

/** Description text → spec. Sentences that describe a widget scope that widget; the others scope the dashboard. */
function parseDescription(text) {
  const spec = { days: 7, region: 'All', widgets: [] };
  for (const sentence of sentences(text)) {
    const widget = cardIn(sentence) ?? chartIn(sentence);
    if (widget) spec.widgets.push(widget);
    else Object.assign(spec, scopeIn(sentence));
  }
  return spec;
}

const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]);
const regionText = (region) => (region === 'All' ? 'all regions' : region);
const scopeText = ({ region, days }) =>
  [region && ` for ${regionText(region)}`, days && ` over the last ${days} days`].filter(Boolean).join('');
/** Spec → a description that says exactly what the spec shows, and that parseDescription reads back to the same spec. */
function describe(spec) {
  const parts = [`Show the last ${spec.days} days for ${regionText(spec.region)}.`];
  for (const w of spec.widgets) {
    parts.push(w.type === 'card' ? `Show a ${w.title} card${scopeText(w)} with ${list(w.fields)}.` : `Show a chart of ${w.metric} per day${scopeText(w)}.`);
  }
  return parts.join(' ');
}

const textOf = (m) => (typeof m.content === 'string' ? m.content : m.content.filter((p) => p.type === 'text').map((p) => p.text).join(' '));
function activeDashboard(prompt) {
  const system = prompt.find((m) => m.role === 'system')?.content ?? '';
  const start = system.indexOf('{', system.indexOf('The active dashboard'));
  const end = system.indexOf('\n', start);
  try { return JSON.parse(system.slice(start, end > 0 ? end : undefined)); } catch { return null; }
}

/** A stand-in for an LLM: reads the real prompt CopilotKit sends and answers deterministically. */
export const scriptedModel = new MockLanguageModelV3({
  doStream: async ({ prompt, tools }) => {
    mkdirSync('/tmp/prompts', { recursive: true });
    writeFileSync(`/tmp/prompts/${String(++n).padStart(2, '0')}.json`, JSON.stringify({ prompt, tools: tools?.map((t) => t.name) }, null, 2));
    const last = prompt.at(-1);

    if (last.role === 'tool') return text('Done. The description is saved and the dashboard matches it.');

    const said = textOf(last);
    const rebuild = said.match(/^Rebuild the dashboard from this description:\s*([\s\S]+)$/);
    if (rebuild) {
      // Keep the user's own words; derive the spec from them.
      return toolCall('apply_dashboard', { description: rebuild[1].trim(), spec: parseDescription(rebuild[1]) });
    }

    const active = activeDashboard(prompt);
    if (!active) return text('I could not read the current dashboard.');
    const spec = structuredClone(active.spec);
    let changed = false;

    // Each sentence is one edit: a widget to add, replace or remove, or a new dashboard scope.
    for (const sentence of sentences(said)) {
      const widget = cardIn(sentence) ?? chartIn(sentence);
      if (!widget) {
        const scope = scopeIn(sentence);
        if (Object.keys(scope).length) { Object.assign(spec, scope); changed = true; }
      } else if (/^(remove|delete|drop|hide)\b/i.test(sentence)) {
        const before = spec.widgets.length;
        spec.widgets = spec.widgets.filter((w) => !removes(widget, w));
        changed ||= spec.widgets.length < before;
      } else {
        const i = spec.widgets.findIndex((w) => sameWidget(w, widget));
        if (i >= 0) spec.widgets[i] = widget; else spec.widgets.push(widget);
        changed = true;
      }
    }

    if (changed) return toolCall('apply_dashboard', { description: describe(spec), spec });
    return text('Tell me what the dashboard should show, for example: show me the conversion card with only sales and conversion.');
  },
});
