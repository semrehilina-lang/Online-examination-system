'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  endpoints,
  type ErrorCode,
  loginBody,
  type LoginBody,
  mfaVerifyBody,
  type SessionInfo,
} from '@oes/contracts';
import { isApiError } from '@oes/contracts/client';
import { Button, FormField, Input, Notice } from '@oes/ui';
import { useMutation } from '@tanstack/react-query';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { useApi } from '@/lib/api';

const { identity } = endpoints;

const codeForm = mfaVerifyBody.pick({ code: true });
type CodeForm = z.infer<typeof codeForm>;

/** Plain messages for the codes sign-in can return. */
const messages: Partial<Record<ErrorCode, string>> = {
  INVALID_CREDENTIALS: 'The email, username or password is not correct.',
  ACCOUNT_DISABLED: 'This account is disabled. Contact your institution’s administrator.',
  PORTAL_NOT_AVAILABLE:
    'This account has no student place here. Staff and teachers sign in at the Management Portal.',
  RATE_LIMITED: 'Too many attempts. Wait a few minutes, then try again.',
  MFA_INVALID: 'That code is not correct. Check your authenticator app and try again.',
  MFA_CHALLENGE_EXPIRED: 'The verification step expired. Sign in again.',
  SERVICE_UNAVAILABLE: 'The service cannot be reached. Check your connection and try again.',
};

function messageFor(error: unknown): string {
  if (isApiError(error)) return messages[error.code] ?? error.problem.detail ?? error.problem.title;
  return 'Something went wrong. Try again.';
}

export interface LoginFormProps {
  onSignedIn: (session: SessionInfo) => void;
  /** Development helper slot (mock API only). */
  devPanel?: (fill: (identifier: string, password: string) => void) => React.ReactNode;
}

export function LoginForm({ onSignedIn, devPanel }: LoginFormProps) {
  const api = useApi();
  const [challengeId, setChallengeId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const codeRef = React.useRef<HTMLInputElement | null>(null);

  const credentials = useForm<LoginBody>({
    resolver: zodResolver(loginBody),
    defaultValues: { identifier: '', password: '' },
  });
  const mfa = useForm<CodeForm>({ resolver: zodResolver(codeForm), defaultValues: { code: '' } });

  const login = useMutation({
    mutationFn: (body: LoginBody) => api.request(identity.login, { body }),
    onMutate: () => setNotice(null),
    onSuccess: (result) => {
      if (result.status === 'AUTHENTICATED') {
        onSignedIn(result.session);
      } else {
        setChallengeId(result.challengeId);
        mfa.reset({ code: '' });
      }
    },
    onError: (error) => {
      setNotice(messageFor(error));
      credentials.resetField('password');
    },
  });

  const verify = useMutation({
    mutationFn: (code: string) =>
      api.request(identity.verifyMfa, { body: { challengeId: challengeId ?? '', code } }),
    onMutate: () => setNotice(null),
    onSuccess: onSignedIn,
    onError: (error) => {
      setNotice(messageFor(error));
      if (
        isApiError(error) &&
        (error.code === 'MFA_CHALLENGE_EXPIRED' || error.code === 'RATE_LIMITED')
      ) {
        setChallengeId(null);
        credentials.resetField('password');
      } else {
        mfa.reset({ code: '' });
        codeRef.current?.focus();
      }
    },
  });

  React.useEffect(() => {
    if (challengeId) codeRef.current?.focus();
  }, [challengeId]);

  const noticeBlock = notice ? (
    <Notice tone="danger" title="Could not sign in">
      {notice}
    </Notice>
  ) : null;

  if (challengeId) {
    const { ref, ...codeField } = mfa.register('code');
    return (
      <form
        noValidate
        aria-labelledby="mfa-heading"
        className="flex flex-col gap-5"
        onSubmit={mfa.handleSubmit(({ code }) => verify.mutate(code))}
      >
        <div className="flex flex-col gap-1">
          <h2 id="mfa-heading" className="text-xl">
            Two-step verification
          </h2>
          <p className="text-sm text-muted-foreground">
            Enter the 6-digit code from your authenticator app.
          </p>
        </div>
        {noticeBlock}
        <FormField label="Verification code" required error={mfa.formState.errors.code?.message}>
          {(control) => (
            <Input
              {...control}
              {...codeField}
              ref={(el) => {
                ref(el);
                codeRef.current = el;
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="font-mono tracking-widest"
            />
          )}
        </FormField>
        <div className="flex flex-col gap-2">
          <Button type="submit" loading={verify.isPending} disabled={verify.isPending}>
            Verify
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setChallengeId(null);
              setNotice(null);
            }}
          >
            Back to sign in
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        noValidate
        aria-labelledby="login-heading"
        className="flex flex-col gap-5"
        onSubmit={credentials.handleSubmit((body) => login.mutate(body))}
      >
        <h2 id="login-heading" className="text-xl">
          Sign in
        </h2>
        {noticeBlock}
        <FormField
          label="Email or username"
          required
          error={credentials.formState.errors.identifier?.message}
        >
          {(control) => (
            <Input
              {...control}
              {...credentials.register('identifier')}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
          )}
        </FormField>
        <FormField label="Password" required error={credentials.formState.errors.password?.message}>
          {(control) => (
            <Input
              {...control}
              {...credentials.register('password')}
              type="password"
              autoComplete="current-password"
            />
          )}
        </FormField>
        <Button type="submit" loading={login.isPending} disabled={login.isPending}>
          Sign in
        </Button>
      </form>
      {devPanel?.((identifier, password) => {
        credentials.setValue('identifier', identifier, { shouldValidate: true });
        credentials.setValue('password', password, { shouldValidate: true });
        setNotice(null);
      })}
    </div>
  );
}
