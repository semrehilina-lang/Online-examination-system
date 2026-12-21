import { createApiClient } from '@oes/contracts/client';
import { DEV_PASSWORD, DEV_TOTP_CODE } from '@oes/mocks/dev-accounts';
import { setupMockServer } from '@oes/mocks/node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '@/lib/api';
import { LoginForm } from './login-form';

const BASE = 'http://management.test';
const { server, stores } = setupMockServer([{ baseUrl: BASE, audience: 'MANAGEMENT' }]);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => stores.forEach((s) => s.reset()));
afterAll(() => server.close());

function renderForm() {
  const onSignedIn = vi.fn();
  const client = createApiClient({ baseUrl: BASE });
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const view = render(
    <ApiProvider client={client}>
      <QueryClientProvider client={queryClient}>
        <LoginForm onSignedIn={onSignedIn} />
      </QueryClientProvider>
    </ApiProvider>,
  );
  return { onSignedIn, user: userEvent.setup(), ...view };
}

describe('LoginForm', () => {
  it('shows inline errors for empty fields without calling the API', async () => {
    const { user, onSignedIn } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your email or username')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(screen.getByLabelText(/Email or username/)).toHaveAttribute('aria-invalid', 'true');
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('signs in a teacher without MFA', async () => {
    const { user, onSignedIn } = renderForm();
    await user.type(screen.getByLabelText(/Email or username/), 'j.njoroge@greenfield.example');
    await user.type(screen.getByLabelText(/Password/), DEV_PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
    expect(onSignedIn.mock.calls[0]![0].user.displayName).toBe('Joseph Njoroge');
  });

  it('reports wrong credentials and clears the password', async () => {
    const { user } = renderForm();
    await user.type(screen.getByLabelText(/Email or username/), 'j.njoroge@greenfield.example');
    await user.type(screen.getByLabelText(/Password/), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/is not correct/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/)).toHaveValue('');
  });

  it('refuses a student on the Management Portal', async () => {
    const { user } = renderForm();
    await user.type(screen.getByLabelText(/Email or username/), 'abel.girma@highland.example');
    await user.type(screen.getByLabelText(/Password/), DEV_PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/cannot use the Management Portal/)).toBeInTheDocument();
  });

  it('asks an admin for the MFA code, rejects a wrong one, then signs in', async () => {
    const { user, onSignedIn } = renderForm();
    await user.type(screen.getByLabelText(/Email or username/), 'admin@greenfield.example');
    await user.type(screen.getByLabelText(/Password/), DEV_PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const code = await screen.findByLabelText(/Verification code/);
    expect(code).toHaveFocus();
    await user.type(code, '12');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(
      await screen.findByText(/Enter the 6-digit code/, {
        selector: '[role=alert], [role=alert] *',
      }),
    ).toBeInTheDocument();
    await user.clear(code);
    await user.type(code, '000000');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText(/That code is not correct/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Verification code/), DEV_TOTP_CODE);
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
    expect(onSignedIn.mock.calls[0]![0].mfaVerifiedAt).not.toBeNull();
  });

  it('has no axe violations', async () => {
    const { container } = renderForm();
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
