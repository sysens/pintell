# Dependency patches

Patches Bun applies at install time: declared under `patchedDependencies` in the root
`package.json`, kept in this folder, one row each in the table below. A patch is a workaround
for an upstream bug; remove it once a release contains the fix.

There are none at the moment.

| Patch | Why | Remove when |
| ----- | --- | ----------- |

The last one guarded postgres.js 3.4.9 against a write to a socket that had just closed, which
crashed a process whenever PostgreSQL restarted under an open transaction. postgres.js 4 does
not need it. `scripts/postgres-restart-probe.mjs` is the test that showed both: run it before
changing the driver's major version, and before deciding that the driver needs a patch again.
