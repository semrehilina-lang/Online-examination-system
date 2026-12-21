import type { Metadata } from 'next';
import { DesignSystemPage } from '@/components/design-system-page';

export const metadata: Metadata = { title: 'Design system' };

/** Development only: `*.dev.tsx` routes are not part of production builds (next.config.ts). */
export default function Page() {
  return <DesignSystemPage portal="Management Portal" />;
}
