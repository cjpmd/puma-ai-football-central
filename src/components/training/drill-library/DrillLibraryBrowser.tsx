import { useState } from 'react';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { BookOpen } from 'lucide-react';
import { DrillCard } from './DrillCard';
import { DrillDetailModal } from './DrillDetailModal';
import { DrillFinder } from './DrillFinder';
import { findDrills, subjectsOf, useDrillLibrary } from './useDrillLibrary';
import type { DrillWithRelations } from './types';

export function DrillLibraryBrowser({ canBuild = false }: { canBuild?: boolean }) {
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState<string | null>(null);
  const [selectedDrill, setSelectedDrill] = useState<DrillWithRelations | null>(null);
  const { data: drills = [], isLoading } = useDrillLibrary();
  const filtered = findDrills(drills, search, subject);

  return (
    <div className="space-y-4">
      <DrillFinder subjects={subjectsOf(drills)} search={search} onSearch={setSearch} subject={subject} onSubject={setSubject} />

      {isLoading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner size="md" message="Loading drills..." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12">
          <BookOpen className="w-12 h-12 mx-auto text-white/40 mb-3" />
          <h3 className="font-semibold text-white">No drills found</h3>
          <p className="text-sm text-white/60">
            {drills.length === 0
              ? 'No drills available yet.'
              : 'Try another search or subject.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((drill) => (
            <DrillCard key={drill.id} drill={drill} onClick={() => setSelectedDrill(drill)} />
          ))}
        </div>
      )}

      <DrillDetailModal
        drill={selectedDrill}
        canBuild={canBuild}
        open={!!selectedDrill}
        onOpenChange={(o) => !o && setSelectedDrill(null)}
      />
    </div>
  );
}
