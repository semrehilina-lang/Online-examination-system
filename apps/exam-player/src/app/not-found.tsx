'use client';

import { EmptyState } from '@oes/ui';
import { SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-3xl p-6">
      <EmptyState
        icon={SearchX}
        title="Page not found"
        description="Check the link from your institution, or open the exam from the Student Portal."
      />
    </main>
  );
}
