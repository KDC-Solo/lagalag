import { useMemo, useState } from 'react';
import { heroAsTheySetOut } from '../engine/freshStart.ts';
import type { Hero, LogEntry } from '../engine/types.ts';

interface Props {
  heroes: Hero[];
  log: LogEntry[];
  onExport: () => void;
  onConfirm: (options: { keepContent: boolean; keepHeroes: boolean }) => void;
}

// The "start a new campaign" flow persistence.ts has referred to since
// Milestone 0. Destructive and irreversible, so it is deliberately
// two-step, offers the backup first, and defaults to keeping the
// content the player transcribed from their own books — that work
// applies to every campaign they will ever run, while a chronicle
// belongs to one. The heroes may come along too, as they set out
// (freshStart.ts).

export function NewCampaign({ heroes, log, onExport, onConfirm }: Props) {
  const [arming, setArming] = useState(false);
  const [keepContent, setKeepContent] = useState(true);
  const [keepHeroes, setKeepHeroes] = useState(false);
  const fresh = useMemo(() => (arming && keepHeroes ? heroes.map((h) => heroAsTheySetOut(h, log)) : []), [arming, keepHeroes, heroes, log]);
  const names = heroes.map((h) => h.name).join(' and ');

  if (!arming) {
    return (
      <section className="roll-panel">
        <h3>Start a new campaign</h3>
        <p>
          Clears your chronicle, journeys and combats so you can begin again, with new heroes or the same ones as they first set
          out. Your cultures, tables, templates and dice packs are kept unless you say otherwise.
        </p>
        <button onClick={() => setArming(true)}>Start a new campaign…</button>
      </section>
    );
  }

  const confirmLabel = keepHeroes
    ? 'Begin again with the same heroes'
    : keepContent
      ? 'Clear campaign, keep my content'
      : 'Clear everything';

  return (
    <section className="roll-panel danger-zone">
      <h3>Start a new campaign</h3>
      <p>
        <strong>This cannot be undone.</strong> Everything below is stored only in this browser, so
        export a backup first if there is any chance you want this campaign again.
      </p>

      <button className="primary" onClick={onExport}>
        Export a backup first
      </button>

      {heroes.length > 0 && (
        <label className="new-campaign-option">
          <input type="checkbox" checked={keepHeroes} onChange={(e) => setKeepHeroes(e.target.checked)} />
          <span>
            Keep {names}, as they were when they first set out
            <span className="make-hint">
              {' '}
              Ranks bought with experience are given back, Endurance and Hope are full, and Fatigue, Shadow, wounds and points
              are gone. What you wrote on the sheet yourself stays.
            </span>
          </span>
        </label>
      )}
      {keepHeroes && (
        <ul className="fresh-heroes">
          {fresh.map(({ hero, changes }) => (
            <li key={hero.id}>
              <b>{hero.name}</b>: {changes.length ? changes.join(', ') : 'already as they set out'}.
            </li>
          ))}
        </ul>
      )}
      {keepHeroes && fresh.some(({ hero }) => (hero.virtueRules?.length ?? 0) + (hero.rewardRules?.length ?? 0) > 0) && (
        <p className="make-hint">
          Virtues and Rewards stay as they are: if one was chosen for a rank of Valour or Wisdom earned in play, remove it on the
          sheet.
        </p>
      )}

      <ul>
        <li>Chronicle and log — removed</li>
        <li>Heroes — {keepHeroes ? 'kept, back as they set out' : 'removed'}</li>
        <li>Journeys, combats and Fellowship phases — removed; the year, home and patron start afresh</li>
        <li>Cultures, callings, tables, Lore Table, templates and dice packs — {keepContent ? 'kept' : 'removed'}</li>
      </ul>

      <label>
        <input type="checkbox" checked={keepContent} onChange={(e) => setKeepContent(e.target.checked)} />
        Keep the content I loaded from my books (cultures, tables…)
      </label>

      <div className="toolbar">
        <button onClick={() => setArming(false)}>Cancel</button>
        <button className="destructive" onClick={() => onConfirm({ keepContent, keepHeroes })}>
          {confirmLabel}
        </button>
      </div>
    </section>
  );
}
