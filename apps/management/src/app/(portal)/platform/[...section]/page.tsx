'use client';

import { use } from 'react';
import { PlannedSection } from '@/components/section-pages';
import { NotFoundState } from '@/components/states';
import { findSection, platformNavigation } from '@/lib/navigation';
import { useMe } from '@/lib/queries';

export default function PlatformSection({ params }: { params: Promise<{ section: string[] }> }) {
  const { section } = use(params);
  const me = useMe();
  if (!me.data) return null;
  const item = findSection(platformNavigation(me.data.platformPermissions), section);
  return item ? <PlannedSection section={item} /> : <NotFoundState />;
}
