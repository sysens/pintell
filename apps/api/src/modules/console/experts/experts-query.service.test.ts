import { describe, expect, it, vi } from 'vitest';

import { type ExpertReads, ExpertsQueryService } from './experts-query.service.js';
import { expertNameKey } from './identity.js';

function setup() {
  const matching = vi.fn<ExpertReads['matching']>(() => Promise.resolve([]));
  const reads: ExpertReads = {
    list: () => Promise.resolve({ rows: [], total: 0 }),
    find: () => Promise.resolve(null),
    matching,
    roles: () => Promise.resolve([]),
    languages: () => Promise.resolve([]),
  };
  const service = new ExpertsQueryService(
    reads,
    { relations: () => Promise.reject(new Error('not used')) },
    { url: () => Promise.resolve(null) },
  );
  return { service, matching };
}

describe('ExpertsQueryService.match', () => {
  it('still checks the name when the link is not a LinkedIn profile', async () => {
    const { service, matching } = setup();
    await expect(
      service.match(
        { fullName: 'Dilnoza Karimova', linkedinUrl: 'https://example.com/cv.pdf' },
        'en',
      ),
    ).resolves.toEqual({ matches: [] });
    expect(matching).toHaveBeenCalledWith(expertNameKey('Dilnoza Karimova'), null, null);
  });

  it('compares a LinkedIn link in its canonical form', async () => {
    const { service, matching } = setup();
    await service.match({ linkedinUrl: 'https://uz.linkedin.com/in/Dilnoza-K?trk=x' }, 'en');
    expect(matching).toHaveBeenCalledWith(null, 'https://www.linkedin.com/in/dilnoza-k', null);
  });

  it('asks nothing when neither a name nor a usable link is given', async () => {
    const { service, matching } = setup();
    await expect(
      service.match({ linkedinUrl: 'https://example.com/profile' }, 'en'),
    ).resolves.toEqual({ matches: [] });
    expect(matching).not.toHaveBeenCalled();
  });
});
