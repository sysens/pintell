'use client';

import { Button, toast, type ButtonVariant } from '@pintell/ui';
import { CopyIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

/** Copies `text` to the clipboard and says whether it worked. */
export function CopyButton({
  text,
  label,
  showLabel = false,
  variant = 'ghost',
}: {
  text: string;
  /** Accessible name; also shown next to the icon with `showLabel`. */
  label: string;
  showLabel?: boolean;
  variant?: ButtonVariant;
}) {
  const t = useTranslations('consoleAudit.copy');
  const failed = () => {
    toast.error(t('failed'));
  };
  return (
    <Button
      variant={variant}
      size={showLabel ? 'sm' : 'icon-sm'}
      aria-label={showLabel ? undefined : label}
      title={showLabel ? undefined : label}
      onClick={() => {
        // Insecure origins and old browsers have no clipboard; writeText then throws.
        try {
          void navigator.clipboard.writeText(text).then(() => {
            toast.success(t('copied'));
          }, failed);
        } catch {
          failed();
        }
      }}
    >
      <CopyIcon aria-hidden="true" />
      {showLabel ? label : null}
    </Button>
  );
}
