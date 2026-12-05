import { PatronPanel } from './PatronPanel.tsx';
import type { Patron } from '../engine/patron.ts';
import type { Landmark } from '../engine/landmark.ts';
import type { WorldMap } from '../engine/worldMap.ts';
import { useState } from 'react';
import {
  recordExperienceSpend,
  recordFellowshipEvent,
  recordMilestoneAward,
  recordSkillRoll,
  spendHopeIfUsed,
  recordTableRoll,
} from '../engine/actions.ts';
import { advancementOptions, EXPERIENCE_MILESTONES, type AdvancementOption, type ExperienceTarget } from '../engine/experience.ts';
import { SKILL_COLUMNS } from '../data/skills.ts';
import type { MilestoneLimit } from '../engine/milestoneEvidence.ts';
import {
  completeHeroTurn,
  setPatronErrand,
  type FellowshipPhase,
} from '../engine/fellowshipPhase.ts';
import type { OracleTable } from '../engine/oracleTable.ts';
import { currentStep, completeStep } from '../engine/stepRunner.ts';
import type { StepTemplate, StepTemplateStep } from '../engine/stepTemplate.ts';
import type { Chronicle, Hero, LogEntry } from '../engine/types.ts';
import { ResourceChangeStepUI } from './ResourceChangeStepUI.tsx';
import { RollPanel } from './RollPanel.tsx';
import { TableRoller } from './TableRoller.tsx';

interface ApplyParams {
  chronicle: Chronicle;
  phase: FellowshipPhase;
  logEntries: LogEntry[];
}

interface Props {
  chronicle: Chronicle;
  phase: FellowshipPhase;
  template: StepTemplate;
  oracleTables: OracleTable[];
  /** This phase's log entries: what was earned and bought survives a reload. */
  log: LogEntry[];
  /** The Combat Proficiencies a hero can learn (from the culture pack's rules). */
  proficiencies: readonly string[];
  /** How often each milestone may be claimed this rest, from the record. */
  limits: Record<string, MilestoneLimit>;
  onApply: (params: ApplyParams) => void;
  onDismiss: () => void;
  /** For the patron at the end of the rest: the Meet Patron undertaking (core p.121). */
  patrons?: Patron[];
  landmarks?: Landmark[];
  maps?: WorldMap[];
}

// F4.6 — runs the Fellowship Phase's step template once per hero, reusing
// the same generic interpreter (stepRunner.ts) Journey uses, plus
// RollPanel/TableRoller/ResourceChangeStepUI for the interactive steps.
// Milestone awards and experience spends aren't template steps (F4.2/F4.4)
// — they're always-available actions during a hero's turn.

export function FellowshipRunner({ chronicle, phase, template, oracleTables, log, proficiencies, limits, onApply, onDismiss, patrons = [], landmarks = [], maps = [] }: Props) {
  if (phase.status === 'completed') {
    return (
      <PatronErrandView
        chronicle={chronicle}
        phase={phase}
        onApply={onApply}
        onDismiss={onDismiss}
        patrons={patrons}
        landmarks={landmarks}
        maps={maps}
      />
    );
  }

  const { position: workingPhase, step } = currentStep(phase, template);
  const hero = chronicle.company.find((h) => h.id === workingPhase.heroOrder[workingPhase.currentHeroIndex]);

  if (!hero) {
    return (
      <section className="roll-panel">
        <p role="status">This hero is no longer in the company.</p>
        <button onClick={() => onApply({ chronicle, phase: completeHeroTurn(workingPhase), logEntries: [] })}>
          Skip
        </button>
      </section>
    );
  }

  if (!step) {
    return (
      <section className="roll-panel">
        <p>{hero.name}'s steps are done. Spend any points below before you finish: they keep if you don't.</p>
        <button className="primary" onClick={() => onApply({ chronicle, phase: completeHeroTurn(workingPhase), logEntries: [] })}>
          {workingPhase.currentHeroIndex + 1 >= workingPhase.heroOrder.length ? 'Finish phase' : 'Next hero'}
        </button>
        <ExperiencePanel key={hero.id} chronicle={chronicle} phase={workingPhase} hero={hero} log={log} proficiencies={proficiencies} limits={limits} onApply={onApply} />
      </section>
    );
  }

  return (
    <section className="roll-panel">
      <h3>Fellowship Phase{phase.year > 0 ? ` — Year ${phase.year}` : ''}</h3>
      <p>
        {workingPhase.heroOrder.length > 1 && `Hero ${workingPhase.currentHeroIndex + 1} of ${workingPhase.heroOrder.length}: `}
        <b>{hero.name}</b>'s turn
      </p>
      <h4 className="fellowship-step">
        Step {template.steps.filter((x) => x.enabled).findIndex((x) => x.id === step.id) + 1} of {template.steps.filter((x) => x.enabled).length}: {step.label}
      </h4>

      <StepUI
        chronicle={chronicle}
        phase={workingPhase}
        hero={hero}
        step={step}
        oracleTables={oracleTables}
        onApply={onApply}
      />

      <ExperiencePanel key={hero.id} chronicle={chronicle} phase={workingPhase} hero={hero} log={log} proficiencies={proficiencies} limits={limits} onApply={onApply} />
    </section>
  );
}

