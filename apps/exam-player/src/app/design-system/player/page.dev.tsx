import type { Metadata } from 'next';
import { PlayerPreview } from '@/components/player-preview';

export const metadata: Metadata = { title: 'Exam Player layout' };

/** Development only: the ExamShell with a sample question and a local six-minute timer. */
export default function Page() {
  return <PlayerPreview startMs={6 * 60_000} />;
}
