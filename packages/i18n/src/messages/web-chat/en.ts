/** The chat of apps/web: threads, streamed answers, citations, the dock and the tender launcher. */
export const webChatEn = {
  meta: {
    title: 'Ask the archive',
    description: 'Questions about tenders and awards, answered with the passages they come from.',
  },
  rail: {
    title: 'Conversations',
    description: 'Your saved conversations, most recent first.',
    new: 'New conversation',
    empty: 'No conversations yet. Ask a question to start one.',
    more: 'Show older conversations',
    show: 'Show conversations',
    hide: 'Hide conversations',
    untitled: 'Untitled conversation',
    scoped: 'one tender',
    rename: 'Rename “{title}”',
    renameLabel: 'Conversation name',
    delete: 'Delete “{title}”',
    deleteTitle: 'Delete this conversation?',
    deleteBody: '“{title}” and its answers will be deleted for good.',
  },
  thread: {
    you: 'You',
    answer: 'Answer',
    sending: 'Sending the question…',
    reading: '{count, plural, one {Reading # source…} other {Reading # sources…}}',
    ready: 'Answer ready.',
    retry: 'Ask again',
    older: 'Load earlier messages',
    emptyTitle: 'Ask about tenders, requirements and past awards',
    emptyBody:
      'Every sentence of an answer carries numbered sources; open one to read the passage it came from.',
    emptyScoped:
      'Questions in this conversation are answered from this tender’s notice and documents.',
  },
  starters: {
    title: 'Try one of these questions',
    archive: {
      first: 'Which open tenders in Uzbekistan require ISO 9001 certification?',
      second: 'What average annual turnover do recent road construction tenders ask for?',
      third: 'Which firms won consulting contracts in Kyrgyzstan this year?',
    },
    tender: {
      first: 'What financial requirements does this tender set?',
      second: 'Is a joint venture allowed, and on what terms?',
      third: 'Which documents must be submitted with the bid?',
      radar: 'Which risk signals did the radar raise on this tender, and what are they based on?',
    },
  },
  answer: {
    sources: 'Sources',
    page: 'page {page}',
    writing: 'Being written:',
    nothingFound: 'Nothing relevant was found in the archive for this question.',
    noAnswerButSources:
      'No answer could be written from what was found, but these passages may help.',
    unanswered: 'No answering model is configured, so only the passages found are shown.',
    dropped:
      '{count, plural, one {# sentence was left out because its sources could not be verified.} other {# sentences were left out because their sources could not be verified.}}',
  },
  composer: {
    label: 'Your question',
    placeholder: 'For example: which tenders in Uzbekistan require ISO 9001?',
    send: 'Ask',
    stop: 'Stop',
    hint: 'Enter sends, Shift+Enter starts a new line. {left} characters left.',
  },
  quota: {
    remaining: '{remaining} of {limit} tokens left this period; the allowance renews on {date}.',
    unlimited: 'Your organization has no monthly limit.',
    exhausted:
      'Your organization has used this period’s allowance. Questions the archive has already answered still get their answer; new answers are possible again from {date}.',
  },
  scope: {
    label: 'Answers are limited to tender',
    clear: 'Ask about all tenders instead',
  },
  cite: {
    number: 'Source {number}: {label}',
    open: 'open “{title}” beside the answer',
    record: 'go to the tender',
    recordList: 'go to the open tenders',
    recordRadar: 'go to the tender’s risk signals',
  },
  dock: {
    title: 'Source',
    close: 'Close the source',
    resize: 'Resize the source pane',
    page: 'Page {page}',
    pdfFailed: 'The document could not be opened here.',
    openTender: 'Open the tender',
  },
  launcher: {
    title: 'Ask about this tender',
    label: 'Your question',
    placeholder: 'For example: what experience does the bidder need?',
    submit: 'Ask in the chat',
    hint: 'Enter sends, Shift+Enter starts a new line. The answer cites the passages of this notice and its documents.',
  },
  widget: {
    open: 'Ask the archive',
    title: 'Ask the archive',
    scopedTender: 'Answering about this tender',
    scopedArchive: 'Answering across the whole archive',
    openFull: 'Open in full view',
    close: 'Close the chat',
    back: 'Back to the conversation',
  },
} as const;
