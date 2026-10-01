import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CountdownBadge } from './countdown-badge.js';
import { formatTimeLeft, timeLeft, type CountdownUnits } from './time-left.js';

const units: CountdownUnits = { day: 'd', hour: 'h', minute: 'm', second: 's' };
const NOW = Date.parse('2026-09-24T09:00:00Z');
const fixedNow = () => NOW;

function offset(days: number, hours: number, minutes: number, seconds: number): string {
  const ms = (((days * 24 + hours) * 60 + minutes) * 60 + seconds) * 1000;
  return new Date(NOW + ms).toISOString();
}

function badge(): HTMLElement {
  return screen.getByRole('timer');
}

describe('formatTimeLeft', () => {
  it('shows days, hours and minutes above a day', () => {
    expect(formatTimeLeft(timeLeft(Date.parse(offset(3, 4, 12, 9)), NOW), units)).toBe(
      '3d 04h 12m',
    );
  });

  it('shows hours, minutes and seconds within the last day', () => {
    expect(formatTimeLeft(timeLeft(Date.parse(offset(0, 4, 12, 9)), NOW), units)).toBe(
      '04h 12m 09s',
    );
  });

  it('floors at zero once the deadline has passed', () => {
    expect(timeLeft(NOW - 5000, NOW)).toEqual({
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
  });
});

describe('CountdownBadge', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders an open countdown with a fixed clock', () => {
    render(
      <CountdownBadge
        deadline={offset(12, 3, 5, 0)}
        units={units}
        closedLabel="Closed"
        srLabel="Time left"
        now={fixedNow}
      />,
    );
    expect(badge().textContent).toBe('Time left 12d 03h 05m');
    expect(badge().getAttribute('data-tone')).toBe('open');
    expect(badge().querySelector('time')?.getAttribute('dateTime')).toBe(offset(12, 3, 5, 0));
  });

  it('turns amber within the closing-soon window', () => {
    render(
      <CountdownBadge
        deadline={offset(0, 2, 0, 30)}
        units={units}
        closedLabel="Closed"
        now={fixedNow}
      />,
    );
    expect(badge().textContent).toBe('02h 00m 30s');
    expect(badge().getAttribute('data-tone')).toBe('closing-soon');
  });

  it('shows the closed label after the deadline', () => {
    render(
      <CountdownBadge
        deadline={offset(0, -1, 0, 0)}
        units={units}
        closedLabel="Closed"
        now={fixedNow}
      />,
    );
    expect(badge().textContent).toBe('Closed');
    expect(badge().getAttribute('data-tone')).toBe('closed');
  });

  it('ticks every second in the last day and closes at the deadline', () => {
    vi.useFakeTimers();
    let current = NOW;
    render(
      <CountdownBadge
        deadline={offset(0, 0, 0, 2)}
        units={units}
        closedLabel="Closed"
        now={() => current}
      />,
    );
    expect(badge().textContent).toBe('00h 00m 02s');

    act(() => {
      current += 1000;
      vi.advanceTimersByTime(1000);
    });
    expect(badge().textContent).toBe('00h 00m 01s');

    act(() => {
      current += 1000;
      vi.advanceTimersByTime(1000);
    });
    expect(badge().textContent).toBe('Closed');
  });

  it('renders nothing for an unparseable deadline', () => {
    const { container } = render(
      <CountdownBadge deadline="not a date" units={units} closedLabel="Closed" now={fixedNow} />,
    );
    expect(container.innerHTML).toBe('');
  });
});
