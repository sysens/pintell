import type { Me, OrganizationStatus } from '@pintell/contracts';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { ReviewExit } from './review-exit';

const { setActive, signOut, getToken } = vi.hoisted(() => ({
  setActive: vi.fn<(params: { organization: string; redirectUrl: string }) => Promise<void>>(),
  signOut: vi.fn<(options: { redirectUrl: string }) => Promise<void>>(),
  getToken: vi.fn((options?: { organizationId?: string }) =>
    Promise.resolve(`token:${options?.organizationId ?? 'active'}`),
  ),
}));

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ getToken }),
  useClerk: () => ({ setActive, signOut }),
}));

const SIGN_IN = '/en/sign-in?review=pending';
const CONTINUE = '/en/access-check?redirect_url=%2Fen%2Fdashboard';

function me(organizationId: string, status: OrganizationStatus): Me {
  return {
    user: { id: 'user_1', email: 'a@example.com', fullName: 'A', imageUrl: null },
    organization: {
      id: organizationId,
      name: 'Build LLC',
      slug: null,
      status,
      plan: 'standard',
      role: 'member',
      kind: 'firm',
      createdAt: '2026-09-01T00:00:00Z',
    },
    quota: null,
    permissions: { consoleModules: [], isSuperAdmin: false },
  };
}

/** `GET /v1/me` answering for the organization the bearer token was minted for. */
function stubApi(statuses: Readonly<Record<string, OrganizationStatus>>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((_input: string, init?: RequestInit) => {
      const token = new Headers(init?.headers).get('authorization') ?? '';
      const organizationId = token.replace('Bearer token:', '');
      const status = statuses[organizationId] ?? 'pending';
      return Promise.resolve(Response.json(me(organizationId, status)));
    }),
  );
}

describe('ReviewExit (leaving an unconfirmed organization)', () => {
  beforeEach(() => {
    setActive.mockReset().mockResolvedValue(undefined);
    signOut.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('signs out at once when the user has no other organization', () => {
    renderWithIntl(<ReviewExit alternatives={[]} signInUrl={SIGN_IN} continueUrl={CONTINUE} />);
    expect(signOut).toHaveBeenCalledWith({ redirectUrl: SIGN_IN });
  });

  it('offers the confirmed company instead of signing out, and switches to it', async () => {
    stubApi({ org_company: 'confirmed' });
    renderWithIntl(
      <ReviewExit alternatives={['org_company']} signInUrl={SIGN_IN} continueUrl={CONTINUE} />,
    );
    expect(screen.getByRole('status').textContent).toBe('Checking your other accounts…');
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Build LLC' }));
    expect(getToken).toHaveBeenCalledWith({ organizationId: 'org_company' });
    expect(setActive).toHaveBeenCalledWith({ organization: 'org_company', redirectUrl: CONTINUE });
    expect(signOut).not.toHaveBeenCalled();
  });

  it('signs out when none of the other organizations is confirmed', async () => {
    stubApi({ org_other: 'rejected' });
    renderWithIntl(
      <ReviewExit alternatives={['org_other']} signInUrl={SIGN_IN} continueUrl={CONTINUE} />,
    );
    await waitFor(() => {
      expect(signOut).toHaveBeenCalledWith({ redirectUrl: SIGN_IN });
    });
    expect(setActive).not.toHaveBeenCalled();
  });

  it('says so when the switch fails and lets the user try again', async () => {
    stubApi({ org_company: 'confirmed' });
    setActive.mockRejectedValueOnce(new Error('network'));
    renderWithIntl(
      <ReviewExit alternatives={['org_company']} signInUrl={SIGN_IN} continueUrl={CONTINUE} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Build LLC' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'We could not switch to Build LLC. Try again.',
    );
    expect(screen.getByRole('button', { name: 'Continue with Build LLC' })).toHaveProperty(
      'disabled',
      false,
    );
  });
});
