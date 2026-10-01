import type { ExpertCategory, NamedRef } from '@pintell/contracts';

/** One entry of the form's category select. */
export interface CategoryChoice {
  id: string;
  name: string;
  /** Offered only because the profile already uses it. */
  inactive: boolean;
}

/** Active categories in their configured order (position, then name). */
export function activeCategories(items: readonly ExpertCategory[]): ExpertCategory[] {
  return items
    .filter((category) => category.isActive)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
}

/**
 * What the category select offers: the active categories, plus the profile's own category
 * when it has since been deactivated (or is missing from the list), marked inactive.
 */
export function categoryChoices(
  items: readonly ExpertCategory[],
  own: NamedRef | null,
): CategoryChoice[] {
  const choices: CategoryChoice[] = activeCategories(items).map((category) => ({
    id: category.id,
    name: category.name,
    inactive: false,
  }));
  if (own !== null && !choices.some((choice) => choice.id === own.id)) {
    const listed = items.find((category) => category.id === own.id);
    choices.push({ id: own.id, name: listed?.name ?? own.name, inactive: true });
  }
  return choices;
}
