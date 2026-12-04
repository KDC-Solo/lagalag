import { useState } from 'react';
import type { StepTemplate } from '../engine/stepTemplate.ts';

interface Props {
  companySize: number;
  /** An adventure has ended since the last rest and nothing is under way. */
  canRest: boolean;
  stepTemplates: StepTemplate[];
  onBegin: (stepTemplateId: string, restAtHome: boolean) => void;
  /** The company's safe haven, offered as the place to rest (core rules p.53, p.118). */
  haven?: string | null;
  /** Where the company is now. */
  here?: string;
}

// F4.1 — advancing to a Fellowship Phase; template choice mirrors
// JourneyPlanner's (F3.2). The procedure is core p.118-121.

export function FellowshipPlanner({ companySize, canRest, stepTemplates, onBegin, haven, here }: Props) {
  // The shipped default is named for the phase; any template can still be chosen.
  const preferred = stepTemplates.find((t) => /fellowship/i.test(t.name)) ?? stepTemplates[0];
  const [templateId, setTemplateId] = useState(preferred?.id ?? '');
  const away = !!haven && haven !== here;
  const [home, setHome] = useState(true);

  if (companySize === 0) {
    return (
      <section className="roll-panel">
        <h3>Fellowship Phase</h3>
        <p>Add a hero to the company before opening a Fellowship Phase.</p>
      </section>
    );
  }

  return (
    <section className="roll-panel fellowship-planner">
      <h3>The Fellowship Phase</h3>
      <p>
        When an adventure is over, whether it went well or badly, the company goes somewhere safe to rest. That rest
        is the <b>Fellowship Phase</b>. It lasts from a week to a whole season (core rules p.118).
      </p>
      <p>Each hero takes a turn:</p>
      <ul>
        <li>They recover: Endurance mends, Hope returns (as much as their Heart), and some Shadow may lift.</li>
        <li>They spend the experience they earned on skills and abilities.</li>
        <li>They pick an Undertaking, such as studying, healing someone, or meeting a patron.</li>
      </ul>
      <p>
        Beginning it moves the story on to the next year, and each hero's Endurance and some Hope return at once.
        {haven ? <> You rest at a safe place, usually your <b>safe haven</b>, {haven}.</> : <> Choose a safe place first: set <b>Where you are</b> at the top of the page, e.g. Bree or Rivendell.</>}
      </p>
      {away && (
        <fieldset className="fellowship-where">
          <legend>Where do you rest?</legend>
          <label className="battle-check">
            <input type="radio" name="rest-at" checked={home} onChange={() => setHome(true)} /> At home in {haven} (the way home needs no rolls)
          </label>
          <label className="battle-check">
            <input type="radio" name="rest-at" checked={!home} onChange={() => setHome(false)} /> Here{here ? `, in ${here}` : ''}: somewhere safe enough
          </label>
        </fieldset>
      )}
      {!canRest && (
        <p className="hint" role="status">
          Your company is still in the middle of an adventure. Usually you rest once it's over.
        </p>
      )}
      {stepTemplates.length > 1 && (
        <details>
          <summary>Steps to follow</summary>
          <label>
            Procedure
            <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              {stepTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </details>
      )}
      <button className="primary big" onClick={() => onBegin(templateId, away && home)} disabled={!templateId}>
        Rest: begin the Fellowship Phase
      </button>
    </section>
  );
}
