import { installUndiciFetch } from '@pintell/server-kit';

// The process's first import: every module after it (Clerk's client, the model
// SDKs, Sentry) sees undici's fetch. See installUndiciFetch for why.
installUndiciFetch();
