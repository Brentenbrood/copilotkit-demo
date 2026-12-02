# CopilotKit + Angular, part 2: a dashboard defined by a description

- `app/`      Angular 22.2 app with @copilotkit/angular 0.6.0
- `runtime/`  CopilotKit runtime 1.84 (Node)

Requires Node 22.22.3+ or 24.15+ (Angular CLI 22 requirement).

## Run it

    cd runtime && npm ci
    cp .env.example .env                           # add OPENCODE_API_KEY
    node server.mjs                                # http://localhost:4000/api/copilotkit
    cd app && npm ci && npx ng serve               # http://localhost:4200, proxies /api to the runtime

## The model

The runtime loads `runtime/.env` automatically. With `OPENCODE_API_KEY` set it uses
OpenCode Go through the OpenAI-compatible endpoint:

    OPENCODE_API_KEY=oc_sk_...                     # https://opencode.ai/console
    OPENCODE_MODEL=deepseek-v4.1-flash             # DeepSeek V4.1 Flash 1017
    # OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1

`OPENCODE_MODEL` accepts any model id from
`https://opencode.ai/inference/go/v1/models`. The default base URL is the Go endpoint;
use `https://opencode.ai/inference/openai/v1` for pay-as-you-go Console usage.

Without `OPENCODE_API_KEY`, the runtime still uses `anthropic/claude-opus-5-5` when
`ANTHROPIC_API_KEY` is set. Without either key, it uses scripted-model.mjs: an AI SDK
test model (MockLanguageModelV3) that reads the real prompt CopilotKit sends and answers
with fixed rules. The recordings in the article use it.

Set COPILOTKIT_TELEMETRY_DISABLED=true to turn off runtime telemetry.

## Production build

`ng build` fails Angular's default 1 MB initial budget: @copilotkit/angular 0.6.0 adds
about 4.4 MB raw / 1.46 MB transferred. The initial budget in angular.json is raised to 5 MB (warning) and 6 MB (error) for that reason.

The active dashboard (description + spec) is saved in localStorage under 'dashboard.active'.
Clear it to get back to the default dashboard.
