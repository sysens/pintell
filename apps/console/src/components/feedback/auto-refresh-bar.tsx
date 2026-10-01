'use client';

import { Button, cn } from '@pintell/ui';
import { PauseIcon, PlayIcon, RefreshCwIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { formatTime } from '@/lib/format/format';

/** On/off state of a screen's polling; operators pause it to read a snapshot. */
export function useAutoRefresh(initiallyOn = true): { enabled: boolean; toggle: () => void } {
  const [enabled, setEnabled] = useState(initiallyOn);
  return {
    enabled,
    toggle: () => {
      setEnabled((value) => !value);
    },
  };
}

export interface AutoRefreshBarProps {
  /** `dataUpdatedAt` of the query (ms); 0 before the first answer. */
  updatedAt: number;
  intervalMs: number;
  enabled: boolean;
  onToggle: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  className?: string;
}

/**
 * "Updated 14:05:09 · refreshes every 30 s" with pause/resume and refresh-now controls, as
 * one compact pill. The dot is green while polling and grey while paused; the text says
 * which, so the state never rests on colour.
 */
export function AutoRefreshBar({
  updatedAt,
  intervalMs,
  enabled,
  onToggle,
  onRefresh,
  refreshing,
  className,
}: AutoRefreshBarProps) {
  const t = useTranslations('consoleLayout.refresh');
  return (
    <div
      className={cn(
        'bg-card inline-flex max-w-full items-center gap-1 rounded-lg border py-1 ps-3 pe-1 text-xs',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-2 shrink-0 rounded-full',
          enabled ? 'bg-success ring-success/20 ring-4' : 'bg-control',
        )}
      />
      <span className="text-muted-foreground ms-1.5 me-1 truncate tabular-nums">
        {updatedAt > 0 ? t('updatedAt', { time: formatTime(updatedAt, true) }) : null}
        {updatedAt > 0 ? ' · ' : null}
        {enabled ? t('every', { seconds: Math.round(intervalMs / 1000) }) : t('paused')}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-pressed={!enabled}
        aria-label={enabled ? t('pause') : t('resume')}
        title={enabled ? t('pause') : t('resume')}
        onClick={onToggle}
        className="size-7"
      >
        {enabled ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('refreshNow')}
        title={t('refreshNow')}
        disabled={refreshing}
        onClick={onRefresh}
        className="size-7"
      >
        <RefreshCwIcon className={cn(refreshing && 'animate-spin')} aria-hidden="true" />
      </Button>
    </div>
  );
}