function StepUI({
  chronicle,
  phase,
  hero,
  step,
  oracleTables,
  onApply,
}: {
  chronicle: Chronicle;
  phase: FellowshipPhase;
  hero: Hero;
  step: StepTemplateStep;
  oracleTables: OracleTable[];
  onApply: (params: ApplyParams) => void;
}) {
  if (step.type === 'prompt') {
    return (
      <div key={step.id}>
        <p>{step.message}</p>
        <button
          onClick={() => {
            const entry = recordFellowshipEvent(phase.id, hero.id, step.message);
            onApply({ chronicle, phase: completeStep(phase), logEntries: [entry] });
          }}
        >
          Continue
        </button>
      </div>
    );
  }

  if (step.type === 'resource-change') {
    return (
      <ResourceChangeStepUI
        key={step.id}
        chronicle={chronicle}
        step={step}
        affectedHeroIds={[hero.id]}
        runId={phase.id}
        onApplied={({ chronicle: nextChronicle, logEntries }) =>
          onApply({ chronicle: nextChronicle, phase: completeStep(phase), logEntries })
        }
      />
    );
  }

  if (step.type === 'table-draw') {
    const table = oracleTables.find((t) => t.id === step.tableId);
    if (!table) {
      return (
        <div key={step.id}>
          <p role="status">This step's table no longer exists.</p>
          <button onClick={() => onApply({ chronicle, phase: completeStep(phase), logEntries: [] })}>Skip</button>
        </div>
      );
    }
    return (
      <TableRoller
        key={step.id}
        tables={[table]}
        onLog={({ tableId, tableName, key, text, prose }) => {
          const entry = recordTableRoll(tableId, tableName, key, { text }, chronicle.diceInputMode, prose, phase.id);
          onApply({ chronicle, phase: completeStep(phase), logEntries: [entry] });
        }}
      />
    );
  }

  if (step.type === 'roll') {
    return (
      <RollPanel
        key={step.id}
        hero={hero}
        companySize={chronicle.company.length}
        diceInputMode={chronicle.diceInputMode}
        initialSkillName={step.skillName}
        onResolved={({ skillName, result, inputMode }) => {
          const entry = recordSkillRoll(hero.id, skillName, result, inputMode, phase.id);
          const hope = spendHopeIfUsed(chronicle, hero.id, result, phase.id);
          onApply({
            chronicle: hope.chronicle,
            phase: completeStep(phase, result.success ? 'success' : 'failure'),
            logEntries: [entry, ...hope.entries],
          });
        }}
      />
    );
  }

  if (step.type === 'attack') {
    // Attack steps only make sense inside a battle — a
    // template mixing them into a Fellowship phase gets a skip, not a dead end.
    return (
      <div key={step.id}>
        <p role="status">Attack steps run inside a combat, not a Fellowship phase.</p>
        <button onClick={() => onApply({ chronicle, phase: completeStep(phase), logEntries: [] })}>Skip</button>
      </div>
    );
  }

  return null; // conditional-branch is auto-resolved before reaching StepUI
}

