'use client';

import { Button } from '@pintell/ui';

import { useConsent } from '@/components/providers/consent-provider';

export interface ConsentControlLabels {
  granted: string;
  denied: string;
  unset: string;
  unavailable: string;
  doNotTrack: string;
  allow: string;
  deny: string;
}

/** Where a visitor reviews and changes the usage-statistics choice made in the banner. */
export function ConsentControls({ labels }: { labels: ConsentControlLabels }) {
  const { available, doNotTrack, state, decide } = useConsent();
  if (!available) {
    return <p className="text-muted-foreground text-sm">{labels.unavailable}</p>;
  }
  if (doNotTrack) {
    return <p className="text-muted-foreground text-sm">{labels.doNotTrack}</p>;
  }
  const status =
    state === 'granted' ? labels.granted : state === 'denied' ? labels.denied : labels.unset;
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm">
        {status}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={state === 'granted' ? 'outline' : 'default'}
          disabled={state === 'granted'}
          onClick={() => {
            decide('granted');
          }}
        >
          {labels.allow}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={state === 'denied'}
          onClick={() => {
            decide('denied');
          }}
        >
          {labels.deny}
        </Button>
      </div>
    </div>
  );
}
