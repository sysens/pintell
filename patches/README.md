# Dependency patches

Applied by Bun at install time (`patchedDependencies` in the root `package.json`). Each patch
is a workaround for an upstream bug; remove it once a release contains the fix.

| Patch                  | Why                                                                                                                                                                                                                                                                                                                                                                | Remove when                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `postgres@3.4.9.patch` | A write issued on a connection whose socket has just closed schedules a flush that runs with `socket === null`; `nextWrite` then throws `Cannot read properties of null (reading 'write')` from an Immediate, an uncaught exception that crashed the worker whenever PostgreSQL restarted. The patch rejects the waiting queries with `CONNECTION_CLOSED` instead. | a postgres.js release guards `nextWrite` against a closed socket |
