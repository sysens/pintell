/**
 * Element ids of the profile editor's fields, shared with the pages that link
 * to them (a compliance verdict that needs "annual turnover" links straight
 * to that input). Keys are contract keys, which are already `[a-z0-9_]`.
 */
export const profileAnchor = {
  scalar: (key: string): string => `field-${key}`,
  collection: (entity: string): string => `collection-${entity}`,
  /** An M3 section of the company editor (`legal`, `projects`…). */
  section: (section: string): string => `section-${section}`,
};
