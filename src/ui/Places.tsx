import { useState } from 'react';
import { changeResource, recordSkillRoll } from '../engine/actions.ts';
import { adversaryFromTemplate, createCombat, type Combat } from '../engine/combat.ts';
import {
  attemptReveal,
  availableChoices,
  availableExits,
  availableReveals,
  chooseSituation,
  completeStep,
  councilAttempt,
  councilState,
  currentStep,
  enterLocation,
  foeCount,
  rest,
  shadowGain,
  startVisit,
  type Landmark,
  type LandmarkVisit,
  type Reveal,
  type Step,
} from '../engine/landmark.ts';
import { createLogEntry } from '../engine/log.ts';
import type { StepTemplate } from '../engine/stepTemplate.ts';
import type { Chronicle, Hero, LogEntry } from '../engine/types.ts';
import type { DicePack } from '../engine/dicePack.ts';
import { RollPanel } from './RollPanel.tsx';

interface Props {
  chronicle: Chronicle;
  landmarks: Landmark[];
  /** The step template combats run with; null when none exists yet. */
  combatTemplate: StepTemplate | null;
  dicePack: DicePack | null;
  /** Save the chronicle (visits live on it) and append these entries. */
  onApply: (chronicle: Chronicle, entries: LogEntry[]) => Promise<void> | void;
  onBeginCombat: (combat: Combat) => void;
  onImportPack: (file: File) => void;
}

const DANGER: Record<Landmark['landDanger'], { label: string; what: string }> = {
  border: { label: 'Border Land', what: 'Near to safety. Journey events here are kinder, and the Eye is slow to notice you.' },
  wild: { label: 'Wild Land', what: 'Far from help. Journeys here are harder, and the Eye notices sooner.' },
  dark: { label: 'Dark Land', what: "Under the Shadow's hand. Journeys here go badly, and the Eye is close." },
};

/**
 * Places from the player's own books, run as a Loremaster would: it says
 * what the heroes see, keeps the book's secrets until a roll earns them,
 * and springs what the book has waiting there. The player never reads the
 * landmark itself, only what a visit uncovers. When the heroes do
 * something the book never imagined, the Oracle answers, as in any
 * Strider Mode game.
 */
