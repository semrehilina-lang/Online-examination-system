'use client';

import { roleLabels, type InstitutionRoleKey, type PlatformRoleKey } from '@oes/contracts';
import { Card, CardDescription, CardHeader, CardTitle, EmptyState, PageHeader, Tag } from '@oes/ui';
import { Hammer } from 'lucide-react';
import Link from 'next/link';
import type { SectionItem } from '@/lib/navigation';

/** Home page body: the user's roles and a card per section they can open. */
export function SectionHome({
  title,
  description,
  roles,
  sections,
}: {
  title: string;
  description: string;
  roles: (InstitutionRoleKey | PlatformRoleKey)[];
  sections: SectionItem[];
}) {
  const cards = sections.filter((s) => s.segment !== '');
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Your roles:</span>
        {roles.map((role) => (
          <Tag key={role}>{roleLabels[role]}</Tag>
        ))}
      </div>
      <h2 className="sr-only">Sections</h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((section) => {
          const Icon = section.icon;
          return (
            <li key={section.key}>
              <Card className="relative h-full transition-colors hover:border-input has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Icon className="size-4 text-primary" aria-hidden="true" />
                    <Link
                      href={section.href}
                      className="after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      {section.label}
                    </Link>
                  </CardTitle>
                  <CardDescription>{section.summary}</CardDescription>
                </CardHeader>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/**
 * A section that a later frontend stage builds. Shown only to roles whose permissions open it,
 * so the navigation can be checked now; it never pretends to hold data.
 */
export function PlannedSection({ section }: { section: SectionItem }) {
  return (
    <>
      <PageHeader title={section.label} description={section.summary} />
      <EmptyState
        icon={Hammer}
        title={`Built in stage ${section.stage}`}
        description={`The ${section.label} screens arrive in frontend stage ${section.stage}, together with their contracts and mock data.`}
      />
    </>
  );
}
