import { useEffect, useState } from 'react';
import { Battle, type BattleApply } from './Battle.tsx';
import { createCombat, foeFromTemplate, type Combat } from '../engine/combat.ts';
import type { Culture } from '../engine/culture.ts';
import type { DicePack } from '../engine/dicePack.ts';
import type { AdversaryTemplate, Weapon } from '../engine/gear.ts';
import type { Chronicle, Hero, LogEntry } from '../engine/types.ts';
import type { WorldMap } from '../engine/worldMap.ts';

interface Props {
  chronicle: Chronicle;
  hero: Hero;
  dicePack: DicePack | null;
  pictures?: WorldMap[];
  cultures?: Culture[];
  /** The player's bestiary: the bandit borrows the picture of a robber-kind there. */
  bestiary?: AdversaryTemplate[];
  onClose: () => void;
}

// An invented foe, weak enough to learn on. Nothing here is from a book.
const BANDIT: AdversaryTemplate = {
  id: 'practice-bandit',
  name: 'Bandit (practice)',
  attributeLevel: 3,
  endurance: 12,
  might: 1,
  hate: 2,
  parry: 1,
  armour: 2,
  attacks: [
    { name: 'Cudgel', rating: 2, damage: 3, injury: 12, special: '' },
    { name: 'Sling', rating: 1, damage: 2, injury: 12, special: '' },
  ],
  fellAbilities: '',
  sourceReference: 'Invented for practice',
};

// For a hero with no gear on their sheet: invented weapons, so there is
// something to fight with.
const PRACTICE_WEAPONS: Weapon[] = [
  { id: 'practice-blade', name: 'Practice blade', damage: 4, injury: '14', load: 0, proficiency: 'Swords', notes: '', sourceReference: 'Invented for practice' },
  { id: 'practice-bow', name: 'Practice bow', damage: 3, injury: '14', load: 0, proficiency: 'Bows', notes: '', sourceReference: 'Invented for practice' },
];

type Lesson = 'volley' | 'foe-volley' | 'stance' | 'attack' | 'foe-attack' | 'end';

const LESSONS: { id: Lesson; label: string }[] = [
  { id: 'volley', label: 'Shooting first: the opening volley' },
  { id: 'foe-volley', label: 'Being shot at: your Parry' },
  { id: 'stance', label: 'Choosing a stance' },
  { id: 'attack', label: 'Your attack: dice, damage, icons' },
  { id: 'foe-attack', label: "The foe's attack: Hate and Protection" },
  { id: 'end', label: 'How a fight ends' },
];

/** The lessons before the fight: one idea a page. */
const INTRO: { title: string; body: React.ReactNode }[] = [
  {
    title: 'A fight in a few words',
    body: (
      <>
        <p>
          You and your foes take turns. Every attack is a roll of the dice against a number to beat. A hit takes{' '}
          <b>Endurance</b> away, the stamina that keeps you standing. Whoever runs out first drops.
        </p>
        <p>
          The app does the arithmetic. You make the choices: how boldly to fight, whom to hit, what to do with a lucky roll.
          Playing alone, you also make the few choices the book leaves to the foes' side.
        </p>
      </>
    ),
  },
  {
    title: 'The dice',
    body: (
      <>
        <p>
          Every roll uses one <b>Feat die</b> (it counts 1 to 10, plus two special faces) and a handful of six-sided{' '}
          <b>Success dice</b>, one for each rank you have in the skill. Add them up; reach the target number and you
          succeed.
        </p>
        <p>
          On the Feat die the <b>Eye</b> counts as nothing at all, and the <b>rune</b> succeeds whatever the total. A{' '}
          <b>6</b> on a Success die shows an <b>icon</b>: a success with extra effect, which in a fight you spend on special
          damage.
        </p>
      </>
    ),
  },
  {
    title: 'Your card and the foe’s',
    body: (
      <>
        <p>
          <b>Your card:</b> <b>Endurance</b> (the bar; its red line is the weight you carry, and falling to it leaves you{' '}
          <b>Weary</b>: then 1-3 on your Success dice count for nothing), <b>Hope</b> (spend a point for an extra die),{' '}
          <b>Parry</b> (the number a foe must reach to hit you) and <b>Protection</b> (the dice your armour rolls when a blow
          goes deep).
        </p>
        <p>
          <b>The foe’s card:</b> <b>Endurance</b> as yours; <b>Might</b> (how many times it attacks each round, and how many
          Wounds fell it); <b>Hate</b> (a store it burns for extra dice; when it runs out it is Weary); <b>Parry</b> (added
          to the number you need to hit it) and <b>Armour</b> (its Protection dice).
        </p>
      </>
    ),
  },
  {
    title: 'How a fight runs',
    body: (
      <>
        <p>
          First, while the two sides are still apart, the <b>opening volley</b>: anyone with a bow or something to throw gets
          a shot. Then the lines meet and the fight goes in <b>rounds</b>. Each round: you choose a <b>stance</b>, you act,
          then the foes attack.
        </p>
        <p>
          This practice fight is against one weak bandit, with a copy of your hero at full strength. Nothing is saved: lose,
          start again, try something different. A coach above the fight explains each moment as it comes.
        </p>
      </>
    ),
  },
];

