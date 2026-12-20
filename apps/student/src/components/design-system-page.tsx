'use client';

import { LogoMark, ThemeSwitcher, Wordmark } from '@oes/ui';
import { DesignSystemShowcase } from '@oes/ui/showcase';

export function DesignSystemPage({ portal }: { portal: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <LogoMark className="text-primary" />
          <Wordmark subtitle={portal} />
        </div>
        <ThemeSwitcher />
      </header>
      <main id="main-content" className="mx-auto w-full max-w-[120rem] px-4 py-8 sm:px-6">
        <DesignSystemShowcase />
      </main>
    </div>
  );
}
