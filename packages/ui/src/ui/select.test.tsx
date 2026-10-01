import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select.js';

function languageSelect(props: { value?: string; defaultValue?: string }) {
  return (
    <Select {...props}>
      <SelectTrigger aria-label="Language">
        <SelectValue placeholder="Choose a language" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="uz">Oʻzbekcha</SelectItem>
        <SelectItem value="en">English</SelectItem>
      </SelectContent>
    </Select>
  );
}

describe('Select in server HTML', () => {
  it('shows the controlled value’s label before hydration', () => {
    const html = renderToString(languageSelect({ value: 'en' }));
    expect(html).toContain('English');
    expect(html).not.toContain('Oʻzbekcha');
  });

  it('shows the default value’s label when uncontrolled', () => {
    expect(renderToString(languageSelect({ defaultValue: 'uz' }))).toContain('Oʻzbekcha');
  });

  it('shows the placeholder when nothing is selected', () => {
    const html = renderToString(languageSelect({}));
    expect(html).toContain('Choose a language');
    expect(html).not.toContain('English');
  });

  it('keeps explicit value content over the item label', () => {
    const html = renderToString(
      <Select value="en">
        <SelectTrigger aria-label="Language">
          <SelectValue>EN</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="en">English</SelectItem>
        </SelectContent>
      </Select>,
    );
    expect(html).toContain('EN');
    expect(html).not.toContain('English');
  });
});
