import { meetsStandard, standardRow, type CreationRules } from '../engine/creation.ts';
import { cultureAllowsGear, type Culture } from '../engine/culture.ts';
import { shieldParry, totalLoad, totalProtection, type Armour, type Weapon } from '../engine/gear.ts';

export interface GearChoices {
  /** Proficiency → chosen weapon id ('' = none). */
  weaponIds: Record<string, string>;
  armourId: string;
  helmId: string;
  shieldId: string;
  usefulItems: { text: string; skill: string }[];
}

export const NO_GEAR: GearChoices = { weaponIds: {}, armourId: '', helmId: '', shieldId: '', usefulItems: [] };

interface Props {
  culture: Culture;
  rules: CreationRules | null;
  weaponLibrary: Weapon[];
  armourLibrary: Armour[];
  /** Final proficiency ranks — one weapon may be chosen per family. */
  proficiencies: Record<string, number>;
  skillNames: string[];
  endurance: number;
  parry: number;
  value: GearChoices;
  onChange: (next: GearChoices) => void;
}

/** How many useful items this hero starts with. */
export function usefulItemCount(culture: Culture, rules: CreationRules | null): number {
  return (standardRow(rules, culture.standardOfLiving.tier)?.usefulItems ?? 0) + culture.extraUsefulItems;
}

/** Resolve the picks into the objects and lines the hero will carry. */
export function resolveGear(
  value: GearChoices,
  culture: Culture,
  rules: CreationRules | null,
  weaponLibrary: Weapon[],
  armourLibrary: Armour[],
): { weapons: Weapon[]; armour: Armour[]; gear: string[] } {
  const weapons = Object.values(value.weaponIds)
    .map((id) => weaponLibrary.find((w) => w.id === id))
    .filter((w): w is Weapon => !!w);
  const armour = [value.armourId, value.helmId, value.shieldId]
    .map((id) => armourLibrary.find((a) => a.id === id))
    .filter((a): a is Armour => !!a);
  const gear = value.usefulItems
    .filter((i) => i.text.trim())
    .map((i) => (i.skill ? `${i.text.trim()} (${i.skill})` : i.text.trim()));
  const row = standardRow(rules, culture.standardOfLiving.tier);
  if (row && row.mountVigour > 0) gear.push(`Mount: ${row.mount} (Vigour ${row.mountVigour})`);
  return { weapons, armour, gear };
}

