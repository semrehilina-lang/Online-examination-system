'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { LogoMark, SkipLink } from '../components/brand';
import { ThemeSwitcher } from '../components/theme';
import { cn } from '../lib/cn';
import { isNavItemActive, type NavItem } from '../navigation';

export interface StudentShellProps {
  navItems: NavItem[];
  contextSwitcher?: React.ReactNode;
  userMenu: React.ReactNode;
  children: React.ReactNode;
}

function Tabs({
  items,
  pathname,
  className,
}: {
  items: NavItem[];
  pathname: string;
  className?: string;
}) {
  return (
    <nav aria-label="Main navigation" className={className}>
      <ul className="flex gap-1 overflow-x-auto">
        {items.map((item) => {
          const active = isNavItemActive(item, pathname);
          const Icon = item.icon;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm',
                  active
                    ? 'border-primary font-semibold text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Student Portal layout: no sidebar; ivory top bar with a Deep Red underline on the active tab. */
export function StudentShell({ navItems, contextSwitcher, userMenu, children }: StudentShellProps) {
  const pathname = usePathname() ?? '/';
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 rounded-control">
            <LogoMark className="size-7 text-primary" />
            <span className="sr-only sm:not-sr-only sm:font-display sm:text-lg sm:font-semibold">
              Examinations
            </span>
            <span className="sr-only">, Student Portal home</span>
          </Link>
          <Tabs items={navItems} pathname={pathname} className="hidden min-w-0 flex-1 md:block" />
          <div className="ml-auto flex items-center gap-1">
            {contextSwitcher ? <div className="hidden w-56 sm:block">{contextSwitcher}</div> : null}
            <ThemeSwitcher />
            {userMenu}
          </div>
        </div>
        <div className="mx-auto w-full max-w-6xl px-2 md:hidden">
          <Tabs items={navItems} pathname={pathname} />
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          {contextSwitcher ? <div className="mb-4 sm:hidden">{contextSwitcher}</div> : null}
          {children}
        </div>
      </main>
    </div>
  );
}
