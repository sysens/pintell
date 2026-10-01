import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createLogger, REDACTED } from './logger.js';
import { maskEmail, maskPhone } from './mask.js';

const lineSchema = z.record(z.string(), z.json());

function capture(): { stream: Writable; lines: () => z.infer<typeof lineSchema>[] } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      chunks.push(chunk.toString('utf8'));
      done();
    },
  });
  return {
    stream,
    lines: () =>
      chunks
        .join('')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => lineSchema.parse(JSON.parse(line))),
  };
}

describe('createLogger', () => {
  it('writes JSON with the level name, service, release and an ISO time', () => {
    const { stream, lines } = capture();
    const logger = createLogger({
      service: 'api',
      level: 'info',
      release: 'abc123',
      destination: stream,
    });
    logger.info({ jobId: 'j1' }, 'job queued');
    logger.debug('below the level');
    const [line] = lines();
    expect(lines()).toHaveLength(1);
    expect(line).toMatchObject({
      level: 'info',
      service: 'api',
      release: 'abc123',
      jobId: 'j1',
      msg: 'job queued',
    });
    expect(typeof line?.time === 'string' && !Number.isNaN(Date.parse(line.time))).toBe(true);
  });

  it('redacts credentials at the top level and one object down', () => {
    const { stream, lines } = capture();
    const logger = createLogger({ service: 'api', level: 'info', destination: stream });
    logger.info(
      {
        password: 'p1',
        token: 't1',
        user: { password: 'p2', apiKey: 'k2', name: 'kept' },
        upstream: { accessToken: 'a3', refreshToken: 'r3', secret: 's3' },
      },
      'credentials',
    );
    const line = JSON.stringify(lines()[0]);
    for (const secret of ['p1', 't1', 'p2', 'k2', 'a3', 'r3', 's3']) {
      expect(line).not.toContain(`"${secret}"`);
    }
    expect(line).toContain('"kept"');
    expect(line).toContain(REDACTED);
  });

  it('redacts secrets and credential headers nested three levels deep', () => {
    const { stream, lines } = capture();
    const logger = createLogger({ service: 'worker', level: 'info', destination: stream });
    logger.info(
      {
        job: {
          upstream: { token: 't4', note: 'kept' },
          response: { headers: { authorization: 'Bearer deep' } },
        },
      },
      'nested',
    );
    const line = JSON.stringify(lines()[0]);
    expect(line).not.toContain('"t4"');
    expect(line).not.toContain('Bearer deep');
    expect(line).toContain('"kept"');
  });

  it('redacts authorization, cookie and set-cookie headers as pino-http logs them', () => {
    const { stream, lines } = capture();
    const logger = createLogger({ service: 'api', level: 'info', destination: stream });
    logger.info(
      {
        req: {
          method: 'GET',
          headers: { authorization: 'Bearer eyJ', cookie: '__session=abc', accept: 'json' },
        },
        res: { statusCode: 200, headers: { 'set-cookie': '__session=def' } },
        headers: { 'x-api-key': 'key-1' },
      },
      'request completed',
    );
    const [line] = lines();
    expect(line).toMatchObject({
      req: { headers: { authorization: REDACTED, cookie: REDACTED, accept: 'json' } },
      res: { headers: { 'set-cookie': REDACTED } },
      headers: { 'x-api-key': REDACTED },
    });
  });
});

describe('masks', () => {
  it('masks phone numbers like the legacy accounts module', () => {
    expect(maskPhone('+998901234567')).toBe('+99890***4567');
    expect(maskPhone(' +998901234567 ')).toBe('+99890***4567');
    expect(maskPhone('1234567')).toBe('***');
    expect(maskPhone('')).toBe('***');
  });

  it('keeps the first letter and the domain of an e-mail', () => {
    expect(maskEmail('jane.doe@example.com')).toBe('j***@example.com');
    expect(maskEmail('a@b.uz')).toBe('a***@b.uz');
    expect(maskEmail('not-an-address')).toBe('***');
    expect(maskEmail('@example.com')).toBe('***');
    expect(maskEmail('jane@')).toBe('***');
  });
});
