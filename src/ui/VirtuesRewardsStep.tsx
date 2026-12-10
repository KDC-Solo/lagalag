import {
  applyRewardToArmour,
  applyRewardToWeapon,
  gearKind,
  type CreationRules,
  type HeroVariant,
  type RewardRule,
  type VirtueRule,
} from '../engine/creation.ts';
import type { Culture } from '../engine/culture.ts';
import type { Armour, Weapon } from '../engine/gear.ts';
import type { AttributeKey, ChosenVirtue } from '../engine/hero.ts';

export interface VirtuePick {
  name: string;
  favouredSkills: string[];
  tnAttribute: AttributeKey | null;
}

export interface RewardPick {
  name: string;
  /** Id of the weapon or armour piece it's set on; '' = decide later. */
  itemId: string;
}

export interface VirtueRewardChoices {
  virtues: VirtuePick[];
  rewards: RewardPick[];
}

export const NO_VIRTUES_REWARDS: VirtueRewardChoices = { virtues: [], rewards: [] };

const ATTRS: { key: AttributeKey; label: string }[] = [
  { key: 'strength', label: 'Strength' },
  { key: 'heart', label: 'Heart' },
  { key: 'wits', label: 'Wits' },
];

/** The pieces of gear Reward `i` could go on: the kinds it applies to, less
 * any piece another pick of the same Reward already took. */
export function rewardFits(
  rules: CreationRules,
  picks: RewardPick[],
  i: number,
  items: (Weapon | Armour)[],
): (Weapon | Armour)[] {
  const pick = picks[i];
  const reward = pick && rules.startingRewards.find((r) => r.name === pick.name);
  if (!reward) return [];
  const usedOn = new Set(picks.filter((r, j) => j !== i && r.name === pick.name && r.itemId).map((r) => r.itemId));
  return items.filter((it) => reward.appliesTo.includes(gearKind(it)) && !usedOn.has(it.id));
}

/** Which Virtues this hero may start with: the common list, plus the
 * culture's own once Wisdom is high enough. */
export function virtuePool(
  rules: CreationRules,
  culture: Culture,
  wisdom: number,
): { common: VirtueRule[]; cultural: VirtueRule[] } {
  return {
    common: rules.startingVirtues,
    cultural: wisdom >= rules.culturalVirtuesFromWisdom ? culture.culturalVirtues : [],
  };
}

export function virtuesRewardsDone(
  value: VirtueRewardChoices,
  rules: CreationRules,
  culture: Culture,
  variant: HeroVariant | null,
  wisdom: number,
  items: (Weapon | Armour)[],
): boolean {
  const { common, cultural } = virtuePool(rules, culture, wisdom);
  const virtueCount = Math.min(variant?.startingVirtues ?? 1, common.length + cultural.length);
  const rewardCount = Math.min(variant?.startingRewards ?? 1, rules.startingRewards.length > 0 ? Infinity : 0);
  const commonNames = new Set(common.map((v) => v.name));
  const picksComplete = value.virtues.every((p) => {
    const rule = [...common, ...cultural].find((v) => v.name === p.name);
    if (!rule) return false;
    if (rule.effects.favouredSkills && p.favouredSkills.length < rule.effects.favouredSkills) return false;
    if (rule.effects.lowerAttributeTn && !p.tnAttribute) return false;
    return true;
  });
  const commonCount = value.virtues.filter((p) => commonNames.has(p.name)).length;
  return (
    value.virtues.length >= virtueCount &&
    picksComplete &&
    commonCount >= Math.min(variant?.minCommonVirtues ?? 0, virtueCount) &&
    value.rewards.filter((r) => r.name).length >= rewardCount &&
    // A Reward changes the piece it is set on, so it must be set on one
    // whenever a piece fits; only with nothing to take it may it wait.
    value.rewards.every((r, i) => {
      if (!r.name) return true;
      const fits = rewardFits(rules, value.rewards, i, items);
      return fits.length === 0 || fits.some((it) => it.id === r.itemId);
    })
  );
}

