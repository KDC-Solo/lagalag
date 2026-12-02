import { useState } from 'react';
import { changeResource, setResource } from '../engine/actions.ts';
import { createLogEntry } from '../engine/log.ts';
import { adjustResourceChange, heroEffects } from '../engine/variantRules.ts';
import type { StepTemplateStep } from '../engine/stepTemplate.ts';
import type { Chronicle, LogEntry } from '../engine/types.ts';

interface Props {
  chronicle: Chronicle;
  step: Extract<StepTemplateStep, { type: 'resource-change' }>;
  /** Who this applies to — the caller resolves scope/role (Journey) or
   * "this turn's hero" (Fellowship phase); this component doesn't know
   * which kind of run it's in. */
  affectedHeroIds: string[];
  /** Tags the resulting log entries — a Journey or FellowshipPhase id. */
  runId?: string;
  onApplied: (result: { chronicle: Chronicle; logEntries: LogEntry[] }) => void;
}

/** Shared by JourneyRunner and FellowshipRunner (F3.6/F4.6). Respects
 * step.mode: 'delta' (default) adds the amount; 'set' assigns it directly
 * (e.g. a Fellowship-phase Fatigue reset). */
export function ResourceChangeStepUI({ chronicle, step, affectedHeroIds, runId, onApplied }: Props) {
  const [amount, setAmount] = useState(step.amount);
  // A variant may halve Endurance lost to attacks or injury; only the
  // player knows whether this loss is one, so they say.
  const [isInjury, setIsInjury] = useState(true);

  const isDelta = step.mode !== 'set';
  const adjusted = affectedHeroIds.map((heroId) => {
    const hero = chronicle.company.find((h) => h.id === heroId);
    const change = isDelta ? adjustResourceChange(hero, step.field, amount, { injury: isInjury }) : { delta: amount, note: null };
    return { heroId, hero, ...change };
  });
  const losesEnduranceAsVariant =
    isDelta &&
    step.field === 'endurance' &&
    amount < 0 &&
    adjusted.some((a) => a.hero && heroEffects(a.hero).halveEnduranceLoss);

  function apply() {
    let current = chronicle;
    const entries: LogEntry[] = [];
    for (const { heroId, delta, note, hero } of adjusted) {
      const { chronicle: next, logEntry } = isDelta
        ? changeResource(current, heroId, step.field, delta, chronicle.diceInputMode, runId)
        : setResource(current, heroId, step.field, amount, chronicle.diceInputMode, runId);
      current = next;
      entries.push(logEntry);
      if (note && hero) {
        entries.push(createLogEntry({ type: 'prose', heroId, journeyId: runId, prose: `${hero.name}'s ${step.field} ${note}.` }));
      }
    }
    onApplied({ chronicle: current, logEntries: entries });
  }

  return (
    <div>
      <label>
        {step.label || step.field} ({step.mode === 'set' ? 'set to' : 'change by'})
        <input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
      </label>
      {losesEnduranceAsVariant && (
        <label>
          <input type="checkbox" checked={isInjury} onChange={(e) => setIsInjury(e.target.checked)} />
          This loss is from an attack or injury
        </label>
      )}
      {adjusted
        .filter((a) => a.note && a.hero)
        .map((a) => (
          <p key={a.heroId} className="make-hint">
            {a.hero!.name}: {a.note}.
          </p>
        ))}
      <button onClick={apply}>Apply &amp; continue</button>
    </div>
  );
}
