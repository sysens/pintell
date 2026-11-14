import { Injectable } from '@nestjs/common';
import {
  EMPTY_POSITION_PROFILE,
  type ExtractionLayer,
  type Grounding,
  type KeyPosition,
  type Locale,
  type PositionAssessment,
  type PositionProfile,
  positionProfileOf,
  slugSchema,
  type TenderExpertPosition,
  type TenderExperts,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { expertPositions, extractionRuns } from '@pintell/db/schema';
import { selectDisplayPositions } from '@pintell/domain/compliance';
import { and, eq, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { readOpportunity } from '../catalog/opportunity.js';
import { ComplianceContextService } from '../compliance/compliance-context.service.js';
import { ownedBy, RequirementsRepository } from '../compliance/requirements.repository.js';
import { DirectoryRepository } from './directory.repository.js';
import { ExpertsService } from './experts.service.js';

/** Directory candidates shown per required position. */
export const CANDIDATES_PER_ROLE = 5;

interface StoredPosition extends PositionProfile {
  readonly id: string;
  readonly title: string;
  readonly roleSlug: string | null;
  readonly count: number;
  readonly isMandatory: boolean;
  readonly minimumQualifications: string | null;
  readonly personMonths: number | null;
  readonly assessment: PositionAssessment | null;
  readonly layer: ExtractionLayer;
  readonly grounding: Grounding;
  readonly evidenceQuote: string;
  readonly sourceDocumentId: string | null;
  readonly runCreatedAt: Date;
}

/**
 * The positions a tender shows, as `selectDisplayPositions` picks them: only
 * verified quotes (anything else is counted as `notFound`), newest run and
 * deepest layer per team list and title, a position the reading states in
 * parts (points in the Data Sheet, requirements in the Terms of Reference)
 * shown as one.
 */
export function visiblePositions(rows: readonly StoredPosition[]): {
  positions: TenderExpertPosition[];
  notFound: number;
  superseded: number;
} {
  const usable = rows.map((row) => ({
    ...row,
    grounding:
      row.grounding === 'verified' && row.evidenceQuote.trim() !== ''
        ? ('verified' as const)
        : ('not_found' as const),
  }));
  const selection = selectDisplayPositions(usable);
  return {
    positions: selection.rows.map((row) => ({
      id: row.id,
      title: row.title,
      origin: 'extracted' as const,
      ...positionProfileOf(row),
      personMonths: row.personMonths,
      minimumQualifications: row.minimumQualifications,
      assessment: row.assessment,
      roleSlug: slugSchema.safeParse(row.roleSlug).success ? row.roleSlug : null,
      count: Math.max(1, row.count),
      isMandatory: row.isMandatory,
      layer: row.layer,
      grounding: 'verified',
      evidenceQuote: row.evidenceQuote,
      sourceDocumentId: row.sourceDocumentId,
    })),
    notFound: selection.notFound,
    superseded: selection.superseded,
  };
}

function fold(title: string): string {
  return title.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
}

/**
 * The positions of the bank's own personnel table, in its order. Where the
 * bank publishes the table it replaces the extracted list (the form is the
 * bank's statement, extraction a reading of it); an extracted position of the
 * same title lends its taxonomy role, so directory candidates still show.
 * The quote is the row as the form prints it.
 */
export function formPositions(
  positions: readonly KeyPosition[],
  extracted: readonly TenderExpertPosition[],
): TenderExpertPosition[] {
  const roles = new Map(extracted.map((position) => [fold(position.title), position.roleSlug]));
  return positions.map((position, index) => {
    const inputs = position.personMonths === null ? position.inputs : `${position.personMonths} PM`;
    return {
      id: `form-${index + 1}`,
      title: position.title,
      origin: 'source_form',
      // The form states only these two; what a reading adds stays with the reading.
      ...EMPTY_POSITION_PROFILE,
      expertOrigin: position.origin,
      isTeamLeader: position.isTeamLeader,
      personMonths: position.personMonths,
      minimumQualifications: position.minimumQualifications,
      assessment: null,
      roleSlug: roles.get(fold(position.title)) ?? null,
      count: position.count,
      isMandatory: true,
      layer: 'L1',
      grounding: 'verified',
      evidenceQuote: [position.title, inputs, position.placeOfAssignment]
        .filter((part) => part !== null && part !== '')
        .join(' — '),
      sourceDocumentId: null,
    };
  });
}

/**
 * `GET /v1/tenders/:id/experts` (L-56): the expert positions the tender names,
 * and for each role a few directory candidates. Positions from private
 * uploads are shown to their organization only.
 */
@Injectable()
export class TenderExpertsService {
  constructor(
    @InjectDatabase() private readonly database: DatabaseHandle,
    private readonly contexts: ComplianceContextService,
    private readonly requirements: RequirementsRepository,
    private readonly directory: DirectoryRepository,
    private readonly experts: ExpertsService,
  ) {}

  async panel(organizationId: string, noticeId: string, locale: Locale): Promise<TenderExperts> {
    await this.contexts.notice(noticeId);
    const [rows, extraction, opportunity] = await Promise.all([
      this.positions(noticeId, organizationId),
      this.requirements.extraction(noticeId, organizationId),
      readOpportunity(this.database, noticeId),
    ]);
    const extracted = visiblePositions(rows);
    const form = formPositions(opportunity?.positions ?? [], extracted.positions);
    const visible =
      form.length === 0
        ? extracted
        : {
            ...extracted,
            positions: form,
            superseded: extracted.superseded + extracted.positions.length,
          };
    const roles = [
      ...new Set(
        visible.positions.flatMap((position) =>
          position.roleSlug === null ? [] : [position.roleSlug],
        ),
      ),
    ];
    const ranked = await this.directory.byRoles(roles, CANDIDATES_PER_ROLE, locale);
    const cards = await this.experts.cards(ranked.map((entry) => entry.expert));
    const cardById = new Map(cards.map((card) => [card.id, card]));
    const candidates = roles.map((roleSlug) => {
      const entries = ranked.filter((entry) => entry.roleSlug === roleSlug);
      return {
        roleSlug,
        experts: entries.flatMap((entry) => {
          const card = cardById.get(entry.expert.id);
          return card === undefined ? [] : [card];
        }),
        total: entries[0]?.total ?? 0,
      };
    });
    return {
      noticeId,
      extraction,
      positions: visible.positions,
      candidates,
      excluded: {
        notFound: visible.notFound,
        superseded: visible.superseded,
        rejected: 0,
        // A position has no expression, so no number to mismatch.
        valueMismatch: 0,
      },
    };
  }

  private positions(noticeId: string, organizationId: string): Promise<StoredPosition[]> {
    return this.database.db
      .select({
        id: expertPositions.id,
        title: expertPositions.title,
        roleSlug: expertPositions.roleSlug,
        count: expertPositions.count,
        isMandatory: expertPositions.isMandatory,
        minimumQualifications: expertPositions.minimumQualifications,
        personMonths: expertPositions.personMonths,
        assessment: expertPositions.assessment,
        code: expertPositions.code,
        staffGroup: expertPositions.staffGroup,
        isKeyExpert: expertPositions.isKeyExpert,
        expertOrigin: expertPositions.expertOrigin,
        isTeamLeader: expertPositions.isTeamLeader,
        maxPoints: expertPositions.maxPoints,
        education: expertPositions.education,
        generalExperienceYears: expertPositions.generalExperienceYears,
        specificExperienceYears: expertPositions.specificExperienceYears,
        specificExperience: expertPositions.specificExperience,
        similarAssignments: expertPositions.similarAssignments,
        similarAssignmentYears: expertPositions.similarAssignmentYears,
        languageRequirements: expertPositions.languageRequirements,
        layer: expertPositions.layer,
        grounding: expertPositions.grounding,
        evidenceQuote: expertPositions.evidenceQuote,
        sourceDocumentId: expertPositions.sourceDocumentId,
        runCreatedAt:
          sql<Date>`coalesce(${extractionRuns.createdAt}, ${expertPositions.createdAt})`.mapWith(
            (value: string | Date) => new Date(value),
          ),
      })
      .from(expertPositions)
      .leftJoin(extractionRuns, eq(extractionRuns.id, expertPositions.runId))
      .where(
        and(
          eq(expertPositions.noticeId, noticeId),
          ownedBy(expertPositions.ownerOrganizationId, organizationId),
        ),
      );
  }
}
