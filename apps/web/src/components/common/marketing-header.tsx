import { PageHeader } from '@pintell/ui';
import type { ReactNode } from 'react';

import { Container } from '@/components/layout/container';

/**
 * The opening band of a marketing or long-form page (pricing, about, legal):
 * the page header on the landing page's faint dot grid, a texture behind the
 * title rather than a colour.
 */
export function MarketingHeader({
  eyebrow,
  title,
  description,
  meta,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="bg-background relative isolate overflow-hidden border-b">
      <div aria-hidden="true" className="bg-dot-grid absolute inset-0 -z-10" />
      <Container className="py-12 lg:py-16">
        <PageHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
          meta={meta}
          className="pb-0 [&_h1]:lg:text-[3.25rem]"
        />
      </Container>
    </div>
  );
}