/**
 * A practice fight with a coach: the real Battle screen against an invented
 * foe, with a copy of the player's hero. It lives only in memory, so nothing
 * reaches the chronicle.
 */
export function PracticeFight({ chronicle, hero, dicePack, pictures = [], cultures = [], bestiary = [], onClose }: Props) {
  const [page, setPage] = useState(0);
  const [fight, setFight] = useState<{ chronicle: Chronicle; combat: Combat; entries: LogEntry[] } | null>(null);
  const [learned, setLearned] = useState<Set<Lesson>>(new Set());
  const now = fight ? currentLesson(fight.combat) : null;
  useEffect(() => {
    if (now) setLearned((l) => (l.has(now) ? l : new Set([...l, now])));
  }, [now]);

  function begin() {
    const copy: Hero = {
      ...hero,
      resources: { ...hero.resources, endurance: hero.resources.enduranceMax || hero.resources.endurance, hope: hero.resources.hopeMax || hero.resources.hope },
      wounded: false,
      ...(hero.weapons && hero.weapons.length > 0
        ? {}
        : // No gear on the sheet: lend the practice weapons, and enough skill to hit with them now and then.
          { weapons: PRACTICE_WEAPONS, combatProficiencies: { ...hero.combatProficiencies, Swords: Math.max(2, hero.combatProficiencies.Swords ?? 0), Bows: Math.max(2, hero.combatProficiencies.Bows ?? 0) } }),
    };
    const sandbox: Chronicle = { ...chronicle, company: [copy], activeHeroId: copy.id };
    // The bandit is invented, but the player's own book may have a picture of its kind.
    const kin = bestiary.find((b) => b.picture && /bandit|robber|footpad|ruffian|brigand/i.test(b.name));
    const bandit = kin ? { ...BANDIT, picture: kin.picture } : BANDIT;
    const combat = createCombat({ name: 'A practice fight', heroIds: [copy.id], foes: [foeFromTemplate(bandit)], openingVolleys: 1 });
    setFight({ chronicle: sandbox, combat, entries: [] });
  }

  if (!fight) {
    const lesson = INTRO[page];
    return (
      <section className="practice">
        <header className="battle-head">
          <p className="place-meta">
            Learning to fight · {page + 1} of {INTRO.length}
          </p>
          <h2>{lesson.title}</h2>
        </header>
        <div className="practice-lesson">{lesson.body}</div>
        <div className="practice-nav">
          {page > 0 && (
            <button className="ghost" onClick={() => setPage(page - 1)}>
              ← Back
            </button>
          )}
          {page < INTRO.length - 1 ? (
            <button className="primary" onClick={() => setPage(page + 1)}>
              Next →
            </button>
          ) : (
            <button className="primary" onClick={begin}>
              Start the practice fight
            </button>
          )}
          <button className="ghost" onClick={onClose}>
            Leave
          </button>
        </div>
      </section>
    );
  }

  const lesson = currentLesson(fight.combat);

  return (
    <section className="practice">
      <aside className="practice-coach" aria-label="Coach">
        <div className="practice-coach-head">
          <span className="label-caps">Coach</span>
          <span className="practice-progress">
            {learned.size} of {LESSONS.length} learned
          </span>
        </div>
        {lesson && <Coaching lesson={lesson} combat={fight.combat} />}
        <details className="practice-lessons">
          <summary>What this fight teaches</summary>
          <ul>
            {LESSONS.map((l) => (
              <li key={l.id} className={learned.has(l.id) ? 'done' : ''}>
                {learned.has(l.id) ? '✓ ' : '○ '}
                {l.label}
              </li>
            ))}
          </ul>
        </details>
        <div className="practice-nav">
          <button
            onClick={() => {
              setFight(null);
              begin();
            }}
          >
            Start again
          </button>
          <button
            className="ghost"
            onClick={() => {
              setPage(0);
              setFight(null);
            }}
          >
            Read the lessons again
          </button>
          <button className="ghost" onClick={onClose}>
            Leave the practice
          </button>
        </div>
      </aside>
      <Battle
        chronicle={fight.chronicle}
        combat={fight.combat}
        bestiary={[]}
        log={fight.entries}
        dicePack={dicePack}
        onBegin={() => {}}
        onApply={({ chronicle: c, combat, entries }: BattleApply) => setFight({ chronicle: c, combat, entries: [...fight.entries, ...entries] })}
        onDismiss={onClose}
        pictures={pictures}
        cultures={cultures}
      />
    </section>
  );
}

