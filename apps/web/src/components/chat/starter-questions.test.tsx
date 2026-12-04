import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { StarterQuestions } from './starter-questions';

describe('StarterQuestions', () => {
  it('offers questions about the archive and asks the one chosen', () => {
    const onAsk = vi.fn<(question: string) => void>();
    renderWithIntl(<StarterQuestions scoped={false} onAsk={onAsk} />);
    expect(screen.getByText('Try one of these questions')).toBeTruthy();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Which open tenders in Uzbekistan require ISO 9001 certification?',
      }),
    );
    expect(onAsk).toHaveBeenCalledWith(
      'Which open tenders in Uzbekistan require ISO 9001 certification?',
    );
  });

  it('asks about the tender itself when the thread is scoped to one', () => {
    const onAsk = vi.fn<(question: string) => void>();
    renderWithIntl(<StarterQuestions scoped onAsk={onAsk} />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Which documents must be submitted with the bid?' }),
    );
    expect(onAsk).toHaveBeenCalledWith('Which documents must be submitted with the bid?');
    const radar =
      'Which risk signals did the radar raise on this tender, and what are they based on?';
    fireEvent.click(screen.getByRole('button', { name: radar }));
    expect(onAsk).toHaveBeenLastCalledWith(radar);
  });
});
