import { useState } from 'react';
import type { Landmark } from '../engine/landmark.ts';
import { createLogEntry } from '../engine/log.ts';
import {
  acceptQuest,
  choosePatron,
  endQuest,
  nextQuestIndex,
  patronsForCompany,
  rollQuestIndex,
  updateQuest,
  type Patron,
  type PatronQuest,
} from '../engine/patron.ts';
import type { Chronicle, LogEntry } from '../engine/types.ts';
import type { WorldMap } from '../engine/worldMap.ts';
import { BookPicture } from './BookPicture.tsx';

interface Props {
  chronicle: Chronicle;
  patrons: Patron[];
  landmarks: Landmark[];
  /** Pictures live in the maps store. */
  maps: WorldMap[];
  onApply: (next: Chronicle, entries: LogEntry[]) => void;
  /**
   * The book lets a company change its patron only by meeting the new one
   * during a Fellowship Phase (core p.52, p.121), so only that screen offers it.
   */
  canChange?: boolean;
}

/**
 * The company's patron and the quest they gave (core p.52; Strider Mode
 * p.5-7). Chosen once; then each quest comes from their six, picked, rolled
 * on the Success die, or taken in order.
 */
export function PatronPanel({ chronicle, patrons, landmarks, maps, onApply, canChange = false }: Props) {
  const [changing, setChanging] = useState(false);
  if (patrons.length === 0) return null;
  const state = chronicle.patron ?? null;
  const patron = state ? patrons.find((p) => p.id === state.patronId) ?? null : null;

  if (!state || !patron || changing) {
    return (
      <ChoosePatron
        chronicle={chronicle}
        patrons={patrons}
        maps={maps}
        current={patron}
        onCancel={patron ? () => setChanging(false) : undefined}
        onChoose={(p) => {
          setChanging(false);
          const next = { ...chronicle, patron: choosePatron(state, p) };
          onApply(next, [createLogEntry({ type: 'prose', prose: `${p.name} becomes the company's patron.` })]);
        }}
      />
    );
  }

  return (
    <section className="roll-panel patron-panel">
      <div className="patron-head">
        <PatronPicture patron={patron} maps={maps} />
        <div>
          <span className="label-caps">Your patron</span>
          <h3>{patron.name}</h3>
          <p className="make-hint">{patron.agenda}</p>
        </div>
        {canChange && (
          <button className="ghost" onClick={() => setChanging(true)}>
            Meet another patron…
          </button>
        )}
      </div>
      {state.quest ? (
        <QuestView
          quest={state.quest}
          patron={patron}
          landmarks={landmarks}
          onUpdate={(patch) => onApply({ ...chronicle, patron: updateQuest(state, patch) }, [])}
          onEnd={(how) =>
            onApply({ ...chronicle, patron: endQuest(state) }, [
              createLogEntry({
                type: 'prose',
                prose:
                  how === 'completed'
                    ? `The quest for ${patron.name} is done: ${state.quest!.text}`
                    : `The quest for ${patron.name} is set aside: ${state.quest!.text}`,
                payload: { patronQuest: how },
              }),
            ])
          }
        />
      ) : (
        <AskForQuest
          patron={patron}
          done={state.done}
          next={nextQuestIndex(state)}
          onAccept={(index, how) =>
            onApply({ ...chronicle, patron: acceptQuest(state, patron, index, how) }, [
              createLogEntry({
                type: 'prose',
                prose: `${patron.name} asks the company: ${patron.quests[index]}`,
                payload: { patronQuest: 'accepted', patron: patron.name, quest: index + 1 },
              }),
            ])
          }
        />
      )}
      {!canChange && (
        <p className="make-hint">To take a different patron, meet them during a Fellowship Phase, where they can be found.</p>
      )}
    </section>
  );
}

/** "Gilraen, daughter of Dírhael" → "Gilraen", for running text; the full name heads the card. */
function short(p: Patron): string {
  return p.name.split(',')[0].trim();
}

function PatronPicture({ patron, maps }: { patron: Patron; maps: WorldMap[] }) {
  const pic = patron.picture ? maps.find((m) => m.id === patron.picture) : undefined;
  return pic ? <BookPicture picture={pic} name={patron.name} className="patron-picture" /> : null;
}

