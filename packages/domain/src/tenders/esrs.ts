/**
 * The World Bank staff named in a project's Environmental and Social Review
 * Summary (ESRS).
 *
 * The projects API publishes `teamleadname` as a bare comma-separated string.
 * The ESRS names the same people with job titles and work addresses in its
 * CONTACT POINT section, so this reads that block and nothing else.
 *
 * - Only the World Bank block. After it come the Bank's Washington switchboard
 *   (identical on every project), the APPROVAL section (specialists named with
 *   no way to reach them), and in the older template the borrower's side, which
 *   is not this module's to publish.
 * - Two templates, both in the mirror. The current one heads the section
 *   `III. CONTACT POINT` and labels people `Task Team Leader` / `TTL Contact`;
 *   the older one heads it `V. CONTACT POINTS`, labels everybody `Contact`,
 *   prints a phone before the address on one line, and runs on into
 *   `Borrower/Client/Recipient`. Ten of the nineteen files mirrored on
 *   2026-08-14 were the older shape; a parser knowing one template would have
 *   halved the tier and left no trace of it.
 * - An address is only claimed for the person it follows. A page footer can
 *   land between a name and its address; the person is still returned, with no
 *   address — a guessed address is worth less than none.
 * - Nothing is inferred about seniority: the template's labels are carried
 *   through as written.
 */

export interface EsrsContact {
  readonly name: string;
  /** The job title as written, or null when the row printed none. */
  readonly title: string | null;
  /** Work address, or null when the layout put it out of reach. */
  readonly email: string | null;
  /** Older template only; the current one publishes no phone at all. */
  readonly phone: string | null;
  /** The template's own label (`Task Team Leader`, `TTL Contact`, `Contact`). */
  readonly label: string;
  /** True only where the template itself designates the task team leader. */
  readonly isLead: boolean;
}

/** The heading differs by a letter between templates; the roman numeral is not matched. */
const BLOCK_START = /\bCONTACT\s+POINTS?\b/i;

/**
 * The block ends at the next roman-numbered heading (keyed on the numbering so a
 * renumbering still terminates) or at `Borrower/Client/Recipient`, where the
 * older template ends its World Bank sub-block. Case-sensitive on purpose: the
 * headings are capitalised, prose that starts "i. e." is not a heading.
 */
const BLOCK_END = /\n\s*[IVX]{1,5}\.\s+[A-Z]|\n\s*Borrower\s*\/\s*Client\s*\/\s*Recipient\b/;

/**
 * A person, either template. The bare `Contact` label is only safe because the
 * block ends before `Borrower/Client/Recipient`: past it the same shape
 * introduces the borrower's ministry.
 */
const PERSON =
  /^\s*(?<label>Task\s+Team\s+Leader|TTL\s+Contact|Contact)\s*:\s*(?<name>.+?)(?:\s+(?:Job\s+)?Title\s*:\s*(?<title>.+?))?\s*$/i;

/**
 * The address on its own line (current template) or after the phone on a
 * shared line (older template), never a bare "Email:" mid-sentence.
 */
const EMAIL_LINE = /(?:^\s*|Telephone\s+No\s*:\s*\S[^\n]*?\s)E-?mail\s*:\s*(?<email>\S+@\S+?)\s*$/i;
const PHONE_LINE = /^\s*Telephone\s+No\s*:\s*(?<phone>.+?)(?:\s+E-?mail\s*:.*)?$/i;

/**
 * Lines after a name that may still hold that person's details: a page break
 * puts a footer line or two between them; further and the next person's block
 * is in range.
 */
const DETAIL_WINDOW = 3;
const LEAD_LABEL = 'task team leader';
const MAX_NAME_LENGTH = 120;

function tidyField(fragment: string): string {
  return fragment
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s:.-]+|[\s:.-]+$/g, '');
}

/** The text between the CONTACT POINT heading and the next heading; "" when absent. */
export function esrsContactBlock(text: string | null | undefined): string {
  if (!text) {
    return '';
  }
  const start = BLOCK_START.exec(text);
  if (start === null) {
    return '';
  }
  const rest = text.slice(start.index + start[0].length);
  const end = BLOCK_END.exec(rest);
  return end === null ? rest : rest.slice(0, end.index);
}

function looksLikeName(value: string): boolean {
  // At least one run of letters: guards against a line where the parse left
  // only punctuation between the label and the title.
  return value !== '' && value.length <= MAX_NAME_LENGTH && /\p{L}{2,}/u.test(value);
}

/**
 * The address and phone of the person named on `lines[index]`. Stops at the
 * next person: two names with one address between them is a layout this cannot
 * resolve, and handing the second person's address to the first would publish
 * a real address under the wrong name.
 */
function detailsAfter(
  lines: readonly string[],
  index: number,
): { email: string | null; phone: string | null } {
  let email: string | null = null;
  let phone: string | null = null;
  for (const line of lines.slice(index + 1, index + 1 + DETAIL_WINDOW)) {
    if (PERSON.test(line)) {
      break;
    }
    phone ??= PHONE_LINE.exec(line)?.groups?.phone?.replace(/\s+/g, ' ').trim() ?? null;
    email ??=
      EMAIL_LINE.exec(line)
        ?.groups?.email?.trim()
        .replace(/[.,;]+$/, '') ?? null;
    if (email !== null && phone !== null) {
      break;
    }
  }
  return { email, phone };
}

/**
 * Every person the CONTACT POINT section names, in document order, deduplicated
 * on the folded name (the first, more specific label is kept).
 */
export function extractEsrsContacts(text: string | null | undefined): EsrsContact[] {
  const block = esrsContactBlock(text);
  if (block === '') {
    return [];
  }
  const lines = block.split(/\r\n|\r|\n/);
  const contacts: EsrsContact[] = [];
  const seen = new Set<string>();

  lines.forEach((line, index) => {
    const groups = PERSON.exec(line)?.groups;
    if (groups === undefined) {
      return;
    }
    const name = tidyField(groups.name ?? '');
    const key = name.toLowerCase();
    if (!looksLikeName(name) || seen.has(key)) {
      return;
    }
    seen.add(key);
    const label = tidyField(groups.label ?? '');
    const title = tidyField(groups.title ?? '');
    contacts.push({
      name,
      title: title === '' ? null : title,
      ...detailsAfter(lines, index),
      label,
      isLead: label.toLowerCase() === LEAD_LABEL,
    });
  });
  return contacts;
}
