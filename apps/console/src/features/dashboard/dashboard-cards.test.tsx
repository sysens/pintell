import { getMessages } from '@pintell/i18n';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useFormat } from '@/lib/format/use-format';

import { OrganizationsCard } from './organizations-card';
import { PendingReviewCallout } from './pending-review-callout';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

function renderWithIntl(node: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

function Organizations() {
  return (
    <OrganizationsCard
      organizations={{ total: 40, pending: 4, confirmed: 30, rejected: 6 }}
      format={useFormat()}
    />
  );
}

describe('PendingReviewCallout', () => {
  it('asks a reviewer to decide on the waiting organizations', () => {
    renderWithIntl(<PendingReviewCallout pending={3} canReview />);
    expect(screen.getByText('3 organizations are waiting for your decision')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Review pending organizations' }).getAttribute('href'),
    ).toBe('/organizations?status=pending');
  });

  it('stays out of the way when nothing waits or the operator cannot review', () => {
    const { rerender } = renderWithIntl(<PendingReviewCallout pending={0} canReview />);
    expect(screen.queryByRole('link')).toBeNull();
    rerender(
      <NextIntlClientProvider locale="en" messages={getMessages('en')} timeZone="UTC">
        <PendingReviewCallout pending={5} canReview={false} />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('OrganizationsCard', () => {
  it('writes out every status count with its share, not only the coloured meter', () => {
    renderWithIntl(<Organizations />);
    const list = screen.getByRole('list', { name: 'Organizations by review status' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Confirmed75%30',
      'Awaiting review10%4',
      'Not approved15%6',
    ]);
  });
});