function ChoosePatron({ chronicle, patrons, maps, current, onChoose, onCancel }: {
  chronicle: Chronicle;
  patrons: Patron[];
  maps: WorldMap[];
  current: Patron | null;
  onChoose: (p: Patron) => void;
  onCancel?: () => void;
}) {
  const callings = chronicle.company.map((h) => h.calling).filter(Boolean);
  const solo = chronicle.company.length === 1;
  return (
    <section className="roll-panel patron-panel">
      <h3>{current ? 'Meet another patron' : 'Who sends you adventuring?'}</h3>
      <p className="make-teach">
        A <b>patron</b> is one of the wise and great folk of Middle-earth who has taken an interest in {solo ? 'you' : 'your company'}.
        They give you <b>quests</b>, a reason to go out into the world, and help in their own way. Choose the one whose aims are
        closest to {solo ? 'your hero’s' : 'your heroes’'}: a patron marked ★ favours {solo ? 'your' : 'one of your'} Calling
        {solo ? '' : 's'}, so their quests will suit {solo ? 'you' : 'the company'}.
        {current && ' Changing patron starts their quests afresh.'}
      </p>
      <div className="patron-list">
        {patronsForCompany(patrons, callings).map(({ patron, matches }) => (
          <details key={patron.id} className={`patron-option${patron.id === current?.id ? ' is-current' : ''}`}>
            <summary>
              <span className="patron-name">
                {matches.length > 0 && <span title={`Favours ${matches.join(' and ')}`}>★ </span>}
                {patron.name}
              </span>
              <span className="make-hint">{patron.agenda}</span>
            </summary>
            <div className="patron-body">
              <PatronPicture patron={patron} maps={maps} />
              <p>{patron.about}</p>
              <dl className="patron-facts">
                <dt>Favours</dt>
                <dd>{patron.favouredCallings.join(', ')}{matches.length > 0 && ` (★ ${matches.join(' and ')})`}</dd>
                <dt>Their help</dt>
                <dd>
                  {patron.advantage}
                  {patron.fellowshipBonus > 0 && ` Fellowship +${patron.fellowshipBonus}.`}
                </dd>
                {patron.foundAt.length > 0 && (
                  <>
                    <dt>Found at</dt>
                    <dd>{patron.foundAt.map((f) => f.name).join('; ')}</dd>
                  </>
                )}
              </dl>
              <p className="make-hint">{patron.sourceReference}</p>
              {patron.id !== current?.id && (
                <button className="primary" onClick={() => onChoose(patron)}>
                  Take {short(patron)} as our patron
                </button>
              )}
            </div>
          </details>
        ))}
      </div>
      {onCancel && (
        <button className="ghost" onClick={onCancel}>
          Keep {short(current!)}
        </button>
      )}
    </section>
  );
}

function AskForQuest({ patron, done, next, onAccept }: {
  patron: Patron;
  done: number[];
  next: number | null;
  onAccept: (index: number, how: PatronQuest['how']) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="patron-ask">
      <p className="make-teach">
        Ask {short(patron)} what they need. You can <b>roll the Success die</b> and let chance choose, take their quests{' '}
        <b>in order</b>, or <b>choose</b> the one that interests you (Strider Mode p.5). Taking a quest counts towards your
        Experience at the next rest.
      </p>
      <div className="toolbar">
        <button className="primary" onClick={() => onAccept(rollQuestIndex(), 'rolled')}>
          Roll for a quest
        </button>
        {next !== null && <button onClick={() => onAccept(next, 'next')}>The next quest</button>}
        <button className="ghost" aria-expanded={choosing} onClick={() => setChoosing((c) => !c)}>
          Choose one…
        </button>
      </div>
      {choosing && (
        <ol className="patron-quests">
          {patron.quests.map((q, i) => (
            <li key={i} className={done.includes(i) ? 'is-done' : ''}>
              <button className="choice" onClick={() => onAccept(i, 'chosen')}>
                <span className="choice-name">{q}</span>
                {done.includes(i) && <span className="choice-blurb">Done before</span>}
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function QuestView({ quest, patron, landmarks, onUpdate, onEnd }: {
  quest: PatronQuest;
  patron: Patron;
  landmarks: Landmark[];
  onUpdate: (patch: Partial<Pick<PatronQuest, 'destination' | 'notes'>>) => void;
  onEnd: (how: 'completed' | 'abandoned') => void;
}) {
  const [notes, setNotes] = useState(quest.notes ?? '');
  const [where, setWhere] = useState(quest.destination && !quest.destination.landmarkId ? quest.destination.name : '');
  const landmarkValue = quest.destination?.landmarkId ?? (quest.destination ? 'elsewhere' : '');
  return (
    <div className="patron-quest">
      <span className="label-caps">The quest{quest.how === 'rolled' ? `: the die chose ${quest.index + 1}` : ''}</span>
      <blockquote className="patron-quest-text">{quest.text}</blockquote>
      <p className="make-teach">
        Imagine {short(patron)} telling you more: who is involved, where it leads, what they fear. If you are not sure, ask the{' '}
        <b>Oracle</b>: a yes-or-no question, or the Lore Table for an idea. If it leads somewhere, set where, then go there from
        Places or plan the way on the Road.
      </p>
      <label className="make-field">
        <span className="label-caps">Where it leads</span>
        <select
          value={landmarkValue}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '') onUpdate({ destination: undefined });
            else if (v === 'elsewhere') onUpdate({ destination: { name: where || 'Somewhere else' } });
            else onUpdate({ destination: { landmarkId: v, name: landmarks.find((l) => l.id === v)?.name ?? v } });
          }}
        >
          <option value="">Not decided yet</option>
          {landmarks.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
          <option value="elsewhere">Somewhere else…</option>
        </select>
      </label>
      {landmarkValue === 'elsewhere' && (
        <label className="make-field">
          <span className="label-caps">Name the place</span>
          <input value={where} onChange={(e) => setWhere(e.target.value)} onBlur={() => onUpdate({ destination: { name: where || 'Somewhere else' } })} />
        </label>
      )}
      <label className="make-field">
        <span className="label-caps">What you know</span>
        <textarea
          rows={3}
          value={notes}
          placeholder={`What did ${short(patron)} tell you?`}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== (quest.notes ?? '') && onUpdate({ notes })}
        />
      </label>
      <div className="toolbar">
        <button className="primary" onClick={() => onEnd('completed')}>
          The quest is done
        </button>
        <button className="ghost" onClick={() => onEnd('abandoned')}>
          Set it aside
        </button>
      </div>
    </div>
  );
}
