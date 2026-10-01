/**
 * Masks for personal data in logs. A log line with the whole address or
 * number turns the log into the list of who has an account here; a masked one
 * still lets an operator match a report to a user they already know.
 */

const MASK = '***';

/** `"+998901234567"` → `"+99890***4567"`; anything shorter than 8 characters → `"***"`. */
export function maskPhone(phone: string): string {
  const value = phone.trim();
  if (value.length < 8) {
    return MASK;
  }
  return `${value.slice(0, 6)}${MASK}${value.slice(-4)}`;
}

/** `"jane.doe@example.com"` → `"j***@example.com"`; not an address → `"***"`. */
export function maskEmail(email: string): string {
  const value = email.trim();
  const at = value.lastIndexOf('@');
  if (at < 1 || at === value.length - 1) {
    return MASK;
  }
  return `${value.slice(0, 1)}${MASK}${value.slice(at)}`;
}
