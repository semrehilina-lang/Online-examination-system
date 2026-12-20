'use client';

import { useCurrentInstitution } from '@/components/institution-context';
import { PlannedSection } from '@/components/planned-section';
import { studentNavigation } from '@/lib/navigation';
import { useMe } from '@/lib/queries';
import { NotFoundState } from '@/components/states';

export default function StudentHome() {
  const { institution, membership } = useCurrentInstitution();
  const me = useMe();
  const home = studentNavigation(institution.slug, membership.permissions).find(
    (i) => i.key === 'home',
  );
  if (!home) return <NotFoundState />;
  const name = me.data?.user.givenName ?? me.data?.user.displayName;
  return (
    <>
      <p className="mb-1 text-sm text-muted-foreground">{institution.displayName}</p>
      <PlannedSection section={home} title={name ? `Hello, ${name}` : 'Home'} />
    </>
  );
}
