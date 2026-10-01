'use client';

import { RouteError } from '@/components/feedback/route-error';

export default function RootError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main id="main" className="bg-canvas flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <RouteError error={error} retry={retry} />
      </div>
    </main>
  );
}
