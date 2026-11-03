import http from 'node:http';
import { CopilotRuntime, BuiltInAgent } from '@copilotkit/runtime/v2';
import { createCopilotNodeListener } from '@copilotkit/runtime/v2/node';
import { scriptedModel } from './scripted-model.mjs';

// In a real app: model: "anthropic/claude-sonnet-4.5" (or "openai/…"), with the API key in the environment.
const model = process.env.ANTHROPIC_API_KEY ? 'anthropic/claude-sonnet-4.5' : scriptedModel;

const runtime = new CopilotRuntime({
  agents: {
    default: new BuiltInAgent({
      model,
      prompt: 'You help the user explore their sales dashboard. Use the tools to change it.',
    }),
  },
});

const listener = createCopilotNodeListener({ runtime, basePath: '/api/copilotkit', cors: true });
http.createServer(listener).listen(4000, () => console.log('runtime on http://localhost:4000/api/copilotkit'));
