import { useState } from 'react';
import type { DiceInputMode, Hero } from '../engine/types.ts';
import type { SkillRollResult } from '../engine/dice.ts';
import type { DicePack } from '../engine/dicePack.ts';
import type { TellingTableResult } from '../engine/tellingTable.ts';
import {
  APPROACHES,
  FAILURE_ENDURANCE,
  FIRST_SCENE_CLOSING,
  FIRST_SCENE_OPENING,
  FIRST_SCENE_QUESTION,
  FIRST_SCENE_TITLE,
  outcomeText,
  type FirstSceneState,
} from '../engine/firstScene.ts';
import { RollPanel } from './RollPanel.tsx';
import { OraclePanel } from './OraclePanel.tsx';

interface Props {
  scene: FirstSceneState;
  hero: Hero;
  companySize: number;
  diceInputMode: DiceInputMode;
  dicePack: DicePack | null;
  onChoose: (approach: string, skill: string, deed?: string) => void;
  onBack: () => void;
  onRolled: (params: { skillName: string; result: SkillRollResult; inputMode: DiceInputMode }) => void;
  onOracleLog: (result: TellingTableResult, prose: string) => void;
  onFinish: () => void;
  onClose: () => void;
  onGo: (tab: 'chronicle' | 'places') => void;
  /** Guided creation, when a culture pack is loaded; otherwise the pack picker. */
  onMakeHero?: () => void;
  onImportPacks: (files: File[]) => void;
}

/**
 * The quick-start hero's first scene, above the sheet: the situation, a
 * choice of what to do, the roll, what came of it, an optional question to
 * the Oracle, and where to go next. Every step can be left at once.
 */
export function FirstScene(props: Props) {
  const { scene, hero } = props;
  const [other, setOther] = useState(false);
  const [deed, setDeed] = useState('');
  const [skill, setSkill] = useState('Explore');
  // The dice stay in view after the roll, but only for a roll made now: after
  // a reload the scene has moved on and there is nothing to roll.
  const [rolledHere, setRolledHere] = useState(false);
  const skills = Object.keys(hero.skills).sort();
  const approach = APPROACHES.find((a) => a.id === scene.approach);

  return (
    <section className="roll-panel first-scene" aria-label="Your first scene">
      <div className="first-scene-head">
        <p className="label-caps">Your first scene</p>
        <h3>{FIRST_SCENE_TITLE}</h3>
        {scene.stage !== 'done' && (
          <button className="ghost" onClick={props.onClose}>
            Leave this scene
          </button>
        )}
      </div>

      {scene.stage === 'choose' && (
        <>
          <p className="first-scene-voice">{FIRST_SCENE_OPENING}</p>
          <p className="make-teach">
            This is how play goes: the app sets the scene, and you say what {hero.name} does. When the outcome is in
            doubt, {hero.name} rolls dice for one of their <b>skills</b>. Choose one of these, or something of your own.
          </p>
          <div className="first-scene-choices">
            {APPROACHES.map((a) => (
              <button key={a.id} className="choice" onClick={() => props.onChoose(a.id, a.skill)}>
                <span className="choice-name">{a.label}</span>
                <span className="choice-note">
                  Roll {a.skill}: {a.why}
                </span>
              </button>
            ))}
            {!other && (
              <button className="choice" onClick={() => setOther(true)}>
                <span className="choice-name">Do something else</span>
                <span className="choice-note">Say what you do, and pick the skill it needs</span>
              </button>
            )}
          </div>
          {other && (
            <div className="first-scene-other">
              <label className="make-field">
                <span className="label-caps">What does {hero.name} do?</span>
                <input value={deed} onChange={(e) => setDeed(e.target.value)} placeholder="I cut a branch to lever the wheel up" />
              </label>
              <label className="make-field">
                <span className="label-caps">The skill it needs</span>
                <select value={skill} onChange={(e) => setSkill(e.target.value)}>
                  {skills.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary" onClick={() => props.onChoose('other', skill, deed)}>
                Roll for it
              </button>
            </div>
          )}
        </>
      )}

      {(scene.stage === 'roll' || (scene.stage === 'after' && rolledHere)) && (
        <>
          {scene.stage === 'roll' && (
            <>
              <p className="make-teach">
                {approach ? approach.label : scene.deed || 'You try something of your own'}: roll <b>{scene.skill}</b>.
                The panel says how many dice, the number to reach (the <b>TN</b>) and the odds. Roll in the app, or with your
                own dice if you chose that in Setup.
              </p>
              <button className="ghost" onClick={props.onBack}>
                Choose something else
              </button>
            </>
          )}
          <RollPanel
            hero={hero}
            companySize={props.companySize}
            diceInputMode={props.diceInputMode}
            initialSkillName={scene.skill}
            oneShot
            dicePack={props.dicePack}
            onResolved={(params) => {
              setRolledHere(true);
              props.onRolled(params);
            }}
          />
        </>
      )}

      {scene.stage === 'after' && (
        <>
          <p className="first-scene-voice">{outcomeText(scene)}</p>
          {scene.success ? (
            <p className="make-teach">
              A success. Sixes on the Success dice would have made it a great or extraordinary one, and the story would
              go better still.
            </p>
          ) : (
            <p className="make-teach">
              {hero.name} loses {FAILURE_ENDURANCE} <b>Endurance</b>: how much hardship they can take before they drop.
              It comes back with rest. A failure still moves the story on.
            </p>
          )}
          <p className="make-teach">
            The carter says he is making for a village over the hill. Is it safe there tonight? When you need to know
            something about the world and nobody can tell you, ask the <b>Oracle</b> a yes-or-no question and say how
            likely you think it is. You decide what the answer means.
          </p>
          <OraclePanel diceInputMode={props.diceInputMode} onLog={props.onOracleLog} initialQuestion={FIRST_SCENE_QUESTION} />
          <button className="primary" onClick={props.onFinish}>
            Finish the scene
          </button>
        </>
      )}

      {scene.stage === 'done' && (
        <>
          <p className="first-scene-voice">{FIRST_SCENE_CLOSING}</p>
          <p className="make-teach">
            Every roll and answer is written down in <b>The Red Book</b>. {hero.name} is a <b>sample hero</b> with
            made-up numbers; when you are ready, make your own the way your rulebook does.
          </p>
          <div className="toolbar">
            {props.onMakeHero ? (
              <button className="primary" onClick={props.onMakeHero}>
                Make your own hero →
              </button>
            ) : (
              <label className="pack-picker">
                <span className="primary-like">Load your culture pack to make your own hero…</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  multiple
                  aria-label="Load your culture pack"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    if (files.length) props.onImportPacks(files);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            <button onClick={() => props.onGo('chronicle')}>Read The Red Book</button>
            <button onClick={() => props.onGo('places')}>Find somewhere to go</button>
            <button className="ghost" onClick={props.onClose}>
              Close
            </button>
          </div>
          {!props.onMakeHero && (
            <p className="make-hint">
              Heroes begin with a Heroic Culture from your book. Lagalag can't include the publisher's text, so it reads
              the cultures from a culture pack, a file made from your own copy.
            </p>
          )}
        </>
      )}
    </section>
  );
}
