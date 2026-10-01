import { getMessages } from '@pintell/i18n';
import { render, type RenderResult } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';

/** Renders with the English catalogue, as the app's providers would. */
export function renderWithIntl(ui: ReactElement): RenderResult {
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')} timeZone="UTC">
      {ui}
    </NextIntlClientProvider>,
  );
}
