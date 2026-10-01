import type { AwardBidder, SimilarAward } from '@pintell/contracts';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { DockedCitation } from '@/lib/citations/dock-store';
import { renderWithIntl } from '@/testing/render';

import { SimilarAwardRow } from './similar-award-row';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

function bidder(name: string, companySlug: string | null = null): AwardBidder {
  return {
    name,
    country: 'Uzbekistan',
    companySlug,
    website: null,
    websiteSource: null,
    jvMembers: [],
    bidPrice: null,
    evaluatedPrice: null,
    reason: null,
  };
}

const AWARD: SimilarAward = {
  noticeId: 'OP00123',
  title: 'Supervision of the Amu-Bukhara canal works',
  countries: ['Uzbekistan'],
  category: 'consulting',
  subcategory: 'engineering',
  projectId: null,
  projectName: null,
  sourceUrl: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00123',
  awardDate: '2025-04-01',
  contractPrice: { amount: 1_250_000, currency: 'USD' },
  contractDuration: null,
  bidders: {
    awarded: [bidder('Hydro Consult LLC', 'hydro-consult-llc')],
    evaluated: [bidder('Aqua Engineering')],
    rejected: [bidder('Canal Works JV')],
  },
  matchScore: 0.82,
  matchPassage: 'Construction supervision of irrigation canal rehabilitation.',
  matchCitation: {
    kind: 'text',
    chunkId: '99999999-9999-4999-8999-999999999999',
    documentId: null,
    start: 120,
    end: 180,
  },
};

function renderRow(award: SimilarAward) {
  const opened = vi.fn<(passage: DockedCitation) => void>();
  renderWithIntl(
    <ul>
      <SimilarAwardRow award={award} onOpenPassage={opened} />
    </ul>,
  );
  return opened;
}

describe('SimilarAwardRow', () => {
  it('leads with the winner and lists who else bid, with their role', () => {
    renderRow(AWARD);
    expect(screen.getByRole('link', { name: 'Hydro Consult LLC' }).getAttribute('href')).toBe(
      '/companies/hydro-consult-llc',
    );
    const others = screen.getByText(/Also in the running/u).parentElement;
    expect(others?.textContent).toContain('Aqua Engineering (evaluated)');
    expect(others?.textContent).toContain('Canal Works JV (rejected)');
  });

  it('opens the matched sentence as a citation and links the award upstream', () => {
    const opened = renderRow(AWARD);
    fireEvent.click(screen.getByRole('button', { name: /irrigation canal rehabilitation/u }));
    expect(opened).toHaveBeenCalledWith(
      expect.objectContaining({ sourceType: 'award', noticeId: 'OP00123' }),
    );
    const upstream = screen.getByRole('link', { name: /Award notice at the bank/u });
    expect(upstream.getAttribute('href')).toBe(AWARD.sourceUrl);
  });

  it('offers no upstream link for a notice entered by hand without a published page', () => {
    renderRow({ ...AWARD, sourceUrl: null });
    expect(screen.queryByRole('link', { name: /Award notice at the bank/u })).toBeNull();
  });

  it('shows a sentence it cannot locate as a plain quote', () => {
    renderRow({ ...AWARD, matchCitation: null });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText(AWARD.matchPassage).closest('blockquote')).not.toBeNull();
  });
});
