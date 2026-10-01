import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { Button } from './button.js';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useZodForm,
} from './form.js';
import { Input } from './input.js';

const schema = z.object({
  email: z.email('Enter a valid e-mail address'),
  seats: z.coerce.number<string>().int().min(1, 'At least one seat'),
});

function InviteForm({ onValid }: { onValid: (value: z.output<typeof schema>) => void }) {
  const form = useZodForm(schema, { defaultValues: { email: '', seats: '1' } });
  return (
    <Form {...form}>
      <form onSubmit={(event) => void form.handleSubmit(onValid)(event)}>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormDescription>Work address</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="seats"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Seats</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Invite</Button>
      </form>
    </Form>
  );
}

describe('Form with useZodForm', () => {
  it('labels controls and reports schema errors on the fields', async () => {
    const onValid = vi.fn();
    render(<InviteForm onValid={onValid} />);

    const email = screen.getByLabelText('E-mail');
    expect(email.getAttribute('aria-invalid')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByText('Enter a valid e-mail address')).toBeTruthy();
    expect(email.getAttribute('aria-invalid')).toBe('true');
    const describedBy = email.getAttribute('aria-describedby') ?? '';
    const message = screen.getByText('Enter a valid e-mail address');
    expect(describedBy.split(' ')).toContain(message.id);
    expect(onValid).not.toHaveBeenCalled();
  });

  it('passes the parsed output to the submit handler', async () => {
    const onValid = vi.fn();
    render(<InviteForm onValid={onValid} />);

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'pm@example.org' } });
    fireEvent.change(screen.getByLabelText('Seats'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    await waitFor(() => {
      expect(onValid).toHaveBeenCalledTimes(1);
    });
    expect(onValid.mock.calls[0]?.[0]).toEqual({ email: 'pm@example.org', seats: 3 });
  });
});
