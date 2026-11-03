import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideCopilotChatLabels, provideCopilotKit } from '@copilotkit/angular';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideCopilotKit({ runtimeUrl: '/api/copilotkit', enableInspector: false, defaultToolRendering: true }),
    provideCopilotChatLabels({
      welcomeMessageText: 'Ask me to change the dashboard.',
      chatInputPlaceholder: 'e.g. Show the last 30 days for Europe',
    }),
  ],
};
