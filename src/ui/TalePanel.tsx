import { changeResource, recordSkillRoll, spendHopeIfUsed } from '../engine/actions.ts';
import { createCombat, foeFromTemplate, type Combat } from '../engine/combat.ts';
import type { DicePack } from '../engine/dicePack.ts';
import type { Landmark } from '../engine/landmark.ts';
import { createLogEntry } from '../engine/log.ts';
import {
  advanceTale,
  beginTale,
  chapterProgress,
  closingText,
  currentChapter,
  taleProgress,
  type Tale,
  type TaleChapter,
  type TaleState,
} from '../engine/tale.ts';
import type { Chronicle, LogEntry } from '../engine/types.ts';
import { preferredFoeTactics } from './foeTacticsPref.ts';
import { RollPanel } from './RollPanel.tsx';

interface Props {
  chronicle: Chronicle;
  tales: Tale[];
  landmarks: Landmark[];
  combats: Combat[];
  dicePack: DicePack | null;
  onApply: (next: Chronicle, entries: LogEntry[]) => void;
  onBeginCombat: (combat: Combat) => void;
}

/** Paragraphs of narration, split on blank lines. */
function Told({ text, className = 'visit-narration' }: { text: string; className?: string }) {
  return (
    <>
      {text.split(/\n\s*\n/).map((p, i) => (
        <p key={i} className={className}>
          {p}
        </p>
      ))}
    </>
  );
}

function told(state: TaleState, chapter: TaleChapter, part: 'opening' | 'closing', prose: string): LogEntry {
  return createLogEntry({ type: 'prose', prose, payload: { tale: state.taleId, chapter: chapter.id, part } });
}

/**
 * The tale the company follows, told a chapter at a time (tale.ts): what
 * has happened, what to do next, and nothing beyond it. Lives on Places,
 * where most chapters lead.
 */
export function TalePanel({ chronicle, tales, landmarks, combats, dicePack, onApply, onBeginCombat }: Props) {
  if (tales.length === 0) return null;
  const state = chronicle.tale ?? null;
  const tale = state ? tales.find((t) => t.id === state.taleId) ?? null : null;

  if (!state || !tale || state.finished) {
    return <ChooseTale chronicle={chronicle} tales={tales} finished={state?.finished ? tale : null} onApply={onApply} />;
  }
  const chapter = currentChapter(tale, state);
  if (!chapter) return null;
  const progress = chapterProgress(chapter, state, chronicle, combats);
  const { done, total } = taleProgress(tale, state);
  const save = (next: TaleState, entries: LogEntry[] = [], base: Chronicle = chronicle) => onApply({ ...base, tale: next }, entries);

  function goOn(choice?: string) {
    const closing = closingText(chapter!, state!, progress);
    const next = advanceTale(tale!, state!, chronicle, choice, new Date(), progress.done && !!progress.lost);
    const entries = [told(state!, chapter!, 'closing', closing)];
    const nextChapter = currentChapter(tale!, next);
    if (nextChapter) entries.push(told(next, nextChapter, 'opening', `${nextChapter.title}. ${nextChapter.opening}`));
    else entries.push(createLogEntry({ type: 'prose', prose: `Here ends ${tale!.name}.`, payload: { tale: tale!.id, part: 'end' } }));
    save(next, entries);
  }

  const where = chapter.landmark ?? ('landmark' in chapter.until ? chapter.until.landmark : undefined);
  const place = where ? landmarks.find((l) => l.id === where) : undefined;

  return (
    <section className="roll-panel tale-panel">
      <p className="tale-kicker">
        <span className="label-caps">Your tale</span> {tale.name} · chapter {done + 1} of {total}
      </p>
      <h3>{chapter.title}</h3>
      <div className="tale-opening">
        <Told text={chapter.opening} />
      </div>

      {progress.done ? (
        <div className="tale-closing">
          <Told text={closingText(chapter, state, progress)} />
          {chapter.choices?.length ? (
            <div className="visit-actions">
              {chapter.choices.map((c) => (
                <button key={c.next} className="choice" onClick={() => goOn(c.next)}>
                  <span className="choice-name">{c.label}</span>
                </button>
              ))}
            </div>
          ) : (
            <button className="primary" onClick={() => goOn()}>
              {chapter.next ? 'Go on with the tale' : 'Close the tale'}
            </button>
          )}
        </div>
      ) : (
        <div className="tale-goal">
          <p className="make-hint-plain">
            <b>{chapter.goal}</b>
          </p>
          {chapter.hint && <p className="make-hint">{chapter.hint}</p>}
          <Waiting
            chapter={chapter}
            state={state}
            chronicle={chronicle}
            place={place}
            dicePack={dicePack}
            onTest={(next, entries, base) => save(next, entries, base)}
            onFight={(combat) => {
              save({ ...state, combatId: combat.id }, [createLogEntry({ type: 'prose', prose: `${chapter.until.kind === 'fight' ? chapter.until.name : combat.name}.`, payload: { tale: tale.id, chapter: chapter.id } })]);
              onBeginCombat(combat);
            }}
          />
          <details className="make-more tale-skip">
            <summary>Can't do this, or did it another way?</summary>
            <p className="make-hint-plain">
              The tale never holds up your game. If this happened in your own story, or you would rather not, tell it as done and
              read on.
            </p>
            <button className="ghost" onClick={() => save({ ...state, skipped: true })}>
              Tell this chapter as done
            </button>
          </details>
        </div>
      )}
    </section>
  );
}

