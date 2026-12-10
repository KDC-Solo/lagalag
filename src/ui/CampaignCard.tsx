import { useEffect, useState } from 'react';
import { campaignTitle } from '../engine/campaign.ts';
import type { Chronicle } from '../engine/types.ts';

/**
 * The campaign on this device, at the top of Setup (audit of 85668c8,
 * P1-08): its name (the player's to change), when it began, who is in it,
 * and where it stands with home and patron, with the way to each when one
 * is still to be chosen.
 */
export function CampaignCard({
  chronicle,
  entries,
  canChooseHome,
  canChoosePatron,
  onRename,
  onGoToPlaces,
}: {
  chronicle: Chronicle;
  entries: number;
  canChooseHome: boolean;
  canChoosePatron: boolean;
  onRename: (name: string) => void;
  onGoToPlaces: () => void;
}) {
  const saved = chronicle.name ?? '';
  const [name, setName] = useState(saved);
  useEffect(() => setName(saved), [saved]);
  const save = () => {
    if (name.trim() !== saved) onRename(name.trim());
  };
  const begun = new Date(chronicle.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const heroes = chronicle.company.map((h) => h.name).join(', ');
  return (
    <section className="roll-panel campaign-card" aria-labelledby="campaign-card-title">
      <h3 id="campaign-card-title">{campaignTitle(chronicle)}</h3>
      <form
        className="campaign-name"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label htmlFor="campaign-name" className="label-caps">
          Campaign name
        </label>
        <div className="quickstart-row">
          <input
            id="campaign-name"
            value={name}
            placeholder="Name it, if you like"
            onChange={(e) => setName(e.target.value)}
            onBlur={save}
          />
          <button type="submit" disabled={name.trim() === saved}>
            Rename
          </button>
        </div>
      </form>
      <dl className="campaign-facts">
        <dt>Begun</dt>
        <dd>{begun}</dd>
        <dt>Heroes</dt>
        <dd>{heroes || 'None yet'}</dd>
        <dt>Home</dt>
        <dd>
          {chronicle.safeHaven?.name ?? 'Not chosen yet'}
          {!chronicle.safeHaven && canChooseHome && (
            <>
              {' '}
              <button className="linklike" onClick={onGoToPlaces}>
                Choose it in Places →
              </button>
            </>
          )}
        </dd>
        <dt>Patron</dt>
        <dd>
          {chronicle.patron?.patronName ?? 'None yet'}
          {!chronicle.patron && canChoosePatron && (
            <>
              {' '}
              <button className="linklike" onClick={onGoToPlaces}>
                Choose one in Places →
              </button>
            </>
          )}
        </dd>
        <dt>The Red Book</dt>
        <dd>
          {entries} {entries === 1 ? 'entry' : 'entries'}
        </dd>
      </dl>
      <p className="make-hint">
        Lagalag keeps one campaign on this device at a time. To keep this one while you play another, save a backup (in Your
        data): restoring it later brings it back, in place of whatever is here then.
      </p>
    </section>
  );
}
