import * as React from 'react';
import { cn } from '../lib/cn';

/**
 * Logo mark: a seal with an open book. Uses currentColor so callers choose the token:
 * Deep Red (`text-primary`) on ivory, the rose tint (`text-sidebar-accent`) on Ink Black.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('size-8', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="16" cy="16" r="14" />
      <path d="M8 11.5c2.8-1 5.5-.7 8 1 2.5-1.7 5.2-2 8-1v10c-2.8-1-5.5-.7-8 1-2.5-1.7-5.2-2-8-1z" />
      <path d="M16 12.5v10" />
    </svg>
  );
}

export function Wordmark({ className, subtitle }: { className?: string; subtitle?: string }) {
  return (
    <span className={cn('flex flex-col leading-tight', className)}>
      <span className="font-display text-lg font-semibold">Examinations</span>
      {subtitle ? <span className="text-xs opacity-80">{subtitle}</span> : null}
    </span>
  );
}

/** First focusable element on every page. */
export function SkipLink({ href = '#main-content' }: { href?: string }) {
  return (
    <a
      href={href}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-foreground focus:shadow-popover"
    >
      Skip to main content
    </a>
  );
}
