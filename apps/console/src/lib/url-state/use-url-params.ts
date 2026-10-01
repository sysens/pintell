'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';

import {
  readParams,
  writeParams,
  type ParamPatch,
  type ParamSpec,
  type ParamValues,
} from './params';

export interface UrlParamsUpdateOptions {
  /** `replace` for keystroke-driven changes (search), so Back skips the intermediate states. */
  history?: 'push' | 'replace';
}

/**
 * Filters and page number of a list screen, read from and written to the URL. Pass a
 * module-level spec so the parsed values keep their identity between renders.
 */
export function useUrlParams<S extends ParamSpec>(
  spec: S,
): [ParamValues<S>, (patch: ParamPatch<S>, options?: UrlParamsUpdateOptions) => void] {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const values = useMemo(() => readParams(spec, searchParams), [spec, searchParams]);
  const update = useCallback(
    (patch: ParamPatch<S>, options?: UrlParamsUpdateOptions) => {
      const query = writeParams(spec, searchParams.toString(), patch);
      const href = query === '' ? pathname : `${pathname}?${query}`;
      if (options?.history === 'replace') {
        router.replace(href, { scroll: false });
      } else {
        router.push(href, { scroll: false });
      }
    },
    [spec, searchParams, pathname, router],
  );
  return [values, update];
}