function currentLesson(c: Combat): Lesson | null {
  if (c.status === 'ended') return 'end';
  if (c.phase === 'volleys') return c.step === 'foes' ? 'foe-volley' : 'volley';
  if (c.step === 'stances') return 'stance';
  if (c.step === 'heroes') return 'attack';
  return 'foe-attack';
}

/** What is happening now, and why, in plain words. */
function Coaching({ lesson, combat }: { lesson: Lesson; combat: Combat }) {
  switch (lesson) {
    case 'volley':
      return (
        <div className="practice-tip">
          <h3>The opening volley</h3>
          <p>
            The bandit is still some way off, so this is your chance to shoot first. Choose <b>Attack</b> and a bow or a
            weapon you can throw. If you have neither, pick something else to do, or wait: the volley passes.
          </p>
          <p>
            The panel shows the number to beat: your <b>Strength target number</b> plus the bandit's <b>Parry</b>. You roll
            the Feat die and a Success die for each rank in the weapon's skill. If you hit, the weapon's <b>Damage</b> comes
            off its Endurance.
          </p>
        </div>
      );
    case 'foe-volley':
      return (
        <div className="practice-tip">
          <h3>Being shot at</h3>
          <p>
            Now the bandit shoots back with its sling. The app rolls for it, the way a game-master would: to hit you it must
            reach your <b>Parry</b>. A shield counts double against a volley, so it is harder to hit you now than later.
          </p>
          <p>A hit takes its Damage from your Endurance. Follow the panel; when its shots are done, the lines meet.</p>
        </div>
      );
    case 'stance':
      return (
        <div className="practice-tip">
          <h3>Choosing a stance</h3>
          <p>
            Every round starts with how boldly you fight. <b>Forward</b> adds a die to your attacks, and to the bandit's
            attacks on you. <b>Defensive</b> is the reverse. <b>Open</b> is even: a good first choice. <b>Skirmish</b> is for
            a hero alone who would rather shoot on the move.
          </p>
          <p>
            Each stance also has a <b>task</b>, something other than attacking you can try instead. Pick one and press{' '}
            <b>Fight!</b>
            {combat.round > 1 ? '. You can change your stance every round.' : '.'}
          </p>
        </div>
      );
    case 'attack':
      return (
        <div className="practice-tip">
          <h3>Your attack</h3>
          <p>
            Choose <b>Attack</b>, a weapon and the foe. To hit you need your Strength target number plus the bandit's Parry.
            Not enough? Tick <b>spend 1 Hope</b> before rolling for an extra die.
          </p>
          <p>
            A hit does the weapon's Damage. Each <b>icon</b> (a 6) buys one special effect: <b>Heavy Blow</b> for more
            damage, <b>Fend Off</b> for a better Parry this round, <b>Pierce</b> for a better chance of a Piercing Blow.
          </p>
          <p>
            A Feat die of <b>10</b> or the <b>rune</b> is a <b>Piercing Blow</b>: the bandit rolls its Armour dice against
            your weapon's <b>Injury</b>. If it fails, it is Wounded, and this bandit falls to a single Wound (its Might is 1).
          </p>
        </div>
      );
    case 'foe-attack':
      return (
        <div className="practice-tip">
          <h3>The bandit's attack</h3>
          <p>
            The bandit attacks as many times as its <b>Might</b>. It can burn a point of <b>Hate</b> for an extra die. The
            game-master would decide that; playing alone, you do, and the book says to spend it when it clearly helps. With
            no Hate left it is <b>Weary</b>, and its low dice count for nothing.
          </p>
          <p>
            If its blow goes deep (a 10 or its best face), you roll <b>Protection</b>: the Feat die and your armour's dice
            against its Injury. Fail, and you are <b>Wounded</b>. Then the round ends and the next begins with a stance.
          </p>
        </div>
      );
    case 'end':
      return (
        <div className="practice-tip">
          <h3>How it ended</h3>
          <p>
            A fight ends when one side is down: a foe falls at 0 Endurance or after as many Wounds as its Might; a hero drops
            at 0 Endurance. It can also end another way: the foes flee or give up, or you get away.
          </p>
          <p>
            That is a whole fight. Real ones have more foes and harder blows, but run exactly like this. Start again to try a
            different stance, or leave and fight for real.
          </p>
        </div>
      );
  }
}
