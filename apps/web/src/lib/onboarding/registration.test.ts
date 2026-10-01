import type { OrganizationOnboarding } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  companyOnboarding,
  expertOnboarding,
  expertOrganizationName,
  type ExpertRegistrationPort,
  type MembershipSummary,
  parseCompanyForm,
  parseExpertForm,
  registerExpert,
} from './registration';

const NOW = new Date('2026-09-29T08:00:00.000Z');

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }
  return data;
}

class FakeClerk implements ExpertRegistrationPort {
  readonly created: { name: string; createdBy: string; onboarding: OrganizationOnboarding }[] = [];
  readonly consents: string[] = [];

  constructor(
    private readonly existing: MembershipSummary[] = [],
    private readonly who = { fullName: 'Dilnoza Karimova', email: 'dilnoza@example.com' },
  ) {}

  person() {
    return Promise.resolve(this.who);
  }

  memberships() {
    return Promise.resolve(this.existing);
  }

  createOrganization(input: {
    name: string;
    createdBy: string;
    onboarding: OrganizationOnboarding;
  }) {
    this.created.push(input);
    return Promise.resolve(`org_${String(this.created.length)}`);
  }

  recordConsent(userId: string, organizationId: string, acceptedAt: string) {
    this.consents.push(`${userId}/${organizationId}/${acceptedAt}`);
    return Promise.resolve();
  }
}

describe('onboarding forms', () => {
  it('never lets a company declare itself an individual consultant', () => {
    expect(parseCompanyForm(form({ kind: 'firm', country: 'Uzbekistan', consent: 'on' }))).toEqual({
      ok: true,
      form: { kind: 'firm', country: 'Uzbekistan', consent: 'on' },
    });
    expect(
      parseCompanyForm(form({ kind: 'individual', country: 'Uzbekistan', consent: 'on' })),
    ).toEqual({ ok: false, fields: ['kind'] });
  });

  it('asks an expert only for the country and the consent', () => {
    expect(parseExpertForm(form({ country: 'Uzbekistan', consent: 'on' })).ok).toBe(true);
    expect(parseExpertForm(form({ country: '' }))).toEqual({
      ok: false,
      fields: ['country', 'consent'],
    });
  });

  it('records the account type, kind, country and consent for each type', () => {
    expect(companyOnboarding('contractor', 'Kazakhstan', NOW)).toEqual({
      accountType: 'company',
      kind: 'contractor',
      country: 'Kazakhstan',
      consentedAt: '2026-09-29T08:00:00.000Z',
      consentVersion: '2026-09',
    });
    expect(expertOnboarding('Uzbekistan', NOW)).toMatchObject({
      accountType: 'expert',
      kind: 'individual',
      country: 'Uzbekistan',
    });
  });

  it('names the expert account after the person', () => {
    expect(expertOrganizationName({ fullName: ' Aziz Rakhimov ', email: null })).toBe(
      'Aziz Rakhimov',
    );
    expect(expertOrganizationName({ fullName: null, email: 'aziz@example.com' })).toBe('aziz');
    expect(expertOrganizationName({ fullName: '', email: null })).toBe('Expert');
  });
});

describe('registerExpert', () => {
  const input = {
    userId: 'user_1',
    form: { country: 'Uzbekistan', consent: 'on' as const },
    now: NOW,
  };

  it('creates a one-person organization under the person’s name, with the consent', async () => {
    const clerk = new FakeClerk();
    await expect(registerExpert(clerk, input)).resolves.toEqual({
      status: 'created',
      organizationId: 'org_1',
    });
    expect(clerk.created).toEqual([
      {
        name: 'Dilnoza Karimova',
        createdBy: 'user_1',
        onboarding: expertOnboarding('Uzbekistan', NOW),
      },
    ]);
    expect(clerk.consents).toEqual(['user_1/org_1/2026-09-29T08:00:00.000Z']);
  });

  it('finds the account made before on a retry instead of creating a second one', async () => {
    const clerk = new FakeClerk([
      { id: 'org_mine', createdBy: 'user_1', metadata: expertOnboarding('Uzbekistan', NOW) },
    ]);
    await expect(registerExpert(clerk, input)).resolves.toEqual({
      status: 'created',
      organizationId: 'org_mine',
    });
    expect(clerk.created).toEqual([]);
  });

  it('gives a company member a separate expert account, leaving the company as it is', async () => {
    const clerk = new FakeClerk([
      {
        id: 'org_company',
        createdBy: 'user_1',
        metadata: companyOnboarding('firm', 'Uzbekistan', NOW),
      },
    ]);
    await expect(registerExpert(clerk, input)).resolves.toEqual({
      status: 'created',
      organizationId: 'org_1',
    });
    expect(clerk.created.map((created) => created.onboarding.kind)).toEqual(['individual']);
  });

  it('never adopts an expert account someone else created', async () => {
    const clerk = new FakeClerk([
      { id: 'org_theirs', createdBy: 'user_2', metadata: expertOnboarding('Uzbekistan', NOW) },
    ]);
    await expect(registerExpert(clerk, input)).resolves.toEqual({
      status: 'created',
      organizationId: 'org_1',
    });
  });
});
