import { Skeleton } from '@pintell/ui';

import { ListSkeleton } from '@/components/common/skeletons';
import { Container } from '@/components/layout/container';

/** The landing page's shape while it loads: hero with its panel, then the tender rows. */
export default function Loading() {
  return (
    <div className="flex-1" aria-busy="true">
      <div className="relative isolate border-b">
        <div aria-hidden="true" className="bg-dot-grid absolute inset-0 -z-10" />
        <Container className="grid grid-cols-1 gap-12 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:py-20 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
          <div className="flex flex-col gap-6">
            <Skeleton className="h-6 w-56 rounded-full" />
            <Skeleton className="h-14 w-full max-w-2xl" />
            <Skeleton className="h-5 w-4/5 max-w-xl" />
            <Skeleton className="h-14 w-full max-w-2xl rounded-xl" />
            <div className="flex gap-2">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-9 w-28 rounded-full" />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-6 border-t pt-6">
              {Array.from({ length: 3 }, (_, index) => (
                <Skeleton key={index} className="h-12" />
              ))}
            </div>
          </div>
          <Skeleton className="hidden h-[30rem] rounded-xl lg:block" />
        </Container>
      </div>
      <div className="bg-subtle">
        <Container className="py-12">
          <ListSkeleton />
        </Container>
      </div>
    </div>
  );
}
