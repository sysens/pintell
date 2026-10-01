import { Inject, Injectable } from '@nestjs/common';
import type {
  ConsoleExpert,
  ConsoleExpertListResponse,
  ExpertCard,
  ExpertListQuery,
  ExpertMatchField,
  ExpertMatchQuery,
  ExpertMatchResponse,
  Locale,
} from '@pintell/contracts';

import { notFound } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import { isUuid } from '../shared/ids.js';
import { type CardContext, toConsoleExpert, toExpertCard } from './expert-mapping.js';
import { ExpertPhotos } from './expert-photos.js';
import { ExpertProfileRepository } from './expert-profile.repository.js';
import { type ExpertCardRow, ExpertsRepository } from './experts.repository.js';
import { canonicalLinkedinUrl, expertNameKey } from './identity.js';

export type ExpertReads = Pick<
  ExpertsRepository,
  'list' | 'find' | 'matching' | 'roles' | 'languages'
>;
export type ProfileReads = Pick<ExpertProfileRepository, 'relations'>;
export type PhotoLinks = Pick<ExpertPhotos, 'url'>;

/** Which identity rules a candidate shares with the one being checked. */
export function matchedOn(
  candidate: { readonly identityKey: string; readonly linkedinUrl: string | null },
  identityKey: string | null,
  linkedinUrl: string | null,
): ExpertMatchField[] {
  const fields: ExpertMatchField[] = [];
  if (identityKey !== null && candidate.identityKey === identityKey) {
    fields.push('name');
  }
  if (linkedinUrl !== null && candidate.linkedinUrl === linkedinUrl) {
    fields.push('linkedin');
  }
  return fields;
}

/** Console reads of the expert directory: list, profile, duplicate match (L-53, L-55). */
@Injectable()
export class ExpertsQueryService {
  constructor(
    @Inject(ExpertsRepository) private readonly experts: ExpertReads,
    @Inject(ExpertProfileRepository) private readonly profiles: ProfileReads,
    @Inject(ExpertPhotos) private readonly photos: PhotoLinks,
  ) {}

  async list(query: ExpertListQuery, locale: Locale): Promise<ConsoleExpertListResponse> {
    const { rows, total } = await this.experts.list(query);
    return buildPage(await this.cards(rows, locale), query, { total, isEstimate: false });
  }

  async detail(id: string, locale: Locale): Promise<ConsoleExpert> {
    const row = await this.experts.find(id);
    if (row === null) {
      throw notFound('The expert does not exist.');
    }
    const [relations, context] = await Promise.all([
      this.profiles.relations(id),
      this.context([row], locale),
    ]);
    return toConsoleExpert(row, relations, context);
  }

  /**
   * Duplicate check before saving: the folded name and the canonical LinkedIn
   * URL. A link that is not a LinkedIn profile only drops out of the link
   * check (legacy behaviour): the name is still checked, and saving is where
   * such a link is refused.
   */
  async match(query: ExpertMatchQuery, locale: Locale): Promise<ExpertMatchResponse> {
    const identityKey = query.fullName === undefined ? null : expertNameKey(query.fullName);
    const canonical =
      query.linkedinUrl === undefined ? null : canonicalLinkedinUrl(query.linkedinUrl);
    const linkedinUrl = canonical?.ok === true ? canonical.url : null;
    if (identityKey === null && linkedinUrl === null) {
      return { matches: [] };
    }
    const excludeId =
      query.excludeId !== undefined && isUuid(query.excludeId) ? query.excludeId : null;
    const rows = await this.experts.matching(identityKey, linkedinUrl, excludeId);
    const cards = await this.cards(rows, locale);
    return {
      matches: rows.flatMap((row, index) => {
        const expert = cards[index];
        const fields = matchedOn(row, identityKey, linkedinUrl);
        return expert === undefined || fields.length === 0 ? [] : [{ expert, matchedOn: fields }];
      }),
    };
  }

  async cards(rows: readonly ExpertCardRow[], locale: Locale): Promise<ExpertCard[]> {
    const context = await this.context(rows, locale);
    return rows.map((row) => toExpertCard(row, context));
  }

  private async context(rows: readonly ExpertCardRow[], locale: Locale): Promise<CardContext> {
    const ids = rows.map((row) => row.id);
    const [roles, languages, urls] = await Promise.all([
      this.experts.roles(ids),
      this.experts.languages(ids),
      Promise.all(rows.map(async (row) => [row.id, await this.photos.url(row.photoKey)] as const)),
    ]);
    return { roles, languages, photoUrls: new Map(urls), locale };
  }
}
