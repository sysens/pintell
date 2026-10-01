import { Button, EmptyState } from '@pintell/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

/** A console record or screen that does not exist; the shell stays in place. */
export default async function ConsoleNotFound() {
  const t = await getTranslations();
  return (
    <div className="mx-auto w-full max-w-2xl pt-6">
      <EmptyState
        title={t('common.state.notFoundTitle')}
        description={t('common.state.notFoundBody')}
        action={
          <Button asChild variant="outline">
            <Link href="/">{t('consoleLayout.notFound.back')}</Link>
          </Button>
        }
      />
    </div>
  );
}
