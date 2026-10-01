import { getMessages } from '@pintell/i18n';
import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { NoticeBody, type BodyView } from './notice-body';

const RAW = '<p>Scope</p><script>window.pwned = true</script><img src="x" onerror="alert(1)">';
const SANITIZED = '<p>Scope of <strong>works</strong></p>';

function renderBody(
  view: BodyView,
  bodySanitized = SANITIZED,
  onViewChange: (view: BodyView) => void = vi.fn(),
) {
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <NoticeBody
        notice={{
          bodyRaw: RAW,
          bodySanitized,
          rawChars: RAW.length,
          sanitizedChars: bodySanitized.length,
        }}
        view={view}
        onViewChange={onViewChange}
      />
    </NextIntlClientProvider>,
  );
}

describe('NoticeBody', () => {
  it('shows the raw body as escaped text: the markup is visible and no element is created', () => {
    const { container } = renderBody('raw');

    expect(screen.getByText(RAW).tagName.toLowerCase()).toBe('pre');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
    expect(container.querySelector('[data-slot="safe-html"]')).toBeNull();
    expect('pwned' in window).toBe(false);
  });

  it('shows the sanitised body as source text, not as markup', () => {
    const { container } = renderBody('sanitized');

    expect(screen.getByText(SANITIZED).tagName.toLowerCase()).toBe('pre');
    expect(container.querySelector('strong')).toBeNull();
  });

  it('renders the sanitised body through SafeHtml', () => {
    const { container } = renderBody('rendered');

    const rendered = container.querySelector('[data-slot="safe-html"]');
    expect(rendered).not.toBeNull();
    expect(rendered?.querySelector('strong')?.textContent).toBe('works');
    expect(container.querySelector('pre')).toBeNull();
  });

  it('drops markup the allow-list refuses, even in the rendered view', () => {
    const { container } = renderBody('rendered', `<p>Scope</p>${RAW}`);

    expect(container.querySelector('[data-slot="safe-html"]')?.textContent).toContain('Scope');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
  });

  it('states the size of the body each view shows', () => {
    renderBody('raw');
    expect(screen.getByText(new RegExp(`${String(RAW.length)} characters`))).toBeTruthy();
  });

  it('reports the chosen view so the page can keep it in the URL', () => {
    const onViewChange = vi.fn<(view: BodyView) => void>();
    renderBody('sanitized', SANITIZED, onViewChange);

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Raw' }));

    expect(onViewChange).toHaveBeenCalledWith('raw');
  });
});