export function StartingGearStep({
  culture,
  rules,
  weaponLibrary,
  armourLibrary,
  proficiencies,
  skillNames,
  endurance,
  parry,
  value,
  onChange,
}: Props) {
  const tier = culture.standardOfLiving.tier;
  const row = standardRow(rules, tier);
  const itemCount = usefulItemCount(culture, rules);
  const families = Object.entries(proficiencies).filter(([, r]) => r > 0).map(([n]) => n);
  const chosen = resolveGear(value, culture, rules, weaponLibrary, armourLibrary);
  const load = totalLoad(chosen.weapons, chosen.armour, culture.blessing.effects?.halveArmourLoad);
  const set = (patch: Partial<GearChoices>) => onChange({ ...value, ...patch });

  const items = Array.from({ length: itemCount }, (_, i) => value.usefulItems[i] ?? { text: '', skill: '' });
  function setItem(i: number, patch: Partial<{ text: string; skill: string }>) {
    const next = [...items];
    next[i] = { ...next[i], ...patch };
    set({ usefulItems: next });
  }
  function useExample(example: string) {
    const i = items.findIndex((it) => !it.text.trim());
    if (i === -1) return;
    const m = example.match(/^(.*)\(([^)]+)\)\s*$/);
    const skill = m && skillNames.includes(m[2].trim()) ? m[2].trim() : '';
    setItem(i, { text: (m ? m[1] : example).trim().replace(/,$/, ''), skill });
  }

  // Lightest first, so the list reads as a ladder of cost and benefit.
  const slotChoices = (slot: Armour['slot']) =>
    armourLibrary
      .filter((a) => a.slot === slot && cultureAllowsGear(culture, a.name, false))
      .sort((a, b) => a.protection + a.parry - (b.protection + b.parry) || a.load - b.load);

  return (
    <div className="make-detail">
      {rules?.startingGear.text ? (
        paragraphs(rules.startingGear.text, 'make-teach')
      ) : (
        <p className="make-teach">Choose what your hero carries onto the road.</p>
      )}

      {(weaponLibrary.length > 0 || armourLibrary.length > 0) && (
        <details className="make-more">
          <summary>What do these numbers mean?</summary>
          <p>
            <b>Damage</b>: how much Endurance a hit takes from your enemy. <b>Injury</b>: how hard it
            is for the enemy to shrug off a really good hit (a Piercing Blow). Higher is worse for
            them. <b>Load</b>: how heavy it is. The more you carry, the sooner you tire.{' '}
            <b>Protection</b>: extra dice you roll to avoid being wounded when an enemy lands a really
            good hit. A shield's <b>Parry</b> bonus makes you harder to hit at all.
          </p>
        </details>
      )}

      {weaponLibrary.length > 0 &&
        families.map((family) => {
          const options = weaponLibrary
            .filter((w) => w.proficiency === family && cultureAllowsGear(culture, w.name, true))
            .sort((a, b) => a.load - b.load || a.damage - b.damage);
          if (options.length === 0) return null;
          const pick = value.weaponIds[family] ?? '';
          return (
            <div key={family}>
              <span className="label-caps">A weapon for your {family} skill (rank {proficiencies[family]})</span>
              <div className="make-choices">
                {options.map((w) => (
                  <GearCard
                    key={w.id}
                    chosen={pick === w.id}
                    name={w.name}
                    stats={`Damage ${w.damage} · Injury ${w.injury} · Load ${w.load}`}
                    note={w.notes}
                    onClick={() => set({ weaponIds: { ...value.weaponIds, [family]: pick === w.id ? '' : w.id } })}
                  />
                ))}
              </div>
            </div>
          );
        })}

      {armourLibrary.length > 0 && (
        <>
          <ArmourPicker
            label="Armour"
            options={slotChoices('armour')}
            pick={value.armourId}
            stats={(a) => `Protection ${a.protection}d · Load ${a.load}`}
            allowed={(a) => meetsStandard(rules, tier, a.minStandardOfLiving)}
            tier={tier}
            onPick={(id) => set({ armourId: id })}
          />
          <ArmourPicker
            label="Helm"
            options={slotChoices('helm')}
            pick={value.helmId}
            stats={(a) => `Protection +${a.protection}d · Load ${a.load}`}
            allowed={(a) => meetsStandard(rules, tier, a.minStandardOfLiving)}
            tier={tier}
            onPick={(id) => set({ helmId: id })}
          />
          <ArmourPicker
            label="Shield"
            options={slotChoices('shield')}
            pick={value.shieldId}
            stats={(a) => `Parry +${a.parry} · Load ${a.load}`}
            allowed={(a) => meetsStandard(rules, tier, a.minStandardOfLiving)}
            tier={tier}
            onPick={(id) => set({ shieldId: id })}
          />
        </>
      )}

      {(chosen.weapons.length > 0 || chosen.armour.length > 0) && (
        <p className="make-hint-plain" role="status">
          <b>
            You carry Load {load}
            {totalProtection(chosen.armour) > 0 && <>, Protection {totalProtection(chosen.armour)}d</>}
            {shieldParry(chosen.armour) > 0 && <>, Parry {parry + shieldParry(chosen.armour)} with your shield</>}.
          </b>{' '}
          Your Endurance is {endurance}. Load counts against it: carry a lot and you'll become{' '}
          <b>Weary</b> (worse at everything) much sooner as your Endurance wears down.
        </p>
      )}

      {itemCount > 0 && (
        <div>
          <span className="label-caps">
            {itemCount} useful {itemCount === 1 ? 'item' : 'items'} ({tier} standard of living)
          </span>
          {rules?.startingGear.usefulItemsText && <p className="make-hint">{rules.startingGear.usefulItemsText}</p>}
          <div className="make-items">
            {items.map((it, i) => (
              <div key={i} className="make-item-row">
                <input
                  value={it.text}
                  placeholder="An item…"
                  aria-label={`Useful item ${i + 1}`}
                  onChange={(e) => setItem(i, { text: e.target.value })}
                />
                <select
                  value={it.skill}
                  aria-label={`Skill for useful item ${i + 1}`}
                  onChange={(e) => setItem(i, { skill: e.target.value })}
                >
                  <option value="">Helps with…</option>
                  {skillNames.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          {rules && rules.startingGear.usefulItemExamples.length > 0 && (
            <details className="make-more">
              <summary>Ideas from the book</summary>
              <div className="make-tags">
                {rules.startingGear.usefulItemExamples.map((ex) => (
                  <button key={ex} type="button" className="chip" onClick={() => useExample(ex)}>
                    {ex}
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {row && (
        <p className="make-hint-plain">
          <b>Mount:</b> {row.mount}
          {row.mountVigour > 0 && <> (Vigour {row.mountVigour}: it takes that much Fatigue off you at the end of a journey)</>}.
        </p>
      )}
    </div>
  );
}

function ArmourPicker({
  label,
  options,
  pick,
  stats,
  allowed,
  tier,
  onPick,
}: {
  label: string;
  options: Armour[];
  pick: string;
  stats: (a: Armour) => string;
  allowed: (a: Armour) => boolean;
  tier: string;
  onPick: (id: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div>
      <span className="label-caps">{label}</span>
      <div className="make-choices">
        <GearCard chosen={pick === ''} name="None" stats="" onClick={() => onPick('')} />
        {options.map((a) => {
          const ok = allowed(a);
          return (
            <GearCard
              key={a.id}
              chosen={pick === a.id}
              name={a.name}
              stats={stats(a)}
              note={ok ? '' : `Needs a ${a.minStandardOfLiving} standard of living (yours is ${tier})`}
              disabled={!ok}
              onClick={() => onPick(a.id)}
            />
          );
        })}
      </div>
    </div>
  );
}

function GearCard({
  chosen,
  name,
  stats,
  note,
  disabled,
  onClick,
}: {
  chosen: boolean;
  name: string;
  stats: string;
  note?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={chosen ? 'choice is-chosen' : 'choice'}
      aria-pressed={chosen}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="choice-name">{name}</span>
      {stats && <span className="choice-blurb">{stats}</span>}
      {note && <span className="choice-note">{note}</span>}
    </button>
  );
}

function paragraphs(text: string, className: string) {
  return text
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p, i) => (
      <p key={i} className={className}>
        {p}
      </p>
    ));
}
