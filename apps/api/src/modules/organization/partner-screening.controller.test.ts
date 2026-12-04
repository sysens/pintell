import { Reflector } from '@nestjs/core';
import type { NameScreening } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { AccessRequirements } from '../../common/authz/access.decorators.js';
import { RateLimitMetadata } from '../../common/rate-limit/rate-limit.policies.js';
import type { NameToScreen } from '../radar/name-screening.service.js';
import { PartnerScreeningController } from './partner-screening.controller.js';
import type { PartnerRow } from './partners.repository.js';

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'member',
};

const partner = (name: string, country: string | null): PartnerRow => ({
  id: name,
  organizationId: 'org_1',
  name,
  country,
  relationship: 'prospective',
  capability: { scalars: {}, collections: {} },
  createdAt: new Date('2026-11-01T00:00:00Z'),
  updatedAt: new Date('2026-11-01T00:00:00Z'),
});

function controller(rows: PartnerRow[]) {
  const asked: { organization: string[]; names: NameToScreen[][] } = {
    organization: [],
    names: [],
  };
  const answer: NameScreening = {
    state: 'not_checked',
    reason: 'no_sanctions_list',
    checkedAt: null,
  };
  const instance = new PartnerScreeningController(
    {
      list: (organizationId: string) => {
        asked.organization.push(organizationId);
        return Promise.resolve(rows);
      },
    },
    {
      screen: (names: readonly NameToScreen[]) => {
        asked.names.push([...names]);
        return Promise.resolve(answer);
      },
    },
  );
  return { instance, asked, answer };
}

describe('PartnerScreeningController', () => {
  it('is for members of a confirmed organization, under its own rate limit', () => {
    const reflector = new Reflector();
    expect(reflector.get(AccessRequirements, PartnerScreeningController)).toEqual([
      { kind: 'organization', allowUnconfirmed: false },
    ]);
    expect(reflector.get(RateLimitMetadata, PartnerScreeningController)).toBe('screening');
  });

  it('screens the organization’s own saved partners with their countries', async () => {
    const { instance, asked, answer } = controller([
      partner('Royal Dizayn Loyiha', 'Uzbekistan'),
      partner('Hebei Construction', null),
    ]);
    await expect(instance.saved(principal)).resolves.toBe(answer);
    expect(asked.organization).toEqual(['org_1']);
    expect(asked.names).toEqual([
      [
        { name: 'Royal Dizayn Loyiha', country: 'Uzbekistan' },
        { name: 'Hebei Construction', country: null },
      ],
    ]);
  });

  it('screens typed names once each, without a country', async () => {
    const { instance, asked } = controller([]);
    await instance.typed({ names: ['Cosmos Yatırım', 'Cosmos Yatırım', 'Aday Grup'] });
    expect(asked.names).toEqual([
      [
        { name: 'Cosmos Yatırım', country: null },
        { name: 'Aday Grup', country: null },
      ],
    ]);
  });
});
