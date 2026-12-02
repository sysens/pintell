import 'server-only';

import { isApiRequestError } from '@pintell/api-client';
import {
  ensureError,
  projectIdSchema,
  slugSchema,
  type CompanyDetail,
  type CompanyRadar,
  type ProjectRadarResponse,
  type ProjectResponse,
  type TeamLeadDetail,
} from '@pintell/contracts';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { gated, type GatedRead } from '@/lib/api/gated';
import { createServerApi, createViewerApi } from '@/lib/api/server';
import { settle } from '@/lib/observability';

import type { CompanyAwardsQuery } from './query';

/** Not-found answers become the not-found page; access refusals stay values. */
async function readRecord<T>(read: Promise<T>): Promise<GatedRead<T>> {
  try {
    return await gated(read);
  } catch (caught) {
    const failure = ensureError(caught);
    if (isApiRequestError(failure) && failure.code === 'not_found') {
      notFound();
    }
    throw failure;
  }
}

/** One company with a page of its awards, shared by the page and its metadata. */
export const loadCompany = cache(
  async (
    slug: string,
    role: CompanyAwardsQuery['role'],
    page: number,
  ): Promise<GatedRead<CompanyDetail>> => {
    if (!slugSchema.safeParse(slug).success) {
      notFound();
    }
    const { api } = await createViewerApi({ tags: [`company:${slug}`] });
    return readRecord(api.companies.get(slug, { role, page }));
  },
);

export const loadTeamLead = cache(async (slug: string): Promise<GatedRead<TeamLeadDetail>> => {
  if (!slugSchema.safeParse(slug).success) {
    notFound();
  }
  const { api } = await createViewerApi({ tags: [`team-lead:${slug}`] });
  return readRecord(api.teamLeads.get(slug));
});

/**
 * A project; `pending` means the API queued the mirror job and the page looks
 * again shortly. Read uncached (with the session token when there is one), so
 * a pending answer is never served from the cache after the mirror finished.
 */
export const loadProject = cache(async (id: string): Promise<GatedRead<ProjectResponse>> => {
  if (!projectIdSchema.safeParse(id).success) {
    notFound();
  }
  const api = await createServerApi({ access: 'member' });
  return readRecord(api.projects.get(id));
});

/**
 * A project's risk radar. An extra on the page: a read that fails leaves the
 * panel out and is reported, the page still renders.
 */
export async function loadProjectRadar(id: string): Promise<ProjectRadarResponse | null> {
  const api = await createServerApi({ access: 'member' });
  return settle('project.radar', api.projects.radar(id));
}

/** A company's risk radar; an extra like the project's. */
export async function loadCompanyRadar(slug: string): Promise<CompanyRadar | null> {
  const { api } = await createViewerApi({ tags: [`company:${slug}`] });
  return settle('company.radar', api.companies.radar(slug));
}
