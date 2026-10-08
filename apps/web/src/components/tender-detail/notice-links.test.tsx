import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { NoticeLinks, PortalHint } from './notice-links';

const TITLE = 'Rural Development Capacity Support';
const LIST = 'https://www.adb.org/projects/tenders?searchstax%5Bquery%5D=60044-001';
const SOURCE = 'https://www.adb.org/projects/60044-001/main';
const NAME = '[Development of Economic Corridor Nodes Program] Industrial Development Expert';

const portal = (changes: { deepLink?: boolean; reference?: string | null } = {}) => ({
  kind: 'portal' as const,
  url: LIST,
  deepLink: changes.deepLink ?? false,
  reference: changes.reference === undefined ? NAME : changes.reference,
});

describe('NoticeLinks', () => {
  it("joins the bank's list and the source page in one group, each in a new tab", () => {
    renderWithIntl(<NoticeLinks channel={portal()} sourceUrl={SOURCE} host="adb.org" />);
    const group = screen.getByRole('group', { name: /The bank’s own pages for this tender/ });
    const [list, source] = within(group).getAllByRole('link');
    expect(list?.textContent).toContain('Bank notices');
    expect(list?.getAttribute('href')).toBe(LIST);
    expect(source?.textContent).toContain('adb.org');
    expect(source?.getAttribute('href')).toBe(SOURCE);
    for (const link of [list, source]) {
      expect(link?.getAttribute('target')).toBe('_blank');
      expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('says "create proposal" when the link opens the notice itself', () => {
    renderWithIntl(
      <NoticeLinks channel={portal({ deepLink: true })} sourceUrl={SOURCE} host="adb.org" />,
    );
    expect(screen.getByRole('link', { name: /Create proposal/ })).toBeTruthy();
    expect(screen.queryByText('Bank notices')).toBeNull();
  });

  it('is a single button when the bank has no source page', () => {
    renderWithIntl(<NoticeLinks channel={portal()} sourceUrl={null} host={null} />);
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('shows only the source link, on its own, without a portal channel', () => {
    renderWithIntl(<NoticeLinks channel={null} sourceUrl={SOURCE} host="adb.org" />);
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.getByRole('link', { name: /Open on adb.org/ }).getAttribute('href')).toBe(SOURCE);
  });

  it('renders nothing without a channel or a source page', () => {
    const { container } = renderWithIntl(
      <NoticeLinks channel={null} sourceUrl={null} host={null} />,
    );
    expect(container.textContent).toBe('');
  });
});

describe('PortalHint', () => {
  it('names the tender the way the bank lists it, selectable', () => {
    renderWithIntl(<PortalHint channel={portal()} title={TITLE} />);
    expect(screen.getByText(/not this notice itself/)).toBeTruthy();
    expect(screen.getByText(NAME).className).toContain('select-all');
  });

  it('falls back to the title when the bank gives nothing else to look for', () => {
    renderWithIntl(<PortalHint channel={portal({ reference: null })} title={TITLE} />);
    expect(screen.getByText(/by its title/)).toBeTruthy();
    expect(screen.getByText(TITLE).className).toContain('select-all');
  });

  it('adds nothing when the link opens the notice itself', () => {
    const { container } = renderWithIntl(
      <PortalHint channel={portal({ deepLink: true })} title={TITLE} />,
    );
    expect(container.textContent).toBe('');
  });
});
