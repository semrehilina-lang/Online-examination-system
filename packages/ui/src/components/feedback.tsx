'use client';

import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock,
  Info,
  type LucideIcon,
  RotateCw,
  TriangleAlert,
} from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';
import { Button } from './button';

/** Placeholder block shown while data loads. Decorative: screen readers get the busy region instead. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-control bg-surface-sunken', className)}
      {...props}
    />
  );
}

/** Wraps skeletons so assistive technology hears one "Loading" message. */
export function LoadingRegion({
  label = 'Loading',
  children,
  className,
}: {
  label?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  /** Explains the next step. */
  description: React.ReactNode;
  /** One action, e.g. a Button. */
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon = CircleDashed,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-border px-6 py-12 text-center',
        className,
      )}
    >
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-surface-sunken text-muted-foreground">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h2 className="font-display text-lg text-foreground">{title}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  /** Plain message; never stack traces. */
  message: React.ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  requestId?: string;
  className?: string;
}

export function ErrorState({
  title = 'This could not be loaded',
  message,
  onRetry,
  retrying,
  requestId,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-card border border-border bg-surface px-6 py-12 text-center',
        className,
      )}
    >
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-danger/12 text-danger">
        <CircleAlert className="size-6" aria-hidden="true" />
      </span>
      <h2 className="font-display text-lg text-foreground">{title}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{message}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} loading={retrying}>
          <RotateCw aria-hidden="true" />
          Try again
        </Button>
      ) : null}
      {requestId ? (
        <p className="font-mono text-xs text-muted-foreground">Reference: {requestId}</p>
      ) : null}
    </div>
  );
}

export type StatusTone =
  'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'pending' | 'blocked';

const toneStyles: Record<StatusTone, { className: string; icon: LucideIcon }> = {
  neutral: { className: 'border-border bg-surface-sunken text-foreground', icon: CircleDot },
  info: { className: 'border-info/40 bg-info/10 text-info', icon: Info },
  success: { className: 'border-success/40 bg-success/10 text-success', icon: CircleCheck },
  warning: { className: 'border-warning/40 bg-warning/10 text-warning', icon: TriangleAlert },
  danger: { className: 'border-danger/40 bg-danger/10 text-danger', icon: CircleAlert },
  pending: { className: 'border-border bg-surface text-muted-foreground', icon: Clock },
  blocked: { className: 'border-danger/40 bg-danger/10 text-danger', icon: Ban },
};

export interface StatusBadgeProps {
  tone: StatusTone;
  /** The word. Status always pairs colour with an icon and a word. */
  label: string;
  icon?: LucideIcon;
  className?: string;
}

export function StatusBadge({ tone, label, icon, className }: StatusBadgeProps) {
  const style = toneStyles[tone];
  const Icon = icon ?? style.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        style.className,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

/** Neutral tag for roles, categories and counts (not a status). */
export function Tag({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** Inline notice inside a page or form. */
export function Notice({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: Exclude<StatusTone, 'pending' | 'blocked' | 'neutral'>;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const style = toneStyles[tone];
  const Icon = style.icon;
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'note'}
      className={cn(
        'flex gap-3 rounded-card border bg-surface p-4 text-sm text-foreground',
        style.className,
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="flex flex-col gap-1 text-foreground">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}
