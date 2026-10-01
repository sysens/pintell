const EMAIL = /[^\s;,:<>()]+@[^\s;,:<>()]+\.[A-Za-z]{2,}/gu;

/** Every e-mail address in a printed line, once each, in order. */
export function emailsIn(text: string): string[] {
  return [...new Set((text.match(EMAIL) ?? []).map((email) => email.replace(/\.$/u, '')))];
}
