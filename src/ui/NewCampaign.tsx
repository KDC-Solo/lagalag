import { useMemo, useState } from 'react';
import { campaignTitle } from '../engine/campaign.ts';
import { heroAsTheySetOut } from '../engine/freshStart.ts';
import type { Patron } from '../engine/patron.ts';
import type { Chronicle, LogEntry } from '../engine/types.ts';
import type { WorldMap } from '../engine/worldMap.ts';

export interface NewCampaignChoices {
  keepContent: boolean;
  keepHeroes: boolean;
  /** The new campaign's name ('' leaves it unnamed). */
  name: string;
  /** A haven on `havenMap` to begin at, or '' to choose later. */
  havenName: string;
  /** A patron's id, or '' to choose later. */
  patronId: string;
}

interface Props {
  chronicle: Chronicle;
  log: LogEntry[];
  /** The world map whose havens a campaign may begin at, if one is loaded. */
  havenMap: WorldMap | null;
  patrons: Patron[];
  onExport: () => void;
  onConfirm: (choices: NewCampaignChoices) => void;
}

// The "start a new campaign" flow persistence.ts has referred to since
// Milestone 0. Lagalag keeps one campaign on a device, so a new one
// *replaces* the one there, and says so. Destructive and irreversible, so
// it is deliberately two-step, offers the backup first, and defaults to
// keeping the content the player transcribed from their own books — that
// work applies to every campaign they will ever run, while a chronicle
// belongs to one. The heroes may come along too, as they set out
// (freshStart.ts). The new campaign is set up here as well (audit of
// 85668c8, P1-08): its name, and if the packs allow, its home and patron.

export function NewCampaign({ chronicle, log, havenMap, patrons, onExport, onConfirm }: Props) {
  const heroes = chronicle.company;
  const [arming, setArming] = useState(false);
  const [keepContent, setKeepContent] = useState(true);
  const [keepHeroes, setKeepHeroes] = useState(false);
  const [name, setName] = useState('');
  const [havenName, setHavenName] = useState('');
  const [patronId, setPatronId] = useState('');
  const havens = havenMap?.havens ?? [];
  const title = campaignTitle(chronicle);
  const fresh = useMemo(() => (arming && keepHeroes ? heroes.map((h) => heroAsTheySetOut(h, log)) : []), [arming, keepHeroes, heroes, log]);
  const names = heroes.map((h) => h.name).join(' and ');

  if (!arming) {
    return (
      <section className="roll-panel">
        <h3>Replace this campaign with a new one</h3>
        <p>
          Lagalag keeps one campaign on this device. A new one takes the place of {title}: its chronicle, journeys and fights
          are cleared, and you begin again with new heroes or the same ones as they first set out. Your cultures, tables,
          templates and dice packs are kept unless you say otherwise. You will be asked before anything changes.
        </p>
        <button onClick={() => setArming(true)}>Set up a new campaign…</button>
      </section>
    );
  }

  const confirmLabel = keepHeroes
    ? 'Replace it: begin again with the same heroes'
    : keepContent
      ? 'Replace it: keep my content'
      : 'Replace it: clear everything';
  // Clearing everything takes the map and patrons too, so home and patron wait for play.
  const canHome = keepContent && havens.length > 0;
  const canPatron = keepContent && patrons.length > 0;

  return (
    <section className="roll-panel danger-zone" aria-label="Set up a new campaign">
      <h3>Set up a new campaign</h3>
      <p>
        <strong>This replaces {title}, and cannot be undone.</strong> It is stored only in this browser, so save a backup first
        if there is any chance you want it again.
      </p>

      <button className="primary" onClick={onExport}>
        Save a backup of {title} first
      </button>

      <fieldset className="new-campaign-setup">
        <legend>The new campaign</legend>
        <label className="make-field">
          <span className="label-caps">Name the new campaign</span>
          <input value={name} placeholder="Name it, if you like" onChange={(e) => setName(e.target.value)} />
        </label>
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
        {canHome && (
          <label className="make-field">
            <span className="label-caps">Begin at home in</span>
            <select value={havenName} onChange={(e) => setHavenName(e.target.value)}>
              <option value="">Choose later, in Places</option>
              {havens.map((h) => (
                <option key={h.name} value={h.name}>
                  {h.name}
                  {h.recommended ? ' (the book’s choice)' : ''}
                </option>
              ))}
            </select>
            <span className="make-hint">
              A company's safe haven is where it sets out from and comes back to rest between adventures.
            </span>
          </label>
        )}
        {canPatron && (
          <label className="make-field">
            <span className="label-caps">Patron</span>
            <select value={patronId} onChange={(e) => setPatronId(e.target.value)}>
              <option value="">Choose later, in Places</option>
              {patrons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="make-hint">A patron is someone who sends the company on quests.</span>
          </label>
        )}
      </fieldset>

      <ul>
        <li>Chronicle and log — removed</li>
        <li>Heroes — {keepHeroes ? 'kept, back as they set out' : 'removed'}</li>
        <li>
          Journeys, combats and Fellowship phases — removed; the year starts afresh, and home and patron are{' '}
          {canHome || canPatron ? 'as chosen above, or chosen later in Places' : 'chosen later in Places'}
        </li>
        <li>Cultures, callings, tables, Lore Table, templates and dice packs — {keepContent ? 'kept' : 'removed'}</li>
      </ul>

      <label>
        <input type="checkbox" checked={keepContent} onChange={(e) => setKeepContent(e.target.checked)} />
        Keep the content I loaded from my books (cultures, tables…)
      </label>

      <div className="toolbar">
        <button onClick={() => setArming(false)}>Cancel</button>
        <button
          className="destructive"
          onClick={() =>
            onConfirm({
              keepContent,
              keepHeroes,
              name,
              havenName: canHome ? havenName : '',
              patronId: canPatron ? patronId : '',
            })
          }
        >
          {confirmLabel}
        </button>
      </div>
    </section>
  );
}
