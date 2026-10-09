'use client';

import type { UploadKind } from '@pintell/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useApiClient } from '@/lib/api/browser';
import { tenderKeys } from '@/lib/compliance/queries';

import { putWithProgress } from './put-with-progress';
import {
  abortableWait,
  INITIAL_UPLOAD,
  runFileUpload,
  runUrlSubmission,
  uploadReducer,
  type UploadDeps,
  type UploadEvent,
  type UploadState,
} from './upload-flow';

export interface UploadTask {
  id: string;
  kind: UploadKind;
  /** The file name or the submitted link. */
  label: string;
  state: UploadState;
}

let taskCounter = 0;

/**
 * The uploads started on this page, each with its own state machine. Leaving
 * the page aborts them (the transfer and the polling), and so does a change of
 * user or organization, which remounts the page (`QueryScope`): the polling
 * must not go on with the next session's token. A document already handed
 * over keeps processing on the server and appears on the owner's next visit.
 */
export function useUploadTasks(tenderId: string) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [tasks, setTasks] = useState<readonly UploadTask[]>([]);
  const controllers = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const running = controllers.current;
    return () => {
      for (const controller of running.values()) {
        controller.abort();
      }
      running.clear();
    };
  }, []);

  const deps = useMemo<UploadDeps>(
    () => ({
      createUpload: (body, signal) => api.documents.createUpload(tenderId, body, { signal }),
      put: putWithProgress,
      completeUpload: (documentId, signal) =>
        api.documents.completeUpload(tenderId, documentId, { signal }),
      submitUrl: (url, kind, signal) =>
        api.documents.submitUrl(tenderId, { url, kind }, { signal }),
      getDocument: (documentId, signal) => api.documents.get(documentId, { signal }),
      wait: abortableWait,
    }),
    [api, tenderId],
  );

  const start = useCallback(
    (
      kind: UploadKind,
      label: string,
      run: (emit: (event: UploadEvent) => void, signal: AbortSignal) => Promise<void>,
    ) => {
      taskCounter += 1;
      const id = `upload-${String(taskCounter)}`;
      const controller = new AbortController();
      controllers.current.set(id, controller);
      setTasks((current) => [...current, { id, kind, label, state: INITIAL_UPLOAD }]);
      let announced = false;
      const emit = (event: UploadEvent): void => {
        setTasks((current) =>
          current.map((task) =>
            task.id === id ? { ...task, state: uploadReducer(task.state, event) } : task,
          ),
        );
        if (event.type !== 'status') {
          return;
        }
        const settled = event.document.stage === 'ready' || event.document.stage === 'failed';
        if (settled) {
          // A processed document can add requirements, change the source and every verdict.
          void queryClient.invalidateQueries({ queryKey: tenderKeys.all(tenderId) });
        } else if (!announced) {
          void queryClient.invalidateQueries({ queryKey: tenderKeys.documents(tenderId) });
        }
        announced = true;
      };
      void run(emit, controller.signal).finally(() => {
        controllers.current.delete(id);
      });
    },
    [queryClient, tenderId],
  );

  const uploadFile = useCallback(
    (kind: UploadKind, file: File) => {
      start(kind, file.name, (emit, signal) => runFileUpload(file, kind, deps, emit, signal));
    },
    [deps, start],
  );

  const submitUrl = useCallback(
    (kind: UploadKind, url: string) => {
      start(kind, url, (emit, signal) => runUrlSubmission(url, kind, deps, emit, signal));
    },
    [deps, start],
  );

  const dismiss = useCallback((taskId: string) => {
    controllers.current.get(taskId)?.abort();
    controllers.current.delete(taskId);
    setTasks((current) => current.filter((task) => task.id !== taskId));
  }, []);

  return { tasks, uploadFile, submitUrl, dismiss };
}
