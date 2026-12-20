'use client';

import { Check, ChevronsUpDown, LogOut } from 'lucide-react';
import * as React from 'react';
import { Button } from '../components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/dropdown-menu';
import { cn } from '../lib/cn';

export interface ContextOption {
  key: string;
  label: string;
  description?: string;
  /** Unavailable contexts (for example a suspended institution) are shown but not selectable. */
  disabledReason?: string;
}

/**
 * Institution switcher. A user with memberships in several institutions picks the institution
 * first; the navigation changes with it (ROLE_PERMISSION_MATRIX.md section 9).
 */
export function ContextSwitcher({
  label = 'Switch institution',
  options,
  currentKey,
  onSelect,
  tone = 'default',
  className,
}: {
  label?: string;
  options: ContextOption[];
  currentKey: string | undefined;
  onSelect: (key: string) => void;
  tone?: 'default' | 'sidebar';
  className?: string;
}) {
  const current = options.find((o) => o.key === currentKey);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex w-full min-w-0 items-center gap-2 rounded-control border px-3 py-2 text-left text-sm',
            tone === 'sidebar'
              ? 'border-sidebar-hover bg-sidebar text-sidebar-foreground hover:bg-sidebar-hover'
              : 'border-border bg-surface text-foreground hover:bg-surface-sunken',
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 flex-col">
            {/* Visible text stays part of the accessible name (WCAG 2.5.3). */}
            <span className="sr-only">{label}. Current: </span>
            <span className="truncate font-medium">{current?.label ?? 'Choose…'}</span>
            {current?.description ? (
              <span
                className={cn(
                  'truncate text-xs',
                  tone === 'sidebar' ? 'text-sidebar-muted' : 'text-muted-foreground',
                )}
              >
                {current.description}
              </span>
            ) : null}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-80" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {options.map((option) => (
          <DropdownMenuItem
            key={option.key}
            disabled={option.disabledReason !== undefined}
            onSelect={() => onSelect(option.key)}
            className="items-start"
          >
            <span className="mt-0.5 inline-flex size-4 shrink-0">
              {option.key === currentKey ? (
                <Check className="text-primary" aria-hidden="true" />
              ) : null}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{option.label}</span>
              {option.disabledReason || option.description ? (
                <span className="truncate text-xs text-muted-foreground">
                  {option.disabledReason ?? option.description}
                </span>
              ) : null}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface UserMenuItem {
  key: string;
  label: string;
  icon?: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  onSelect: () => void;
}

export function UserMenu({
  name,
  detail,
  items = [],
  onSignOut,
  tone = 'default',
}: {
  name: string;
  detail?: string;
  items?: UserMenuItem[];
  onSignOut: () => void;
  tone?: 'default' | 'sidebar';
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={cn(
            'h-10 gap-2 px-2',
            tone === 'sidebar' && 'text-sidebar-foreground hover:bg-sidebar-hover',
          )}
        >
          <span className="sr-only">Account menu for </span>
          <span
            className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-surface-sunken text-xs font-semibold text-foreground"
            aria-hidden="true"
          >
            {initials}
          </span>
          <span className="sr-only md:not-sr-only md:max-w-40 md:truncate md:text-sm md:font-medium">
            {name}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5 text-sm font-normal text-foreground">
          <span className="font-semibold">{name}</span>
          {detail ? <span className="truncate text-xs text-muted-foreground">{detail}</span> : null}
        </DropdownMenuLabel>
        {items.length > 0 ? <DropdownMenuSeparator /> : null}
        {items.map((item) => (
          <DropdownMenuItem key={item.key} onSelect={item.onSelect}>
            {item.icon ? <item.icon aria-hidden={true} /> : null}
            {item.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
