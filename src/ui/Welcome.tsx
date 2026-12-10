import { useState } from 'react';
import { BrandMark } from './BrandMark.tsx';

interface Props {
  /** The hero's name, and the campaign's as typed (it may not be saved yet). */
  onQuickStart: (name: string, campaignName: string) => void;
  onFullSheet: () => void;
  /** Only offered once the player has imported cultures — the app ships
   * none, so guided creation cannot exist without them. */
  onGuidedCreation?: () => void;
  /** Loading a culture pack is the first step of making a real hero, so
   * it lives here rather than behind a tab. */
  /** Several packs in one pick. A fresh browser has no tabs (so no Setup)
   * until a hero exists, so every kind of pack can be loaded here. */
  onImportPacks: (files: File[]) => void;
  /** Any file: a full backup (restored after asking), or a pack or character. */
  onImportFile: (file: File) => void;
  culturesLoaded: number;
  /** What the packs loaded so far hold, in words ("8 cultures", "a world map"). */
  loaded: string[];
  /** The campaign's name so far ('' if none), and how to change it. */
  campaignName: string;
  onNameCampaign: (name: string) => void;
}

// The first thing a stranger sees, and its job is to answer three
// questions before they'll type anything: what is this, is it for me,
// and what do I need to use it.
//
// The last one matters most and used to be buried in a single line about
// "bring your own books". Lagalag ships no licensed content by design
// (PRD §5), which means the result tables start empty — so a visitor who
// doesn't own the books needs to know that *before* investing time, and a
// visitor who does own them needs to know how much works immediately.

