'use client';

import { SectionHome } from '@/components/section-pages';
import { platformNavigation } from '@/lib/navigation';
import { useMe } from '@/lib/queries';

export default function PlatformHome() {
  const me = useMe();
  if (!me.data) return null;
  return (
    <SectionHome
      title="Platform overview"
      description={`Welcome, ${me.data.user.givenName ?? me.data.user.displayName}. Choose a section to work in.`}
      roles={me.data.platformRoles}
      sections={platformNavigation(me.data.platformPermissions)}
    />
  );
}
