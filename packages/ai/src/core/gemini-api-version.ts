/**
 * The Gemini Developer API version every client in this package calls.
 *
 * `@google/genai` 3 changed its default from `v1beta` to `v1`, and nothing in
 * the types or the tests shows it: only the request URL moves. The search index
 * and the answer cache hold vectors made through `v1beta`. Whether `v1` returns
 * the same vector for the same text and task was never measured, so the version
 * is stated here and moves by decision, after comparing the two on real text,
 * not with an SDK upgrade.
 */
export const GEMINI_API_VERSION = 'v1beta';
