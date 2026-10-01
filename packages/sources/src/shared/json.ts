import { type JsonValue, jsonValueSchema } from '@pintell/contracts';

/**
 * Parses JSON the way Python's `json.loads(text, strict=False)` does: raw
 * control characters inside string literals are accepted instead of rejected.
 *
 * World Bank notice bodies occasionally carry a stray tab or form feed inside a
 * string. Strict parsing would throw away the whole page of 100 notices for one
 * character; escaping those characters and parsing again recovers the page with
 * the text exactly as sent. Anything else that is not JSON still fails.
 */
export function parseJsonTolerant(text: string): JsonValue {
  try {
    return jsonValueSchema.parse(JSON.parse(text));
  } catch (strictFailure) {
    if (!(strictFailure instanceof SyntaxError)) {
      throw strictFailure;
    }
    const escaped = escapeControlCharactersInStrings(text);
    if (escaped === text) {
      throw strictFailure;
    }
    return jsonValueSchema.parse(JSON.parse(escaped));
  }
}

/** Rewrites U+0000–U+001F found inside string literals as `\u00XX` escapes. */
function escapeControlCharactersInStrings(text: string): string {
  let inString = false;
  let escaping = false;
  let out = '';
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (inString && !escaping && code < 0x20) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
      continue;
    }
    out += char;
    if (escaping) {
      escaping = false;
    } else if (inString && char === '\\') {
      escaping = true;
    } else if (char === '"') {
      inString = !inString;
    }
  }
  return out;
}
