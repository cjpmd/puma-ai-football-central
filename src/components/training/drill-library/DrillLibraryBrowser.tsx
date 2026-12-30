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
  const [mineOnly, setMineOnly] = useState(false);
  const some = drills.some((drill) => drill.mine);
  const filtered = findDrills(drills, search, subject, mineOnly);

  return (
    <div className="space-y-4">
      <DrillFinder subjects={subjectsOf(drills)} search={search} onSearch={setSearch} subject={subject} onSubject={setSubject} mine={canBuild || some ? { on: mineOnly, onChange: setMineOnly } : undefined} />

      {isLoading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner size="md" message="Loading drills..." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12">
          <BookOpen className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
          <h3 className="font-semibold text-white">No drills found</h3>
          <p className="text-sm text-muted-foreground">
            {drills.length === 0
              ? 'No drills available yet.'
              : mineOnly && !some
                ? "You haven't saved any drills yet. Open one and make your own version, or draw a new one."
                : 'Try another search or type.'}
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
