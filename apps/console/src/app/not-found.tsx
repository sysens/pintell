import { Button, EmptyState } from '@pintell/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <main id="main" className="bg-canvas flex min-h-dvh items-center justify-center p-4">
      <EmptyState
        className="w-full max-w-lg"
        title={t('common.state.notFoundTitle')}
        description={t('common.state.notFoundBody')}
        action={
          <Button asChild>
            <Link href="/">{t('consoleLayout.notFound.back')}</Link>
          </Button>
        }
      />
    </main>
  );
}
