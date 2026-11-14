import { describe, expect, it } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import type { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { testConfig } from '../../testing/test-config.js';
import { MirroredBytes } from './mirrored-bytes.js';
import { MIRRORED_ID, stateRecord } from './testing/fakes.js';

const IFI_ID = '0199f3c2-7a3e-7cc1-9a51-2b7f3b1a4d10';
const CONNECTION = {
  IFI_BASE_URL: 'https://ifi.example.com',
  IFI_CLIENT_ID: 'pintell',
  IFI_CLIENT_KEYS: JSON.stringify({
    signingKey: { kty: 'OKP', crv: 'Ed25519', x: 'eA', d: 'ZA' },
    encryptionKey: { kty: 'OKP', crv: 'X25519', x: 'eA', d: 'ZA' },
  }),
};

function setup(mode: 'off' | 'shadow' | 'write') {
  const queued: object[] = [];
  const config = testConfig(mode === 'off' ? {} : { ...CONNECTION, MIRROR_MODE: mode });
  const jobs: Pick<JobsService, 'enqueue'> = {
    enqueue: (queue, name, input, options) => {
      queued.push({ queue, name, input, options });
      return Promise.resolve({ id: 'job', queue, name, deduplicated: false });
    },
  };
  return { queued, bytes: new MirroredBytes(config, jobs) };
}

const mirrored = stateRecord({
  id: MIRRORED_ID,
  origin: 'mirrored',
  ownerOrganizationId: null,
  storageKey: null,
  ifiId: IFI_ID,
});

describe('MirroredBytes', () => {
  it('queues a copy of a mirrored document on first read and asks the reader to retry', async () => {
    const { queued, bytes } = setup('write');
    const error = await bytes.missing(mirrored, 'req_1');
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      code: 'service_unavailable',
      status: 503,
      retryAfterSeconds: 10,
    });
    expect(queued).toEqual([
      {
        queue: 'mirror',
        name: 'mirror-document-bytes',
        input: { documentId: MIRRORED_ID, reason: 'read' },
        options: { requestId: 'req_1' },
      },
    ]);
  });

  it('is a plain 404 outside write mode, for an upload, or for a row the feed never named', async () => {
    const cases = [
      ['shadow', mirrored],
      ['write', { ...mirrored, ifiId: null }],
      ['write', { ...mirrored, ownerOrganizationId: 'org_own' }],
      ['write', { ...mirrored, status: 'pending' as const }],
    ] as const;
    for (const [mode, record] of cases) {
      const { queued, bytes } = setup(mode);
      await expect(bytes.missing(record, undefined)).resolves.toMatchObject({ status: 404 });
      expect(queued).toEqual([]);
    }
  });
});