export function Welcome({
  onQuickStart,
  onFullSheet,
  onGuidedCreation,
  onImportPacks,
  onImportFile,
  culturesLoaded,
  loaded,
  campaignName,
  onNameCampaign,
}: Props) {
  const [name, setName] = useState('');
  const [campaign, setCampaign] = useState(campaignName);
  const saveCampaign = () => {
    if (campaign.trim() !== campaignName) onNameCampaign(campaign.trim());
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onQuickStart(name.trim() || 'The Stranger', campaign.trim());
  }

  return (
    <div className="welcome">
      <BrandMark className="brand-mark" />
      <h1>The road goes ever on.</h1>
      {/* The name is Tagalog and opaque to most visitors — one line of
          gloss costs nothing and stops it reading as a typo. */}
      <p className="name-gloss">
        <strong>Lagalag</strong> <span>· Tagalog: one who wanders</span>
      </p>
      <p className="lede">
        Play <em>The One Ring 2e</em> on your own — no group, no Loremaster. Lagalag rolls the dice,
        answers the questions a gamemaster normally would, runs your journeys, and writes the whole
        campaign down as you go.
      </p>

      {/* Three ways in, side by side (audit of 85668c8, P0-02): the first
          needs no files at all, so it no longer waits below the pack step;
          the book's own way needs a culture pack and says so, with the
          picker right there; and a hero made on paper comes straight in. */}
      {/* The campaign is named here, before any hero (audit of 85668c8,
          P1-08); optional, and changed later in Setup. A new campaign set
          up in Setup arrives here with its name already given. */}
      <div className="welcome-campaign">
        <label htmlFor="campaign-name-welcome" className="label-caps">
          Name your campaign
        </label>
        <input
          id="campaign-name-welcome"
          value={campaign}
          placeholder="Optional: you can name it later in Setup"
          onChange={(e) => setCampaign(e.target.value)}
          onBlur={saveCampaign}
          onKeyDown={(e) => e.key === 'Enter' && saveCampaign()}
        />
      </div>

      <section className="welcome-paths" aria-label="Ways to begin">
        <form className="welcome-path" onSubmit={submit}>
          <h2>Try a first scene</h2>
          <p>
            No files needed. A sample hero with made-up numbers meets a short scene: you choose what to do, roll the
            dice, and see what comes of it.
          </p>
          <label htmlFor="quickstart-name" className="label-caps">
            Name your hero
          </label>
          <div className="quickstart-row">
            <input
              id="quickstart-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Beran of Bree"
              autoComplete="off"
            />
            <button type="submit" className="primary">
              Start playing →
            </button>
          </div>
        </form>

        <div className={`welcome-path${culturesLoaded > 0 ? ' is-ready' : ''}`}>
          <h2>Make your hero, step by step</h2>
          <p>
            The same steps as your rulebook, in the same order, each one explained as you go. Every hero begins with
            a <b>Heroic Culture</b>, the folk they grew up among. That is the publisher's text, so Lagalag reads it
            from a <b>culture pack</b>, a file made from your own book.
          </p>
          {loaded.length > 0 && (
            <p className="welcome-loaded">
              ✓ Loaded: {loaded.join(' · ')}.
              {culturesLoaded === 0 && <> No cultures yet: you need a culture pack to make a hero.</>}
            </p>
          )}
          <label className="pack-picker">
            <span className={culturesLoaded > 0 ? 'secondary-like' : 'primary-like'}>
              {loaded.length > 0 ? 'Load more packs…' : 'Load your packs…'}
            </span>
            <PackInput onImportPacks={onImportPacks} label="Load packs" />
          </label>
          <p className="welcome-path-note">
            Places, maps, patrons, tales and tables can come in the same pick, or later from Setup.
          </p>
          <button type="button" className="primary big" onClick={onGuidedCreation} disabled={!onGuidedCreation}>
            Make your hero →
          </button>
        </div>

        <div className="welcome-path">
          <h2>Bring a hero you have</h2>
          <p>Made a hero on paper already? Copy the sheet in: the numbers are yours to enter.</p>
          <button type="button" onClick={onFullSheet}>
            Enter your character sheet
          </button>
          <p className="welcome-path-note">
            Saved a character from Lagalag?{' '}
            <label className="linklike">
              Load a character
              <PackInput onImportPacks={onImportPacks} label="Load a character" single />
            </label>
            . Played here before?{' '}
            <label className="linklike">
              Restore a backup
              <PackInput onImportPacks={(files) => onImportFile(files[0])} label="Restore a backup" single />
            </label>
            .
          </p>
        </div>
      </section>

      <div className="welcome-split">
        <div>
          <strong>Works right away</strong>
          <ul>
            <li>Dice rolls, read and totalled for you</li>
            <li>A yes/no oracle for "is the bridge guarded?"</li>
            <li>Journeys, combat and downtime, step by step</li>
            <li>A chronicle of every roll, written as you play</li>
          </ul>
        </div>
        <div>
          <strong>Needs your rulebook</strong>
          <ul>
            <li>The result tables ship empty — no licensed text here</li>
            <li>Fill them by playing: it asks, you read it out once</li>
            <li>Or paste a whole table in at a time</li>
            <li>You'll want <em>The One Ring 2e</em> and <em>Strider Mode</em></li>
          </ul>
        </div>
      </div>

      <p className="welcome-fineprint">
        New to solo roleplaying? You play the hero; the app plays everything else — asking the oracle
        instead of a gamemaster, and rolling on tables to see what the world does back.
      </p>
      <p className="welcome-fineprint">
        Free · Works offline · Nothing leaves your device · No account, ever
      </p>
      <p className="welcome-fineprint">
        An unofficial fan-made tool. Not affiliated with, endorsed by, or sponsored by the publishers
        or rights holders of <em>The One Ring</em>. No licensed content is included.
      </p>
    </div>
  );
}

function PackInput({ onImportPacks, label, single = false }: { onImportPacks: (files: File[]) => void; label: string; single?: boolean }) {
  return (
    <input
      type="file"
      accept="application/json,.json"
      multiple={!single}
      aria-label={label}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        if (files.length) onImportPacks(files);
        e.target.value = '';
      }}
    />
  );
}
