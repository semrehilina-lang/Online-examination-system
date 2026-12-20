'use client';

import { useCurrentInstitution } from '@/components/institution-context';
import { SectionHome } from '@/components/section-pages';
import { institutionNavigation } from '@/lib/navigation';

const categoryLabel = {
  SCHOOL: 'School',
  COLLEGE: 'College',
  UNIVERSITY: 'University',
  TRAINING_CENTER: 'Training centre',
  OTHER: 'Institution',
} as const;

export default function InstitutionHome() {
  const { institution, membership } = useCurrentInstitution();
  return (
    <SectionHome
      title={institution.displayName}
      description={`${categoryLabel[institution.category]} · times shown in ${institution.timeZone.replace('_', ' ')}`}
      roles={membership.roles}
      sections={institutionNavigation(institution.slug, membership.permissions)}
    />
  );
}
