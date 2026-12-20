import { EmptyState, PageHeader } from '@oes/ui';
import { Hammer } from 'lucide-react';
import type { StudentSection } from '@/lib/navigation';

/** A section a later frontend stage builds. It never pretends to hold data. */
export function PlannedSection({ section, title }: { section: StudentSection; title?: string }) {
  return (
    <>
      <PageHeader title={title ?? section.label} description={section.summary} />
      <EmptyState
        icon={Hammer}
        title={`Built in stage ${section.stage}`}
        description={`The ${section.label} screens arrive in frontend stage ${section.stage}, together with their contracts and mock data.`}
      />
    </>
  );
}
