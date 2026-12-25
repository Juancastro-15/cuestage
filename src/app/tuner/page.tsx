import Link from 'next/link';
import { UniversalTuner } from '@/components/UniversalTuner';

export const metadata = {
  title: 'Afinador · CueStage',
  description: 'Afinador cromático universal en tiempo real para CueStage.',
};

export default function TunerPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-6 space-y-4">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="text-sm text-slate-400 hover:text-white transition-colors"
        >
          ← Volver al setlist
        </Link>
        <span className="text-xs uppercase tracking-wider text-slate-500">
          Stage Tools
        </span>
      </div>

      <UniversalTuner />
    </main>
  );
}