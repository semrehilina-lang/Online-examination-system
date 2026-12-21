import { createApiClient } from '@oes/contracts/client';
import { DEV_PASSWORD } from '@oes/mocks/dev-accounts';
import { setupMockServer } from '@oes/mocks/node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '@/lib/api';
import { LoginForm } from './login-form';

const BASE = 'http://student.test';
const { server, stores } = setupMockServer([{ baseUrl: BASE, audience: 'STUDENT' }]);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => stores.forEach((s) => s.reset()));
afterAll(() => server.close());

function renderForm() {
  const onSignedIn = vi.fn();
  render(
    <ApiProvider client={createApiClient({ baseUrl: BASE })}>
      <QueryClientProvider client={new QueryClient()}>
        <LoginForm onSignedIn={onSignedIn} />
      </QueryClientProvider>
    </ApiProvider>,
  );
  return { onSignedIn, user: userEvent.setup() };
}

async function signIn(identifier: string) {
  const { user, onSignedIn } = renderForm();
  await user.type(screen.getByLabelText(/Email or username/), identifier);
  await user.type(screen.getByLabelText(/Password/), DEV_PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  return onSignedIn;
}

describe('Student LoginForm', () => {
  it('signs in a student with a username and no email', async () => {
    const onSignedIn = await signIn('s-104233.greenfield');
    await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
    expect(onSignedIn.mock.calls[0]![0].audience).toBe('STUDENT');
  });

  it('sends staff to the Management Portal', async () => {
    await signIn('j.njoroge@greenfield.example');
    expect(await screen.findByText(/sign in at the Management Portal/)).toBeInTheDocument();
  });
});