/** Turn the picks into what the hero records, and the gear as upgraded. */
export function resolveVirtuesRewards(
  value: VirtueRewardChoices,
  rules: CreationRules,
  culture: Culture,
  weapons: Weapon[],
  armour: Armour[],
): { virtues: ChosenVirtue[]; rewards: RewardRule[]; weapons: Weapon[]; armour: Armour[] } {
  const allVirtues = [...rules.startingVirtues, ...culture.culturalVirtues];
  const virtues: ChosenVirtue[] = [];
  for (const p of value.virtues) {
    const rule = allVirtues.find((v) => v.name === p.name);
    if (rule) virtues.push({ rule, favouredSkills: p.favouredSkills, tnAttribute: p.tnAttribute ?? undefined });
  }
  const rewards = value.rewards
    .map((p) => rules.startingRewards.find((r) => r.name === p.name))
    .filter((r): r is RewardRule => !!r);
  let w = weapons;
  let a = armour;
  for (const pick of value.rewards) {
    const reward = rules.startingRewards.find((r) => r.name === pick.name);
    if (!reward || !pick.itemId) continue;
    w = w.map((x) => (x.id === pick.itemId ? applyRewardToWeapon(x, reward) : x));
    a = a.map((x) => (x.id === pick.itemId ? applyRewardToArmour(x, reward) : x));
  }
  return { virtues, rewards, weapons: w, armour: a };
}

interface Props {
  rules: CreationRules;
  culture: Culture;
  variant: HeroVariant | null;
  wisdom: number;
  skillNames: string[];
  /** Skills already Favoured, so a Virtue granting more doesn't offer them. */
  favoured: string[];
  weapons: Weapon[];
  armour: Armour[];
  value: VirtueRewardChoices;
  onChange: (next: VirtueRewardChoices) => void;
}

