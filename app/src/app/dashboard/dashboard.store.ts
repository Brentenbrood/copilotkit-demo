import { computed, effect, Injectable, signal } from '@angular/core';
import { DayStats, Region, REGIONS, SALES } from './sales-data';

/** Days up to today, 1..MAX_DAYS. The sample data holds 90 days. */
export type RangeDays = number;
export const MAX_DAYS = 90;
export type Field = 'revenue' | 'sales' | 'visits' | 'conversion';
export type ChartMetric = 'revenue' | 'sales' | 'visits';

/** What a widget covers: a region (or all) and a number of days. */
export interface Scope {
  days: RangeDays;
  region: Region | 'All';
}

/**
 * A widget inherits the dashboard's scope unless it sets its own region or days.
 * That is how "a Revenue card for Europe" and "a Revenue card for Asia" can sit side by side.
 */
export type WidgetSpec =
  | { type: 'card'; title: string; fields: Field[]; region?: Region | 'All'; days?: RangeDays }
  | { type: 'chart'; metric: ChartMetric; region?: Region | 'All'; days?: RangeDays };

/** The structured dashboard a description produces. This is what gets rendered. */
export interface DashboardSpec extends Scope {
  widgets: WidgetSpec[];
}

/** The one active dashboard: the description you edit and the spec it produced, saved together. */
export interface ActiveDashboard {
  description: string;
  spec: DashboardSpec;
  updatedAt: string;
}

const STORAGE_KEY = 'dashboard.active';

const DEFAULT_DASHBOARD: ActiveDashboard = {
  description:
    'Show the last 7 days for all regions. Show a Revenue card with revenue. ' +
    'Show a Conversion card with conversion. Show a chart of revenue per day.',
  spec: {
    days: 7,
    region: 'All',
    widgets: [
      { type: 'card', title: 'Revenue', fields: ['revenue'] },
      { type: 'card', title: 'Conversion', fields: ['conversion'] },
      { type: 'chart', metric: 'revenue' },
    ],
  },
  updatedAt: new Date(0).toISOString(),
};

/** Every date in the data, oldest first. */
const DATES = [...new Set(SALES.map((d) => d.date))];

function load(): ActiveDashboard {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as ActiveDashboard) : DEFAULT_DASHBOARD;
  } catch {
    return DEFAULT_DASHBOARD;
  }
}

/** "Europe · last 14 days" */
export function describeScope({ region, days }: Scope): string {
  return `${region === 'All' ? 'All regions' : region} · last ${days} days`;
}

@Injectable({ providedIn: 'root' })
export class DashboardStore {
  readonly active = signal<ActiveDashboard>(load());
  readonly description = computed(() => this.active().description);
  readonly spec = computed(() => this.active().spec);
  /** The dashboard's own scope, which every widget inherits unless it sets its own. */
  readonly scope = computed<Scope>(() => ({ days: this.spec().days, region: this.spec().region }));
  /** Totals over the dashboard's own scope; this is what the agent sees in its context. */
  readonly totals = computed(() => this.totalsFor(this.scope()));

  constructor() {
    // Every change to the active dashboard is saved, so a reload renders exactly the same.
    effect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(this.active())));
  }

  /** Replace the active dashboard. Called by the agent's tool, never with an unvalidated spec. */
  apply(description: string, spec: DashboardSpec): void {
    this.active.set({ description, spec, updatedAt: new Date().toISOString() });
  }

  /** A widget's own region and days, falling back to the dashboard's. Reads the spec signal, so it tracks. */
  scopeOf(own: Partial<Scope>): Scope {
    const base = this.scope();
    return { days: own.days ?? base.days, region: own.region ?? base.region };
  }

  rowsFor({ days, region }: Scope): DayStats[] {
    const dates = new Set(DATES.slice(-Math.min(Math.max(days, 0), MAX_DAYS)));
    return SALES.filter((d) => dates.has(d.date) && (region === 'All' || d.region === region));
  }

  totalsFor(scope: Scope): Record<Field, number> {
    return summarize(this.rowsFor(scope));
  }

  seriesFor(metric: ChartMetric, scope: Scope): { date: string; value: number }[] {
    const byDate = new Map<string, DayStats[]>();
    for (const row of this.rowsFor(scope)) byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]);
    return [...byDate.entries()].map(([date, rows]) => ({ date, value: summarize(rows)[metric] }));
  }

  revenueByRegion(scope: Scope = this.scope()): Record<Region, number> {
    return Object.fromEntries(REGIONS.map((r) => [r, this.totalsFor({ ...scope, region: r }).revenue])) as Record<Region, number>;
  }
}

function summarize(rows: readonly DayStats[]): Record<Field, number> {
  const revenue = rows.reduce((s, r) => s + r.revenue, 0);
  const sales = rows.reduce((s, r) => s + r.orders, 0);
  const visits = rows.reduce((s, r) => s + r.visits, 0);
  return { revenue, sales, visits, conversion: visits ? +((sales / visits) * 100).toFixed(2) : 0 };
}
