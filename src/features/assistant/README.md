# AI Assistant feature

This directory owns the assistant's server flow, prompts, tools, context retrieval, voice action, model settings, and chat UI. The API route is an HTTP boundary; feature behavior belongs here.

## Where to make changes

- `config/model.ts`: model and generation settings.
- `prompts/`: role-aware scope and response instructions, allowed portal links, and a separate wrapper for retrieved reference context.
- `tools/`: grouped by role. Resident-only tools live in `resident/`, admin-only tools in `admin/`, and tools available to both in `shared/`. The shared registry builds the common set for each role.
- `portal-actions/`: what the assistant can change for the user. `catalog.ts` lists the actions, and `resident.ts` and `admin.ts` define what each one's card shows and what confirming it runs.
- `rejections.ts`: why a message can be rejected, with the fixed replies.
- `context/`: message sanitizing and screening, language-aware knowledge-base retrieval, deterministic form-intent routing, deduplication, and context-size limits.
- `server.ts`: cleans and screens the message, then assembles retrieved context, tools, prompt, and streaming response.
- `actions/`: assistant-specific server actions: voice transcription, and previewing and confirming a portal action.
- `ui/`: assistant widget, conversation panel, confirmation card, and input controls.

## Changing data

A tool's `execute` must never change anything. Changes go through `portal-actions/`, whose tools have no `execute`: the chat shows a card, and the user's tap runs the domain's own server action, which checks permissions and sends notifications as usual. `prepare` runs before the user confirms, so it may only read. Steps for adding one are in `docs/ai-assistant.md`.

## Adding a tool

Create a tool module in `resident/`, `admin/`, or `shared/` according to who may use it. Keep its description specific about when to call it, validate inputs with a schema, and enforce authorization in the server-side operation. Register role-specific tools in that role's `index.ts`; shared tools are registered in `shared/index.ts`. Update the role prompt when the assistant's scope or response guidance changes. Use tools for live database values and keep stable procedures in the knowledge base.
