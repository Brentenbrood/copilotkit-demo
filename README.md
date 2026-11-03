# CopilotKit + Angular, part 2: a dashboard defined by a description

- `app/`      Angular 22.2 app with @copilotkit/angular 0.6.0
- `runtime/`  CopilotKit runtime 1.84 (Node)

Requires Node 22.22.3+ or 24.15+ (Angular CLI 22 requirement).

## Run it

    cd runtime && npm ci && node server.mjs        # http://localhost:4000/api/copilotkit
    cd app && npm ci && npx ng serve               # http://localhost:4200, proxies /api to the runtime

## The model

With ANTHROPIC_API_KEY set, the runtime uses a real model (see `model` in server.mjs;
check the model name against your provider's current list). Without it, it uses
scripted-model.mjs: an AI SDK test model (MockLanguageModelV3) that reads the real
prompt CopilotKit sends and answers with fixed rules. The recordings in the article use it.

Set COPILOTKIT_TELEMETRY_DISABLED=true to turn off runtime telemetry.

## Production build

`ng build` fails Angular's default 1 MB initial budget: @copilotkit/angular 0.6.0 adds
about 4.4 MB raw / 1.46 MB transferred. The initial budget in angular.json is raised to 5 MB (warning) and 6 MB (error) for that reason.

The active dashboard (description + spec) is saved in localStorage under 'dashboard.active'.
Clear it to get back to the default dashboard.
