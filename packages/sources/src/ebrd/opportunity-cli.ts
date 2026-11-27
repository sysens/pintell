import { EbrdHttpClient } from './http-client.js';
import { DEFAULT_EBRD_CONFIG } from './config.js';
import { eceppLocation } from './opportunity-page.js';
import { ebrdCredentialsSchema } from './opportunity-types.js';
import { ebrdOtpFromMailbox } from './otp-mailbox.js';
import { loadProxyConfig } from '../proxy/proxy-config.js';
import { ProxyError } from '../proxy/proxy-endpoint.js';
import { UpstreamHttpError, UpstreamTransportError, UpstreamParseError } from '../errors.js';

/** Native HTTP requests only; credentials and session tokens never enter diagnostics. */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  // `--outline` lists the steps, sections and controls behind Access Opportunity.
  const outline = args.includes('--outline');
  // `--responses` outlines the steps of every exercise the account already accessed.
  const responses = args.includes('--responses');
  const ids = args.filter((arg) => arg !== '--outline' && arg !== '--responses');
  if ((!responses && ids.length === 0) || ids.some((id) => !/^\d+$/u.test(id)))
    throw new ProxyError(
      'Usage: bun run ebrd:opportunity [--outline] <displayNoticeId> [more ids] | --responses',
    );
  const email = process.env.EBRD_EMAIL;
  const password = process.env.EBRD_PASSWORD;
  const credentials = ebrdCredentialsSchema.safeParse({ email, password });
  if ((email !== undefined || password !== undefined) && !credentials.success)
    throw new ProxyError('Set both EBRD_EMAIL and EBRD_PASSWORD in .env');
  const otpUser = process.env.EBRD_OTP_GMAIL_USER;
  const otpPassword = process.env.EBRD_OTP_GMAIL_APP_PASSWORD;
  if ((otpUser === undefined) !== (otpPassword === undefined))
    throw new ProxyError('Set both EBRD_OTP_GMAIL_USER and EBRD_OTP_GMAIL_APP_PASSWORD in .env');
  const proxy = loadProxyConfig(process.env);
  const client = new EbrdHttpClient(DEFAULT_EBRD_CONFIG, {
    ...(credentials.success ? { credentials: credentials.data } : {}),
    ...(otpUser === undefined || otpPassword === undefined
      ? {}
      : { otp: ebrdOtpFromMailbox({ user: otpUser, appPassword: otpPassword }) }),
    ...(proxy === undefined ? {} : { proxy }),
    onLogin: (phase) =>
      process.stderr.write(`Authenticated at ${phase}; HTTP cookie session retained.\n`),
    onRotate: (exit, attempt, reason) =>
      process.stderr.write(`Proxy ${exit}: ${reason}, attempt ${attempt}. Rotating IP.\n`),
  });
  const abort = new AbortController();
  const stop = (): void => {
    abort.abort();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    if (responses) {
      // With `--responses`, the ids are exercise ids already on the Response Manager.
      const exercises = await client.inspectResponses(ids, abort.signal);
      process.stdout.write(`${JSON.stringify(exercises, null, 2)}\n`);
      return;
    }
    for (const id of ids) {
      if (outline) {
        const pages = await client.inspect(id, abort.signal);
        process.stdout.write(`${JSON.stringify(pages, null, 2)}\n`);
        continue;
      }
      const result = await client.open(id, abort.signal);
      process.stdout.write(
        `${JSON.stringify({ ...result, url: eceppLocation(result.url), transport: 'http' })}\n`,
      );
    }
  } finally {
    await client.close();
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

try {
  await main();
} catch (error) {
  const reason =
    error instanceof UpstreamHttpError
      ? `HTTP ${error.status}`
      : error instanceof UpstreamTransportError
        ? error.reason
        : error instanceof UpstreamParseError
          ? `${error.context}: portal verification failed`
          : error instanceof ProxyError
            ? error.message
            : 'HTTP portal error';
  process.stderr.write(`ECEPP opportunity could not be opened (${reason}).\n`);
  process.exitCode = 1;
}
