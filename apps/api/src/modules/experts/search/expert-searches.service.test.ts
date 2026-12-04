import {
  createExpertSearchBodySchema,
  expertSearchDetailSchema,
  expertSearchTicketSchema,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { actor, pdf, principal, setUp } from './testing/search-service-fakes.js';
import {
  DOCUMENT_ID,
  DEPUTY_SEAT,
  ENVIRONMENT_SEAT,
  ORG,
  part,
  record,
  SEARCH_ID,
  SOCIAL_SEAT,
  TEAM_LEADER_SEAT,
} from './testing/search-fakes.js';

describe('POST /v1/organization/expert-searches', () => {
  it('opens a search with an owned document awaiting its bytes, and returns the signed PUT', async () => {
    const { service, created, tuples, audits, presigned } = await setUp();
    const ticket = await service.create(actor, pdf);
    expect(expertSearchTicketSchema.parse(ticket)).toEqual(ticket);
    expect(created).toEqual([
      expect.objectContaining({
        searchId: ticket.searchId,
        documentId: ticket.documentId,
        organizationId: ORG,
        title: 'RFP Supervision',
        filename: 'RFP Supervision.pdf',
        format: 'pdf',
      }),
    ]);
    expect(presigned[0]).toMatchObject({ organizationId: ORG, contentLength: 2048 });
    expect(tuples).toContainEqual({
      entity: { type: 'document', id: ticket.documentId },
      relation: 'owner',
      subject: { type: 'organization', id: ORG },
    });
    expect(audits.map((entry) => entry.action)).toEqual(['expert_search.create']);
  });

  it('refuses a file the extractors cannot read before signing anything', async () => {
    const { service, presigned, created } = await setUp();
    await expect(service.create(actor, { ...pdf, filename: 'staff.exe' })).rejects.toMatchObject({
      code: 'unsupported_document',
    });
    await expect(
      service.create(actor, { ...pdf, sizeBytes: 26 * 1024 * 1024 }),
    ).rejects.toMatchObject({ code: 'document_too_large', status: 413 });
    // The contract refuses the same size before the service is reached.
    expect(
      createExpertSearchBodySchema.safeParse({ ...pdf, sizeBytes: 26 * 1024 * 1024 }).success,
    ).toBe(false);
    expect(presigned).toEqual([]);
    expect(created).toEqual([]);
  });
});

describe('POST /v1/organization/expert-searches/:id/complete', () => {
  it('queues the document for processing as an expert search once the bytes landed', async () => {
    const { service, jobs, audits } = await setUp(
      record({ status: 'awaiting_upload', readAt: null }),
    );
    const search = await service.complete(actor, SEARCH_ID);
    expect(search).toMatchObject({ id: SEARCH_ID, state: 'processing' });
    expect(jobs).toEqual([
      {
        name: 'process-upload',
        input: { documentId: DOCUMENT_ID, organizationId: ORG, expertSearchId: SEARCH_ID },
      },
    ]);
    expect(audits.map((entry) => entry.action)).toEqual(['expert_search.upload_complete']);
  });

  it('answers 409 while the bytes have not landed, and queues nothing', async () => {
    const { service, jobs } = await setUp(record({ status: 'awaiting_upload', readAt: null }), {
      ok: false,
      reason: 'missing',
    });
    await expect(service.complete(actor, SEARCH_ID)).rejects.toMatchObject({
      code: 'upload_incomplete',
      status: 409,
    });
    expect(jobs).toEqual([]);
  });

  it('queues nothing for a search that was already read', async () => {
    const { service, jobs } = await setUp(record());
    expect(await service.complete(actor, SEARCH_ID)).toMatchObject({ state: 'ready' });
    expect(jobs).toEqual([]);
  });

  it('answers 404 for a search of another organization, or one that is no id at all', async () => {
    const { service } = await setUp(record());
    const stranger = { ...actor, principal: { ...principal, organizationId: 'org_other' } };
    await expect(service.complete(stranger, SEARCH_ID)).rejects.toMatchObject({ status: 404 });
    await expect(service.complete(actor, 'not-an-id')).rejects.toMatchObject({ status: 404 });
  });
});

describe('GET /v1/organization/expert-searches/:id', () => {
  it('shows nothing of a search that is still being read', async () => {
    const { service } = await setUp(record({ readAt: null, positions: [part()] }));
    expect(await service.detail(principal, SEARCH_ID, 'en')).toMatchObject({
      state: 'reading',
      positions: [],
      withheld: 0,
    });
  });

  it('answers each position with the best-fitting experts of its seat, read once per seat', async () => {
    const { service, conditions } = await setUp(
      record({
        positions: [
          part({ title: 'Team Leader', isKeyExpert: true, generalExperienceYears: 15 }),
          part({ title: 'Project Manager', evidenceQuote: 'Project Manager no.1' }),
          part({ title: 'Deputy Team Leader' }),
          part({ title: 'Land Surveyor', evidenceQuote: 'Land Surveyor no.1' }),
          part({ title: 'Ghost', grounding: 'not_found' }),
        ],
      }),
    );
    const detail = await service.detail(principal, SEARCH_ID, 'en');
    expect(expertSearchDetailSchema.parse(detail)).toEqual(detail);
    expect(detail).toMatchObject({ state: 'ready', positionsFound: 4, withheld: 1 });
    const [leader, manager, deputy, surveyor] = detail.positions;
    expect(leader).toMatchObject({
      title: 'Team Leader',
      seat: { slug: TEAM_LEADER_SEAT.slug, name: { en: 'Team Leader / Project Manager' } },
      candidates: 137,
    });
    expect(leader?.matches.map((match) => match.expert.fullName)).toEqual([
      'Zoe Leader',
      'Adam Other',
    ]);
    expect(leader?.matches[0]?.factors).toContainEqual(
      expect.objectContaining({ factor: 'experience', outcome: 'met' }),
    );
    expect(manager?.seat?.slug).toBe(TEAM_LEADER_SEAT.slug);
    expect(deputy?.seat?.slug).toBe(DEPUTY_SEAT.slug);
    // No seat of the directory holds land surveyors: shown, with nobody guessed.
    expect(surveyor).toMatchObject({ title: 'Land Surveyor', seat: null, matches: [] });
    // One candidate query for the two positions of the team leader's seat and one for the
    // deputy's: each seat with the other, which fills it as well, and the taxonomy roles of both.
    expect(conditions).toEqual([
      [
        TEAM_LEADER_SEAT.id,
        DEPUTY_SEAT.id,
        'team-leader',
        'deputy-team-leader',
        'project-manager',
        'deputy-team-leader',
      ],
      [
        DEPUTY_SEAT.id,
        TEAM_LEADER_SEAT.id,
        'deputy-team-leader',
        'team-leader',
        'deputy-team-leader',
        'project-manager',
      ],
    ]);
  });

  it('fills a position from a related seat too when its own holds nobody', async () => {
    const { service, conditions } = await setUp(
      record({ positions: [part({ title: 'Social Development Specialist' })] }),
    );
    const detail = await service.detail(principal, SEARCH_ID, 'en');
    // Shown under its own seat, searched in both.
    expect(detail.positions[0]?.seat).toMatchObject({ id: SOCIAL_SEAT.id, slug: SOCIAL_SEAT.slug });
    expect(detail.positions[0]?.matches).not.toEqual([]);
    expect(conditions[0]?.slice(0, 2)).toEqual([SOCIAL_SEAT.id, ENVIRONMENT_SEAT.id]);
    expect(conditions[0]).toEqual(
      expect.arrayContaining(['social-development-specialist', 'es-safeguards-specialist']),
    );
  });

  it('answers 404 unless Permify lets the member view the document', async () => {
    const { service } = await setUp(record({ documentId: '0190a5f4-7b2c-7d3e-8f41-00000000cccc' }));
    await expect(service.detail(principal, SEARCH_ID, 'en')).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('GET /v1/organization/expert-searches', () => {
  it("lists the organization's searches with where each stands", async () => {
    const { service } = await setUp(record({ positions: [part()] }));
    expect(await service.list(principal)).toEqual({
      items: [expect.objectContaining({ id: SEARCH_ID, state: 'ready', positionsFound: 1 })],
    });
  });
});

describe('PUT /v1/organization/expert-searches/:id/positions/:positionId/requirements', () => {
  const asRead = {
    generalExperienceYears: 15,
    specificExperienceYears: null,
    specificExperience: null,
    similarAssignments: null,
    similarAssignmentYears: null,
    education: null,
    languageRequirements: null,
  };
  const leader = () =>
    record({ positions: [part({ title: 'Team Leader', isKeyExpert: true, ...asRead })] });

  it('matches against what a member corrected, and says who confirmed it and what was read', async () => {
    const { service, audits } = await setUp(leader());
    const confirmation = await service.confirm(
      actor,
      SEARCH_ID,
      'p1',
      { ...asRead, generalExperienceYears: 25 },
      new Date('2026-12-04T09:00:00.000Z'),
    );
    expect(confirmation).toEqual({
      confirmedAt: '2026-12-04T09:00:00.000Z',
      confirmedBy: 'Aziza Karimova',
      edited: true,
      asRead,
    });
    expect(audits).toContainEqual(
      expect.objectContaining({
        action: 'expert_search.confirm_requirements',
        metadata: { positionId: 'p1', edited: true },
      }),
    );
    const detail = await service.detail(principal, SEARCH_ID, 'en');
    expect(expertSearchDetailSchema.parse(detail)).toEqual(detail);
    const [position] = detail.positions;
    expect(position).toMatchObject({ generalExperienceYears: 25, confirmation });
    // Zoe Leader's twenty years met the fifteen read; they fall short of the twenty-five confirmed.
    expect(
      position?.matches
        .find((match) => match.expert.fullName === 'Zoe Leader')
        ?.factors.find((factor) => factor.factor === 'experience')?.outcome,
    ).not.toBe('met');
  });

  it('keeps a confirmation of what was read as not edited', async () => {
    const { service } = await setUp(leader());
    expect(await service.confirm(actor, SEARCH_ID, 'p1', asRead)).toMatchObject({
      confirmedBy: 'Aziza Karimova',
      edited: false,
    });
    const detail = await service.detail(principal, SEARCH_ID, 'en');
    expect(detail.positions[0]?.confirmation).toMatchObject({ edited: false });
  });

  it('does not apply a confirmation made for another position at that place', async () => {
    const { service } = await setUp(
      record({
        positions: [part({ title: 'Deputy Team Leader', ...asRead })],
        confirmations: {
          p1: {
            title: 'Team Leader',
            requirements: { ...asRead, generalExperienceYears: 30 },
            confirmedBy: 'user_1',
            confirmedAt: '2026-12-01T00:00:00.000Z',
          },
        },
      }),
    );
    const detail = await service.detail(principal, SEARCH_ID, 'en');
    expect(detail.positions[0]).toMatchObject({ generalExperienceYears: 15, confirmation: null });
  });

  it('answers 404 for a position the search does not show, or another organization', async () => {
    const { service, confirmed } = await setUp(leader());
    await expect(service.confirm(actor, SEARCH_ID, 'p9', asRead)).rejects.toMatchObject({
      status: 404,
    });
    const stranger = { ...actor, principal: { ...principal, organizationId: 'org_other' } };
    await expect(service.confirm(stranger, SEARCH_ID, 'p1', asRead)).rejects.toMatchObject({
      status: 404,
    });
    expect(confirmed).toEqual({});
  });
});