export function Places({ chronicle, landmarks, combatTemplate, dicePack, onApply, onBeginCombat, onImportPack }: Props) {
  const visits = chronicle.landmarkVisits ?? [];
  const active = visits.find((v) => v.status === 'active') ?? null;
  const landmark = active ? (landmarks.find((l) => l.id === active.landmarkId) ?? null) : null;

  function saveVisit(visit: LandmarkVisit, entries: LogEntry[] = [], base: Chronicle = chronicle) {
    const others = (base.landmarkVisits ?? []).filter((v) => v.id !== visit.id);
    return onApply({ ...base, landmarkVisits: [...others, visit] }, entries);
  }

  function prose(visit: LandmarkVisit, text: string): LogEntry {
    return createLogEntry({ type: 'prose', prose: text, journeyId: visit.id, heroId: chronicle.activeHeroId ?? undefined });
  }

  if (landmarks.length === 0) {
    return (
      <section className="places">
        <header className="places-head">
          <h2>Places</h2>
          <p className="make-teach">
            Your sourcebooks describe places, people and the trouble waiting there. Load a{' '}
            <b>landmark pack</b> made from your own books and Lagalag becomes your Loremaster for
            those places: it tells you what you see, keeps the book's secrets until you earn them,
            and springs what the book has waiting. You never need to read the landmark yourself.
          </p>
        </header>
        <label className="pack-picker">
          <span className="primary-like">Load a landmark pack…</span>
          <input
            type="file"
            accept="application/json,.json"
            aria-label="Load a landmark pack"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportPack(file);
              e.target.value = '';
            }}
          />
        </label>
      </section>
    );
  }

  if (!active || !landmark) {
    return (
      <section className="places">
        <header className="places-head">
          <h2>Places</h2>
          <p className="make-teach">
            Places from your books. Go to one and Lagalag plays the Loremaster there: it describes
            what you find, keeps its secrets until a roll earns them, and brings on whatever waits
            there. When you try something the book never imagined, ask the <b>Oracle</b>, as Strider
            Mode does.
          </p>
        </header>
        <div className="places-list">
          {landmarks.map((l) => {
            const past = visits.find((v) => v.landmarkId === l.id);
            return (
              <article key={l.id} className="place-card">
                <h3>{l.name}</h3>
                <p className="place-meta">
                  {l.region && <>{l.region} · </>}
                  <span title={DANGER[l.landDanger].what}>{DANGER[l.landDanger].label}</span>
                </p>
                {l.rumour && (
                  <blockquote className="place-rumour">
                    <span className="label-caps">What folk say</span>
                    <p>{l.rumour}</p>
                  </blockquote>
                )}
                <p className="make-hint">{DANGER[l.landDanger].what}</p>
                {past ? (
                  <button
                    className="primary"
                    onClick={() => void saveVisit({ ...past, status: 'active' }, [prose(past, `The company returns to ${l.name}.`)])}
                  >
                    Return to {l.name}
                  </button>
                ) : (
                  <button
                    className="primary"
                    onClick={() => {
                      const v = startVisit(l);
                      const here = l.locations.find((x) => x.id === v.location);
                      void saveVisit(v, [prose(v, `The company comes to ${l.name}. ${here?.arrival ?? ''}`.trim())]);
                    }}
                  >
                    Go to {l.name}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <VisitView
      chronicle={chronicle}
      landmark={landmark}
      visit={active}
      combatTemplate={combatTemplate}
      dicePack={dicePack}
      save={saveVisit}
      prose={prose}
      onApply={onApply}
      onBeginCombat={onBeginCombat}
    />
  );
}

function VisitView({
  chronicle,
  landmark,
  visit,
  combatTemplate,
  dicePack,
  save,
  prose,
  onBeginCombat,
}: {
  chronicle: Chronicle;
  landmark: Landmark;
  visit: LandmarkVisit;
  combatTemplate: StepTemplate | null;
  dicePack: DicePack | null;
  save: (visit: LandmarkVisit, entries?: LogEntry[], base?: Chronicle) => Promise<void> | void;
  prose: (visit: LandmarkVisit, text: string) => LogEntry;
  onApply: (chronicle: Chronicle, entries: LogEntry[]) => Promise<void> | void;
  onBeginCombat: (combat: Combat) => void;
}) {
  const [trying, setTrying] = useState<Reveal | null>(null);
  /** A roll's consequence waits until the player has seen the dice. */
  const [pending, setPending] = useState<null | (() => void)>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const here = landmark.locations.find((l) => l.id === visit.location);
  const step = currentStep(visit);
  const hero = chronicle.company.find((h) => h.id === chronicle.activeHeroId) ?? chronicle.company[0];
  const learned = visit.revealed
    .map((id) => landmark.reveals.find((r) => r.id === id))
    .filter((r): r is Reveal => !!r);
  const people = visit.peopleMet.map((id) => landmark.people.find((p) => p.id === id)).filter(Boolean);

  function go(to: string, label: string) {
    const next = enterLocation(landmark, visit, to);
    const loc = landmark.locations.find((l) => l.id === to);
    void save(next, [prose(next, `${label}. ${loc?.arrival ?? ''}`.trim())]);
  }

  return (
    <section className="places visit">
      <header className="places-head">
        <p className="place-meta">
          {landmark.name} · {DANGER[landmark.landDanger].label}
        </p>
        <h2>{here?.name ?? landmark.name}</h2>
      </header>

      {step ? (
        <StepView
          key={`${visit.queue.length}-${step.situationId}-${step.step.type}`}
          chronicle={chronicle}
          landmark={landmark}
          visit={visit}
          step={step.step}
          title={landmark.situations.find((s) => s.id === step.situationId)?.title ?? ''}
          hero={hero}
          combatTemplate={combatTemplate}
          dicePack={dicePack}
          save={save}
          prose={prose}
          onBeginCombat={onBeginCombat}
        />
      ) : (
        <div className="visit-body">
          <div className="visit-scene">
            {here && <p className="visit-arrival">{here.arrival}</p>}
            {people.length > 0 && (
              <div className="visit-people">
                {people.map((p) => (
                  <div key={p!.id} className="person-card">
                    <span className="choice-name">{p!.name}</span>
                    {p!.occupation && <span className="choice-note">{p!.occupation}</span>}
                    {p!.appearance && <span className="choice-blurb">{p!.appearance}</span>}
                    {p!.features.length > 0 && <span className="choice-blurb"><i>{p!.features.join(', ')}</i></span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {notice && !trying && <p className="make-hint-plain" role="status">{notice}</p>}
          {trying && hero ? (
            <div className="visit-try">
              <p className="make-teach">{trying.prompt}</p>
              <RollPanel
                hero={hero}
                companySize={chronicle.company.length}
                diceInputMode={chronicle.diceInputMode}
                dicePack={dicePack}
                skillOptions={pick(hero, trying.skills)}
                skillLabel="Skill"
                oneShot
                onResolved={({ skillName, result, inputMode }) => {
                  const next = attemptReveal(landmark, visit, trying.id, result.success);
                  const entries = [recordSkillRoll(hero.id, skillName, result, inputMode, visit.id)];
                  if (result.success) entries.push(prose(next, trying.text));
                  setPending(() => () => {
                    void save(next, entries);
                    setTrying(null);
                    setPending(null);
                    setNotice(result.success ? null : 'Nothing comes of it, this time. You can try again, though not without cost.');
                  });
                }}
              />
              {pending ? (
                <button className="primary" onClick={pending}>
                  Continue
                </button>
              ) : (
                <button className="ghost" onClick={() => setTrying(null)}>
                  Not now
                </button>
              )}
            </div>
          ) : (
            <div className="visit-actions">
              {availableReveals(landmark, visit).map((r) => (
                <button key={r.id} className="choice" onClick={() => { setNotice(null); setTrying(r); }}>
                  <span className="choice-name">{r.prompt}</span>
                  <span className="choice-note">{r.skills.join(' · ')}</span>
                </button>
              ))}
              {availableChoices(landmark, visit).map((s) => (
                <button
                  key={s.id}
                  className="choice"
                  onClick={() => void save(chooseSituation(landmark, visit, s.id))}
                >
                  <span className="choice-name">{s.trigger.kind === 'choice' ? s.trigger.label : s.title}</span>
                </button>
              ))}
              {availableExits(landmark, visit).map((e) => (
                <button key={e.to} className="choice" onClick={() => go(e.to, e.label)}>
                  <span className="choice-name">{e.label}</span>
                  <span className="choice-note">Move on</span>
                </button>
              ))}
              <button
                className="choice"
                onClick={() => void save(rest(landmark, visit), [prose(visit, `The company makes camp at ${here?.name ?? landmark.name}.`)])}
              >
                <span className="choice-name">Make camp here</span>
                <span className="choice-note">Rest the night</span>
              </button>
              <button
                className="choice"
                onClick={() => void save({ ...visit, status: 'left' }, [prose(visit, `The company leaves ${landmark.name}.`)])}
              >
                <span className="choice-name">Leave {landmark.name}</span>
                <span className="choice-note">You can come back</span>
              </button>
            </div>
          )}

          <p className="make-hint">
            Something the book doesn't cover? Ask the <b>Oracle</b> a yes/no question, as in any Strider
            Mode game.
          </p>

          {learned.length > 0 && (
            <section className="visit-learned" aria-label="What you have learned">
              <h3>What you have learned</h3>
              {[...learned].reverse().map((r) => (
                <p key={r.id}>{r.text}</p>
              ))}
            </section>
          )}
        </div>
      )}
    </section>
  );
}

/** The listed skills with this hero's ranks, for a roll limited to them. */
function pick(hero: Hero, skills: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of skills) out[s] = hero.skills[s] ?? 0;
  return out;
}

function StepView({
  chronicle,
  landmark,
  visit,
  step,
  title,
  hero,
  combatTemplate,
  dicePack,
  save,
  prose,
  onBeginCombat,
}: {
  chronicle: Chronicle;
  landmark: Landmark;
  visit: LandmarkVisit;
  step: Step;
  title: string;
  hero: Hero | undefined;
  combatTemplate: StepTemplate | null;
  dicePack: DicePack | null;
  save: (visit: LandmarkVisit, entries?: LogEntry[], base?: Chronicle) => Promise<void> | void;
  prose: (visit: LandmarkVisit, text: string) => LogEntry;
  onBeginCombat: (combat: Combat) => void;
}) {
  // A Shadow step walks the company one hero at a time.
  const [shadowIndex, setShadowIndex] = useState(0);
  const [shadowFailed, setShadowFailed] = useState(false);
  const [shadowBase, setShadowBase] = useState<Chronicle>(chronicle);
  const [shadowEntries, setShadowEntries] = useState<LogEntry[]>([]);
  /** A roll's consequence waits until the player has seen the dice. */
  const [pending, setPending] = useState<null | (() => void)>(null);
  const then = (action: () => void) => setPending(() => () => {
    setPending(null);
    action();
  });
  const continueButton = pending && (
    <button className="primary" onClick={pending}>
      Continue
    </button>
  );

  const frame = (body: React.ReactNode) => (
    <div className="visit-step" role="region" aria-label={title || 'What happens'}>
      {title && <p className="label-caps">{title}</p>}
      {body}
    </div>
  );

  if (step.type === 'narrate') {
    return frame(
      <>
        <p className="visit-narration">{step.text}</p>
        <button className="primary" onClick={() => void save(completeStep(landmark, visit), [prose(visit, step.text)])}>
          Continue
        </button>
      </>,
    );
  }

  if (step.type === 'choice') {
    return frame(
      <>
        <p className="visit-narration">{step.prompt}</p>
        <div className="visit-actions">
          {step.options.map((o) => (
            <button
              key={o.label}
              className="choice"
              onClick={() => void save(completeStep(landmark, visit, o.steps), [prose(visit, `${step.prompt} — ${o.label}.`)])}
            >
              <span className="choice-name">{o.label}</span>
            </button>
          ))}
        </div>
      </>,
    );
  }

  if (step.type === 'roll' && hero) {
    return frame(
      <>
        <p className="visit-narration">{step.prompt}</p>
        <RollPanel
          hero={hero}
          companySize={chronicle.company.length}
          diceInputMode={chronicle.diceInputMode}
          dicePack={dicePack}
          skillOptions={pick(hero, step.skills)}
          skillLabel="Skill"
          oneShot
          onResolved={({ skillName, result, inputMode }) =>
            then(() =>
              void save(completeStep(landmark, visit, result.success ? step.success : step.failure), [
                recordSkillRoll(hero.id, skillName, result, inputMode, visit.id),
              ]),
            )
          }
        />
        {continueButton}
      </>,
    );
  }

  if (step.type === 'council' && hero) {
    const state = councilState(visit);
    const p = visit.councilProgress ?? { successes: 0, attempts: 0 };
    return frame(
      <>
        <p className="visit-narration">{step.prompt}</p>
        <p className="make-hint-plain">
          <b>
            {p.successes} of {step.resistance} successes
          </b>
          {step.attempts > 0 && <> · {Math.max(0, step.attempts - p.attempts)} attempts left</>}. Each
          successful roll counts once, plus once for every six (Success icon) on it.
        </p>
        {continueButton}
        {state === 'open' && !pending ? (
          <RollPanel
            key={p.attempts}
            hero={hero}
            companySize={chronicle.company.length}
            diceInputMode={chronicle.diceInputMode}
            dicePack={dicePack}
            skillOptions={pick(hero, step.skills)}
            skillLabel="Skill"
            oneShot
            onResolved={({ skillName, result, inputMode }) =>
              then(() =>
                void save(councilAttempt(visit, result.success, result.sixCount), [
                  recordSkillRoll(hero.id, skillName, result, inputMode, visit.id),
                ]),
              )
            }
          />
        ) : state === 'open' ? null : (
          <button
            className="primary"
            onClick={() => void save(completeStep(landmark, visit, state === 'won' ? step.success : step.failure))}
          >
            {state === 'won' ? 'They are won over. Continue' : 'They will not be moved. Continue'}
          </button>
        )}
      </>,
    );
  }

  if (step.type === 'combat') {
    const foes = step.foes.flatMap((f) => {
      const template = landmark.adversaries.find((a) => a.id === f.adversary);
      return template ? Array.from({ length: foeCount(f.count, chronicle.company.length) }, () => template) : [];
    });
    return frame(
      <>
        <p className="visit-narration">
          {step.name}: {summarise(foes.map((f) => f.name))}.
        </p>
        {combatTemplate ? (
          <button
            className="primary"
            onClick={() => {
              const combat = createCombat({
                name: step.name,
                stepTemplateId: combatTemplate.id,
                heroIds: chronicle.company.map((h) => h.id),
                adversaries: foes.map((f) => adversaryFromTemplate(f)),
              });
              void save(completeStep(landmark, visit), [prose(visit, `${step.name}: ${summarise(foes.map((f) => f.name))}.`)]);
              onBeginCombat(combat);
            }}
          >
            To arms!
          </button>
        ) : (
          <p role="status">There is no combat round template yet; make one on the Setup tab, then come back.</p>
        )}
      </>,
    );
  }

  if (step.type === 'resource') {
    const who = chronicle.company.filter(
      (h) => !step.cultures?.length || step.cultures.some((c) => c.toLowerCase() === h.culture.toLowerCase()),
    );
    const label = { endurance: 'Endurance', hope: 'Hope', fatigue: 'Fatigue', shadow: 'Shadow' }[step.field];
    return frame(
      <>
        {step.text && <p className="visit-narration">{step.text}</p>}
        <p className="make-hint-plain">
          {who.length === 0
            ? 'No one in the company is affected.'
            : `${who.map((h) => h.name).join(', ')}: ${step.amount > 0 ? '+' : ''}${step.amount} ${label}.`}
        </p>
        <button
          className="primary"
          onClick={() => {
            let base = chronicle;
            const entries: LogEntry[] = [];
            for (const h of who) {
              const r = changeResource(base, h.id, step.field, step.amount, chronicle.diceInputMode, visit.id);
              base = r.chronicle;
              entries.push(r.logEntry);
            }
            void save(completeStep(landmark, visit), entries, base);
          }}
        >
          Continue
        </button>
      </>,
    );
  }

  if (step.type === 'shadow') {
    const company = shadowBase.company;
    const current = company[shadowIndex];
    const testable = step.source !== 'Misdeed';
    const ability = step.source === 'Dread' ? 'Valour' : 'Wisdom';
    const finish = (base: Chronicle, entries: LogEntry[], failed: boolean) =>
      void save(completeStep(landmark, visit, failed ? (step.onFail ?? []) : []), entries, base);
    const applyGain = (reduce: number, extra: LogEntry[]) => {
      const h = shadowBase.company[shadowIndex];
      const gain = shadowGain(step.points, reduce, h.resources.shadow, h.resources.hopeMax || h.resources.hope);
      let base = shadowBase;
      const entries = [...shadowEntries, ...extra];
      if (gain > 0) {
        const r = changeResource(base, h.id, 'shadow', gain, chronicle.diceInputMode, visit.id);
        base = r.chronicle;
        entries.push(r.logEntry);
      }
      const failed = shadowFailed || reduce === 0;
      if (shadowIndex + 1 >= company.length) {
        finish(base, entries, failed);
      } else {
        setShadowBase(base);
        setShadowEntries(entries);
        setShadowFailed(failed);
        setShadowIndex(shadowIndex + 1);
      }
    };
    if (!current) return null;
    return frame(
      <>
        <p className="make-teach">
          <b>Shadow ({step.source}).</b> {current.name} gains {step.points} Shadow.{' '}
          {testable ? (
            <>
              A <b>Shadow test</b> can resist it: roll {ability}. A success cancels 1 point, plus 1 for
              each six.
            </>
          ) : (
            <>A misdeed can't be resisted.</>
          )}
        </p>
        {testable ? (
          <RollPanel
            key={current.id}
            hero={current}
            companySize={chronicle.company.length}
            diceInputMode={chronicle.diceInputMode}
            dicePack={dicePack}
            skillOptions={{ [ability]: ability === 'Valour' ? current.valour : current.wisdom }}
            skillLabel="Shadow test"
            initialAttribute={ability === 'Valour' ? 'heart' : 'wits'}
            oneShot
            onResolved={({ skillName, result, inputMode }) =>
              then(() =>
                applyGain(result.success ? 1 + result.sixCount : 0, [
                  recordSkillRoll(current.id, skillName, result, inputMode, visit.id),
                ]),
              )
            }
          />
        ) : (
          <button className="primary" onClick={() => applyGain(0, [])}>
            Continue
          </button>
        )}
        {continueButton}
      </>,
    );
  }

  return frame(
    <button className="primary" onClick={() => void save(completeStep(landmark, visit))}>
      Continue
    </button>,
  );
}

function summarise(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, c]) => (c > 1 ? `${c} × ${n}` : n)).join(', ') || 'nobody';
}
