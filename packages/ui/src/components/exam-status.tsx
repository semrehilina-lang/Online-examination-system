'use client';

import {
  AArrowDown,
  AArrowUp,
  CloudOff,
  CloudUpload,
  LoaderCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';
import { Button } from './button';

export type TimerTone = 'neutral' | 'warning' | 'danger';

/** Ink by default, warning at 5 minutes, danger at 1 minute (AGENTS.md Exam Player rules). */
export function timerTone(remainingMs: number): TimerTone {
  if (remainingMs <= 60_000) return 'danger';
  if (remainingMs <= 5 * 60_000) return 'warning';
  return 'neutral';
}

/** `1:02:03` above an hour, `12:34` below. Never negative. */
export function formatRemaining(remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return h > 0 ? `${h}:${mm}:${String(s).padStart(2, '0')}` : `${mm}:${String(s).padStart(2, '0')}`;
}

function spokenRemaining(remainingMs: number): string {
  const minutes = Math.ceil(remainingMs / 60_000);
  return minutes <= 1 ? 'One minute remaining' : `${minutes} minutes remaining`;
}

/**
 * Countdown display. The remaining time comes from the server-synced clock
 * (EXAMINATION_WORKFLOW.md 9.4); this component never trusts the device clock on its own.
 */
export function ExamTimer({ remainingMs, className }: { remainingMs: number; className?: string }) {
  const tone = timerTone(remainingMs);
  const [announcement, setAnnouncement] = React.useState('');
  const previousTone = React.useRef<TimerTone>(tone);
  React.useEffect(() => {
    if (tone !== previousTone.current) {
      previousTone.current = tone;
      if (tone !== 'neutral') setAnnouncement(spokenRemaining(remainingMs));
    }
  }, [tone, remainingMs]);
  return (
    <div
      role="timer"
      data-tone={tone}
      className={cn(
        'inline-flex items-center gap-2 rounded-control border px-3 py-1 font-mono text-base font-semibold tabular-nums',
        tone === 'neutral' && 'border-border text-foreground',
        tone === 'warning' && 'border-warning bg-warning/5 text-warning',
        tone === 'danger' && 'border-danger bg-danger/10 text-danger',
        className,
      )}
    >
      <span className="sr-only">Time remaining:</span>
      <time dateTime={`PT${Math.max(0, Math.ceil(remainingMs / 1000))}S`}>
        {formatRemaining(remainingMs)}
      </time>
      {tone !== 'neutral' ? (
        <span className="font-sans text-xs font-medium">
          {tone === 'danger' ? 'Last minute' : 'Under 5 min'}
        </span>
      ) : null}
      <span className="sr-only" aria-live="assertive">
        {announcement}
      </span>
    </div>
  );
}

export type ConnectionState = 'online' | 'reconnecting' | 'offline';
export type SaveState = 'saved' | 'saving' | 'unsaved';

/** Connection and save state for the Exam Player top bar. Icon and word, never colour alone. */
export function ConnectionIndicator({
  connection,
  save,
  pendingCount = 0,
  className,
}: {
  connection: ConnectionState;
  save: SaveState;
  pendingCount?: number;
  className?: string;
}) {
  const connectionView = {
    online: { icon: Wifi, label: 'Online', className: 'text-foreground' },
    reconnecting: { icon: LoaderCircle, label: 'Reconnecting', className: 'text-muted-foreground' },
    offline: { icon: WifiOff, label: 'Offline', className: 'text-foreground' },
  }[connection];
  const saveView = {
    saved: { icon: CloudUpload, label: 'All answers saved' },
    saving: { icon: LoaderCircle, label: 'Saving…' },
    unsaved: {
      icon: CloudOff,
      label: `${pendingCount} answer${pendingCount === 1 ? '' : 's'} not saved yet`,
    },
  }[save];
  const ConnIcon = connectionView.icon;
  const SaveIcon = saveView.icon;
  return (
    <div
      className={cn('flex items-center gap-3 text-sm', className)}
      role="status"
      aria-live="polite"
    >
      <span className={cn('inline-flex items-center gap-1.5', connectionView.className)}>
        <ConnIcon
          className={cn('size-4', connection === 'reconnecting' && 'animate-spin')}
          aria-hidden="true"
        />
        <span>{connectionView.label}</span>
      </span>
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <SaveIcon
          className={cn('size-4', save === 'saving' && 'animate-spin')}
          aria-hidden="true"
        />
        <span>{saveView.label}</span>
      </span>
    </div>
  );
}

export const TEXT_SIZES = [16, 18, 20, 22, 24] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** Question text size control, 16 to 24 px (AGENTS.md). */
export function TextSizeControl({
  value,
  onChange,
}: {
  value: TextSize;
  onChange: (size: TextSize) => void;
}) {
  const index = TEXT_SIZES.indexOf(value);
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Text size">
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label="Smaller text"
        disabled={index <= 0}
        onClick={() => onChange(TEXT_SIZES[index - 1] ?? value)}
      >
        <AArrowDown aria-hidden="true" />
      </Button>
      <span className="w-12 text-center text-sm tabular-nums" aria-live="polite">
        {value}px
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label="Larger text"
        disabled={index >= TEXT_SIZES.length - 1}
        onClick={() => onChange(TEXT_SIZES[index + 1] ?? value)}
      >
        <AArrowUp aria-hidden="true" />
      </Button>
    </div>
  );
}
