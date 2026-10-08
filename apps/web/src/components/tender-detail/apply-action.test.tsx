import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { ApplyAction } from './apply-action';

const TITLE = 'Rural Development Capacity Support';
const PORTAL = 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE';

describe('ApplyAction', () => {
  it('opens the bank portal in a new tab and says what to type into its search box', () => {
    renderWithIntl(
      <ApplyAction
        channel={{
          kind: 'portal',
          url: PORTAL,
          deepLink: false,
          reference: 'economics, industrial development, planning',
        }}
        title={TITLE}
      />,
    );
    const link = screen.getByRole('link', { name: /Open the bank portal/ });
    expect(link.getAttribute('href')).toBe(PORTAL);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText(/type this into its search box/)).toBeTruthy();
    expect(screen.getByText('economics, industrial development, planning').className).toContain(
      'select-all',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('falls back to the title when the portal gives nothing to search by', () => {
    renderWithIntl(
      <ApplyAction
        channel={{ kind: 'portal', url: PORTAL, deepLink: false, reference: null }}
        title={TITLE}
      />,
    );
    expect(screen.getByText(/in the list by its title/)).toBeTruthy();
    expect(screen.getByText(TITLE).className).toContain('select-all');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('adds no hint when the link opens the tender itself', () => {
    renderWithIntl(
      <ApplyAction
        channel={{ kind: 'portal', url: PORTAL, deepLink: true, reference: 'TA-10458 BAN' }}
        title={TITLE}
      />,
    );
    expect(screen.getByRole('link', { name: /Create proposal/ })).toBeTruthy();
    expect(screen.queryByText(/search box/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers submission by e-mail with the address selectable and copyable', () => {
    renderWithIntl(
      <ApplyAction channel={{ kind: 'email', email: 'piu@mded.gov.md' }} title={TITLE} />,
    );
    const link = screen.getByRole('link', { name: /Submit by e-mail/ });
    expect(link.getAttribute('href')).toBe(
      `mailto:piu@mded.gov.md?subject=${encodeURIComponent(`Proposal: ${TITLE}`)}`,
    );
    expect(screen.getByText('piu@mded.gov.md').className).toContain('select-all');
    expect(screen.getByRole('button', { name: 'Copy the address' })).toBeTruthy();
  });

  it('renders nothing when the bank names no channel', () => {
    const { container } = renderWithIntl(<ApplyAction channel={{ kind: 'none' }} title={TITLE} />);
    expect(container.textContent).toBe('');
  });
});
