'use client';

import { idSchema } from '@pintell/contracts';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

import { useApi } from '@/lib/api/use-api';
import { schemaParam } from '@/lib/url-state/list-params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { ExpertFormApiProvider, type ExpertFormApi } from './api-context';
import { ExpertCreateFlow } from './expert-create-flow';
import { ExpertEditFlow } from './expert-edit-flow';

const PARAMS = { category: schemaParam(idSchema) };

const profileHref = (id: string) => `/experts/${encodeURIComponent(id)}`;

/** The signed-in console client, narrowed to the calls the form makes. */
function useExpertFormClient(): ExpertFormApi {
  const api = useApi();
  return useMemo(
    () => ({
      categories: api.console.expertCategories,
      terms: api.console.terms,
      experts: api.console.experts,
    }),
    [api],
  );
}

/** `/experts/new`: the category step, then the CV form; the category lives in the URL. */
export function ExpertCreateView() {
  const api = useExpertFormClient();
  const router = useRouter();
  const [params, setParams] = useUrlParams(PARAMS);
  return (
    <ExpertFormApiProvider api={api}>
      <ExpertCreateFlow
        categoryId={params.category}
        onCategoryChange={(category, history) => {
          setParams({ category }, { history });
        }}
        onSaved={(expert) => {
          router.push(profileHref(expert.id));
        }}
        onLeave={() => {
          router.push('/experts');
        }}
      />
    </ExpertFormApiProvider>
  );
}

/** `/experts/[id]/edit`: the saved profile in the CV form; leaving returns to the profile. */
export function ExpertEditView({ id }: { id: string }) {
  const api = useExpertFormClient();
  const router = useRouter();
  return (
    <ExpertFormApiProvider api={api}>
      <ExpertEditFlow
        id={id}
        onSaved={(expert) => {
          router.push(profileHref(expert.id));
        }}
        onLeave={() => {
          router.push(profileHref(id));
        }}
      />
    </ExpertFormApiProvider>
  );
}
