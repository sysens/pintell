import {
  type PositionConfirmation,
  type PositionRequirements,
  positionRequirementsSchema,
  type StoredPositionConfirmation,
} from '@pintell/contracts';

import type { ShownPosition } from './expert-search-view.js';

const FIELDS = Object.keys(positionRequirementsSchema.shape) as (keyof PositionRequirements)[];

/** What the position asks, as it stands now: the requirement fields alone. */
export function requirementsOf(position: PositionRequirements): PositionRequirements {
  return positionRequirementsSchema.parse(
    Object.fromEntries(FIELDS.map((field) => [field, position[field]])),
  );
}

function sameRequirements(left: PositionRequirements, right: PositionRequirements): boolean {
  return FIELDS.every((field) => left[field] === right[field]);
}

/** A position with what a member confirmed of it, and how the confirmation is shown. */
export interface ConfirmedPosition {
  readonly position: ShownPosition;
  readonly confirmation: Omit<PositionConfirmation, 'confirmedBy'> & {
    readonly confirmedByUserId: string | null;
  };
}

/**
 * A position as a member confirmed it: the requirements they confirmed stand
 * in for what the reading found, so the matches and any evidence check follow
 * them. A confirmation made for another title (the place now holds another
 * position) is not applied.
 */
export function applyConfirmation(
  position: ShownPosition,
  stored: StoredPositionConfirmation | undefined,
): ConfirmedPosition | null {
  if (stored?.title !== position.title) {
    return null;
  }
  const asRead = requirementsOf(position);
  return {
    position: { ...position, ...stored.requirements },
    confirmation: {
      confirmedAt: stored.confirmedAt,
      confirmedByUserId: stored.confirmedBy,
      edited: !sameRequirements(asRead, stored.requirements),
      asRead,
    },
  };
}

/** The members who confirmed any of `confirmed`. */
export function confirmersOf(confirmed: readonly (ConfirmedPosition | null)[]): string[] {
  return [
    ...new Set(
      confirmed.flatMap((entry) => {
        const userId = entry?.confirmation.confirmedByUserId ?? null;
        return userId === null ? [] : [userId];
      }),
    ),
  ];
}

/** A confirmation as the position shows it: by the member's name, never their id. */
export function shownConfirmation(
  entry: ConfirmedPosition | null,
  names: ReadonlyMap<string, string>,
): PositionConfirmation | null {
  if (entry === null) {
    return null;
  }
  const { confirmedByUserId, ...confirmation } = entry.confirmation;
  return {
    ...confirmation,
    confirmedBy: confirmedByUserId === null ? null : (names.get(confirmedByUserId) ?? null),
  };
}
