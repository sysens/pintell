import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Button, type ButtonVariant } from './button.js';

const VARIANT_CASES: [ButtonVariant, string][] = [
  ['default', 'bg-primary'],
  ['secondary', 'bg-secondary'],
  ['success', 'bg-success-foreground'],
  ['outline', 'border-border-strong'],
  ['ghost', 'hover:bg-accent'],
  ['link', 'underline-offset-4'],
  ['destructive', 'bg-destructive'],
];

describe('Button', () => {
  it('renders a non-submitting primary button by default', () => {
    render(<Button>Register</Button>);
    const button = screen.getByRole('button', { name: 'Register' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.className).toContain('bg-primary');
    expect(button.className).toContain('h-9');
  });

  it.each(VARIANT_CASES)('renders the %s variant', (variant, expected) => {
    render(<Button variant={variant}>Action</Button>);
    expect(screen.getByRole('button', { name: 'Action' }).className).toContain(expected);
  });

  it('applies sizes', () => {
    render(
      <>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button size="icon" aria-label="Search" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Small' }).className).toContain('h-8');
    expect(screen.getByRole('button', { name: 'Large' }).className).toContain('h-11');
    expect(screen.getByRole('button', { name: 'Search' }).className).toContain('size-9');
  });

  it('keeps an explicit submit type and forwards events', () => {
    const onClick = vi.fn();
    render(
      <Button type="submit" onClick={onClick}>
        Search
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Search' });
    expect(button.getAttribute('type')).toBe('submit');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders its child with button styling when asChild is set', () => {
    render(
      <Button asChild variant="success">
        <a href="/register">Register</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Register' });
    expect(link.getAttribute('href')).toBe('/register');
    expect(link.hasAttribute('type')).toBe(false);
    expect(link.className).toContain('bg-success-foreground');
  });

  it('lets a caller class override a variant class', () => {
    render(<Button className="h-12">Tall</Button>);
    const className = screen.getByRole('button', { name: 'Tall' }).className;
    expect(className).toContain('h-12');
    expect(className).not.toContain('h-9');
  });
});
