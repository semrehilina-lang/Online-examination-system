import { zodResolver } from '@hookform/resolvers/zod';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { Button } from './button';
import { FormField, Input } from './form-controls';

const schema = z.object({
  email: z.email('Enter a valid email address'),
  name: z.string().min(2, 'Enter at least 2 characters'),
});

function ExampleForm({
  onSubmit,
}: {
  onSubmit: (values: z.infer<typeof schema>) => Promise<void>;
}) {
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', name: '' },
  });
  const { errors, isSubmitting } = form.formState;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FormField label="Email" error={errors.email?.message} required>
        {(field) => <Input {...field} type="email" {...form.register('email')} />}
      </FormField>
      <FormField
        label="Name"
        error={errors.name?.message}
        description="As it appears on the certificate"
      >
        {(field) => <Input {...field} {...form.register('name')} />}
      </FormField>
      <Button type="submit" loading={isSubmitting}>
        Save
      </Button>
    </form>
  );
}

describe('FormField with React Hook Form and Zod', () => {
  it('shows inline errors linked to the inputs and does not submit invalid data', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ExampleForm onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const email = screen.getByLabelText(/Email/);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Enter a valid email address');
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
      'As it appears on the certificate Enter at least 2 characters',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits valid data and disables the button while pending', async () => {
    let resolve: () => void = () => {};
    const onSubmit = vi.fn(
      (_values: z.infer<typeof schema>) => new Promise<void>((r) => (resolve = r)),
    );
    render(<ExampleForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/Email/), 'ruth@greenfield.example');
    await userEvent.type(screen.getByLabelText('Name'), 'Ruth');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ email: 'ruth@greenfield.example', name: 'Ruth' });
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await act(async () => resolve());
  });

  it('has no axe violations', async () => {
    const { container } = render(<ExampleForm onSubmit={vi.fn()} />);
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
