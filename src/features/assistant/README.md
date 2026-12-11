# AI Assistant feature

This directory owns the assistant's server flow, prompts, tools, context retrieval, voice action, model settings, and chat UI. The API route is an HTTP boundary; feature behavior belongs here.

## Where to make changes

- `config/model.ts`: model and generation settings.
- `prompts/`: role-aware scope and response instructions, allowed portal links, and a separate wrapper for retrieved reference context.
- `tools/`: grouped by role. Resident-only tools live in `resident/`, admin-only tools in `admin/`, and tools available to both in `shared/`. The shared registry builds the common set for each role.
- `context/`: language-aware knowledge-base retrieval, deterministic form-intent routing, deduplication, and context-size limits.
- `server.ts`: assembles retrieved context, tools, prompt, and streaming response.
- `actions/`: assistant-specific server actions such as voice transcription.
- `ui/`: assistant widget, conversation panel, and input controls.

## Adding a tool

Create a tool module in `resident/`, `admin/`, or `shared/` according to who may use it. Keep its description specific about when to call it, validate inputs with a schema, and enforce authorization in the server-side operation. Register role-specific tools in that role's `index.ts`; shared tools are registered in `shared/index.ts`. Update the role prompt when the assistant's scope or response guidance changes. Use tools for live database values and keep stable procedures in the knowledge base.
