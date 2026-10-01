import { type ConsoleExpert, expertInputSchema, type ExpertInputDraft } from '@pintell/contracts';
import { describe, expect, it, vi } from 'vitest';

import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import type { TermInfo } from './expert-writer.repository.js';
import type { ExpertRow } from './experts.repository.js';
import {
  type ExpertLookup,
  type ExpertReader,
  ExpertsService,
  type ExpertWriter,
  type PhotoKeeper,
} from './experts.service.js';
import { expertNameKey } from './identity.js';

const ACTIVE = '11111111-1111-4111-8111-111111111111';
const INACTIVE = '22222222-2222-4222-8222-222222222222';
const JOB = '33333333-3333-4333-8333-333333333333';
const SKILL = '44444444-4444-4444-8444-444444444444';
const EXPERT = '55555555-5555-4555-8555-555555555555';
const OTHER = '66666666-6666-4666-8666-666666666666';
const PHOTO = `experts/photos/new/77777777-7777-4777-8777-777777777777`;

function input(overrides: Partial<ExpertInputDraft> = {}) {
  return expertInputSchema.parse({
    fullName: 'Dilnoza Karimova',
    categoryId: ACTIVE,
    jobIds: [JOB],
    skillIds: [SKILL],
    linkedinUrl: 'https://uz.linkedin.com/in/Dilnoza-K?trk=x',
    experiences: [{ jobTitleId: JOB, informationHtml: '<p onclick="x()">Led <b>audits</b></p>' }],
    ...overrides,
  });
}

function stored(overrides: Partial<ExpertRow> = {}): ExpertRow {
  return {
    id: EXPERT,
    fullName: 'Dilnoza Karimova',
    photoKey: `experts/photos/${EXPERT}/88888888-8888-4888-8888-888888888888`,
    briefInfo: null,
    categoryId: INACTIVE,
    category: null,
    experienceYears: null,
    updatedAt: NOW,
    about: null,
    contactInfo: null,
    linkedinUrl: null,
    identityKey: expertNameKey('Dilnoza Karimova') ?? '',
    addedById: null,
    addedByName: null,
    createdAt: NOW,
    ...overrides,
  };
}

const OWN_PHOTO = `experts/photos/${EXPERT}/99999999-9999-4999-8999-999999999999`;

function setup(
  options: {
    matches?: Awaited<ReturnType<ExpertLookup['matching']>>;
    row?: ExpertRow | null;
    holders?: Readonly<Record<string, readonly string[]>>;
  } = {},
) {
  const transactions = new FakeTransactions();
  const inserted: object[] = [];
  const profiles: object[] = [];
  const writer: ExpertWriter = {
    transaction: transactions.run,
    category: (id) =>
      Promise.resolve(id === ACTIVE || id === INACTIVE ? { id, isActive: id === ACTIVE } : null),
    terms: (ids) =>
      Promise.resolve(
        ids.flatMap((id): TermInfo[] => {
          if (id === JOB) {
            return [{ id, kind: 'job', roleSlug: 'team-leader' }];
          }
          return id === SKILL ? [{ id, kind: 'skill', roleSlug: null }] : [];
        }),
      ),
    roleSlugs: (slugs) => Promise.resolve(new Set(slugs.filter((slug) => slug === 'auditor'))),
    insertExpert: vi.fn((_id: string, fields: object) => {
      inserted.push(fields);
      return Promise.resolve();
    }),
    updateExpert: vi.fn(() => Promise.resolve()),
    replaceProfile: (_id, profile) => {
      profiles.push(profile);
      return Promise.resolve();
    },
    deleteExpert: () => Promise.resolve({ photoKey: PHOTO, fullName: 'x' }),
    photoHolders: (key) => Promise.resolve([...(options.holders?.[key] ?? [])]),
  };
  const matching = vi.fn(() => Promise.resolve(options.matches ?? []));
  const lookup: ExpertLookup = {
    find: () => Promise.resolve(options.row === undefined ? stored() : options.row),
    matching,
  };
  const photos = {
    ticket: vi.fn(),
    verify: vi.fn(() => Promise.resolve()),
    adopt: vi.fn((key: string) => Promise.resolve(key === PHOTO ? OWN_PHOTO : key)),
    discard: vi.fn<(key: string) => Promise<void>>(() => Promise.resolve()),
  } satisfies PhotoKeeper;
  const reader: ExpertReader = {
    detail: (id) => Promise.resolve({ id } as ConsoleExpert),
  };
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  const service = new ExpertsService(writer, lookup, photos, reader, audit, cache);
  return { service, writer, inserted, profiles, matching, photos, audit, cache, transactions };
}

