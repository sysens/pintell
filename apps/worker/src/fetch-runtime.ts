import { installUndiciFetch } from '@pintell/server-kit';

// The process's first import: every module after it (the model SDKs, the
// Telegram notifier, Sentry) sees undici's fetch. See installUndiciFetch for why.
installUndiciFetch();