export function VirtuesRewardsStep({
  rules,
  culture,
  variant,
  wisdom,
  skillNames,
  favoured,
  weapons,
  armour,
  value,
  onChange,
}: Props) {
  const { common, cultural } = virtuePool(rules, culture, wisdom);
  const virtueCount = variant?.startingVirtues ?? 1;
  const rewardCount = variant?.startingRewards ?? 1;
  const minCommon = variant?.minCommonVirtues ?? 0;
  const items: (Weapon | Armour)[] = [...weapons, ...armour];

  function toggleVirtue(name: string) {
    const has = value.virtues.some((v) => v.name === name);
    let virtues = has
      ? value.virtues.filter((v) => v.name !== name)
      : [...value.virtues, { name, favouredSkills: [], tnAttribute: null }];
    if (virtues.length > virtueCount) virtues = virtues.slice(virtues.length - virtueCount);
    onChange({ ...value, virtues });
  }

  function updateVirtue(name: string, patch: Partial<VirtuePick>) {
    onChange({ ...value, virtues: value.virtues.map((v) => (v.name === name ? { ...v, ...patch } : v)) });
  }

  function setReward(i: number, patch: Partial<RewardPick>) {
    const rewards = Array.from({ length: rewardCount }, (_, j) => value.rewards[j] ?? { name: '', itemId: '' });
    rewards[i] = { ...rewards[i], ...patch };
    onChange({ ...value, rewards });
  }

  const virtueCard = (v: VirtueRule, kind: 'Common' | 'Cultural') => {
    const pick = value.virtues.find((p) => p.name === v.name);
    return (
      <div key={v.name} className={pick ? 'make-virtue is-chosen' : 'make-virtue'}>
        <button
          className={pick ? 'choice is-chosen' : 'choice'}
          aria-pressed={!!pick}
          onClick={() => toggleVirtue(v.name)}
        >
          <span className="choice-name">{v.name}</span>
          <span className="choice-note">{kind} Virtue</span>
          {v.text && <span className="choice-blurb">{v.text.split(/\n\s*\n/).filter(Boolean).slice(-1)[0]}</span>}
        </button>
        {pick && v.effects.favouredSkills ? (
          <div>
            <span className="label-caps">
              {v.name}: choose {v.effects.favouredSkills} skill{v.effects.favouredSkills === 1 ? '' : 's'} to make Favoured
            </span>
            <div className="make-tags">
              {skillNames
                .filter((s) => !favoured.includes(s))
                .map((s) => (
                  <button
                    key={s}
                    className={pick.favouredSkills.includes(s) ? 'chip is-active' : 'chip'}
                    aria-pressed={pick.favouredSkills.includes(s)}
                    onClick={() => {
                      const cur = pick.favouredSkills;
                      const max = v.effects.favouredSkills ?? 0;
                      const next = cur.includes(s)
                        ? cur.filter((x) => x !== s)
                        : cur.length >= max
                          ? [...cur.slice(1), s]
                          : [...cur, s];
                      updateVirtue(v.name, { favouredSkills: next });
                    }}
                  >
                    {s}
                  </button>
                ))}
            </div>
          </div>
        ) : null}
        {pick && v.effects.lowerAttributeTn ? (
          <div>
            <span className="label-caps">{v.name}: which Target Number gets {v.effects.lowerAttributeTn} lower?</span>
            <div className="make-tags">
              {ATTRS.map((a) => (
                <button
                  key={a.key}
                  className={pick.tnAttribute === a.key ? 'chip is-active' : 'chip'}
                  aria-pressed={pick.tnAttribute === a.key}
                  onClick={() => updateVirtue(v.name, { tnAttribute: a.key })}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="make-detail">
      <p className="make-teach">
        <b>Virtues</b> are special talents that grow with your Wisdom; <b>Rewards</b> are upgrades to
        your war gear, a fine weapon or armour given to you for your deeds. Every hero starts with{' '}
        {virtueCount === 1 ? 'one Virtue' : `${virtueCount} Virtues`} and{' '}
        {rewardCount === 1 ? 'one Reward' : `${rewardCount} Rewards`}. Where a Virtue simply raises a
        number, Lagalag does it for you; the rest are on your sheet to use in play.
      </p>

      <span className="label-caps">
        Choose {virtueCount === 1 ? 'one Virtue' : `${virtueCount} Virtues`}
        {minCommon > 0 && ` (at least ${minCommon} Common)`} · {value.virtues.length} chosen
      </span>
      <div className="make-choices">{common.map((v) => virtueCard(v, 'Common'))}</div>
      {cultural.length > 0 && (
        <>
          <p className="make-hint-plain">
            <b>Your people's own Virtues</b> are open to you, because your Wisdom is {wisdom}.
          </p>
          <div className="make-choices">{cultural.map((v) => virtueCard(v, 'Cultural'))}</div>
        </>
      )}

      {rules.startingRewards.length > 0 &&
        Array.from({ length: rewardCount }, (_, i) => {
          const pick = value.rewards[i] ?? { name: '', itemId: '' };
          const reward = rules.startingRewards.find((r) => r.name === pick.name);
          const fits = rewardFits(rules, value.rewards, i, items);
          const placed = fits.some((it) => it.id === pick.itemId);
          return (
            <div key={i}>
              <span className="label-caps">{rewardCount === 1 ? 'Your Reward' : `Reward ${i + 1}`}</span>
              <div className="make-choices">
                {rules.startingRewards.map((r) => (
                  <button
                    key={r.name}
                    className={pick.name === r.name ? 'choice is-chosen' : 'choice'}
                    aria-pressed={pick.name === r.name}
                    onClick={() => setReward(i, { name: r.name, itemId: '' })}
                  >
                    <span className="choice-name">{r.name}</span>
                    <span className="choice-note">for {r.appliesTo.join(', ')}</span>
                    {r.text && <span className="choice-blurb">{r.text.split(/\n\s*\n/).filter(Boolean).slice(-1)[0]}</span>}
                  </button>
                ))}
              </div>
              {reward && (
                <label className="make-field">
                  <span className="label-caps">On which piece of your gear?</span>
                  <select
                    value={pick.itemId}
                    aria-label={`Item for reward ${i + 1}`}
                    onChange={(e) => setReward(i, { itemId: e.target.value })}
                  >
                    <option value="">{fits.length ? 'Choose an item…' : 'None of your gear fits'}</option>
                    {fits.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {reward && fits.length > 0 && !placed && (
                <p className="make-hint" role="status">
                  Choose the piece of gear that gets {reward.name}: it changes that piece, so the hero can't be made without it.
                </p>
              )}
              {reward && fits.length === 0 && (
                <p className="make-hint" role="status">
                  None of your gear can take {reward.name} ({reward.appliesTo.join(', ')}). It is noted on your sheet but changes
                  nothing yet: go back to your gear and pick a piece it fits, or later change that piece's numbers on your sheet
                  yourself.
                </p>
              )}
            </div>
          );
        })}
    </div>
  );
}