describe('ExpertsService create', () => {
  it('stores canonical identity, sanitised rich text and roles derived from jobs', async () => {
    const { service, inserted, profiles, audit, cache } = setup();
    await service.create(input({ roleSlugs: ['auditor'] }), actor, 'en');
    expect(inserted[0]).toMatchObject({
      fullName: 'Dilnoza Karimova',
      identityKey: expertNameKey('Dilnoza Karimova'),
      linkedinUrl: 'https://www.linkedin.com/in/dilnoza-k',
      categoryId: ACTIVE,
      photoKey: null,
    });
    expect(profiles[0]).toMatchObject({
      termIds: [JOB, SKILL],
      typeSlugs: ['auditor', 'team-leader'],
      experiences: [{ jobTermId: JOB, informationHtml: '<p>Led <b>audits</b></p>' }],
    });
    expect(audit.actions()).toEqual(['expert.create']);
    expect(cache.invalidated).toEqual([['experts']]);
  });

  it('refuses a duplicate by folded name or canonical LinkedIn before writing', async () => {
    const byName = setup({ matches: [{ ...stored({ id: OTHER }) }] });
    await expect(byName.service.create(input(), actor, 'en')).rejects.toMatchObject({
      code: 'duplicate_expert',
      status: 409,
      fields: [{ path: 'fullName', code: 'duplicate' }],
    });
    const byLink = setup({
      matches: [
        {
          ...stored({ id: OTHER, identityKey: 'f'.repeat(64) }),
          linkedinUrl: 'https://www.linkedin.com/in/dilnoza-k',
        },
      ],
    });
    await expect(byLink.service.create(input(), actor, 'en')).rejects.toMatchObject({
      fields: [{ path: 'linkedinUrl', code: 'duplicate' }],
    });
    expect([...byName.inserted, ...byLink.inserted]).toEqual([]);
  });

  it('validates the category first: an inactive one fails before anything else is looked at', async () => {
    const { service, matching } = setup({ matches: [stored({ id: OTHER })] });
    await expect(
      service.create(
        input({ categoryId: INACTIVE, linkedinUrl: 'https://example.com/x' }),
        actor,
        'en',
      ),
    ).rejects.toMatchObject({ code: 'category_inactive', status: 409 });
    await expect(service.create(input({ categoryId: OTHER }), actor, 'en')).rejects.toMatchObject({
      code: 'invalid',
      fields: [{ path: 'categoryId', code: 'not_found' }],
    });
    expect(matching).not.toHaveBeenCalled();
  });

  it('rejects vocabulary values of the wrong kind with the field path', async () => {
    const { service } = setup();
    await expect(service.create(input({ skillIds: [JOB] }), actor, 'en')).rejects.toMatchObject({
      fields: [{ path: 'skillIds.0', code: 'wrong_kind' }],
    });
  });

  it('checks an uploaded photo and maps a lost unique race to duplicate_expert', async () => {
    const { service, photos, inserted } = setup();
    await service.create(input({ photoKey: PHOTO }), actor, 'en');
    expect(photos.verify).toHaveBeenCalledWith(PHOTO, null);
    expect(inserted[0]).toMatchObject({ photoKey: OWN_PHOTO });
    expect(photos.discard).toHaveBeenCalledWith(PHOTO);

    const racing = setup();
    vi.mocked(racing.writer.insertExpert).mockRejectedValueOnce(
      Object.assign(new Error('duplicate key'), {
        code: '23505',
        constraint_name: 'experts_identity_key_key',
      }),
    );
    await expect(racing.service.create(input(), actor, 'en')).rejects.toMatchObject({
      code: 'duplicate_expert',
    });
  });

  it('deletes the copied photo when the save fails, and keeps the staged one', async () => {
    const racing = setup();
    vi.mocked(racing.writer.insertExpert).mockRejectedValueOnce(new Error('connection reset'));
    await expect(racing.service.create(input({ photoKey: PHOTO }), actor, 'en')).rejects.toThrow(
      'connection reset',
    );
    expect(racing.photos.discard.mock.calls.map(([key]) => key)).toEqual([OWN_PHOTO]);
  });
});

describe('ExpertsService replace and remove', () => {
  it('keeps a category that was deactivated after the expert was filed under it', async () => {
    const { service, audit } = setup();
    await service.replace(EXPERT, input({ categoryId: INACTIVE }), actor, 'en');
    expect(audit.actions()).toEqual(['expert.update']);
  });

  it('moves a staged photo into the expert’s folder and removes the replaced one after the commit', async () => {
    const { service, photos, writer } = setup();
    await service.replace(EXPERT, input({ categoryId: INACTIVE, photoKey: PHOTO }), actor, 'en');
    expect(photos.verify).toHaveBeenCalledWith(PHOTO, EXPERT);
    expect(photos.adopt).toHaveBeenCalledWith(PHOTO, EXPERT);
    expect(vi.mocked(writer.updateExpert).mock.calls[0]?.[1]).toMatchObject({
      photoKey: OWN_PHOTO,
    });
    expect(photos.discard.mock.calls.map(([key]) => key)).toEqual([PHOTO, stored().photoKey]);
  });

  it('keeps an unchanged photo without checking or copying it', async () => {
    const { service, photos } = setup();
    await service.replace(
      EXPERT,
      input({ categoryId: INACTIVE, photoKey: stored().photoKey }),
      actor,
      'en',
    );
    expect(photos.verify).not.toHaveBeenCalled();
    expect(photos.adopt).not.toHaveBeenCalled();
    expect(photos.discard).not.toHaveBeenCalled();
  });

  it('refuses a photo another expert already holds', async () => {
    const { service, photos } = setup({ holders: { [PHOTO]: [OTHER] } });
    await expect(
      service.replace(EXPERT, input({ categoryId: INACTIVE, photoKey: PHOTO }), actor, 'en'),
    ).rejects.toMatchObject({ code: 'conflict', fields: [{ path: 'photoKey', code: 'in_use' }] });
    expect(photos.adopt).not.toHaveBeenCalled();
  });

  it('deletes with an audit row and discards the photo', async () => {
    const { service, audit, photos, cache } = setup();
    await service.remove(EXPERT, actor);
    expect(audit.actions()).toEqual(['expert.delete']);
    expect(photos.discard).toHaveBeenCalledWith(PHOTO);
    expect(cache.invalidated).toEqual([['experts']]);
  });

  it('never deletes a photo another expert still points at', async () => {
    const { service, photos } = setup({ holders: { [PHOTO]: [OTHER] } });
    await service.remove(EXPERT, actor);
    expect(photos.discard).not.toHaveBeenCalled();
  });
});
