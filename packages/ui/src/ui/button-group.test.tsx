import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from './button.js';
import { ButtonGroup } from './button-group.js';

describe('ButtonGroup', () => {
  it('holds its buttons in one named group, joined side by side', () => {
    render(
      <ButtonGroup aria-label="Open the notice">
        <Button variant="outline">First</Button>
        <Button variant="outline">Second</Button>
      </ButtonGroup>,
    );
    const group = screen.getByRole('group', { name: 'Open the notice' });
    expect(group.getAttribute('data-orientation')).toBe('horizontal');
    expect(group.className).toContain('[&>*:not(:first-child)]:border-l-0');
    expect(group.querySelectorAll('button')).toHaveLength(2);
  });

  it('stacks the buttons when vertical', () => {
    render(
      <ButtonGroup orientation="vertical" aria-label="Stack">
        <Button>One</Button>
        <Button>Two</Button>
      </ButtonGroup>,
    );
    const group = screen.getByRole('group', { name: 'Stack' });
    expect(group.getAttribute('data-orientation')).toBe('vertical');
    expect(group.className).toContain('flex-col');
  });

  it('spaces nested groups apart', () => {
    render(
      <ButtonGroup aria-label="Outer">
        <ButtonGroup aria-label="Left">
          <Button>A</Button>
          <Button>B</Button>
        </ButtonGroup>
        <ButtonGroup aria-label="Right">
          <Button>C</Button>
        </ButtonGroup>
      </ButtonGroup>,
    );
    expect(screen.getByRole('group', { name: 'Outer' }).className).toContain(
      'has-[>[data-slot=button-group]]:gap-2',
    );
  });
});
