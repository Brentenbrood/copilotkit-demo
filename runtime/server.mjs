import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { CopilotRuntime, BuiltInAgent } from '@copilotkit/runtime/v2';
import { createCopilotNodeListener } from '@copilotkit/runtime/v2/node';
import { scriptedModel } from './scripted-model.mjs';

// Load runtime/.env when present, so the model and key can live there.
const envFile = new URL('./.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const openCodeBaseURL = process.env.OPENCODE_BASE_URL || 'https://opencode.ai/inference/go/openai/v1';
const openCodeModel = process.env.OPENCODE_MODEL || 'deepseek-v4.1-flash';

/** OpenCode Go speaks the OpenAI Chat Completions API; Go also expects a stable session id. */
function openCodeModelInstance() {
  const openCode = createOpenAICompatible({
    name: 'opencode-go',
    baseURL: openCodeBaseURL,
    apiKey: process.env.OPENCODE_API_KEY,
    headers: {
      'User-Agent': 'copilotkit-dashboard-demo/1.0',
      'x-opencode-session': `ses_${randomUUID().replaceAll('-', '')}`,
    },
  });
  return openCode(openCodeModel);
}

// OpenCode Go first, then Claude, then the scripted stand-in.
const model = process.env.OPENCODE_API_KEY
  ? openCodeModelInstance()
  : process.env.ANTHROPIC_API_KEY
    ? 'anthropic/claude-opus-5-5'
    : scriptedModel;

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
