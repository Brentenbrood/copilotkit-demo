import http from 'node:http';
import { CopilotRuntime, BuiltInAgent } from '@copilotkit/runtime/v2';
import { createCopilotNodeListener } from '@copilotkit/runtime/v2/node';
import { scriptedModel } from './scripted-model.mjs';

// With ANTHROPIC_API_KEY set, calls go to Claude; without it the scripted stand-in answers.
const model = process.env.ANTHROPIC_API_KEY ? 'anthropic/claude-opus-5-5' : scriptedModel;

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
