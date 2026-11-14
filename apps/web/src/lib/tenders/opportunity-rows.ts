import {
  type CostEstimate,
  type CostItem,
  type DocumentKind,
  type DocumentState,
  EMPTY_POSITION_PROFILE,
  type FactOrigin,
  type KeyPosition,
  type PositionAssessment,
  type PositionProfile,
  positionProfileOf,
  type RequirementGroup,
  type RequirementRow,
  type RequirementSection,
  type TenderExpertPosition,
  type TenderRequirements,
} from '@pintell/contracts';

/**
 * One key expert position as the page lists it, with what a Request for
 * Proposals adds about it (code, team list, points, years, similar
 * assignments), null wherever the tender is silent.
 */
export interface ExpertRow extends PositionProfile {
  key: string;
  title: string;
  count: number;
  personMonths: number | null;
  /** The input as printed when it is not in person-months ("160 Working Days"). */
  inputs: string | null;
  placeOfAssignment: string | null;
  minimumQualifications: string | null;
  assessment: PositionAssessment | null;
  origin: FactOrigin;
}

function titleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * The key expert positions. The bank's own personnel table wins: its rows are
 * listed, with how each is assessed taken from the matching position the
 * extraction read. Without a table, the positions read from the documents are
 * listed, each marked as such.
 */
export function keyExpertRows(
  form: readonly KeyPosition[],
  read: readonly TenderExpertPosition[],
): ExpertRow[] {
  if (form.length > 0) {
    const assessed = new Map(read.map((position) => [titleKey(position.title), position]));
    return form.map((position, index) => {
      const match = assessed.get(titleKey(position.title));
      return {
        key: `form-${String(index)}`,
        title: position.title,
        count: position.count,
        personMonths: position.personMonths,
        inputs: position.inputs,
        ...EMPTY_POSITION_PROFILE,
        expertOrigin: position.origin,
        isTeamLeader: position.isTeamLeader,
        placeOfAssignment: position.placeOfAssignment,
        minimumQualifications:
          position.minimumQualifications ?? match?.minimumQualifications ?? null,
        assessment: match?.assessment ?? null,
        origin: 'source_form',
      };
    });
  }
  return read.map((position) => ({
    key: position.id,
    title: position.title,
    count: position.count,
    personMonths: position.personMonths,
    inputs: null,
    ...positionProfileOf(position),
    placeOfAssignment: null,
    minimumQualifications: position.minimumQualifications,
    assessment: position.assessment,
    origin: position.origin,
  }));
}

/** The points over every position, when any states them: what the key experts can earn together. */
export function totalPositionPoints(rows: readonly ExpertRow[]): number | null {
  const stated = rows.filter((row) => row.maxPoints !== null);
  return stated.length === 0 ? null : stated.reduce((sum, row) => sum + (row.maxPoints ?? 0), 0);
}

/** Person-months over every position, when each one states them. */
export function totalPersonMonths(rows: readonly ExpertRow[]): number | null {
  if (rows.length === 0 || rows.some((row) => row.personMonths === null)) {
    return null;
  }
  return rows.reduce((sum, row) => sum + (row.personMonths ?? 0) * row.count, 0);
}

export interface CostSection {
  /** `competitive`: bidders compete on it; `fixed`: provisional sums and contingencies; `all`: the bank does not split. */
  kind: 'competitive' | 'fixed' | 'all';
  items: CostItem[];
  /** The bank's subtotal, else the sum of the items; null for an unsplit table. */
  subtotal: number | null;
}

export interface CostView {
  currency: CostEstimate['currency'];
  sections: CostSection[];
  total: number;
}

function sum(items: readonly CostItem[]): number {
  return items.reduce((total, item) => total + item.amount, 0);
}

/** The cost estimate in its competitive and fixed parts, each with its subtotal, and the total. */
export function costView(estimate: CostEstimate | null): CostView | null {
  if (estimate === null || estimate.items.length === 0) {
    return null;
  }
  const competitive = estimate.items.filter((item) => item.competitive === true);
  const fixed = estimate.items.filter((item) => item.competitive === false);
  const unsplit = estimate.items.filter((item) => item.competitive === null);
  const sections: CostSection[] = [];
  if (competitive.length > 0) {
    sections.push({
      kind: 'competitive',
      items: competitive,
      subtotal: estimate.competitiveSubtotal ?? sum(competitive),
    });
  }
  if (fixed.length > 0) {
    sections.push({
      kind: 'fixed',
      items: fixed,
      subtotal: estimate.nonCompetitiveSubtotal ?? sum(fixed),
    });
  }
  if (unsplit.length > 0) {
    sections.push({ kind: 'all', items: unsplit, subtotal: null });
  }
  return {
    currency: estimate.currency,
    sections,
    total: estimate.total ?? sum(estimate.items),
  };
}

/** Document roles in the order a bidder reads them; web pages the tender cites come last. */
export const DOCUMENT_ROLE_ORDER: readonly DocumentKind[] = [
  'notice',
  'tor',
  'rfp_section',
  'proposal_template',
  'bidding',
  'project_doc',
  'esrs',
  'other',
  'reference_link',
];

export interface DocumentGroup {
  kind: DocumentKind;
  documents: DocumentState[];
}

/** Held documents grouped by what they are to the tender, empty roles left out. */
export function documentGroups(documents: readonly DocumentState[]): DocumentGroup[] {
  return DOCUMENT_ROLE_ORDER.flatMap((kind) => {
    const matching = documents.filter((document) => document.kind === kind);
    return matching.length === 0 ? [] : [{ kind, documents: matching }];
  });
}

export interface RequirementGroupView {
  group: RequirementGroup;
  requirements: RequirementRow[];
}

/** The requirements read from one part of the tender (the notice, or the ToR), in their groups. */
export function requirementsFrom(
  requirements: TenderRequirements,
  section: RequirementSection,
): RequirementGroupView[] {
  return requirements.groups.flatMap((group) => {
    const rows = group.requirements.filter((row) => row.section === section);
    return rows.length === 0 ? [] : [{ group: group.group, requirements: rows }];
  });
}
