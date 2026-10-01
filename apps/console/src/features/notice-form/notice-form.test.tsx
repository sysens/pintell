import { ApiRequestError } from '@pintell/api-client';
import type { ManualNoticeDuplicatesResponse } from '@pintell/contracts';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { NoticeFormApi } from './api-context';
import { NoticeCreateFlow } from './notice-flows';
import {
  consoleNoticeFixture,
  fakeNoticeFormApi,
  renderWithNoticeApi,
  savedNoticeFixture,
} from './testing';
import { duplicateParams } from './use-duplicate-check';

type Notices = NoticeFormApi['notices'];

/** Radix measures the sector checkboxes with ResizeObserver, which jsdom does not implement. */
class NoResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', NoResizeObserver);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const TITLE = 'Road rehabilitation in Fergana';
const existing = consoleNoticeFixture({ id: 'OP00459233', source: 'worldbank', title: TITLE });

function renderCreate(notices: Partial<Notices>) {
  const onSaved = vi.fn();
  const api = fakeNoticeFormApi({ notices });
  renderWithNoticeApi(<NoticeCreateFlow onSaved={onSaved} onLeave={vi.fn()} />, api);
  return { onSaved, api };
}

/**
 * A field by its label (a required one ends in `*`). Label queries rather than role
 * queries: computing accessible names over the whole form is slow in jsdom.
 */
const field = (label: string) => screen.getAllByLabelText(new RegExp(String.raw`^${label}\*?$`))[0];

function type(label: string, value: string) {
  fireEvent.change(field(label) ?? document.body, { target: { value } });
}

const answer = (response: ManualNoticeDuplicatesResponse) =>
  vi.fn<Notices['duplicates']>(() => Promise.resolve(response));

const saveButton = () => screen.getByText('Add tender', { selector: 'button' });

// The whole form (eleven sections) re-renders on every keystroke; jsdom is slow at that.
const SLOW = { timeout: 5_000 };

describe('NoticeForm', { timeout: 30_000 }, () => {
  it('requires a title and a country and saves nothing without them', async () => {
    const create = vi.fn<Notices['create']>();
    renderCreate({ create });

    fireEvent.click(saveButton());

    expect(await screen.findAllByText('This field is required.', undefined, SLOW)).toHaveLength(2);
    expect(
      screen.getByText('Some fields need attention. Fix the highlighted fields and save again.'),
    ).toBeTruthy();
    expect(field('Title')?.getAttribute('aria-invalid')).toBe('true');
    expect(create).not.toHaveBeenCalled();
  });

  it('creates the notice with the typed values and opens it', async () => {
    const saved = savedNoticeFixture(consoleNoticeFixture({ id: 'MAN-NEW1' }));
    const create = vi.fn<Notices['create']>(() => Promise.resolve(saved));
    const duplicates = answer({ candidateId: null, matches: [] });
    const { onSaved } = renderCreate({ create, duplicates });

    type('Title', `  ${TITLE} `);
    type('Country', 'Uzbekistan');
    type('Further countries', 'Kazakhstan\nKyrgyz Republic');
    type('Amount', '2 400 000');
    type('Currency', 'usd');
    expect(await screen.findByText('No duplicate found.', undefined, SLOW)).toBeTruthy();
    expect(duplicates.mock.lastCall?.[0]).toEqual({ q: TITLE, source: 'other' });

    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith(saved.notice);
    }, SLOW);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      title: TITLE,
      country: 'Uzbekistan',
      countries: ['Kazakhstan', 'Kyrgyz Republic'],
      source: 'other',
      funderName: null,
      estimatedValue: 2_400_000,
      currency: 'USD',
      category: 'unknown',
      opportunity: null,
      documentLinks: [],
    });
  });

  it('blocks saving when a notice already holds the id this one would take', async () => {
    const create = vi.fn<Notices['create']>();
    const duplicates = answer({
      candidateId: 'OP00459233',
      matches: [{ notice: existing, matchedOn: ['id', 'title'] }],
    });
    renderCreate({ create, duplicates });

    type('Title', TITLE);
    type('Country', 'Uzbekistan');

    expect(
      await screen.findByText('This tender is already in Pintell', undefined, SLOW),
    ).toBeTruthy();
    expect(screen.getByText('Matched on id and title')).toBeTruthy();
    // The match names the holder; the line under it names the id this tender would take.
    expect(screen.getAllByText('OP00459233')).toHaveLength(2);
    expect(screen.getByText(/Will be saved as/)).toBeTruthy();
    const open = screen.getByText(/^Open/, { selector: 'a' });
    expect(open.getAttribute('href')).toBe('/notices/OP00459233');
    expect(open.getAttribute('target')).toBe('_blank');
    expect(saveButton().hasAttribute('disabled')).toBe(true);
    expect(
      screen.getByText('Saving is blocked: a notice already holds this tender’s id.'),
    ).toBeTruthy();

    fireEvent.click(saveButton());
    expect(create).not.toHaveBeenCalled();
  });

  it('only warns about a similar title, and still saves', async () => {
    const saved = savedNoticeFixture(consoleNoticeFixture({ id: 'MAN-NEW2' }));
    const create = vi.fn<Notices['create']>(() => Promise.resolve(saved));
    const duplicates = answer({
      candidateId: null,
      matches: [{ notice: existing, matchedOn: ['title'] }],
    });
    const { onSaved } = renderCreate({ create, duplicates });

    type('Title', TITLE);
    type('Country', 'Uzbekistan');

    expect(
      await screen.findByText('A similar tender is already in Pintell', undefined, SLOW),
    ).toBeTruthy();
    expect(saveButton().hasAttribute('disabled')).toBe(false);

    fireEvent.click(saveButton());
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    }, SLOW);
  });

  it('explains a refusal for a taken id', async () => {
    const create = vi.fn<Notices['create']>(() =>
      Promise.reject(
        new ApiRequestError({
          code: 'duplicate_notice',
          status: 409,
          message: 'Notice OP00459233 already exists.',
          fields: [{ path: 'bankNoticeNumber', code: 'duplicate' }],
        }),
      ),
    );
    renderCreate({ create, duplicates: answer({ candidateId: null, matches: [] }) });

    type('Title', TITLE);
    type('Country', 'Uzbekistan');
    await screen.findByText('No duplicate found.', undefined, SLOW);
    fireEvent.click(saveButton());

    expect(
      await screen.findByText(
        'The tender was not saved. A notice already holds the id this tender would take.',
        undefined,
        SLOW,
      ),
    ).toBeTruthy();
  });
});

describe('duplicateParams', () => {
  it('asks about a long enough title and a number the chosen bank could have issued', () => {
    expect(duplicateParams('Road', 'other', '', null)).toBeNull();
    expect(duplicateParams(TITLE, 'other', '459233', 'MAN-1')).toEqual({
      q: TITLE,
      source: 'other',
      excludeId: 'MAN-1',
    });
    expect(duplicateParams('', 'worldbank', ' OP00459233 ', null)).toEqual({
      source: 'worldbank',
      number: 'OP00459233',
    });
    expect(duplicateParams('', 'adb', 'CSRN twelve', null)).toBeNull();
  });
});
