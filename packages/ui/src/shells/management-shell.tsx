'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dialog as DialogPrimitive } from 'radix-ui';
import * as React from 'react';
import { LogoMark, SkipLink, Wordmark } from '../components/brand';
import { Button } from '../components/button';
import { ThemeSwitcher } from '../components/theme';
import { cn } from '../lib/cn';
import { isNavItemActive, type NavItem } from '../navigation';

export interface ManagementShellProps {
  /** Already filtered for the signed-in role (filterNavigation). */
  navItems: NavItem[];
  /** e.g. the institution switcher. */
  contextSwitcher?: React.ReactNode;
  /** e.g. <UserMenu />. */
  userMenu: React.ReactNode;
  /** Small label under the wordmark, e.g. "Management". */
  subtitle?: string;
  navLabel?: string;
  children: React.ReactNode;
}

function SidebarNav({
  items,
  pathname,
  label,
}: {
  items: NavItem[];
  pathname: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-col gap-0.5">
      {items.map((item) => {
        const active = isNavItemActive(item, pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex min-h-10 items-center gap-3 rounded-control px-3 py-2 text-sm text-sidebar-foreground/85',
              'hover:bg-sidebar-hover hover:text-sidebar-foreground',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-accent',
              active && 'bg-sidebar-hover font-semibold text-sidebar-foreground',
            )}
          >
            {active ? (
              <span
                className="absolute inset-y-1.5 left-0 w-1 rounded-full bg-primary"
                aria-hidden="true"
              />
            ) : null}
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarContent({
  navItems,
  contextSwitcher,
  subtitle,
  pathname,
  navLabel,
}: Pick<ManagementShellProps, 'navItems' | 'contextSwitcher' | 'subtitle'> & {
  pathname: string;
  navLabel: string;
}) {
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4">
      <div className="flex items-center gap-2.5 px-2 text-sidebar-foreground">
        <LogoMark className="text-sidebar-accent" />
        <Wordmark subtitle={subtitle} />
      </div>
      {contextSwitcher ? <div>{contextSwitcher}</div> : null}
      <SidebarNav items={navItems} pathname={pathname} label={navLabel} />
    </div>
  );
}

/**
 * Management Portal layout: Ink Black sidebar with ivory text and a Deep Red indicator on the
 * active item; ivory canvas. Below 1024 px the sidebar becomes a drawer.
 */
export function ManagementShell({
  navItems,
  contextSwitcher,
  userMenu,
  subtitle = 'Management',
  navLabel = 'Main navigation',
  children,
}: ManagementShellProps) {
  const pathname = usePathname() ?? '/';
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  React.useEffect(() => setDrawerOpen(false), [pathname]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <SkipLink />
      <aside className="sticky top-0 hidden h-dvh bg-sidebar lg:block" aria-label="Sidebar">
        <SidebarContent
          navItems={navItems}
          contextSwitcher={contextSwitcher}
          subtitle={subtitle}
          pathname={pathname}
          navLabel={navLabel}
        />
      </aside>

      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] bg-sidebar shadow-popover lg:hidden">
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Main sections of the portal
            </DialogPrimitive.Description>
            <DialogPrimitive.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-2 top-3 text-sidebar-foreground hover:bg-sidebar-hover"
                aria-label="Close navigation"
              >
                <X aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
            <SidebarContent
              navItems={navItems}
              contextSwitcher={contextSwitcher}
              subtitle={subtitle}
              pathname={pathname}
              navLabel={navLabel}
            />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background px-3 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <Menu aria-hidden="true" />
          </Button>
          <div className="flex items-center gap-2 lg:hidden">
            <LogoMark className="size-7 text-primary" />
            <span className="font-display font-semibold">Examinations</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <ThemeSwitcher />
            {userMenu}
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
