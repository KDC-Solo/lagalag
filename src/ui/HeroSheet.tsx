import { useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { BookPicture } from './BookPicture.tsx';
import { NoteStepper, SheetNote } from './SheetNote.tsx';
import { heroPicture, type Picture } from '../engine/portrait.ts';
import { PortraitError, readPortrait } from './portraitImage.ts';
import type { Hero } from '../engine/types.ts';
import { shieldParry, totalLoad, totalProtection, type Armour, type Weapon } from '../engine/gear.ts';
import { deriveHeroStates } from '../engine/hero.ts';
import { targetNumber } from '../engine/dice.ts';
import { SKILL_COLUMNS } from '../data/skills.ts';
import type { ResourceField } from '../engine/resources.ts';

const ATTRIBUTE_LABEL = { strength: 'Strength', heart: 'Heart', wits: 'Wits' } as const;
type AttributeKey = keyof typeof ATTRIBUTE_LABEL;

/** The core rules' weapon skills (p.67), always printed, as on the sheet. */
const WEAPON_SKILLS = ['Axes', 'Bows', 'Spears', 'Swords'];

const EXPLAIN_KEY = 'lagalag.sheetExplain';
const MAX_RANK = 6;

interface Props {
  hero: Hero;
  /** Live resource changes are logged, so they go through the app's
   * action layer rather than being written straight onto the hero. */
  onResourceDelta: (field: ResourceField, delta: number) => void;
  /** Imported reference libraries; empty until the player brings their
   * own, in which case the gear pickers simply don't appear. */
  weaponLibrary: Weapon[];
  armourLibrary: Armour[];
  /** A picture of the hero's folk, from the player's own book: shown
   * until the player gives the hero a portrait of their own. */
  picture?: Picture;
  /** Saves this character alone to a file, to bring into another campaign. */
  onExport?: () => void;
  onChange: (hero: Hero) => void;
  /** For the Target Numbers printed under each Attribute (solo play
   * lowers them). */
  companySize: number;
  /** Tapping a skill's name rolls it. Omitted where there's no roll panel. */
  onRollSkill?: (skill: string) => void;
  /** Omitted when the sheet *is* the page rather than something opened
   * over it — there is then nothing to close back to. */
  onClose?: () => void;
  /** A hero still being made: the sheet shows what the choices so far
   * add up to, and teaches as usual, but nothing on it can be changed. */
  preview?: boolean;
}

/**
 * F1.1's other half — where a real character is copied in.
 *
 * Built read-first, after the official sheet's layout (in Lagalag's own
 * look): who the hero is in a ruled grid, the conditions that light up,
 * the three Attributes as waystones, Endurance and Hope with what erodes
 * them, then combat; skills, weapon skills, Rewards and Virtues on the
 * facing page. The page carries numbers, not paragraphs: tapping a number
 * opens a card saying what it means now and, for what changes in play,
 * the − and + to change it (a logged play event). **Explain the sheet**
 * turns every teaching line on at once, for a player still learning.
 *
 * Ranks stay tappable pips in both modes — they're the thing most often
 * changed, and a pip is one tap.
 */
export function HeroSheet({
  hero,
  onResourceDelta,
  weaponLibrary,
  picture,
  onExport,
  armourLibrary,
  onChange,
  companySize,
  onRollSkill,
  onClose,
  preview = false,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [explain, setExplain] = useState(() => localStorage.getItem(EXPLAIN_KEY) === '1');
  const [note, setNote] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [newSkill, setNewSkill] = useState('');
  const [newProficiency, setNewProficiency] = useState('');
  const portraitInput = useRef<HTMLInputElement>(null);
  const [portraitError, setPortraitError] = useState('');
  const shown = heroPicture(hero, picture);

  const favoured = useMemo(() => new Set(hero.favouredSkills ?? []), [hero.favouredSkills]);
  const states = deriveHeroStates(hero);
  const r = hero.resources;

  // What a tap may change: nothing, on a hero still being made.
  const delta = (field: ResourceField) => (preview ? undefined : (d: number) => onResourceDelta(field, d));
  const settable = <T,>(fn: (v: T) => void) => (preview ? undefined : fn);
  const playAside = (text: string) => (
    <p className="note-aside">{preview ? 'Once your hero takes to the road, the − and + for these are here.' : text}</p>
  );

  function setField<K extends keyof Hero>(key: K, value: Hero[K]) {
    onChange({ ...hero, [key]: value });
  }

  async function choosePortrait(file: File | undefined) {
    if (!file) return;
    setPortraitError('');
    try {
      setField('portrait', await readPortrait(file));
    } catch (e) {
      setPortraitError(e instanceof PortraitError ? e.message : 'That picture could not be used.');
    }
  }

  function removePortrait() {
    const { portrait: _gone, ...rest } = hero;
    onChange(rest);
  }

  function setSkill(name: string, rank: number) {
    onChange({ ...hero, skills: { ...hero.skills, [name]: clamp(rank) } });
  }

  function setProficiency(name: string, rank: number) {
    onChange({ ...hero, combatProficiencies: { ...hero.combatProficiencies, [name]: clamp(rank) } });
  }

  function toggleFavoured(name: string) {
    const next = new Set(favoured);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setField('favouredSkills', [...next]);
  }

  function without(record: Record<string, number>, name: string) {
    const next = { ...record };
    delete next[name];
    return next;
  }

  function addSkill() {
    const name = newSkill.trim();
    if (!name || name in hero.skills) return;
    setSkill(name, 0);
    setNewSkill('');
  }

  function addProficiency() {
    const name = newProficiency.trim();
    if (!name || name in hero.combatProficiencies) return;
    setProficiency(name, 1);
    setNewProficiency('');
  }

  function toggleExplain() {
    const next = !explain;
    setExplain(next);
    localStorage.setItem(EXPLAIN_KEY, next ? '1' : '0');
  }

  /** Props for anything tappable that opens a card. */
  function tap(id: string, label: string) {
    return {
      className: 'note-trigger',
      'aria-label': label,
      'aria-haspopup': 'dialog' as const,
      'aria-expanded': note?.id === id,
      onClick: (e: MouseEvent<HTMLElement>) => {
        const anchor = e.currentTarget;
        setNote((n) => (n?.id === id ? null : { id, anchor }));
      },
    };
  }

  // The book prints skills in three columns, one per Attribute (core
  // p.60-61); anything a house rule added sits after them.
  const columned = new Set(SKILL_COLUMNS.flatMap((c) => c.skills));
  const otherSkills = Object.keys(hero.skills).filter((n) => !columned.has(n));
  const proficiencyNames = [...WEAPON_SKILLS, ...Object.keys(hero.combatProficiencies).filter((n) => !WEAPON_SKILLS.includes(n))];
  const weapons = hero.weapons ?? [];
  const armour = hero.armour ?? [];
  const gearLoad = totalLoad(weapons, armour, hero.culturalBlessing?.effects?.halveArmourLoad);
  const protection = totalProtection(armour);
  const shield = shieldParry(armour);
  const parry = hero.parry !== undefined ? hero.parry + shield : undefined;
  const rewardRule = (name: string) => hero.rewardRules?.find((x) => x.name === name);
  const virtueRule = (name: string) => hero.virtueRules?.find((x) => x.name === name);

  const attributeTn = (attr: AttributeKey) => targetNumber(hero.attributes[attr], companySize) + (hero.targetNumberModifiers?.[attr] ?? 0);
  const derivedOf = (attr: AttributeKey) =>
    attr === 'strength'
      ? { label: 'Endurance', value: r.enduranceMax }
      : attr === 'heart'
        ? { label: 'Hope', value: r.hopeMax }
        : parry !== undefined
          ? { label: 'Parry', value: parry }
          : null;

  const conditions = [
    { id: 'weary', name: 'Weary', lit: states.weary },
    { id: 'miserable', name: 'Miserable', lit: states.miserable },
    { id: 'ill', name: 'Ill-favoured', lit: states.illFavoured },
    { id: 'wounded', name: hero.dying ? 'Dying' : hero.wounded && hero.woundTreated ? 'Wounded · treated' : 'Wounded', lit: !!hero.wounded || !!hero.dying },
  ];

  /** What each card says, read fresh from the hero so its steppers stay live. */
  function noteFor(id: string): { title: string; body: ReactNode } | null {
    if (id.startsWith('attr:')) {
      const attr = id.slice(5) as AttributeKey;
      const name = ATTRIBUTE_LABEL[attr];
      const col = SKILL_COLUMNS.find((c) => c.attribute === attr)!;
      const mod = hero.targetNumberModifiers?.[attr] ?? 0;
      const derived = derivedOf(attr);
      return {
        title: `${name} · TN ${attributeTn(attr)}`,
        body: (
          <>
            <p>
              Roll a {name} skill ({col.skills[0]} to {col.skills[col.skills.length - 1]}) and your dice must reach{' '}
              <b>{attributeTn(attr)}</b>. Lower is easier{companySize === 1 ? '; playing alone lowers it by 2' : ''}.
              {mod ? ` A Virtue ${mod < 0 ? 'lowers' : 'raises'} it by ${Math.abs(mod)}.` : ''}
            </p>
            <p>
              Your {name} rating is <b>{hero.attributes[attr]}</b>
              {derived ? (
                <>
                  ; your {derived.label} {attr === 'wits' ? '' : 'maximum '}grows from it ({derived.value}).
                </>
              ) : (
                '.'
              )}
            </p>
            {editing && <p className="note-aside">Change the rating with the box under the stone.</p>}
          </>
        ),
      };
    }
    switch (id) {
      case 'endurance':
        return {
          title: `Endurance ${r.endurance}${r.enduranceMax ? ` of ${r.enduranceMax}` : ''}`,
          body: (
            <>
              <p>
                Your staying power: blows and hard roads wear it down, and at 0 you drop. You are <b>Weary</b> if it falls to
                your Load, <b>{states.load}</b>: the red line on the bar.
              </p>
              <p>
                <b>Load</b> is what you carry ({gearLoad}) plus <b>Fatigue</b> ({r.fatigue}), the road&rsquo;s weariness, which
                rest takes away.
              </p>
              <NoteStepper label="Endurance" value={r.endurance} onDelta={delta('endurance')} />
              <NoteStepper label="Fatigue" value={r.fatigue} onDelta={delta('fatigue')} />
              {playAside(
                'The app changes these itself in battle, on the road and at rest. Use − and + for anything else; it goes in your chronicle, and ↩ Undo takes the last one back.',
              )}
            </>
          ),
        };
      case 'hope':
        return {
          title: `Hope ${r.hope}${r.hopeMax ? ` of ${r.hopeMax}` : ''}`,
          body: (
            <>
              <p>
                Spend a point on a roll for an extra Success die. <b>Shadow</b> creeps in from the left of the bar; when it
                reaches your Hope you are <b>Miserable</b>, and at your maximum Hope every roll turns Ill-favoured.
              </p>
              <p>
                <b>Scars</b> are Shadow that stays until a Yule rest, and count as Shadow meanwhile.
              </p>
              <NoteStepper label="Hope" value={r.hope} onDelta={delta('hope')} />
              <NoteStepper label="Shadow" value={r.shadow} onDelta={delta('shadow')} />
              <NoteStepper label="Shadow scars" value={r.shadowScars} onDelta={delta('shadowScars')} />
              {playAside(
                'The app changes these itself for rolls, rests and Shadow tests. Use − and + for anything else; it goes in your chronicle.',
              )}
            </>
          ),
        };
      case 'weary':
        return {
          title: states.weary ? 'You are Weary' : 'Weary',
          body: (
            <p>
              Weary comes when Endurance ({r.endurance}) falls to your Load ({states.load}). While Weary, Success dice showing 1, 2
              or 3 count for nothing; the dice apply it for you. It lifts when Endurance rises above your Load.
            </p>
          ),
        };
      case 'miserable':
        return {
          title: states.miserable ? 'You are Miserable' : 'Miserable',
          body: (
            <p>
              Miserable comes when your Shadow ({states.shadow}, Scars included) reaches your Hope ({r.hope}). While Miserable, an
              Eye on the Feat die is a failure; the dice apply it for you. It lifts when your Hope rises above your Shadow.
            </p>
          ),
        };
      case 'ill':
        return {
          title: states.illFavoured ? 'You are Ill-favoured' : 'Ill-favoured',
          body: (
            <p>
              When your Shadow ({states.shadow}) reaches your maximum Hope ({r.hopeMax}), every roll is <b>Ill-favoured</b>: two Feat
              dice, keep the worse. Choose Ill-favoured in the dice panel when you roll. It lasts until a bout of madness clears
              your Shadow.
            </p>
          ),
        };
      case 'wounded':
        return {
          title: hero.dying ? 'Dying' : hero.wounded ? 'Wounded' : 'Not wounded',
          body: (
            <>
              <p>
                A blow that gets past your Protection leaves you <b>Wounded</b>; a second wound while Wounded leaves you dying. A
                Severe Injury takes days to mend, and a successful Healing roll treats it. Battle and the road mark wounds for you.
              </p>
              {!preview && (
                <>
                  <label className="note-check">
                    <input type="checkbox" checked={!!hero.wounded} onChange={(e) => onChange({ ...hero, wounded: e.target.checked, ...(e.target.checked ? {} : { woundTreated: false, injuryDays: 0 }) })} />
                    Wounded
                  </label>
                  {hero.wounded && (
                    <>
                      <label className="note-check">
                        <input type="checkbox" checked={!!hero.woundTreated} onChange={(e) => setField('woundTreated', e.target.checked)} />
                        Treated
                      </label>
                      <NoteStepper label="Days to mend" value={hero.injuryDays ?? 0} onDelta={(d) => setField('injuryDays', Math.max(0, (hero.injuryDays ?? 0) + d))} />
                    </>
                  )}
                  <label className="note-check">
                    <input type="checkbox" checked={!!hero.dying} onChange={(e) => setField('dying', e.target.checked)} />
                    Dying (a Healing roll within the hour saves you)
                  </label>
                </>
              )}
            </>
          ),
        };
      case 'points':
        return {
          title: 'Adventure and Skill points',
          body: (
            <p>
              You earn them from milestones and spend them in a Fellowship Phase: <b>Skill points</b> ({hero.skillPoints}) buy skill
              ranks; <b>Adventure points</b> ({hero.adventurePoints}) buy weapon skills, Valour or Wisdom.
            </p>
          ),
        };
      case 'parry':
        return {
          title: `Parry ${parry ?? ''}`,
          body: (
            <p>
              What a foe must roll to hit you: {hero.parry}
              {shield ? `, and +${shield} from your shield (doubled against arrows in the opening volleys)` : ''}. It grows from
              your Wits.
            </p>
          ),
        };
      case 'protection':
        return {
          title: `Protection ${protection}d`,
          body: (
            <p>
              When a blow pierces, you roll this many Success dice, against the blow&rsquo;s Injury, to shrug off the wound. Your
              armour gives the dice; a helm adds to them.
            </p>
          ),
        };
      case 'valour':
        return {
          title: `Valour ${hero.valour}`,
          body: <p>Your courage, rolled to face dread. It grows by spending Adventure points, and each new rank brings a Reward.</p>,
        };
      case 'wisdom':
        return {
          title: `Wisdom ${hero.wisdom}`,
          body: <p>Your steadiness against the Shadow. It grows by spending Adventure points, and each new rank brings a Virtue.</p>,
        };
    }
    const rule = ruleFor(id);
    return rule ? { title: rule.kicker ? `${rule.kicker}: ${rule.name}` : rule.name, body: <RuleText text={rule.text} /> } : null;
  }

  /** Blessing, Shadow Path, Virtue, Reward or variant rules copied at creation. */
  function ruleFor(id: string): { kicker: string; name: string; text: string } | null {
    const [kind, ...rest] = id.split(':');
    const name = rest.join(':');
    if (kind === 'blessing' && hero.culturalBlessing) return { kicker: 'Blessing', ...hero.culturalBlessing };
    if (kind === 'path') {
      const p = hero.shadowPaths?.find((x) => x.name === name);
      return p ? { kicker: 'Shadow Path', ...p } : null;
    }
    if (kind === 'virtue') {
      const v = virtueRule(name);
      return v ? { kicker: 'Virtue', ...v } : null;
    }
    if (kind === 'reward') {
      const w = rewardRule(name);
      return w ? { kicker: 'Reward', ...w } : null;
    }
    if (kind === 'variant' && hero.variant) {
      return { kicker: '', name: hero.variant.name, text: hero.variant.rules.map((x) => `${x.name}. ${x.text}`).join('\n\n') };
    }
    return null;
  }

  const open = note ? noteFor(note.id) : null;

  return (
    <section className={preview ? 'sheet sheet-book is-preview' : 'sheet sheet-book'}>
      <header className="sheet-top">
        {shown && <BookPicture picture={shown} name={hero.name} className="sheet-picture" />}
        <div className="sheet-ident">
          {editing ? (
            <input className="sheet-name-input" value={hero.name} aria-label="Name" onChange={(e) => setField('name', e.target.value)} />
          ) : (
            <h3 className="sheet-name">{hero.name}</h3>
          )}
          <dl className="sheet-fields">
            <Field label="Culture">
              {editing ? <input value={hero.culture} aria-label="Culture" onChange={(e) => setField('culture', e.target.value)} /> : hero.culture || '—'}
            </Field>
            <Field label="Calling">
              {editing ? <input value={hero.calling} aria-label="Calling" onChange={(e) => setField('calling', e.target.value)} /> : hero.calling || '—'}
            </Field>
            {hero.age !== undefined && <Field label="Age">{hero.age}</Field>}
            {hero.standardOfLiving && <Field label="Standard of living">{hero.standardOfLiving}</Field>}
            {hero.culturalBlessing && (
              <Field label="Blessing">
                <button {...tap('blessing', `Blessing: ${hero.culturalBlessing.name}`)} className="note-trigger field-tap">
                  {hero.culturalBlessing.name}
                </button>
              </Field>
            )}
            {(hero.shadowPaths ?? []).map((p) => (
              <Field key={p.name} label="Shadow path">
                <button {...tap(`path:${p.name}`, `Shadow path: ${p.name}`)} className="note-trigger field-tap">
                  {p.name}
                </button>
              </Field>
            ))}
            {hero.variant && (
              <Field label="Kind">
                <button {...tap('variant', hero.variant.name)} className="note-trigger field-tap">
                  {hero.variant.name}
                </button>
              </Field>
            )}
            {hero.patron && <Field label="Patron">{hero.patron}</Field>}
            {(hero.distinctiveFeatures?.length ?? 0) > 0 && <Field label="Distinctive features">{hero.distinctiveFeatures!.join(', ')}</Field>}
          </dl>
        </div>
        <div className="sheet-side">
          <div className="sheet-actions">
            <button className={explain ? 'explain-toggle is-on' : 'explain-toggle'} aria-pressed={explain} onClick={toggleExplain}>
              Explain the sheet
            </button>
            {!preview && <button onClick={() => setEditing((e) => !e)}>{editing ? 'Done editing' : 'Edit'}</button>}
            {!preview && (editing || !hero.portrait) && (
              <button
                className="ghost"
                onClick={() => portraitInput.current?.click()}
                title="A picture of your own for this hero. It stays in this browser, and goes with the character file and backups."
              >
                {hero.portrait ? 'Change portrait…' : 'Add a portrait…'}
              </button>
            )}
            {!preview && editing && hero.portrait && (
              <button className="ghost" onClick={removePortrait}>
                Remove portrait
              </button>
            )}
            {!preview && (
              <input
                ref={portraitInput}
                type="file"
                accept="image/*"
                hidden
                aria-label="Portrait picture"
                onChange={(e) => {
                  void choosePortrait(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            )}
            {onExport && !editing && (
              <button className="ghost" onClick={onExport} title="Save this character alone to a file, to bring into another campaign or browser">
                Export character
              </button>
            )}
            {onClose && (
              <button className="ghost" onClick={onClose}>
                Close
              </button>
            )}
          </div>
          {portraitError && (
            <p className="note-aside" role="alert">
              {portraitError}
            </p>
          )}
          <button {...tap('points', `Adventure points ${hero.adventurePoints}, Skill points ${hero.skillPoints}`)} className="note-trigger sheet-points">
            <span className="point-chip">
              <b>{hero.adventurePoints}</b>
              <span className="label-caps">Adventure</span>
            </span>
            <span className="point-chip">
              <b>{hero.skillPoints}</b>
              <span className="label-caps">Skill</span>
            </span>
          </button>
        </div>
      </header>

      {explain && (
        <p className="sheet-teach">
          Tap any number, condition or underlined name to see what it means; the numbers that change in play have − and + there.
          Pips set a rank in one tap.
        </p>
      )}

      <div className="sheet-conditions">
        <span className="label-caps">Conditions</span>
        {conditions.map((c) => (
          <button key={c.id} {...tap(c.id, `${c.name}: ${c.lit ? 'yes' : 'no'}`)} className={c.lit ? 'note-trigger condition is-lit' : 'note-trigger condition'}>
            {c.name}
          </button>
        ))}
        {explain && <span className="sheet-teach">These light up by themselves when they apply.</span>}
      </div>

      <div className="sheet-pages">
        <div className="sheet-page sheet-page-left">
          {/* Each Attribute's Target Number on a waystone, its rating on a
              gold seal at the shoulder, and beneath, what grows from it
              (Endurance from Strength, Hope from Heart, Parry from Wits;
              core p.29). */}
          <div className="sheet-attrs">
            {(['strength', 'heart', 'wits'] as const).map((attr) => {
              const name = ATTRIBUTE_LABEL[attr];
              const tn = attributeTn(attr);
              const derived = derivedOf(attr);
              return (
                <div className="stat-stone" key={attr}>
                  <span className="stat-name">{name}</span>
                  <button {...tap(`attr:${attr}`, `${name}: Target Number ${tn}, rating ${hero.attributes[attr]}`)} className="note-trigger waystone">
                    <span className="waystone-label">TN</span>
                    <b className="sheet-attr-tn">{tn}</b>
                    <span className="waystone-seal">
                      <b className="sheet-attr-value">{hero.attributes[attr]}</b>
                    </span>
                  </button>
                  {editing && (
                    <label className="stat-edit">
                      <span className="label-caps">Rating</span>
                      <input
                        type="number"
                        className="sheet-attr-input"
                        value={hero.attributes[attr]}
                        aria-label={name}
                        onChange={(e) => setField('attributes', { ...hero.attributes, [attr]: clamp(Number(e.target.value)) })}
                      />
                    </label>
                  )}
                  {hero.targetNumberModifiers?.[attr] ? (
                    <span className="sheet-attr-note">
                      {hero.targetNumberModifiers[attr]! > 0 ? '+' : '−'}
                      {Math.abs(hero.targetNumberModifiers[attr]!)} from a Virtue
                    </span>
                  ) : null}
                  {derived && (
                    <div className="stat-derived">
                      <span className="label-caps">{derived.label}</span> <b>{derived.value}</b>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {explain && (
            <p className="sheet-teach">
              The waystone is each Attribute&rsquo;s <b>Target Number</b>: roll a skill and your dice must reach the TN over its
              column. Lower is easier. The gold seal is the Attribute&rsquo;s rating; beneath is what grows from it.
            </p>
          )}

          <div className="sheet-pools">
            <PoolLine
              tone="endurance"
              label="Endurance"
              value={r.endurance}
              max={r.enduranceMax}
              mark={states.load}
              chips={[
                { label: 'Load', value: states.load, danger: true },
                { label: 'Fatigue', value: r.fatigue },
              ]}
              trigger={tap('endurance', `Endurance ${r.endurance}${r.enduranceMax ? ` of ${r.enduranceMax}` : ''}`)}
              chipTrigger={(c) => tap('endurance', `${c.label} ${c.value}`)}
              teach={explain ? `Your staying power. You're Weary if it falls to the red line: your Load (gear ${gearLoad} + Fatigue ${r.fatigue}).` : null}
              editing={editing}
              onMax={(n) => onChange({ ...hero, resources: { ...r, enduranceMax: n } })}
            />
            <PoolLine
              tone="hope"
              label="Hope"
              value={r.hope}
              max={r.hopeMax}
              hatch={states.shadow}
              chips={[
                { label: 'Shadow', value: r.shadow },
                { label: 'Scars', value: r.shadowScars },
              ]}
              trigger={tap('hope', `Hope ${r.hope}${r.hopeMax ? ` of ${r.hopeMax}` : ''}`)}
              chipTrigger={(c) => tap('hope', `${c.label} ${c.value}`)}
              teach={explain ? 'Spend a point for an extra Success die. Shadow creeps in from the left; when it reaches your Hope you are Miserable.' : null}
              editing={editing}
              onMax={(n) => onChange({ ...hero, resources: { ...r, hopeMax: n } })}
            />
          </div>

          <div className="sheet-combat">
            <div className="sheet-section-head">
              <span className="sheet-section-title">Combat</span>
              {(weapons.length > 0 || armour.length > 0) && (
                <span className="sheet-tally">
                  Load <b>{gearLoad}</b> · Protection <b>{protection}d</b>
                </span>
              )}
            </div>
            <div className="combat-row">
              {parry !== undefined && (
                <div className="defence">
                  <button {...tap('parry', `Parry ${parry}`)} className="note-trigger waystone is-small">
                    <span className="waystone-label">Parry</span>
                    <b>{parry}</b>
                  </button>
                  <span className="defence-parts">{shield ? `${hero.parry} + shield ${shield}` : 'from Wits'}</span>
                </div>
              )}
              {protection > 0 && (
                <div className="defence">
                  <button {...tap('protection', `Protection ${protection}d`)} className="note-trigger waystone is-small">
                    <span className="waystone-label">Protection</span>
                    <b>{protection}d</b>
                  </button>
                  <span className="defence-parts">{armour.filter((a) => a.slot !== 'shield').map((a) => `${a.name} ${a.protection}d`).join(' + ')}</span>
                </div>
              )}
              <table className="gear-table">
                <thead>
                  <tr>
                    <th scope="col">War gear</th>
                    <th scope="col">Damage</th>
                    <th scope="col">Injury</th>
                    <th scope="col">Load</th>
                    {editing && <th scope="col"><span className="visually-hidden">Remove</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {weapons.map((w, i) => (
                    <tr key={`w-${w.id}-${i}`}>
                      <th scope="row">
                        {w.name}
                        {w.notes && <span className="gear-notes">{w.notes}</span>}
                      </th>
                      <td>{w.damage}</td>
                      <td>{w.injury}</td>
                      <td>{w.load}</td>
                      {editing && (
                        <td>
                          <button className="ghost icon" aria-label={`Remove ${w.name}`} onClick={() => setField('weapons', weapons.filter((_, j) => j !== i))}>
                            ✕
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {armour.map((a, i) => (
                    <tr key={`a-${a.id}-${i}`}>
                      <th scope="row">
                        {a.name}
                        {a.notes && <span className="gear-notes">{a.notes}</span>}
                      </th>
                      <td colSpan={2}>{describeArmour(a)}</td>
                      <td>{a.load}</td>
                      {editing && (
                        <td>
                          <button className="ghost icon" aria-label={`Remove ${a.name}`} onClick={() => setField('armour', armour.filter((_, j) => j !== i))}>
                            ✕
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {weapons.length === 0 && armour.length === 0 && (
                    <tr>
                      <td colSpan={4} className="sheet-empty">
                        Nothing carried
                        {preview ? ' yet.' : weaponLibrary.length || armourLibrary.length ? ': choose Edit to arm yourself.' : '.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {editing && (
              <>
                <LibraryPicker label="weapons" library={weaponLibrary} describe={(w) => `${w.name} (${w.damage}/${w.injury})`} onPick={(w) => setField('weapons', [...weapons, w])} />
                <LibraryPicker label="armour" library={armourLibrary} describe={(a) => `${a.name} (${a.protection}d)`} onPick={(a) => setField('armour', [...armour, a])} />
              </>
            )}
            {explain && (
              <p className="sheet-teach">
                <b>Parry</b> is what a foe must roll to hit you. <b>Protection</b> is how many dice you roll to shrug off a wound.
                Load is what your gear weighs: it counts against Endurance.
              </p>
            )}
          </div>
        </div>

        <div className="sheet-page sheet-page-right">
          <div className="sheet-section-head">
            <span className="sheet-section-title">Skills</span>
            {onRollSkill && <span className="sheet-tally">tap a skill to roll it</span>}
          </div>

          <div className="skill-columns">
            {SKILL_COLUMNS.map((col) => (
              <div className="skill-column" key={col.attribute}>
                <div className="skill-column-head">
                  <span className="label-caps">{ATTRIBUTE_LABEL[col.attribute]}</span>
                  <span className="skill-column-tn">TN {attributeTn(col.attribute)}</span>
                </div>
                {col.skills
                  .filter((name) => name in hero.skills)
                  .map((name) => (
                    <RankRow
                      key={name}
                      name={name}
                      rank={hero.skills[name]}
                      favoured={favoured.has(name)}
                      editing={editing}
                      onRoll={onRollSkill ? () => onRollSkill(name) : undefined}
                      onSet={settable((rank: number) => setSkill(name, rank))}
                      onToggleFavoured={() => toggleFavoured(name)}
                      onRemove={() => setField('skills', without(hero.skills, name))}
                    />
                  ))}
              </div>
            ))}
          </div>
          {otherSkills.length > 0 && (
            <div className="sheet-grid">
              {otherSkills.map((name) => (
                <RankRow
                  key={name}
                  name={name}
                  rank={hero.skills[name]}
                  favoured={favoured.has(name)}
                  editing={editing}
                  onRoll={onRollSkill ? () => onRollSkill(name) : undefined}
                  onSet={settable((rank: number) => setSkill(name, rank))}
                  onToggleFavoured={() => toggleFavoured(name)}
                  onRemove={() => setField('skills', without(hero.skills, name))}
                />
              ))}
            </div>
          )}
          {explain && (
            <p className="sheet-teach">
              Each filled diamond is a Success die you roll with that skill; tap one to set the rank. <span className="rank-star">★</span>{' '}
              marks a <b>favoured</b> skill: you roll two Feat dice and keep the better.
            </p>
          )}
          {editing && <AddRow label="skill" value={newSkill} placeholder="Add a skill" onChange={setNewSkill} onAdd={addSkill} />}

          <div className="sheet-section-head">
            <span className="sheet-section-title">Weapon skills</span>
          </div>
          <div className="sheet-grid">
            {proficiencyNames.map((name) => (
              <RankRow
                key={name}
                name={name}
                rank={hero.combatProficiencies[name] ?? 0}
                editing={editing && !WEAPON_SKILLS.includes(name)}
                onSet={settable((rank: number) => setProficiency(name, rank))}
                onRemove={() => setField('combatProficiencies', without(hero.combatProficiencies, name))}
              />
            ))}
          </div>
          {explain && <p className="sheet-teach">Your rank with each kind of weapon: the Success dice you roll to attack with it.</p>}
          {editing && (
            <AddRow label="combat proficiency" value={newProficiency} placeholder="Another kind of weapon" onChange={setNewProficiency} onAdd={addProficiency} />
          )}

          <div className="sheet-growth">
            <div className="growth">
              <div className="growth-head">
                <span className="sheet-section-title">Rewards</span>
                <button {...tap('valour', `Valour ${hero.valour}`)} className="note-trigger growth-rating">
                  Valour
                </button>
                <Pips name="Valour" rank={hero.valour} onSet={settable((v: number) => setField('valour', v))} />
              </div>
              <RuleList
                kind="reward"
                values={hero.rewards}
                hasRule={(n) => !!rewardRule(n)}
                tap={tap}
                editing={editing}
                onChange={(v) => setField('rewards', v)}
              />
            </div>
            <div className="growth">
              <div className="growth-head">
                <span className="sheet-section-title">Virtues</span>
                <button {...tap('wisdom', `Wisdom ${hero.wisdom}`)} className="note-trigger growth-rating">
                  Wisdom
                </button>
                <Pips name="Wisdom" rank={hero.wisdom} onSet={settable((v: number) => setField('wisdom', v))} />
              </div>
              <RuleList
                kind="virtue"
                values={hero.virtues}
                hasRule={(n) => !!virtueRule(n)}
                tap={tap}
                editing={editing}
                onChange={(v) => setField('virtues', v)}
              />
            </div>
          </div>
          {explain && (
            <p className="sheet-teach">
              <b>Valour</b> and <b>Wisdom</b> grow with Adventure points: each new rank of Valour brings a Reward, of Wisdom a
              Virtue. Tap one to read what it does.
            </p>
          )}

          <div className="sheet-lists">
            <ListField label="What you carry" values={hero.gear} editing={editing} onChange={(v) => setField('gear', v)} />
            {editing && (
              <ListField label="Distinctive features" values={hero.distinctiveFeatures ?? []} editing onChange={(v) => setField('distinctiveFeatures', v)} />
            )}
          </div>
        </div>
      </div>

      {note && open && (
        <SheetNote key={note.id} anchor={note.anchor} title={open.title} onClose={() => setNote(null)}>
          {open.body}
        </SheetNote>
      )}
    </section>
  );
}

type Tap = (id: string, label: string) => {
  className: string;
  'aria-label': string;
  'aria-haspopup': 'dialog';
  'aria-expanded': boolean;
  onClick: (e: MouseEvent<HTMLElement>) => void;
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sheet-field">
      <dt className="label-caps">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * A live pool on one line: the current figure (tap for its card), what
 * it is out of, and what erodes it — Load and Fatigue for Endurance,
 * Shadow and Scars for Hope — over a bar that shows the same: the Load
 * line in red, Shadow hatched in from the left (F1.15).
 */
function PoolLine({
  tone,
  label,
  value,
  max,
  mark,
  hatch,
  chips,
  trigger,
  chipTrigger,
  teach,
  editing,
  onMax,
}: {
  tone: 'endurance' | 'hope';
  label: string;
  value: number;
  /** The maximum the bar is drawn against; 0 = unknown, the bar is full. */
  max: number;
  mark?: number;
  hatch?: number;
  chips: { label: string; value: number; danger?: boolean }[];
  trigger: ReturnType<Tap>;
  chipTrigger: (chip: { label: string; value: number }) => ReturnType<Tap>;
  teach: string | null;
  editing: boolean;
  onMax: (max: number) => void;
}) {
  const scale = Math.max(max, value, 1);
  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / scale) * 100))}%`;
  return (
    <div className={`pool tone-${tone}`}>
      <div className="pool-line">
        <span className="pool-label">{label}</span>
        <button {...trigger} className="note-trigger pool-now">
          {value}
        </button>
        {editing ? (
          <label className="pool-max">
            of
            <input type="number" value={max} aria-label={`Maximum ${label}`} onChange={(e) => onMax(clamp(Number(e.target.value)))} />
          </label>
        ) : (
          max > 0 && <span className="pool-of">of {max}</span>
        )}
        <span className="pool-chips">
          {chips.map((c) => (
            <button key={c.label} {...chipTrigger(c)} className={c.danger ? 'note-trigger pool-chip is-danger' : 'note-trigger pool-chip'}>
              <b>{c.value}</b>
              <span className="label-caps">{c.label}</span>
            </button>
          ))}
        </span>
      </div>
      <div className="pool-track" role="presentation">
        <div className="pool-fill" style={{ width: pct(value) }} />
        {hatch ? <div className="pool-hatch" style={{ width: pct(hatch) }} /> : null}
        {mark ? <div className="pool-mark" style={{ left: pct(mark) }} /> : null}
      </div>
      {teach && <p className="sheet-teach">{teach}</p>}
    </div>
  );
}

/** Rewards or Virtues: names as seals; one whose rule creation copied opens it. */
function RuleList({
  kind,
  values,
  hasRule,
  tap,
  editing,
  onChange,
}: {
  kind: 'reward' | 'virtue';
  values: string[];
  hasRule: (name: string) => boolean;
  tap: Tap;
  editing: boolean;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const label = kind === 'reward' ? 'Rewards' : 'Virtues';
  return (
    <>
      <ul className={`seal-list is-${kind}`}>
        {values.map((v, i) => (
          <li key={`${v}-${i}`}>
            {hasRule(v) ? (
              <button {...tap(`${kind}:${v}`, v)} className="note-trigger field-tap">
                {v}
              </button>
            ) : (
              <span>{v}</span>
            )}
            {editing && (
              <button className="ghost icon" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((_, j) => j !== i))}>
                ✕
              </button>
            )}
          </li>
        ))}
        {values.length === 0 && <li className="empty">None yet</li>}
      </ul>
      {editing && (
        <AddRow
          label={`${label.toLowerCase()} entry`}
          value={draft}
          placeholder={`Add to ${label.toLowerCase()}`}
          onChange={setDraft}
          onAdd={() => {
            if (!draft.trim()) return;
            onChange([...values, draft.trim()]);
            setDraft('');
          }}
        />
      )}
    </>
  );
}

function RuleText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </>
  );
}

function clamp(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

/**
 * Ranks as pips. Tapping pip N sets rank N; tapping the pip that *is* the
 * current rank steps back down, so a mis-tap costs one more tap instead of
 * a trip to another control.
 */
function Pips({ name, rank, onSet }: { name: string; rank: number; onSet?: (rank: number) => void }) {
  return (
    // Read-only (a hero still being made), the row reads as one picture.
    <span className="pips" {...(onSet ? {} : { role: 'img', 'aria-label': `${name}: rank ${rank}` })}>
      {Array.from({ length: MAX_RANK }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          className="pip"
          aria-pressed={n <= rank}
          aria-label={`Set ${name} to rank ${n}`}
          {...(onSet ? {} : { disabled: true, 'aria-hidden': true, tabIndex: -1 })}
          onClick={() => onSet?.(rank === n ? n - 1 : n)}
        />
      ))}
    </span>
  );
}

function RankRow({
  name,
  rank,
  favoured = false,
  editing,
  onRoll,
  onSet,
  onToggleFavoured,
  onRemove,
}: {
  name: string;
  rank: number;
  favoured?: boolean;
  editing: boolean;
  onRoll?: () => void;
  onSet?: (rank: number) => void;
  onToggleFavoured?: () => void;
  onRemove: () => void;
}) {
  return (
    <div className={favoured ? 'rank-row is-favoured' : 'rank-row'}>
      {onRoll && !editing ? (
        <button type="button" className="rank-name rank-roll" onClick={onRoll} aria-label={`Roll ${name}`}>
          {name}
          {favoured && (
            <span className="rank-star" aria-label="favoured">
              ★
            </span>
          )}
        </button>
      ) : (
        <span className="rank-name">
          {name}
          {favoured && (
            <span className="rank-star" aria-label="favoured">
              ★
            </span>
          )}
        </span>
      )}
      <Pips name={name} rank={rank} onSet={onSet} />
      {editing && (
        <span className="rank-tools">
          {onToggleFavoured && (
            <button
              className="ghost icon"
              aria-label={favoured ? `Unmark ${name} as favoured` : `Mark ${name} as favoured`}
              onClick={onToggleFavoured}
            >
              ★
            </button>
          )}
          <button className="ghost icon" aria-label={`Remove ${name}`} onClick={onRemove}>
            ✕
          </button>
        </span>
      )}
    </div>
  );
}

function AddRow({
  label,
  value,
  placeholder,
  onChange,
  onAdd,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onAdd: () => void;
}) {
  return (
    <div className="sheet-add">
      <input
        value={value}
        placeholder={placeholder}
        aria-label={`New ${label}`}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onAdd();
          }
        }}
      />
      <button onClick={onAdd} disabled={!value.trim()} aria-label={`Add ${label}`}>
        Add
      </button>
    </div>
  );
}

function LibraryPicker<T extends { id: string; name: string }>({
  label,
  library,
  describe,
  onPick,
}: {
  label: string;
  library: T[];
  describe: (item: T) => string;
  onPick: (item: T) => void;
}) {
  const [pick, setPick] = useState('');
  if (library.length === 0) return null;
  return (
    <div className="sheet-add">
      <select value={pick} aria-label={`Choose ${label}`} onChange={(e) => setPick(e.target.value)}>
        <option value="">Add {label}…</option>
        {library.map((item) => (
          <option key={item.id} value={item.id}>
            {describe(item)}
          </option>
        ))}
      </select>
      <button
        onClick={() => {
          const item = library.find((i) => i.id === pick);
          if (item) onPick(item);
          setPick('');
        }}
        disabled={!pick}
        aria-label={`Add ${label}`}
      >
        Add
      </button>
    </div>
  );
}

/** Free-text lists — their content is rulebook material the app doesn't ship. */
function ListField({
  label,
  values,
  editing,
  onChange,
}: {
  label: string;
  values: string[];
  editing: boolean;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  if (!editing && values.length === 0) return null;

  return (
    <div className="sheet-list">
      <span className="label-caps">{label}</span>
      <ul className="chip-list">
        {values.map((v, i) => (
          <li key={`${v}-${i}`}>
            <span>{v}</span>
            {editing && (
              <button
                className="ghost icon"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            )}
          </li>
        ))}
        {values.length === 0 && <li className="empty">None</li>}
      </ul>
      {editing && (
        <AddRow
          label={`${label.toLowerCase()} entry`}
          value={draft}
          placeholder={`Add to ${label.toLowerCase()}`}
          onChange={setDraft}
          onAdd={() => {
            if (!draft.trim()) return;
            onChange([...values, draft.trim()]);
            setDraft('');
          }}
        />
      )}
    </div>
  );
}

function describeArmour(a: Armour): string {
  const parts = [
    a.slot === 'shield' ? `Parry +${a.parry}` : `Protection ${a.slot === 'helm' ? '+' : ''}${a.protection}d`,
    a.protectionBonus ? `+${a.protectionBonus} to Protection rolls` : '',
    `Load ${a.load}`,
    a.notes,
  ];
  return parts.filter(Boolean).join(' · ');
}
