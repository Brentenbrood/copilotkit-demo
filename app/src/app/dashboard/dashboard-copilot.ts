import { computed, inject } from '@angular/core';
import { connectAgentContext, registerFrontendTool } from '@copilotkit/angular';
import { z } from 'zod';
import { DashboardStore, MAX_DAYS } from './dashboard.store';
import { REGIONS } from './sales-data';

const field = z.enum(['revenue', 'sales', 'visits', 'conversion']);
const region = z.enum(['All', ...REGIONS]);
const days = z.number().int().min(1).max(MAX_DAYS).describe(`Number of days up to today, 1 to ${MAX_DAYS}`);

/** A widget may cover something other than the dashboard; without these it follows the dashboard's region and days. */
const ownScope = {
  region: region.optional().describe('Only this region. Omit to use the dashboard region.'),
  days: days.optional().describe('Only the last N days. Omit to use the dashboard days.'),
};

/** The shape the agent must use. In testing, a spec outside it never reached the store, but the chat gave no error. */
const dashboardSpec = z.object({
  days,
  region,
  widgets: z.array(
    z.discriminatedUnion('type', [
      z.object({ type: z.literal('card'), title: z.string().min(1), fields: z.array(field).min(1).max(4), ...ownScope }),
      z.object({ type: z.literal('chart'), metric: z.enum(['revenue', 'sales', 'visits']), ...ownScope }),
    ]),
  ),
});

export function connectDashboardToCopilot(): void {
  const store = inject(DashboardStore);

  connectAgentContext(
    computed(() => ({
      description: 'The active dashboard: the description the user wrote and the spec it currently renders',
      value: JSON.stringify({ description: store.description(), spec: store.spec(), totals: store.totals() }),
    })),
  );

  registerFrontendTool({
    name: 'apply_dashboard',
    description:
      'Replace the active dashboard. Always send the complete spec, and a description that says in plain ' +
      'sentences exactly what the spec shows, so the two stay in sync. Cards show only the fields listed, in order. ' +
      'The dashboard has one region and one number of days; a card or chart that should cover a different region ' +
      'or period sets its own region and days, so two Revenue cards for different regions are two widgets.',
    parameters: z.object({ description: z.string().min(1), spec: dashboardSpec }),
    handler: async ({ description, spec }) => {
      store.apply(description, spec);
      // Return the new state: the model reads tool results in this turn, context only on the next.
      return { applied: true, description, spec, totals: store.totals() };
    },
  });
}
