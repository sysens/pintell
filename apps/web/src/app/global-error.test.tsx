import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import GlobalError from './global-error';

const { pathname } = vi.hoisted(() => ({ pathname: { current: '/' } }));

vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));
vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));
vi.mock('./fonts', () => ({ fontVariables: 'font-test' }));
vi.mock('./globals.css', () => ({}));

function renderDocument(path: string) {
  pathname.current = path;
  const failure = Object.assign(new Error('layout failed'), { digest: 'd-42' });
  return render(<GlobalError error={failure} retry={vi.fn()} />, { container: document });
}

describe('global error page', () => {
  it('speaks the language of the address', async () => {
    renderDocument('/ru/tenders/WB.map.1/road');
    expect(await screen.findByText('Не удалось загрузить страницу')).toBeDefined();
    expect(document.documentElement.lang).toBe('ru');
    expect(screen.getByText('Код: d-42')).toBeDefined();
  });

  it('falls back to Uzbek when the address names no language', async () => {
    renderDocument('/unknown.path');
    expect(await screen.findByRole('button', { name: 'Qayta urinish' })).toBeDefined();
    expect(document.documentElement.lang).toBe('uz');
  });
});