function ExperiencePanel({
  chronicle,
  phase,
  hero,
  log,
  proficiencies,
  limits,
  onApply,
}: {
  chronicle: Chronicle;
  phase: FellowshipPhase;
  hero: Hero;
  log: LogEntry[];
  proficiencies: readonly string[];
  limits: Record<string, MilestoneLimit>;
  onApply: (params: ApplyParams) => void;
}) {
  // What the record shows is counted already; the player adjusts within the limits.
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(Object.entries(limits).map(([name, l]) => [name, l.recorded ?? 0])),
  );
  const [newRankNote, setNewRankNote] = useState<string | null>(null);

  // What happened this rest is read back from the log, so it survives a reload.
  const mine = log.filter((e) => e.journeyId === phase.id && e.heroId === hero.id);
  const awarded = mine.map((e) => e.payload.milestone).filter((m): m is string => typeof m === 'string');
  const raised = mine.map((e) => e.payload.target as ExperienceTarget | undefined).filter((t): t is ExperienceTarget => !!t);
  const options = advancementOptions(hero, raised, SKILL_COLUMNS.flatMap((c) => c.skills), proficiencies);

  const picked = EXPERIENCE_MILESTONES.filter((m) => (counts[m.name] ?? 0) > 0);
  const gainAP = picked.reduce((n, m) => n + m.adventurePoints * counts[m.name], 0);
  const gainSP = picked.reduce((n, m) => n + m.skillPoints * counts[m.name], 0);

  function award() {
    let next = chronicle;
    const entries: LogEntry[] = [];
    for (const m of picked) {
      for (let i = 0; i < counts[m.name]; i++) {
        const r = recordMilestoneAward(next, hero.id, m, phase.id);
        next = r.chronicle;
        entries.push(r.logEntry);
      }
    }
    setCounts({});
    onApply({ chronicle: next, phase, logEntries: entries });
  }

  function raise(o: AdvancementOption) {
    const { chronicle: next, logEntry } = recordExperienceSpend(chronicle, hero.id, o.currency, o.cost, o.target, phase.id);
    setNewRankNote(
      o.target.kind === 'valour'
        ? `New Valour rank: choose a Reward (core rules p.78) and add it on ${hero.name}'s sheet.`
        : o.target.kind === 'wisdom'
          ? `New Wisdom rank: choose a Virtue (core rules p.78) and add it on ${hero.name}'s sheet.`
          : null,
    );
    onApply({ chronicle: next, phase, logEntries: [logEntry] });
  }

  const row = (o: AdvancementOption) => (
    <li key={o.label} className={o.blocked ? 'xp-row blocked' : 'xp-row'}>
      <span className="xp-name">{o.label}</span>
      <span className="xp-rank">{o.from}</span>
      <button
        type="button"
        disabled={!!o.blocked}
        title={o.blocked ?? undefined}
        aria-label={`Raise ${o.label} to ${o.target.newRank} for ${o.cost} ${o.currency === 'skill' ? 'Skill' : 'Adventure'} points`}
        onClick={() => raise(o)}
      >
        Raise to {o.target.newRank} · {o.cost}
      </button>
      {o.blocked && !o.blocked.startsWith('Needs') && <span className="xp-why">{o.blocked}</span>}
    </li>
  );

  return (
    <section className="xp" aria-label="Experience">
      <h4>Experience</h4>
      <p className="make-teach">
        Adventures earn two kinds of points. <b>Skill points</b> improve skills. <b>Adventure points</b> improve
        weapon skills, Valour and Wisdom. You can save them for a later rest.
      </p>
      <p className="xp-pools">
        <span>
          <b>{hero.skillPoints}</b> Skill points
        </span>
        <span>
          <b>{hero.adventurePoints}</b> Adventure points
        </span>
      </p>

      <h5>1. What did {hero.name} do on this adventure?</h5>
      {awarded.length > 0 ? (
        <p className="hint">
          Added this rest: {summariseNames(awarded)}. Points are added once a rest; the next adventure brings more.
        </p>
      ) : (
        <>
          <p className="hint">
            What your chronicle shows is counted for you, and can't go higher than what happened. The rest only you can
            judge: claim each once, and only if it happened. If one moment fits two lines (a fight that was also a
            Noteworthy Encounter), count it once (Strider Mode p.21).
          </p>
          <ul className="xp-milestones">
            {EXPERIENCE_MILESTONES.map((m) => {
              const n = counts[m.name] ?? 0;
              const limit = limits[m.name];
              const max = limit?.max ?? 0;
              const set = (v: number) => setCounts((c) => ({ ...c, [m.name]: Math.min(max, Math.max(0, v)) }));
              return (
                <li key={m.name} className={n > 0 ? 'xp-milestone on' : 'xp-milestone'}>
                  <span className="xp-name">
                    {m.name}
                    {limit && <span className="xp-why">{limit.why}</span>}
                  </span>
                  <span className="xp-reward">
                    {[m.skillPoints && `+${m.skillPoints} Skill`, m.adventurePoints && `+${m.adventurePoints} Adventure`].filter(Boolean).join(', ')}
                  </span>
                  <span className="xp-count">
                    <button type="button" aria-label={`One fewer: ${m.name}`} onClick={() => set(n - 1)} disabled={n === 0}>
                      −
                    </button>
                    <b aria-label={`${m.name}: ${n}`}>{n}</b>
                    <button type="button" aria-label={`One more: ${m.name}`} onClick={() => set(n + 1)} disabled={n >= max}>
                      +
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="primary" disabled={!picked.length} onClick={award}>
            {picked.length ? `Add ${gainSP} Skill and ${gainAP} Adventure points` : 'Nothing to add yet'}
          </button>
        </>
      )}

      <h5>2. Spend points</h5>
      <p className="hint">
        Each button shows the new rank and its price (core rules p.119). One rank per skill each rest; Valour or
        Wisdom, not both.
      </p>
      {newRankNote && (
        <p className="make-hint-plain" role="status">
          {newRankNote}
        </p>
      )}
      <div className="xp-spend">
        <div>
          <h6>Skills · Skill points</h6>
          <ul className="xp-list">{options.filter((o) => o.currency === 'skill').map(row)}</ul>
        </div>
        <div>
          <h6>Weapon skills, Valour, Wisdom · Adventure points</h6>
          <ul className="xp-list">{options.filter((o) => o.currency === 'adventure').map(row)}</ul>
        </div>
      </div>
    </section>
  );
}

function PatronErrandView({
  chronicle,
  phase,
  onApply,
  onDismiss,
  patrons,
  landmarks,
  maps,
}: {
  chronicle: Chronicle;
  phase: FellowshipPhase;
  onApply: (params: ApplyParams) => void;
  onDismiss: () => void;
  patrons: Patron[];
  landmarks: Landmark[];
  maps: WorldMap[];
}) {
  const [errand, setErrand] = useState('');

  // With patrons from a pack, the end of the rest is the Meet Patron moment
  // (core p.121): see your patron, take another, or ask for the next quest.
  if (patrons.length > 0) {
    return (
      <section className="roll-panel">
        <h3>Fellowship Phase complete{phase.year > 0 ? ` — Year ${phase.year}` : ''}</h3>
        <p className="make-teach">
          Before you set out again, you may <b>meet your patron</b>: ask what they need of you next, or, if you are where another
          patron can be found, take them as your patron instead.
        </p>
        <PatronPanel
          chronicle={chronicle}
          patrons={patrons}
          landmarks={landmarks}
          maps={maps}
          canChange
          onApply={(next, entries) =>
            onApply({
              chronicle: next,
              phase: next.patron?.quest ? setPatronErrand(phase, next.patron.quest.text) : phase,
              logEntries: entries.map((e) => ({ ...e, journeyId: phase.id })),
            })
          }
        />
        <button className="primary" onClick={onDismiss}>
          Done
        </button>
      </section>
    );
  }

  function save() {
    const entry = recordFellowshipEvent(phase.id, null, `Patron errand: ${errand}`);
    onApply({ chronicle, phase: setPatronErrand(phase, errand), logEntries: errand.trim() ? [entry] : [] });
    onDismiss();
  }

  return (
    <section className="roll-panel">
      <h3>Fellowship Phase complete{phase.year > 0 ? ` — Year ${phase.year}` : ''}</h3>
      <label>
        Next patron errand
        <input value={errand} onChange={(e) => setErrand(e.target.value)} />
      </label>
      <button className="primary" onClick={save}>
        Save &amp; done
      </button>
    </section>
  );
}

/** "Survive a dangerous combat ×3; Participate in a Council" */
function summariseNames(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join('; ');
}
