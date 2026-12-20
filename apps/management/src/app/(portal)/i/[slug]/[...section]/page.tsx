'use client';

import { use } from 'react';
import { useCurrentInstitution } from '@/components/institution-context';
import { PlannedSection } from '@/components/section-pages';
import { NotFoundState } from '@/components/states';
import { findSection, institutionNavigation } from '@/lib/navigation';

export default function InstitutionSection({ params }: { params: Promise<{ section: string[] }> }) {
  const { section } = use(params);
  const { institution, membership } = useCurrentInstitution();
  const item = findSection(
    institutionNavigation(institution.slug, membership.permissions),
    section,
  );
  return item ? (
    <PlannedSection section={item} />
  ) : (
    <NotFoundState homeHref={`/i/${institution.slug}`} />
  );
}
