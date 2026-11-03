import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CopilotChat, CopilotKit, injectAgentStore } from '@copilotkit/angular';
import { Dashboard } from './dashboard/dashboard';
import { connectDashboardToCopilot } from './dashboard/dashboard-copilot';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dashboard, CopilotChat],
  template: `
    <main><app-dashboard [busy]="busy()" (rebuild)="rebuild($event)" /></main>
    <aside><copilot-chat /></aside>
  `,
})
export class App {
  private readonly copilotKit = inject(CopilotKit);
  private readonly agent = injectAgentStore('default');
  protected readonly busy = computed(() => this.agent().isRunning());

  constructor() {
    connectDashboardToCopilot();
  }

  /** The edited description goes to the agent like any chat message, so the change is visible in the conversation. */
  protected async rebuild(description: string): Promise<void> {
    const agent = this.agent().agent;
    agent.addMessage({
      id: crypto.randomUUID(),
      role: 'user',
      content: `Rebuild the dashboard from this description: ${description}`,
    });
    await this.copilotKit.core.runAgent({ agent });
  }
}
