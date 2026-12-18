'use client';

import { useState } from 'react';
import Link from 'next/link';
import { UniversalTuner } from '@/components/UniversalTuner';

export function TunerDrawer() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors"
      >
        <span>Afinador</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Afinador universal"
        >
          <div className="w-full max-w-xl space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <Link
                href="/tuner"
                className="text-xs text-indigo-400 hover:underline"
              >
                Abrir pantalla completa
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>

            <UniversalTuner />
          </div>
        </div>
      )}
    </>
  );
}