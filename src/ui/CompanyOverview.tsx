import { useRef } from 'react';
import { deriveHeroStates } from '../engine/hero.ts';
import type { Chronicle } from '../engine/types.ts';

interface Props {
  chronicle: Chronicle;
  onSetActive: (heroId: string) => void;
  onRemove: (heroId: string) => void;
  onUndo: () => void;
  canUndo: boolean;
  onAddHero: () => void;
  /** Brings in a character saved with Export character. */
  onLoadHero: (file: File) => void;
}

/**
 * The company, as tabs above the sheet: one per hero (the chosen one's
 * sheet is below), then adding or loading another, and undoing the last
 * change to a hero's Endurance, Hope or the like.
 */
export function CompanyOverview({ chronicle, onSetActive, onRemove, onUndo, canUndo, onAddHero, onLoadHero }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const multiple = chronicle.company.length > 1;

  return (
    <div className="roster" role="tablist" aria-label="The company">
      {chronicle.company.map((hero) => {
        const { weary, miserable } = deriveHeroStates(hero);
        const isActive = hero.id === chronicle.activeHeroId;
        return (
          <span key={hero.id} className={isActive ? 'roster-name is-active' : 'roster-name'}>
            <button role="tab" className="roster-tab" onClick={() => onSetActive(hero.id)} aria-selected={isActive} aria-pressed={isActive}>
              {hero.name}
              {weary && <i className="roster-flag"> · Weary</i>}
              {miserable && <i className="roster-flag"> · Miserable</i>}
              {hero.wounded && <i className="roster-flag"> · Wounded</i>}
            </button>
            {multiple && (
              <button className="ghost icon" onClick={() => onRemove(hero.id)} aria-label={`Remove ${hero.name}`}>
                ✕
              </button>
            )}
          </span>
        );
      })}
      <span className="roster-tools">
        {chronicle.company.length < 4 && (
          <>
            <button className="ghost" onClick={onAddHero}>+ Add hero</button>
            <button className="ghost" onClick={() => fileInput.current?.click()}>Load a character…</button>
            <input
              ref={fileInput}
              hidden
              type="file"
              accept="application/json,.json"
              aria-label="Load a character"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onLoadHero(file);
                e.target.value = '';
              }}
            />
          </>
        )}
        {canUndo && (
          <button className="ghost" onClick={onUndo} title="Undo the last change to Endurance, Hope, Shadow or Fatigue">
            ↩ Undo
          </button>
        )}
      </span>
    </div>
  );
}
