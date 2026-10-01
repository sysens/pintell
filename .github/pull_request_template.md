## What and why

<!-- One or two sentences. Link the issue or decision (docs/DECISIONS.md) if there is one. -->

## How it was verified

<!-- Tests added or run, screenshots for UI, commands for infrastructure. -->

## Checklist

- [ ] Conventional Commit title (`feat(api): …`, `fix(worker): …`)
- [ ] Migrations are backwards compatible with the release still running (expand → migrate → contract)
- [ ] New environment variables are in `.env.example` and `infra/dokploy/stack.env.example`
- [ ] No secrets, `any`, or files over 300 lines
