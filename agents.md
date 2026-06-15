# Agents

This project was planned with several specialized subagents and implemented as a two-page MVP.

## Product Agent

Responsibilities:

- Keep MVP scope limited to Admin and Dashboard.
- Define account creation and PnL visibility requirements.
- Keep broker/API sync, auth, and charts out of scope for now.

## Architecture Agent

Responsibilities:

- Recommend the Vite, React, TypeScript architecture.
- Define the account data model.
- Keep PnL as derived data rather than stored data.
- Recommend localStorage for MVP persistence.

## Frontend Agent

Responsibilities:

- Build Admin account management UI.
- Build Dashboard portfolio summary and account performance table.
- Ensure responsive behavior for desktop and mobile.

## Data Agent

Responsibilities:

- Own account persistence rules.
- Validate numeric fields before save.
- Centralize PnL and formatting helpers.

## QA Agent

Responsibilities:

- Verify account create, edit, delete, and persistence behavior.
- Verify positive, negative, and flat PnL display.
- Verify empty states and production build.

## Future Integration Agent

Out of scope for MVP.

Future responsibilities:

- Broker API connection design.
- Automated balance/equity sync.
- Backend storage and auth design.
