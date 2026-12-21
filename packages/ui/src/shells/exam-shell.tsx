'use client';

import * as React from 'react';
import { SkipLink } from '../components/brand';
import {
  ConnectionIndicator,
  type ConnectionState,
  ExamTimer,
  type SaveState,
  TextSizeControl,
  type TextSize,
} from '../components/exam-status';

export interface ExamShellProps {
  examTitle: string;
  /** Omit before the attempt starts (no timer on the sign-in and instruction screens). */
  remainingMs?: number;
  connection?: ConnectionState;
  save?: SaveState;
  pendingSaves?: number;
  textSize: TextSize;
  onTextSizeChange: (size: TextSize) => void;
  children: React.ReactNode;
}

/**
 * Exam Player layout: ivory page, ink text, no sidebar and no brand noise. A thin top bar
 * holds the exam title, the server-synced timer and the connection and save state.
 * Question text uses Inter at the chosen size (16-24 px), line-height 1.65, at most 70ch.
 */
export function ExamShell({
  examTitle,
  remainingMs,
  connection = 'online',
  save = 'saved',
  pendingSaves = 0,
  textSize,
  onTextSizeChange,
  children,
}: ExamShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SkipLink />
      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="mx-auto flex min-h-14 w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5">
          <h1 className="min-w-0 flex-1 truncate font-sans text-base font-semibold">{examTitle}</h1>
          {remainingMs !== undefined ? <ExamTimer remainingMs={remainingMs} /> : null}
          <TextSizeControl value={textSize} onChange={onTextSizeChange} />
          <ConnectionIndicator
            connection={connection}
            save={save}
            pendingCount={pendingSaves}
            className="w-full justify-end sm:w-auto"
          />
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 outline-none"
        style={{ ['--question-font-size' as string]: `${textSize}px` }}
      >
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-8">{children}</div>
      </main>
    </div>
  );
}

/** Question text block: Inter, chosen size, line-height 1.65, max 70 characters per line. */
export function QuestionText({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-[70ch] font-sans text-[length:var(--question-font-size,18px)] leading-[1.65]">
      {children}
    </div>
  );
}
