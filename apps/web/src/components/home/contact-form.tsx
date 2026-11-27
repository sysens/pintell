'use client';

import { isApiRequestError } from '@pintell/api-client';
import { CONTACT_REQUEST_LIMITS, contactRequestBodySchema, ensureError } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Button, Input, Label, Textarea } from '@pintell/ui';
import { CircleCheckIcon } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';

import { useApiClient } from '@/lib/api/browser';

/** Every text of the form, translated on the server (`webHome.gate.form`). */
export interface ContactFormLabels {
  label: string;
  name: string;
  email: string;
  message: string;
  messageHint: string;
  trap: string;
  submit: string;
  sending: string;
  nameRequired: string;
  emailInvalid: string;
  failed: string;
  throttled: string;
  sentTitle: string;
  sentBody: string;
}

type Status = 'idle' | 'sending' | 'sent';

function field(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
}

/**
 * The contact form of the closed site's welcome page: a name, an address to
 * answer at and an optional description, sent to the API, which queues it for
 * the team's Telegram chat. Checked here with the API's own schema so a typo
 * is named next to its field; the API checks again and limits how often one
 * address may write.
 *
 * `website` is a trap for scripts that fill every input: it sits off-screen,
 * out of the tab order and hidden from assistive technology, and a value in it
 * makes the API drop the message.
 */
export function ContactForm({ locale, labels }: { locale: Locale; labels: ContactFormLabels }) {
  const api = useApiClient();
  const [status, setStatus] = useState<Status>('idle');
  const [invalid, setInvalid] = useState({ name: false, email: false });
  const [failure, setFailure] = useState<string | null>(null);

  async function send(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const parsed = contactRequestBodySchema.safeParse({
      name: field(data, 'name'),
      email: field(data, 'email').trim(),
      message: field(data, 'message'),
      locale,
      website: field(data, 'website'),
    });
    if (!parsed.success) {
      const fields = new Set(parsed.error.issues.map((issue) => issue.path[0]));
      setInvalid({ name: fields.has('name'), email: fields.has('email') });
      return;
    }
    setInvalid({ name: false, email: false });
    setFailure(null);
    setStatus('sending');
    try {
      await api.contact.send(parsed.data);
      setStatus('sent');
    } catch (caught) {
      const error = ensureError(caught);
      const throttled = isApiRequestError(error) && error.code === 'throttled';
      setFailure(throttled ? labels.throttled : labels.failed);
      setStatus('idle');
    }
  }

  function submit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    void send(event.currentTarget);
  }

  if (status === 'sent') {
    return (
      <div role="status" className="flex items-start gap-3">
        <CircleCheckIcon aria-hidden="true" className="text-success mt-0.5 size-5 shrink-0" />
        <div className="flex flex-col gap-1">
          <p className="text-heading text-sm font-semibold">{labels.sentTitle}</p>
          <p className="text-muted-foreground text-sm leading-relaxed">{labels.sentBody}</p>
        </div>
      </div>
    );
  }

  const sending = status === 'sending';
  return (
    <form noValidate aria-label={labels.label} onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="contact-name">{labels.name}</Label>
        <Input
          id="contact-name"
          name="name"
          autoComplete="name"
          required
          maxLength={CONTACT_REQUEST_LIMITS.name}
          aria-invalid={invalid.name}
          aria-describedby={invalid.name ? 'contact-name-error' : undefined}
          className="h-10"
        />
        {invalid.name ? (
          <p id="contact-name-error" className="text-destructive text-xs">
            {labels.nameRequired}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="contact-email">{labels.email}</Label>
        <Input
          id="contact-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={CONTACT_REQUEST_LIMITS.email}
          aria-invalid={invalid.email}
          aria-describedby={invalid.email ? 'contact-email-error' : undefined}
          className="h-10"
        />
        {invalid.email ? (
          <p id="contact-email-error" className="text-destructive text-xs">
            {labels.emailInvalid}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="contact-message">{labels.message}</Label>
        <Textarea
          id="contact-message"
          name="message"
          rows={4}
          maxLength={CONTACT_REQUEST_LIMITS.message}
          aria-describedby="contact-message-hint"
          className="min-h-24"
        />
        <p id="contact-message-hint" className="text-muted-foreground text-xs">
          {labels.messageHint}
        </p>
      </div>
      <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
        <label htmlFor="contact-website">{labels.trap}</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      {failure === null ? null : (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      )}
      <Button type="submit" size="lg" disabled={sending} className="w-full sm:w-fit">
        {sending ? labels.sending : labels.submit}
      </Button>
    </form>
  );
}
