import { useRef } from 'react';
import { deriveHeroStates } from '../engine/hero.ts';
import type { Chronicle, DiceInputMode } from '../engine/types.ts';


interface Props {
  chronicle: Chronicle;
  onSetActive: (heroId: string) => void;
  onRemove: (heroId: string) => void;
  onUndo: () => void;
  canUndo: boolean;
  onDiceModeChange: (mode: DiceInputMode) => void;
  onAddHero: () => void;
  /** Brings in a character saved with Export character. */
  onLoadHero: (file: File) => void;
}

export function CompanyOverview({
  chronicle,
  onSetActive,
  onRemove,
  onUndo,
  canUndo,
  onDiceModeChange,
  onAddHero,
  onLoadHero,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const soloAdjustment = chronicle.company.length === 1;
  const multiple = chronicle.company.length > 1;

  return (
    <section>
      {/* A roster strip, not a grid of cards. The active hero's full
          sheet is already on the page, so repeating a miniature of it
          here was two views of one thing with the useful one hidden. */}
      {multiple && (
        <div className="roster">
          <span className="label-caps">The company</span>
          <div className="roster-names">
            {chronicle.company.map((hero) => {
              const { weary, miserable } = deriveHeroStates(hero);
              const isActive = hero.id === chronicle.activeHeroId;
              return (
                <span key={hero.id} className={isActive ? 'roster-name is-active' : 'roster-name'}>
                  <button onClick={() => onSetActive(hero.id)} aria-pressed={isActive}>
                    {hero.name}
                    {(weary || miserable || hero.wounded) && <i aria-hidden="true"> ·</i>}
                    {weary && <i className="roster-flag"> Weary</i>}
                    {miserable && <i className="roster-flag"> Miserable</i>}
                    {hero.wounded && <i className="roster-flag"> Wounded</i>}
                  </button>
                  <button
                    className="ghost icon"
                    onClick={() => onRemove(hero.id)}
                    aria-label={`Remove ${hero.name}`}
                  >
                    ✕
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Settings, not actions. */}
      <div className="toolbar subtle">
        <label>
          Dice input mode
          <select
            value={chronicle.diceInputMode}
            onChange={(e) => onDiceModeChange(e.target.value as DiceInputMode)}
          >
            <option value="app-rolls">App rolls everything</option>
            <option value="player-rolls">I roll my own dice</option>
            <option value="hybrid">Hybrid — I roll the Feat die</option>
          </select>
        </label>
        <span title="Solo play uses TN 18 − Attribute; a company of 2+ uses 20 − Attribute.">
          Solo balancing {soloAdjustment ? 'on' : 'off'}
        </span>
        <button className="ghost" onClick={onUndo} disabled={!canUndo}>
          ↩ Undo
        </button>
        {chronicle.company.length < 4 && (
          <>
            <button onClick={onAddHero}>+ Add hero</button>
            <button onClick={() => fileInput.current?.click()}>Load a character…</button>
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
      </div>
    </section>
  );
}
