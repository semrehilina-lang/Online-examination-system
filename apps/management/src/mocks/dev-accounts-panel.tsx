'use client';

import { DEV_PASSWORD, DEV_TOTP_CODE, devAccounts } from '@oes/mocks/dev-accounts';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@oes/ui';

/** Development sign-in helper. Loaded only when the mock API runs (see enable-mocking.ts). */
export default function DevAccountsPanel({
  onUse,
}: {
  onUse: (identifier: string, password: string) => void;
}) {
  const accounts = devAccounts.filter((a) => a.portal === 'MANAGEMENT');
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-base">Development accounts</CardTitle>
        <CardDescription>
          Mock API only. Password <span className="font-mono">{DEV_PASSWORD}</span>, MFA code{' '}
          <span className="font-mono">{DEV_TOTP_CODE}</span>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-border">
          {accounts.map((account) => (
            <li key={account.identifier} className="flex items-center justify-between gap-3 py-2">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">{account.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {account.description}
                  {account.mfa ? ' · MFA' : ''}
                </span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Use ${account.name}, ${account.description}`}
                onClick={() => onUse(account.identifier, DEV_PASSWORD)}
              >
                Use
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