/** What the chapter waits on, and the means to do it when the tale itself holds them. */
function Waiting({
  chapter,
  state,
  chronicle,
  place,
  dicePack,
  onTest,
  onFight,
}: {
  chapter: TaleChapter;
  state: TaleState;
  chronicle: Chronicle;
  place: Landmark | undefined;
  dicePack: DicePack | null;
  onTest: (next: TaleState, entries: LogEntry[], base: Chronicle) => void;
  onFight: (combat: Combat) => void;
}) {
  const t = chapter.until;
  const hero = chronicle.company.find((h) => h.id === chronicle.activeHeroId) ?? chronicle.company[0];
  const placeName = place?.name ?? 'the place it names';
  // A chapter's own hint says how better than these general lines.
  if (chapter.hint && (t.kind === 'arrive' || t.kind === 'lore' || t.kind === 'flag' || t.kind === 'rest')) return null;
  switch (t.kind) {
    case 'arrive':
      return <p className="make-hint">The tale goes on when you reach {placeName}: find it below and choose Go to.</p>;
    case 'lore':
    case 'flag':
      return <p className="make-hint">The tale goes on when you have found it out at {placeName}: go there, explore, and ask.</p>;
    case 'rest':
      return <p className="make-hint">The tale goes on when the company next rests: begin a Fellowship Phase when you can.</p>;
    case 'fight': {
      const count = t.foes.reduce((n, f) => n + f.count, 0);
      return (
        <div>
          <p className="make-hint">
            {count === 1 ? 'One foe' : `${count} foes`}: {t.foes.map((f) => `${f.count > 1 ? `${f.count} × ` : ''}${f.adversary.name}`).join(', ')}.
            The fight is played on the Battle tab; come back here when it is over.
          </p>
          {state.combatId ? (
            <p className="make-hint-plain">The fight is under way.</p>
          ) : (
            <button
              className="primary"
              onClick={() =>
                onFight(
                  createCombat({
                    name: t.name,
                    heroIds: chronicle.company.map((h) => h.id),
                    foes: t.foes.flatMap((f) => Array.from({ length: f.count }, () => foeFromTemplate(f.adversary))),
                    openingVolleys: t.volleys,
                    foeTactics: preferredFoeTactics(),
                  }),
                )
              }
            >
              To arms!
            </button>
          )}
        </div>
      );
    }
    case 'test': {
      if (!hero) return null;
      const skills: Record<string, number> = {};
      for (const s of t.skills) skills[s] = hero.skills[s] ?? 0;
      return (
        <div>
          <p className="make-hint-plain">{t.prompt}</p>
          <RollPanel
            hero={hero}
            companySize={chronicle.company.length}
            diceInputMode={chronicle.diceInputMode}
            dicePack={dicePack}
            skillOptions={skills}
            skillLabel="Skill"
            oneShot
            onResolved={({ skillName, result, inputMode }) => {
              const hope = spendHopeIfUsed(chronicle, hero.id, result, undefined);
              let base = hope.chronicle;
              const entries: LogEntry[] = [recordSkillRoll(hero.id, skillName, result, inputMode), ...hope.entries];
              if (!result.success && t.failureCost) {
                if (t.failureCost.endurance) {
                  const r = changeResource(base, hero.id, 'endurance', -t.failureCost.endurance, chronicle.diceInputMode);
                  base = r.chronicle;
                  entries.push(r.logEntry);
                }
                if (t.failureCost.shadow) {
                  const r = changeResource(base, hero.id, 'shadow', t.failureCost.shadow, chronicle.diceInputMode);
                  base = r.chronicle;
                  entries.push(r.logEntry);
                }
              }
              onTest({ ...state, test: result.success ? 'success' : 'failure' }, entries, base);
            }}
          />
          {t.failureCost && (
            <p className="make-hint">
              Failing costs {[t.failureCost.endurance && `${t.failureCost.endurance} Endurance`, t.failureCost.shadow && `${t.failureCost.shadow} Shadow`].filter(Boolean).join(' and ')}
              ; either way, the tale goes on.
            </p>
          )}
        </div>
      );
    }
    case 'ready':
      return null;
  }
}

function ChooseTale({ chronicle, tales, finished, onApply }: { chronicle: Chronicle; tales: Tale[]; finished: Tale | null; onApply: (next: Chronicle, entries: LogEntry[]) => void }) {
  const others = tales.filter((t) => t.id !== finished?.id);
  return (
    <section className="roll-panel tale-panel">
      {finished && (
        <p className="visit-narration">
          You have seen <b>{finished.name}</b> to its end. It is all in your chronicle.
        </p>
      )}
      {others.length > 0 && (
        <>
          <h3>{finished ? 'Another tale' : 'A tale to follow'}</h3>
          <p className="make-teach">
            A <b>tale</b> is a story told to you a chapter at a time, as a Loremaster would tell it: you only ever learn what has
            happened and what to do next, never what lies ahead. It leads you to places in your books and weaves them together.
            Between chapters, play as you like.
          </p>
          <div className="visit-actions">
            {others.map((tale) => (
              <button
                key={tale.id}
                className="choice"
                onClick={() => {
                  const state = beginTale(tale, chronicle);
                  const first = tale.chapters[0];
                  onApply({ ...chronicle, tale: state }, [
                    createLogEntry({ type: 'prose', prose: `Here begins ${tale.name}.`, payload: { tale: tale.id, part: 'begin' } }),
                    told(state, first, 'opening', `${first.title}. ${first.opening}`),
                  ]);
                }}
              >
                <span className="choice-name">Begin {tale.name}</span>
                <span className="choice-blurb">{tale.about}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
