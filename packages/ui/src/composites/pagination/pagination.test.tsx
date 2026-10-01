import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Pagination, type PaginationLabels, type PaginationLinkProps } from './pagination.js';

const labels: PaginationLabels = {
  navigation: 'Pages',
  previous: 'Previous',
  next: 'Next',
  page: (page) => `Page ${String(page)}`,
};

function hrefFor(page: number): string {
  return `/tenders?page=${String(page)}`;
}

describe('Pagination', () => {
  it('renders nothing for a single page', () => {
    const { container } = render(
      <Pagination page={1} totalPages={1} labels={labels} getHref={hrefFor} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('renders page links, marks the current page and disables previous on page one', () => {
    render(<Pagination page={1} totalPages={42} labels={labels} getHref={hrefFor} />);

    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeTruthy();
    const current = screen.getByText('Page 1').parentElement;
    expect(current?.getAttribute('aria-current')).toBe('page');
    expect(current?.tagName).toBe('SPAN');

    expect(screen.getByRole('link', { name: 'Page 3' }).getAttribute('href')).toBe(
      '/tenders?page=3',
    );
    expect(screen.getByRole('link', { name: 'Page 42' }).getAttribute('href')).toBe(
      '/tenders?page=42',
    );
    expect(screen.queryByRole('link', { name: 'Page 4' })).toBeNull();

    expect(screen.queryByRole('link', { name: 'Previous' })).toBeNull();
    const next = screen.getByRole('link', { name: 'Next' });
    expect(next.getAttribute('href')).toBe('/tenders?page=2');
    expect(next.getAttribute('rel')).toBe('next');
  });

  it('disables next on the last page', () => {
    render(<Pagination page={42} totalPages={42} labels={labels} getHref={hrefFor} />);
    expect(screen.queryByRole('link', { name: 'Next' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Previous' }).getAttribute('href')).toBe(
      '/tenders?page=41',
    );
  });

  it('delegates link rendering to renderLink', () => {
    const renderLink = vi.fn((props: PaginationLinkProps) => (
      <a href={props.href} className={props.className} aria-label={props['aria-label']} data-router>
        {props.children}
      </a>
    ));
    render(
      <Pagination
        page={2}
        totalPages={3}
        labels={labels}
        getHref={hrefFor}
        renderLink={renderLink}
      />,
    );
    expect(renderLink).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/tenders?page=3', page: 3, 'aria-label': 'Page 3' }),
    );
    expect(screen.getByRole('link', { name: 'Page 1' }).hasAttribute('data-router')).toBe(true);
  });

  it('calls onPageChange in button mode', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={5} totalPages={10} labels={labels} onPageChange={onPageChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Page 7' }));
    expect(onPageChange).toHaveBeenCalledWith(7);

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPageChange).toHaveBeenLastCalledWith(4);
  });

  it('formats numbers with the supplied formatter', () => {
    render(
      <Pagination
        page={1}
        totalPages={3}
        labels={labels}
        getHref={hrefFor}
        formatNumber={(value) => `#${String(value)}`}
      />,
    );
    expect(screen.getByRole('link', { name: 'Page 2' }).textContent).toBe('#2');
  });

  it('shows the record range beside the pages', () => {
    render(
      <Pagination page={2} totalPages={5} labels={labels} getHref={hrefFor} info="21–40 of 96" />,
    );
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(nav.textContent).toContain('21–40 of 96');
  });

  it('offers a compact position for small screens when one is given', () => {
    render(
      <Pagination
        page={3}
        totalPages={42}
        labels={{ ...labels, position: (page, total) => `Page ${page} of ${total}` }}
        getHref={hrefFor}
      />,
    );
    expect(screen.getByText('Page 3 of 42')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Page 4' })).toBeTruthy();
  });
});
