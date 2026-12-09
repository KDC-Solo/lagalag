import { MAX_COMPANY_SIZE } from '../engine/company.ts';
import { heroPortrait } from '../engine/portrait.ts';
import { useRef, useState } from 'react';
import { deriveHeroStates } from '../engine/hero.ts';
import type { Chronicle, Hero } from '../engine/types.ts';

interface Props {
  chronicle: Chronicle;
  onSetActive: (heroId: string) => void;
  onRemove: (heroId: string) => void;
  onUndo: () => void;
  canUndo: boolean;
  onAddHero: () => void;
  /** Brings in a character saved with Export character. */
  onLoadHero: (file: File) => void;
  /** Saves one hero to a file, offered before removing them. */
  onExportHero: (hero: Hero) => void;
  /** The hero most recently removed, kept whole in the log, if they could come back. */
  removed: Hero | null;
  onBringBack: (hero: Hero) => void;
}

/**
 * The company, as tabs above the sheet: one per hero (the chosen one's
 * sheet is below), then adding or loading another, and undoing the last
 * change to a hero's Endurance, Hope or the like.
 */
export function CompanyOverview({
  chronicle,
  onSetActive,
  onRemove,
  onUndo,
  canUndo,
  onAddHero,
  onLoadHero,
  onExportHero,
  removed,
  onBringBack,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const multiple = chronicle.company.length > 1;
  const doomed = chronicle.company.find((h) => h.id === confirming) ?? null;
  const room = chronicle.company.length < MAX_COMPANY_SIZE;

  return (
    <>
    <div className="roster" role="tablist" aria-label="The company">
      {chronicle.company.map((hero) => {
        const { weary, miserable } = deriveHeroStates(hero);
        const isActive = hero.id === chronicle.activeHeroId;
        return (
          <span key={hero.id} className={isActive ? 'roster-name is-active' : 'roster-name'}>
            <button role="tab" className="roster-tab" onClick={() => onSetActive(hero.id)} aria-selected={isActive} aria-pressed={isActive}>
              {heroPortrait(hero) && <img className="roster-face" src={heroPortrait(hero)!.image} alt="" />}
              {hero.name}
              {weary && <i className="roster-flag"> · Weary</i>}
              {miserable && <i className="roster-flag"> · Miserable</i>}
              {hero.wounded && <i className="roster-flag"> · Wounded</i>}
            </button>
            {multiple && (
              <button
                className="ghost icon"
                onClick={() => setConfirming(hero.id)}
                aria-label={`Remove ${hero.name}`}
                aria-expanded={confirming === hero.id}
              >
                ✕
              </button>
            )}
          </span>
        );
      })}
      <span className="roster-tools">
        {room && (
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
        {!room && <span className="roster-full">The company is full: {MAX_COMPANY_SIZE} heroes at most.</span>}
        {canUndo && (
          <button className="ghost" onClick={onUndo} title="Undo the last change to Endurance, Hope, Shadow or Fatigue">
            ↩ Undo
          </button>
        )}
        {removed && room && !doomed && (
          <button className="ghost" onClick={() => onBringBack(removed)} title={`${removed.name} rejoins the company as they were when they left`}>
            ↩ Bring back {removed.name}
          </button>
        )}
      </span>
    </div>
    {doomed && (
      <div className="roster-confirm" role="alertdialog" aria-label={`Remove ${doomed.name}?`}>
        <p>
          <b>Remove {doomed.name} from the company?</b> Their sheet leaves with them. You can bring them back afterwards, but
          only until another hero is removed, so save them to a file if you might want them again.
        </p>
        <div className="toolbar">
          <button className="primary" onClick={() => setConfirming(null)}>
            Keep {doomed.name}
          </button>
          <button className="ghost" onClick={() => onExportHero(doomed)}>
            Save {doomed.name} to a file
          </button>
          <button
            className="destructive"
            onClick={() => {
              setConfirming(null);
              onRemove(doomed.id);
            }}
          >
            Remove {doomed.name}
          </button>
        </div>
      </div>
    )}
    </>
  );
}
