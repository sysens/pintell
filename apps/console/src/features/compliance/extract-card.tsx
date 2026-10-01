'use client';

import { EXTRACTION_LAYERS, type ComplianceStatus, type ExtractionLayer } from '@pintell/contracts';
import { Checkbox, Input, Label, Switch } from '@pintell/ui';
import { PlayIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import type { Formatters } from '@/lib/format/use-format';

import { batchBody, oneNoticeBody } from './extract-form';
import { useExtract } from './use-extract';

function LayerChoice({
  status,
  value,
  onChange,
}: {
  status: ComplianceStatus;
  value: readonly ExtractionLayer[];
  onChange: (layers: ExtractionLayer[]) => void;
}) {
  const t = useTranslations('consolePipeline.compliance.extract');
  const tLayer = useTranslations('enums.extractionLayer');
  const tValue = useTranslations('consoleLayout.value');
  const id = useId();
  const configured = status.layers.filter((item) => item.enabled).map((item) => item.layer);
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-xs font-semibold">{t('layers')}</legend>
      {EXTRACTION_LAYERS.map((layer) => {
        const optionId = `${id}-${layer}`;
        return (
          <div key={layer} className="flex items-center gap-2">
            <Checkbox
              id={optionId}
              checked={value.includes(layer)}
              onCheckedChange={(state) => {
                onChange(
                  EXTRACTION_LAYERS.filter((item) =>
                    item === layer ? state === true : value.includes(item),
                  ),
                );
              }}
            />
            <Label htmlFor={optionId} className="text-sm font-normal">
              <span className="font-mono text-xs font-semibold">{layer}</span>
              {tLayer(layer)}
              {configured.includes(layer) ? null : (
                <span className="text-muted-foreground text-xs">{t('layerOff')}</span>
              )}
            </Label>
          </div>
        );
      })}
      <p className="text-muted-foreground text-xs">
        {t('layersHint', {
          layers: configured.length === 0 ? tValue('empty') : configured.join(', '),
        })}
      </p>
    </fieldset>
  );
}

function ForceSwitch({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  const t = useTranslations('consolePipeline.compliance.extract');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
        <Label htmlFor={id} className="text-sm">
          {t('force')}
        </Label>
      </div>
      <p className="text-muted-foreground text-xs">{t('forceHint')}</p>
    </div>
  );
}

function FormSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-heading text-sm font-bold">{heading}</h3>
      {children}
    </section>
  );
}

interface FormProps {
  status: ComplianceStatus;
  format: Formatters;
  onQueued: () => void;
}

function OneNoticeForm({ status, onQueued }: FormProps) {
  const t = useTranslations('consolePipeline.compliance.extract');
  const inputId = useId();
  const hintId = useId();
  const [noticeText, setNoticeText] = useState('');
  const [layers, setLayers] = useState<ExtractionLayer[]>([]);
  const [force, setForce] = useState(false);
  const extract = useExtract(onQueued);
  const result = oneNoticeBody(noticeText, layers, force);
  const invalid = !result.ok && noticeText.trim() !== '';
  const layerText = layers.length === 0 ? t('layersDefault') : layers.join(', ');
  const noticeId = noticeText.trim();

  return (
    <FormSection heading={t('one.heading')}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={inputId} className="text-xs">
          {t('one.noticeId')}
        </Label>
        <Input
          id={inputId}
          value={noticeText}
          maxLength={64}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('one.placeholder')}
          aria-invalid={invalid}
          aria-describedby={hintId}
          className="h-8 w-56 font-mono text-xs"
          onChange={(event) => {
            setNoticeText(event.target.value);
          }}
        />
        <p
          id={hintId}
          className={invalid ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}
        >
          {invalid ? t('one.invalid') : t('one.hint')}
        </p>
      </div>
      <LayerChoice status={status} value={layers} onChange={setLayers} />
      <ForceSwitch checked={force} onChange={setForce} />
      <div>
        <ConfirmActionButton
          mutation={extract}
          variables={result.ok ? result.body : {}}
          disabled={!result.ok}
          destructive={force}
          icon={<PlayIcon aria-hidden="true" />}
          label={t('one.button')}
          title={t('one.confirmTitle', { noticeId })}
          description={
            force
              ? t('one.confirmBodyForce', { layers: layerText })
              : t('one.confirmBody', { layers: layerText })
          }
        />
      </div>
    </FormSection>
  );
}

function BatchForm({ status, format, onQueued }: FormProps) {
  const t = useTranslations('consolePipeline.compliance.extract');
  const inputId = useId();
  const hintId = useId();
  const [limitText, setLimitText] = useState('');
  const [layers, setLayers] = useState<ExtractionLayer[]>([]);
  const [force, setForce] = useState(false);
  const extract = useExtract(onQueued);
  const result = batchBody(limitText, layers, force);
  const layerText = layers.length === 0 ? t('layersDefault') : layers.join(', ');
  const limit = result.ok ? (result.body.limit ?? status.batchSize) : status.batchSize;
  const nothingPending = status.active.pending === 0 && !force;
  // One press reads one batch: the dialog promises that, not the whole queue.
  const values = {
    count: force ? limit : Math.min(limit, status.active.pending),
    layers: layerText,
  };

  return (
    <FormSection heading={t('batch.heading')}>
      <p className="text-muted-foreground text-xs">
        {t('batch.description', {
          pending: format.number(status.active.pending),
          batch: format.number(status.batchSize),
        })}
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={inputId} className="text-xs">
          {t('batch.limit')}
        </Label>
        <Input
          id={inputId}
          value={limitText}
          inputMode="numeric"
          autoComplete="off"
          placeholder={format.number(status.batchSize)}
          aria-invalid={!result.ok}
          aria-describedby={hintId}
          className="h-8 w-32 tabular-nums"
          onChange={(event) => {
            setLimitText(event.target.value);
          }}
        />
        <p
          id={hintId}
          className={result.ok ? 'text-muted-foreground text-xs' : 'text-destructive text-xs'}
        >
          {result.ok ? t('batch.limitHint') : t('batch.limitInvalid')}
        </p>
      </div>
      <LayerChoice status={status} value={layers} onChange={setLayers} />
      <ForceSwitch checked={force} onChange={setForce} />
      <div className="flex flex-wrap items-center gap-3">
        <ConfirmActionButton
          mutation={extract}
          variables={result.ok ? result.body : {}}
          disabled={!result.ok || nothingPending}
          destructive={force}
          icon={<PlayIcon aria-hidden="true" />}
          label={t('batch.button')}
          title={t('batch.confirmTitle')}
          description={force ? t('batch.confirmBodyForce', values) : t('batch.confirmBody', values)}
        />
        {nothingPending ? (
          <p className="text-muted-foreground text-xs">{t('batch.nothingPending')}</p>
        ) : null}
      </div>
    </FormSection>
  );
}

/** Manual extraction: one notice by id, or the next batch of unread open notices. */
export function ExtractCard(props: FormProps) {
  const t = useTranslations('consolePipeline.compliance.extract');
  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="grid gap-6 lg:grid-cols-2"
    >
      <OneNoticeForm {...props} />
      <BatchForm {...props} />
    </SectionCard>
  );
}
