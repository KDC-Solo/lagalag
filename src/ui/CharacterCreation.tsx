import { useState } from 'react';
import type { AttributeSet, Calling, Culture } from '../engine/culture.ts';
import { deriveEndurance, deriveHope, deriveParry } from '../engine/culture.ts';
import { createHeroFromChoices } from '../engine/hero.ts';
import { rollSuccessDie } from '../engine/dice.ts';
import type { Hero } from '../engine/types.ts';

interface Props {
  cultures: Culture[];
  callings: Calling[];
  onCreate: (hero: Hero) => void;
  onCancel: () => void;
}

/**
 * F1.1 — making a hero, as a sequence of folios rather than one long
 * form. Each stage keeps its own answer in the summary once closed, so
 * the thing assembles in front of you: by the last folio you are reading
 * your character rather than filling in fields about them.
 *
 * Everything is driven by the culture and calling data the player
 * imported from their own rulebook (C1 — the app ships none), so with
 * nothing loaded this says so plainly rather than pretending to know the
 * game.
 */

type Stage = 'name' | 'culture' | 'attributes' | 'marks' | 'ready';

export function CharacterCreation({ cultures, callings, onCreate, onCancel }: Props) {
  const [name, setName] = useState('');
  const [cultureId, setCultureId] = useState('');
  const [callingId, setCallingId] = useState('');
  const [setIndex, setSetIndex] = useState<number | null>(null);
  const [favoured, setFavoured] = useState<string[]>([]);
  const [features, setFeatures] = useState<string[]>([]);
  /* Which folio is open. Driven by the player, nudged forward when they
     finish one — an `open` prop derived purely from progress slams the
     folio shut the instant the first answer lands, which made the
     calling inside folio ii unreachable. */
  const [openFolio, setOpenFolio] = useState<Stage>('name');

  const culture = cultures.find((c) => c.id === cultureId) ?? null;
  const calling = callings.find((c) => c.id === callingId) ?? null;
  const attributeSet: AttributeSet | null =
    culture && setIndex !== null ? (culture.attributeSets[setIndex] ?? null) : null;

  if (cultures.length === 0) {
    return (
      <section className="sheet">
        <h3 className="sheet-name">Make a hero</h3>
        <p>
          Guided creation reads the cultures out of your own rulebook, which don't ship with Lagalag.
          Import a pack to unlock it — or write a hero by hand, which plays just as well.
        </p>
        <button onClick={onCancel}>Back</button>
      </section>
    );
  }

  /* What remains, named plainly — a beginner should never have to guess
     why the final button is still dim. */
  const stage: Stage = !name.trim()
    ? 'name'
    : !culture
      ? 'culture'
      : attributeSet === null
        ? 'attributes'
        : features.length < 2
          ? 'marks'
          : 'ready';

  function toggle(list: string[], value: string, max: number): string[] {
    if (list.includes(value)) return list.filter((v) => v !== value);
    if (list.length >= max) return [...list.slice(1), value];
    return [...list, value];
  }

  function rollAttributes() {
    if (!culture) return;
    const roll = rollSuccessDie();
    const i = culture.attributeSets.findIndex((s) => s.roll === roll);
    setSetIndex(i === -1 ? 0 : i);
    setOpenFolio('marks');
  }

  function submit() {
    if (!culture || !attributeSet || !name.trim()) return;
    onCreate(
      createHeroFromChoices({
        name: name.trim(),
        culture,
        calling,
        attributeSet,
        favouredSkills: favoured,
        distinctiveFeatures: features,
      }),
    );
  }

  const skillPool = Array.from(
    new Set([...(culture?.favouredSkillChoices ?? []), ...(calling?.favouredSkillChoices ?? [])]),
  );

  return (
    <section className="make">
      <header className="make-head">
        <h2 className="make-title">Make a hero</h2>
        <p className="make-sub">Four questions, drawn from your own books. Your sheet fills in as you answer.</p>
      </header>

      <Folio
        n="i"
        label="A name"
        open={openFolio === 'name'}
        onToggle={() => setOpenFolio('name')}
        done={!!name.trim()}
        summary={name.trim()}
      >
        <p className="make-teach">
          This is the person you'll play. Everything else about them comes out of your rulebook, a
          choice at a time.
        </p>
        <label className="make-field">
          <span className="label-caps">Called</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Beran of Bree"
            aria-label="Name"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && name.trim()) setOpenFolio('culture');
            }}
          />
        </label>
        {name.trim() && (
          <button className="make-next" onClick={() => setOpenFolio('culture')}>
            Then their people →
          </button>
        )}
      </Folio>

      <Folio
        n="ii"
        label="A people"
        open={openFolio === 'culture'}
        onToggle={() => setOpenFolio('culture')}
        done={!!culture}
        summary={[culture?.name, calling?.name].filter(Boolean).join(' · ')}
      >
        <p className="make-teach">
          Your <b>culture</b> is the folk you were raised among. It decides what you start out good at,
          how hardy and hopeful you are, and gives you one special blessing.
        </p>
        <div className="make-choices">
          {cultures.map((c) => (
            <button
              key={c.id}
              className={c.id === cultureId ? 'choice is-chosen' : 'choice'}
              onClick={() => {
                setCultureId(c.id);
                setSetIndex(null);
                setFeatures([]);
                setFavoured([]);
              }}
            >
              <span className="choice-name">{c.name}</span>
              {c.blessingName && <span className="choice-note">{c.blessingName}</span>}
            </button>
          ))}
        </div>
        {callings.length > 0 && (
          <label className="make-field">
            <span className="label-caps">And a calling</span>
            <select value={callingId} onChange={(e) => setCallingId(e.target.value)} aria-label="Calling">
              <option value="">Not yet chosen</option>
              {callings.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {culture && (
          <button className="make-next" onClick={() => setOpenFolio('attributes')}>
            Then their measure →
          </button>
        )}
      </Folio>

      <Folio
        n="iii"
        label="A measure"
        open={openFolio === 'attributes'}
        onToggle={() => setOpenFolio('attributes')}
        done={attributeSet !== null}
        summary={
          attributeSet
            ? `Strength ${attributeSet.strength} · Heart ${attributeSet.heart} · Wits ${attributeSet.wits}`
            : ''
        }
      >
        <p className="make-teach">
          <b>Strength</b>, <b>Heart</b> and <b>Wits</b> are your three attributes — every roll leans on
          one of them, and a higher number makes that kind of roll easier. Your book offers six sets
          for this culture; take any row, or roll a six-sided die to be given one.
        </p>
        <div className="make-rows">
          {culture?.attributeSets.map((s, i) => (
            <button
              key={s.roll}
              className={i === setIndex ? 'choice is-chosen' : 'choice'}
              onClick={() => {
                setSetIndex(i);
                setOpenFolio('marks');
              }}
              aria-label={`Strength ${s.strength}, Heart ${s.heart}, Wits ${s.wits}`}
            >
              <span className="choice-trio">
                <b>{s.strength}</b>
                <b>{s.heart}</b>
                <b>{s.wits}</b>
              </span>
              <span className="choice-note">str · hrt · wit</span>
            </button>
          ))}
        </div>
        <button className="seal" onClick={rollAttributes} type="button">
          Roll
        </button>
      </Folio>

      <Folio
        n="iv"
        label="Marks upon them"
        open={openFolio === 'marks'}
        onToggle={() => setOpenFolio('marks')}
        done={features.length >= 2}
        summary={[...features, ...favoured].join(' · ')}
      >
        <p className="make-teach">
          <b>Distinctive features</b> are what people notice about you; you can call on them to argue
          for a better chance at something. A <b>favoured</b> skill rolls two Feat dice instead of one
          and keeps the better — your book underlines the two you choose between.
        </p>
        {culture && culture.distinctiveFeatures.length > 0 && (
          <div>
            <span className="label-caps">Two distinctive features</span>
            <div className="make-tags">
              {culture.distinctiveFeatures.map((f) => (
                <button
                  key={f}
                  className={features.includes(f) ? 'chip is-active' : 'chip'}
                  onClick={() => setFeatures((x) => toggle(x, f, 2))}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        )}
        {skillPool.length > 0 && (
          <div>
            <span className="label-caps">Favoured skills — the ones underlined in your book</span>
            <div className="make-tags">
              {skillPool.map((s) => (
                <button
                  key={s}
                  className={favoured.includes(s) ? 'chip is-active' : 'chip'}
                  onClick={() => setFavoured((x) => toggle(x, s, 3))}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {calling?.additionalFeature && (
          <p className="make-hint">Your calling also grants {calling.additionalFeature}.</p>
        )}
      </Folio>

      {culture && attributeSet && (
        <div className="tablet make-tablet">
          <p className="make-tablet-name">{name.trim() || 'This hero'}</p>
          <p className="make-tablet-sub">{[culture.name, calling?.name].filter(Boolean).join(' · ')}</p>
          <div className="make-tablet-stats">
            <span>
              Endurance <b>{deriveEndurance(culture, attributeSet.strength)}</b>
            </span>
            <span>
              Hope <b>{deriveHope(culture, attributeSet.heart)}</b>
            </span>
            <span>
              Parry <b>{deriveParry(culture, attributeSet.wits)}</b>
            </span>
          </div>
        </div>
      )}

      <p className="make-remaining" role="status">
        {stage === 'name'
          ? 'Start by naming them.'
          : stage === 'culture'
            ? 'Now choose the people they come from.'
            : stage === 'attributes'
              ? 'Next, take a row of Attributes from your book.'
              : stage === 'marks'
                ? 'Last, pick two things that mark them out.'
                : 'Ready — they can take to the road.'}
      </p>

      <div className="make-actions">
        <button onClick={onCancel}>Back</button>
        <button className="primary" onClick={submit} disabled={!culture || !attributeSet || !name.trim()}>
          Take to the road
        </button>
      </div>
    </section>
  );
}

/**
 * One question, numbered in the margin like a printed passage and
 * carrying its own answer once closed.
 */
function Folio({
  n,
  label,
  open,
  onToggle,
  done,
  summary,
  children,
}: {
  n: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  done: boolean;
  summary?: string;
  children: React.ReactNode;
}) {
  return (
    <details className={done ? 'folio make-folio is-done' : 'folio make-folio'} open={open}>
      <summary
        onClick={(e) => {
          e.preventDefault();
          onToggle();
        }}
      >
        <span className="make-folio-head">
          <span className="make-n">{n}</span>
          <span className="make-folio-label">{label}</span>
        </span>
        {done && summary && <span className="make-folio-answer">{summary}</span>}
      </summary>
      <div className="folio-body">{children}</div>
    </details>
  );
}
