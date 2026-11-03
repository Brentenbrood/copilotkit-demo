import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { ChartMetric, DashboardStore, describeScope, Field, RangeDays, WidgetSpec } from './dashboard.store';
import { Region } from './sales-data';

const LABEL: Record<Field, string> = { revenue: 'Revenue', sales: 'Sales', visits: 'Visits', conversion: 'Conversion' };

export function formatField(field: Field, value: number): string {
  if (field === 'revenue') return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
  if (field === 'conversion') return `${value.toFixed(2)}%`;
  return new Intl.NumberFormat('en-GB').format(value);
}

/**
 * A card shows exactly the fields the spec asks for, in that order, over its own scope.
 * A card that sets its own region or days says so under the title; one that inherits the dashboard's does not.
 */
@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="label">{{ title() }}</div>
    @if (scoped()) { <span class="chip scope">{{ scopeLabel() }}</span> }
    @for (row of rows(); track row.field; let first = $first) {
      <div class="row" [class.primary]="first" [attr.data-field]="row.field">
        <span>{{ first && row.label === title() ? '' : row.label }}</span><strong>{{ row.value }}</strong>
      </div>
    }
  `,
  host: { class: 'card kpi' },
})
export class Card {
  readonly title = input.required<string>();
  readonly fields = input.required<Field[]>();
  readonly region = input<Region | 'All'>();
  readonly days = input<RangeDays>();
  private readonly store = inject(DashboardStore);
  protected readonly scoped = computed(() => this.region() !== undefined || this.days() !== undefined);
  private readonly scope = computed(() => this.store.scopeOf({ region: this.region(), days: this.days() }));
  protected readonly scopeLabel = computed(() => describeScope(this.scope()));
  protected readonly rows = computed(() => {
    const totals = this.store.totalsFor(this.scope());
    return this.fields().map((field) => ({ field, label: LABEL[field], value: formatField(field, totals[field]) }));
  });
}

@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="label">{{ label() }} per day</div>
    @if (scoped()) { <span class="chip scope">{{ scopeLabel() }}</span> }
    <svg viewBox="0 0 300 90" preserveAspectRatio="none">
      @for (bar of bars(); track bar.date) {
        <rect [attr.x]="bar.x" [attr.y]="90 - bar.h" [attr.width]="bar.w" [attr.height]="bar.h" rx="1" />
      }
    </svg>
  `,
  host: { class: 'card chart' },
})
export class ChartCard {
  readonly metric = input.required<ChartMetric>();
  readonly region = input<Region | 'All'>();
  readonly days = input<RangeDays>();
  private readonly store = inject(DashboardStore);
  protected readonly label = computed(() => LABEL[this.metric()]);
  protected readonly scoped = computed(() => this.region() !== undefined || this.days() !== undefined);
  private readonly scope = computed(() => this.store.scopeOf({ region: this.region(), days: this.days() }));
  protected readonly scopeLabel = computed(() => describeScope(this.scope()));
  protected readonly bars = computed(() => {
    const series = this.store.seriesFor(this.metric(), this.scope());
    const max = Math.max(...series.map((p) => p.value), 1);
    const w = 300 / Math.max(series.length, 1);
    return series.map((p, i) => ({ date: p.date, x: i * w + w * 0.15, w: w * 0.7, h: (p.value / max) * 86 }));
  });
}

/** The saved description, editable. Saving asks the agent to rebuild the dashboard from it. */
@Component({
  selector: 'app-description',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label for="desc">Dashboard description</label>
    <textarea id="desc" rows="3" [value]="draft()" (input)="draft.set($any($event.target).value)"></textarea>
    <div class="actions">
      <span class="status">{{ dirty() ? 'Unsaved changes' : 'Saved · ' + savedAt() }}</span>
      <button type="button" [disabled]="!dirty() || busy()" (click)="rebuild.emit(draft())">Save & rebuild</button>
    </div>
  `,
  host: { class: 'description' },
})
export class DescriptionEditor {
  readonly busy = input(false);
  readonly rebuild = output<string>();
  private readonly store = inject(DashboardStore);
  /** A local draft that resets whenever the saved description changes, e.g. after a chat edit. */
  protected readonly draft = linkedSignal(() => this.store.description());
  protected readonly dirty = computed(() => this.draft().trim() !== this.store.description().trim());
  protected readonly savedAt = computed(() => {
    const at = new Date(this.store.active().updatedAt);
    return at.getTime() === 0 ? 'default' : at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  });
}

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Card, ChartCard, DescriptionEditor],
  template: `
    <header>
      <h1>Sales</h1>
      <div class="chips">
        <span class="chip">Last {{ store.spec().days }} days</span>
        <span class="chip">{{ store.spec().region === 'All' ? 'All regions' : store.spec().region }}</span>
      </div>
    </header>
    <app-description [busy]="busy()" (rebuild)="rebuild.emit($event)" />
    <section class="kpis">
      @for (w of cards(); track $index) { <app-card [title]="w.title" [fields]="w.fields" [region]="w.region" [days]="w.days" /> }
    </section>
    <section class="charts">
      @for (w of charts(); track $index) { <app-chart [metric]="w.metric" [region]="w.region" [days]="w.days" /> }
    </section>
  `,
})
export class Dashboard {
  readonly busy = input(false);
  readonly rebuild = output<string>();
  protected readonly store = inject(DashboardStore);
  protected readonly cards = computed(() =>
    this.store.spec().widgets.filter((w): w is Extract<WidgetSpec, { type: 'card' }> => w.type === 'card'),
  );
  protected readonly charts = computed(() =>
    this.store.spec().widgets.filter((w): w is Extract<WidgetSpec, { type: 'chart' }> => w.type === 'chart'),
  );
}
