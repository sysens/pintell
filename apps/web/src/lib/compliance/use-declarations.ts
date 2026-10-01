'use client';

import type { Assessment } from '@pintell/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';

import { DeclarationSync, type Answer } from './declaration-sync';
import { tenderKeys } from './queries';

/** Every requirement's stored answer in an assessment. */
export function storedAnswers(assessment: Assessment): ReadonlyMap<string, Answer> {
  const answers = new Map<string, Answer>();
  for (const group of assessment.groups) {
    for (const requirement of group.requirements) {
      answers.set(requirement.id, requirement.declaration);
    }
  }
  return answers;
}

export interface Declarations {
  /** The answer to show: the optimistic one while unconfirmed, else the stored one. */
  answer: (requirementId: string, stored: Answer) => Answer;
  saving: (requirementId: string) => boolean;
  /** Any write in flight: the readiness figures are a moment stale. */
  busy: boolean;
  press: (requirementId: string, answer: Answer) => void;
  /** The last failed write, translated. */
  error: string | null;
  dismissError: () => void;
}

/**
 * Declarations for one tender, written through `PUT /declarations`. Each
 * write returns the recomputed assessment, which goes straight into the query
 * cache, so the readiness meter moves on the round trip that saved the answer.
 */
export function useDeclarations(
  tenderId: string,
  assessment: Assessment | undefined,
): Declarations {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const describe = useApiErrorMessage();
  const [, setVersion] = useState(0);
  const [failure, setFailure] = useState<Error | null>(null);

  const [sync] = useState(
    () =>
      new DeclarationSync<Assessment>({
        readAnswers: storedAnswers,
        onResult: (result) => {
          queryClient.setQueryData(tenderKeys.assessment(tenderId), result);
        },
        onError: (_requirementId, error) => {
          setFailure(error);
        },
        onStale: () => {
          void queryClient.invalidateQueries({ queryKey: tenderKeys.assessments(tenderId) });
        },
        onChange: () => {
          setVersion((version) => version + 1);
        },
      }),
  );

  useEffect(() => {
    if (assessment !== undefined) {
      sync.reconcile(storedAnswers(assessment));
    }
  }, [assessment, sync]);

  const press = useCallback(
    (requirementId: string, answer: Answer) => {
      setFailure(null);
      sync.press(requirementId, answer, (id, value) =>
        api.compliance.declare(tenderId, {
          declarations: [{ requirementId: id, answer: value }],
        }),
      );
    },
    [api, sync, tenderId],
  );

  return {
    answer: (requirementId, stored) => sync.answer(requirementId, stored),
    saving: (requirementId) => sync.saving(requirementId),
    busy: sync.busy(),
    press,
    error: failure === null ? null : describe(failure),
    dismissError: () => {
      setFailure(null);
    },
  };
}
