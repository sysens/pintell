import type { AccountType } from '@pintell/contracts';
import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperTitle,
} from '@pintell/ui';
import { CheckIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

/** The middle step: choosing the account type, then the company's or the expert's details. */
const DETAILS_STEP = { company: 'organization', expert: 'expert' } as const;

/** The registration route's steps, 1-based: which one the member is on. */
export type RegistrationStep = 1 | 2 | 3;

/**
 * Account → account type, organization or expert details → operator review,
 * on ReUI's Stepper. The middle step names what the chosen account type asks
 * for (`accountType`; before the choice, the choice itself). It shows where
 * the member is, it does not navigate, so the steps are a labelled list rather
 * than ReUI's tabs; each step's state is spelled out for screen readers.
 */
export async function RegistrationProgress({
  current,
  accountType = null,
}: {
  current: RegistrationStep;
  accountType?: AccountType | null;
}) {
  const t = await getTranslations('webAuth.progress');
  const steps = [
    'account',
    accountType === null ? 'choice' : DETAILS_STEP[accountType],
    'review',
  ] as const;
  return (
    <section aria-labelledby="registration-progress" className="w-full">
      <h2 id="registration-progress" className="sr-only">
        {t('label')}
      </h2>
      <Stepper
        value={current}
        role="list"
        aria-orientation={undefined}
        aria-labelledby="registration-progress"
        className="group/stepper-nav flex"
      >
        {steps.map((step, index) => {
          const number = index + 1;
          const state =
            number < current ? t('completed') : number === current ? t('current') : t('upcoming');
          return (
            <StepperItem
              key={step}
              step={number}
              role="listitem"
              aria-current={number === current ? 'step' : undefined}
              className="relative flex-1 flex-col! items-start"
            >
              <div className="flex flex-col items-start gap-2.5 pr-3">
                <StepperIndicator className="data-[state=inactive]:border-border-strong data-[state=inactive]:bg-background data-[state=inactive]:text-muted-foreground data-[state=active]:ring-primary/15 size-8 border text-sm font-semibold data-[state=active]:ring-4">
                  {number < current ? (
                    <CheckIcon aria-hidden="true" className="size-4" strokeWidth={2.5} />
                  ) : (
                    number
                  )}
                </StepperIndicator>
                <div className="flex flex-col gap-1">
                  <StepperTitle className="text-heading group-data-[state=inactive]/step:text-muted-foreground font-sans text-sm leading-snug font-semibold">
                    {t(step)}
                    <span className="sr-only">: {state}</span>
                  </StepperTitle>
                  <StepperDescription className="hidden text-xs leading-snug sm:block">
                    {t(`${step}Hint`)}
                  </StepperDescription>
                </div>
              </div>
              {number < steps.length ? (
                <StepperSeparator className="group-data-[state=completed]/step:bg-primary bg-border absolute top-4 left-10 m-0 w-[calc(100%-3rem)] group-data-[orientation=horizontal]/stepper-nav:flex-none" />
              ) : null}
            </StepperItem>
          );
        })}
      </Stepper>
    </section>
  );
}
