'use client';

import { RouteError } from '@/components/feedback/route-error';

/** A console page failed to render; the shell (menu, top bar) stays usable. */
export default function ConsoleError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl pt-6">
      <RouteError error={error} retry={retry} />
    </div>
  );
}
