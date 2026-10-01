import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { safeHref } from './html-to-react.js';
import { SafeHtml } from './safe-html.js';

function renderHtml(html: string): HTMLElement {
  const { container } = render(<SafeHtml html={html} />);
  const root = container.querySelector('[data-slot="safe-html"]');
  if (!(root instanceof HTMLElement)) {
    throw new Error('SafeHtml did not render its container');
  }
  return root;
}

describe('SafeHtml', () => {
  it('drops script, style and iframe elements together with their content', () => {
    const root = renderHtml(
      '<p>Visible</p><script>window.pwned = true</script><style>p{}</style><iframe src="https://evil.test"></iframe>',
    );
    expect(root.innerHTML).toBe('<p>Visible</p>');
  });

  it('strips on* handlers, styles and every other attribute', () => {
    const root = renderHtml(
      '<p onclick="steal()" style="color:red" class="x" id="y">Text <b onmouseover="x()">bold</b></p>',
    );
    expect(root.innerHTML).toBe('<p>Text <b>bold</b></p>');
  });

  it('turns javascript: links, including disguised ones, into plain text', () => {
    const root = renderHtml(
      '<a href="javascript:alert(1)">one</a><a href="java\tscript:alert(2)">two</a><a href=" JAVASCRIPT:alert(3)">three</a><a href="data:text/html,x">four</a>',
    );
    expect(root.querySelector('a')).toBeNull();
    expect(root.textContent).toBe('onetwothreefour');
  });

  it('keeps safe links and forces a new tab with a safe rel', () => {
    const root = renderHtml(
      '<p><a href="https://example.org/notice" target="_self">Notice</a> <a href="mailto:pm@example.org">Mail</a></p>',
    );
    const links = root.querySelectorAll('a');
    expect(links).toHaveLength(2);
    expect(links[0]?.getAttribute('href')).toBe('https://example.org/notice');
    expect(links[0]?.getAttribute('target')).toBe('_blank');
    expect(links[0]?.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    expect(links[1]?.getAttribute('href')).toBe('mailto:pm@example.org');
  });

  it('keeps the allow-listed structure: headings, lists, tables, breaks', () => {
    const root = renderHtml(
      '<h2>Scope</h2><ul><li>One</li><li><em>Two</em></li></ul><table><tr><th>Lot</th></tr><tr><td>1</td></tr></table><p>a<br>b</p><hr>',
    );
    expect(root.innerHTML).toBe(
      '<h2>Scope</h2><ul><li>One</li><li><em>Two</em></li></ul><table><tbody><tr><th>Lot</th></tr><tr><td>1</td></tr></tbody></table><p>a<br>b</p><hr>',
    );
  });

  it('unwraps unknown elements but keeps their text', () => {
    const root = renderHtml('<font color="red">Deadline</font><img src="x" onerror="x()">');
    expect(root.innerHTML).toBe('<span>Deadline</span>');
  });

  it('drops whitespace between table rows', () => {
    const root = renderHtml('<table>\n  <tr>\n    <td>A</td>\n  </tr>\n</table>');
    expect(root.innerHTML).toBe('<table><tbody><tr><td>A</td></tr></tbody></table>');
  });

  it('renders the empty slot for blank html', () => {
    render(<SafeHtml html="   " empty={<p>No text</p>} />);
    expect(screen.getByText('No text')).toBeTruthy();
  });
});

describe('safeHref', () => {
  it('resolves relative links against the base and rejects other schemes', () => {
    expect(safeHref('/tenders/1', 'https://pintell.test')).toBe('https://pintell.test/tenders/1');
    expect(safeHref('vbscript:msgbox(1)', 'https://pintell.test')).toBeUndefined();
    expect(safeHref('http://[::1', 'https://pintell.test')).toBeUndefined();
    expect(safeHref(null, 'https://pintell.test')).toBeUndefined();
  });
});
