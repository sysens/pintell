import type { ChatSource } from '@pintell/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { ChatAnswerView } from './chat-answer-view';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const SOURCE: ChatSource = {
  index: 0,
  type: 'notice',
  noticeId: 'OP00459233',
  documentId: null,
  chunkId: 'chunk_1',
  title: 'Rural roads',
  page: null,
  snippet: 'Bidders shall have completed two contracts…',
  citation: { kind: 'text', chunkId: 'chunk_1', documentId: null, start: 0, end: 40 },
};

describe('ChatAnswerView', () => {
  it('says plainly that passages were found but no answer was written', () => {
    renderWithIntl(
      <ChatAnswerView
        claims={[]}
        sources={[SOURCE]}
        draft={null}
        streaming={false}
        unsupportedClaims={0}
        retrieval="lexical"
        degradedReason={null}
        unanswered="model_unavailable"
      />,
    );
    expect(
      screen.getByText('No answering model is configured, so only the passages found are shown.'),
    ).toBeTruthy();
    expect(screen.queryByText(/No answer could be written/)).toBeNull();
    expect(screen.getByText('Rural roads')).toBeTruthy();
  });

  it('keeps the plain "nothing written" line for a written answer that lost every claim', () => {
    renderWithIntl(
      <ChatAnswerView
        claims={[]}
        sources={[SOURCE]}
        draft={null}
        streaming={false}
        unsupportedClaims={2}
        retrieval="hybrid"
        degradedReason={null}
        unanswered={null}
      />,
    );
    expect(screen.getByText(/No answer could be written/)).toBeTruthy();
    expect(screen.queryByText(/No answering model/)).toBeNull();
  });
});
