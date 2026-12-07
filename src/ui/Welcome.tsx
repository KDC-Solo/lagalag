import { useState } from 'react';
import { BrandMark } from './BrandMark.tsx';

interface Props {
  onQuickStart: (name: string) => void;
  onFullSheet: () => void;
  /** Only offered once the player has imported cultures — the app ships
   * none, so guided creation cannot exist without them. */
  onGuidedCreation?: () => void;
  /** Loading a culture pack is the first step of making a real hero, so
   * it lives here rather than behind a tab. */
  onImportPack: (file: File) => void;
  /** Several packs in one pick. A fresh browser has no tabs (so no Setup)
   * until a hero exists, so every kind of pack can be loaded here. */
  onImportPacks: (files: File[]) => void;
  /** Any file: a full backup (restored after asking), or a pack or character. */
  onImportFile: (file: File) => void;
  culturesLoaded: number;
  /** What the packs loaded so far hold, in words ("8 cultures", "a world map"). */
  loaded: string[];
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
  onImportPack,
  onImportPacks,
  onImportFile,
  culturesLoaded,
  loaded,
}: Props) {
  const [name, setName] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onQuickStart(name.trim() || 'The Stranger');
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

      {/* Making a hero the way the book does comes first: a beginner
          reading along in their rulebook should meet the same steps in
          the same order, starting with their Heroic Culture. */}
      <section className="welcome-steps" aria-label="Make your hero">
        <ol>
          <li className={culturesLoaded > 0 ? 'is-done' : ''}>
            <strong>Load your packs</strong>
            <p>
              Every hero in <em>The One Ring</em> begins with a <b>Heroic Culture</b>: the folk they
              grew up among. The cultures are the publisher's text, so Lagalag can't include them. It
              reads them from a <b>culture pack</b>, a file made from your own books.
            </p>
            <p>
              Your other packs (places, maps, patrons, tales, adversaries, tables) can come now too, or
              later from <b>Setup</b>. Pick as many files as you like at once.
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
          </li>
          <li className={culturesLoaded > 0 ? '' : 'is-waiting'}>
            <strong>Make your hero, step by step</strong>
            <p>
              The same steps as your rulebook, in the same order, each one explained as you go. No
              need to have read the rules first.
            </p>
            <button
              type="button"
              className="primary big"
              onClick={onGuidedCreation}
              disabled={!onGuidedCreation}
            >
              Make your hero →
            </button>
          </li>
        </ol>
      </section>

      <form className="quickstart quickstart-secondary" onSubmit={submit}>
        <label htmlFor="quickstart-name">Just want to try the dice first? Name your hero</label>
        <div className="quickstart-row">
          <input
            id="quickstart-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Beran of Bree"
            autoComplete="off"
          />
          <button type="submit">Start playing →</button>
        </div>
        <p className="quickstart-note">
          A placeholder hero with sample numbers, not one from your book. Or{' '}
          <button type="button" className="linklike" onClick={onFullSheet}>
            enter your character sheet now
          </button>{' '}
          if you've already made one on paper. Saved a character from Lagalag before?{' '}
          <label className="linklike">
            Load a character
            <PackInput onImportPacks={(files) => onImportPack(files[0])} label="Load a character" single />
          </label>
          . Played here before and saved a backup?{' '}
          <label className="linklike">
            Restore a backup
            <PackInput onImportPacks={(files) => onImportFile(files[0])} label="Restore a backup" single />
          </label>
          .
        </p>
      </form>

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
