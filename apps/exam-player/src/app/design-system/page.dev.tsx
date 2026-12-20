import type { Metadata } from 'next';
import Link from 'next/link';
import { LogoMark, Notice, ThemeSwitcher, Wordmark } from '@oes/ui';
import { DesignSystemShowcase } from '@oes/ui/showcase';

export const metadata: Metadata = { title: 'Design system' };

/** Development only: `*.dev.tsx` routes are not part of production builds (next.config.ts). */
export default function Page() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-border bg-background px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <LogoMark className="text-primary" />
          <Wordmark subtitle="Exam Player" />
        </div>
        <ThemeSwitcher />
      </header>
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-[120rem] flex-col gap-6 px-4 py-8 sm:px-6"
      >
        <Notice tone="info" title="Exam Player layout">
          See the full-page{' '}
          <Link href="/design-system/player" className="text-primary underline underline-offset-4">
            ExamShell preview
          </Link>{' '}
          with a sample question, the timer states and the text-size control.
        </Notice>
        <DesignSystemShowcase />
      </main>
    </div>
  );
}
