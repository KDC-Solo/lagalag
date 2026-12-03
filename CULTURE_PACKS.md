# Culture packs: authoring guide

A **culture pack** is a JSON file that teaches Lagalag the Heroic Cultures and Callings of
*The One Ring* (2nd Edition), so it can walk a player through making a hero step by step.

Lagalag ships **no** cultures. They are the publisher's text, so every pack is made by a
player from **their own copy** of the books and stays on their device. Do not publish a pack
that contains rulebook text. Share the *format* (this document) and invented examples, never
the content.

- Machine-readable schema: [`schemas/culture-pack.schema.json`](schemas/culture-pack.schema.json)
- A complete, invented example: [`examples/culture-pack.example.json`](examples/culture-pack.example.json)
- Source of truth in code: `src/engine/culture.ts` (`validateCulture`, `validateCalling`)

## How a player uses one

1. Open Lagalag. The welcome screen's first step is **Load your Heroic Cultures**.
2. Pick the pack file. Cultures and callings are saved in the browser.
3. **Make your hero** walks through the book's steps in order, explaining each one.

Loading a pack again **updates** cultures and callings with the same `name` (case-insensitive)
instead of duplicating them, so fixing a typo is just "edit the file, load it again." Loading a
pack touches nothing else: no heroes, tables or chronicle.

## The file

```jsonc
{
  "format": "lagalag",           // required discriminator
  "schemaVersion": 14,
  "packName": "My cultures",     // optional, for your own reference
  "cultures": [ /* Culture objects */ ],
  "callings": [ /* Calling objects */ ],
  "creationRules": { /* one object: rules not tied to a culture */ },
  "heroVariants": [ /* special kinds of hero, e.g. a supplement's Elf-lord */ ],
  "weapons": [ /* weapon library, used for starting gear and combat */ ],
  "armour": [ /* armour, helms and shields */ ],
  "maps": [ /* pictures the cultures name, e.g. the book's drawing of each folk */ ]
}
```

A pack may also carry `oracleTables` and so on (see `SCHEMAS.md`). Any of the collections may
be absent, but at least one item must be present somewhere. Each part switches on what it
drives: without `creationRules` the Previous Experience step is skipped; without
`creationRules`, `weapons` and `armour` the gear step is skipped.

Loading a pack again updates cultures, callings, hero variants, weapons and armour **by
name**, and replaces `creationRules` outright. A pack is validated in full before anything
is saved, so a pack with one bad entry changes nothing.

### Text conventions

- Every `text`, `description` or other prose field uses a **blank line** (`"\n\n"`) between
  paragraphs. Lagalag renders each paragraph separately.
- Bulleted rule effects are written as their own paragraphs, starting with `• `.
- Skill and proficiency names must match **exactly**, case included, everywhere they appear
  (`skills`, `favouredSkillChoices`, a calling's `favouredSkillChoices`). Lagalag's default
  skill names are the eighteen in `src/data/skills.ts` (`Awe`, `Enhearten`, `Persuade`,
  `Athletics`, `Travel`, `Stealth`, `Awareness`, `Insight`, `Scan`, `Hunting`, `Healing`,
  `Explore`, `Song`, `Courtesy`, `Riddle`, `Craft`, `Battle`, `Lore`).

## Culture

Fields in the order the book's write-up presents them. **Req.** = required; anything else may
be left out and takes the default shown.

| Field | Req. | Type | Meaning |
|---|---|---|---|
| `id` | ✓ | string | Any unique string. Lagalag keeps its own id when a name already exists. |
| `name` | ✓ | string | As printed, e.g. `"Hobbits of the Shire"`. |
| `sourceReference` | | string | Book and pages, e.g. `"core rules, p.38-39"`. Shown to the player. |
| `summary` | | string | **One sentence, in your own words**, for a beginner choosing between cultures. Shown on the culture's button. |
| `description` | | string | The write-up's introduction. |
| `characteristics` | | string | Appearance, temperament, how they fight. |
| `picture` | | string | The `id` of a picture in the pack's `maps` (`{ id, name, image, width, height }`, an embedded `data:` URL, never a link). Every hero of this culture shows it at the top of their sheet and on their card in battle; a tap shows it whole. Heroes are matched to their culture by name, so a hero made before the picture was loaded gets it too. |
| `adventuringAge` | | `{min?, max?, note?}` | Usual adventuring age in years. `min`/`max` become the age field's hint; `note` is shown as written. Default `{}`. |
| `blessing` | ✓ | `{name, text, effects?}` | The Cultural Blessing. `text` holds the flavour and the rule. `effects` holds what Lagalag applies for you: `{ "halveArmourLoad": true }` halves the Load of worn armour and helms, rounding up (not shields). |
| `bonusAttributePoints` | | number | Points the player adds to **one Attribute of their choice**, when the blessing grants it. Lagalag asks which and applies it **before** working out Endurance, Hope and Parry. Default `0`. |
| `traits` | | `[{name, text}]` | Other culture-wide rules printed with the blessing: restrictions (weapons a folk can't use), burdens (limits on recovering Hope or Shadow). Default `[]`. |
| `standardOfLiving` | ✓ | `{tier, text}` | `tier` is one of Poor, Frugal, Common, Prosperous, Rich, Very Rich (matching a row of `creationRules.standardsOfLiving`). `text` is the explanation. |
| `gearRestrictions` | | `{allowedWeapons, forbiddenGear}` | Gear this folk can't use, so the gear step can hide it. When `allowedWeapons` is non-empty only those weapons are offered; `forbiddenGear` names weapons, armour or shields never offered. Names match the weapon/armour libraries, ignoring case. Put the rule's wording in `traits` too. Default: no restrictions. |
| `extraUsefulItems` | | number | Useful items on top of the Standard of Living's count, when a blessing grants some. Default `0`. |
| `attributeSets` | ✓ | `[{roll, strength, heart, wits}]` | The book's attribute table, one entry per row. `roll` is the Success-die result that picks that row (defaults to its position, 1-based). |
| `derived` | ✓ | `{endurance, hope, parry}` | The **number added** to the Attribute: for "Endurance = STRENGTH + 20" write `20`. Endurance uses Strength, Hope uses Heart, Parry uses Wits. |
| `skills` | ✓ | `{name: rank}` | Starting rank of every skill, 0–6. |
| `favouredSkillChoices` | | string[] | The (usually two) skills the book marks. The player makes **one** Favoured. Default `[]` (no choice offered). |
| `combatProficiencies` | | `[{rank, choices}]` | One entry per line of the book's box, in order. See below. Default `[]`. |
| `distinctiveFeatures` | ✓ | string[] | The list the player chooses from. |
| `distinctiveFeatureCount` | | number | How many to choose. Default `2`. |
| `languages` | | string | The "Languages and typical names" paragraph. |
| `names` | | `[{label, names}]` | Name lists, e.g. `{"label": "Female names", "names": [...]}`. A list whose label contains **"family"** or **"surname"** is offered as a second name part (given name + family name). Default `[]`. |
| `culturalVirtues` | | `[{name, text, effects?}]` | The culture's Virtues. Offered at creation only when the hero's Wisdom reaches `creationRules.culturalVirtuesFromWisdom` (in practice, a hero variant). Include every Virtue a hero of this culture may take, even ones shared with another culture. `effects` as for starting Virtues, below. Default `[]`. |

### Combat proficiencies

Each entry is one line of the book's "Combat Proficiencies" box. The player picks one of
`choices` and receives it at `rank`. A weapon family picked on one line isn't offered again
on another. For the common two-line pattern:

```jsonc
"combatProficiencies": [
  { "rank": 2, "choices": ["Bows", "Swords"] },                  // "Bows OR Swords — 2"
  { "rank": 1, "choices": ["Axes", "Bows", "Spears", "Swords"] }  // "Choose one Combat Proficiency — 1"
]
```

An empty `choices` list means "any": the player types a weapon family in.

## Calling

| Field | Req. | Type | Meaning |
|---|---|---|---|
| `id` | ✓ | string | Any unique string. |
| `name` | ✓ | string | E.g. `"Warden"`. |
| `sourceReference` | | string | Book and page. |
| `description` | | string | What drives a hero with this calling. |
| `favouredSkillChoices` | ✓ | string[] | The pool listed under Favoured Skills. |
| `favouredSkillCount` | | number | How many of the pool become Favoured. Default `2`. |
| `additionalFeature` | ✓ | `{name, text, choices?}` | The extra Distinctive Feature. When it needs a further pick (a lore that covers one kind of enemy), list the options in `choices`; the hero records it as `"Name (Choice)"`. |
| `shadowPath` | ✓ | `{name, text}` | The calling's Shadow Path. |

## Creation rules

One object, `creationRules`, for the rules every culture shares. The last pack loaded wins.

| Field | Req. | Type | Meaning |
|---|---|---|---|
| `sourceReference` | | string | Book and pages. |
| `proficiencies` | | string[] | The weapon families. Previous Experience can buy ranks in any of them, even ones the culture gave none of. |
| `standardsOfLiving` | ✓ | `[{tier, usefulItems, mount, mountVigour}]` | One row per tier, **poorest first**; the order is what makes "needs Common or better" work. `usefulItems` is how many a starting hero gets; `mount` is the book's wording; `mountVigour` is 0 when there's no mount. |
| `previousExperience` | ✓ | `{points, soloPoints?, skillCosts, proficiencyCosts, text}` | `points` to spend; `soloPoints`, if given, replaces it for a hero adventuring alone (Strider Mode p.4 gives 15). `skillCosts[0]` is the cost of reaching rank 1, `skillCosts[1]` of rank 2, and so on; each rank is paid separately, and the list's length is the highest rank Previous Experience can buy. Same for `proficiencyCosts`. |
| `startingGear` | | `{text, weaponsPerProficiency, usefulItemsText, usefulItemExamples}` | `text` explains what a starting hero may pick. `usefulItemExamples` are offered as tap-to-fill ideas; write `"An item (Skill)"` and the skill is filled in too. |
| `distinctiveFeatures` | | `[{name, text}]` | A description for every feature the cultures list by name. Shown on each feature's card. |
| `startingVirtues` | | `[{name, text, effects?}]` | The Virtues every hero may start with ("Common" Virtues). |
| `startingRewards` | | `[{name, text, appliesTo, effects?}]` | The Rewards every hero may start with. `appliesTo` lists the gear kinds it fits: `"weapon"`, `"armour"`, `"helm"`, `"shield"`. |
| `culturalVirtuesFromWisdom` | | number | The Wisdom a hero needs before Cultural Virtues are offered. Default `2`. |

### Effects: what Lagalag applies for you

A Virtue or Reward always shows its `text`. When its effect is a plain change to a number,
also give `effects` and Lagalag applies it at creation. Anything else stays in the text for
the player to use in play.

Virtue `effects` (all optional):

| Field | Meaning |
|---|---|
| `endurance` | Raise maximum Endurance by this. |
| `enduranceAtLeastWisdom` | With `endurance`: raise by that **or by Wisdom, whichever is higher**. |
| `hope` | Raise maximum Hope. |
| `parry` | Raise Parry. |
| `favouredSkills` | The player picks this many more skills to make Favoured. |
| `lowerAttributeTn` | The player picks one Attribute; its Target Number drops by this. |

Reward `effects` (all optional) change the one item it's set on, and the item's name gains
the Reward's in brackets:

| Field | Meaning |
|---|---|
| `damage` | Added to a weapon's Damage. |
| `injury` | Added to every Injury rating a weapon has (both, for one/two-handed). |
| `loadReduction` | Subtracted from Load, never below 0. |
| `parry` | Added to a shield's Parry bonus. |
| `protectionBonus` | Added to the result of Protection rolls made wearing it. |
| `note` | A rule the numbers can't carry, appended to the item's notes. |

## Hero variants

`heroVariants[]` are special kinds of hero a supplement allows, such as an Elf-lord. When a
variant names the chosen culture, creation offers it as an option next to "a usual hero."

| Field | Req. | Type | Meaning |
|---|---|---|---|
| `id`, `name` | ✓ | string | |
| `cultures` | ✓ | string[] | Names of the cultures that may take it. |
| `summary`, `description`, `sourceReference` | | string | Shown when choosing. |
| `extraFavouredSkills` | | number | Extra Favoured skills of the player's free choice. Default `0`. |
| `callingCount` | | number | How many Callings the hero takes (each gives its full benefits). Default `1`. |
| `previousExperiencePoints` | ✓ | number | Replaces `creationRules.previousExperience.points`. |
| `valour`, `wisdom` | | number | Starting ratings. Default `1`. |
| `startingVirtues`, `startingRewards` | | number | How many to choose. Default `1`. |
| `minCommonVirtues` | | number | How many of those Virtues must come from `startingVirtues`. Default `0`. |
| `effects` | | object | The variant's mechanical rules, which Lagalag applies in play. See below. |
| `rules` | | `[{name, text}]` | Everything the variant changes, in words. Copied onto the hero's sheet. |

Variant `effects` (all optional):

| Field | Meaning | Where Lagalag applies it |
|---|---|---|
| `extraMainActions` | Extra main actions each combat turn. | Combat offers "Take your extra main action" when the hero's turn ends. |
| `halveEnduranceLoss` | Halve Endurance lost to attacks and injury, rounding up. | Damage from an adversary attack; a journey or Fellowship step's Endurance loss when the player marks it as an attack or injury. |
| `halveFatigueGain` | Halve Fatigue gained, rounding up. | Every Fatigue gain from a journey or Fellowship step. |
| `resilientWounds` | A first Wound needs no severity roll (it counts as a Gandalf rune). A further Wound rolls the Feat die: rune, unharmed; a number, lose that much Endurance (not halved); Eye, drop to 0 Endurance and Dying. | A failed Protection roll in combat. |

Every adjustment is written to the chronicle, saying what was halved and why.

## Weapons and armour

The gear libraries (see `SCHEMAS.md` for every field) drive the gear step. One weapon is
offered per weapon skill the hero has, matched on `proficiency`. Armour has a `slot`:
`"armour"` (one suit, gives Protection), `"helm"` (adds Protection) or `"shield"` (adds
`parry`). `protectionBonus` (default 0) is added to Protection roll results and `notes`
holds anything else; both are usually set by Rewards. Set `minStandardOfLiving` to the lowest tier that may start with a piece; poorer
heroes see it greyed out with the reason.

## What Lagalag does with it

| From the pack | In creation | On the new hero |
|---|---|---|
| `attributeSets`, `bonusAttributePoints` | Pick a row or roll; choose where any bonus goes | Strength / Heart / Wits |
| `derived` | Shown live with plain explanations | Endurance, Hope, Parry |
| `skills` | Shown, nothing to fill in | Skill ranks |
| `favouredSkillChoices` (culture + calling) | Pick one, then the calling's picks | Favoured skills |
| `combatProficiencies` | One pick per line | Combat proficiency ranks |
| `distinctiveFeatures`, calling `additionalFeature` | Pick N, plus the calling's | Distinctive features |
| `blessing`, `shadowPath`, `standardOfLiving` | Explained in full | Copied onto the sheet whole |
| `names`, `adventuringAge` | Tap-to-use names, age hint | Name, age |
| `creationRules.previousExperience` (or a variant's points) | Spend points, see the price of each rank | Final skill and proficiency ranks |
| `weapons`, `armour`, `standardsOfLiving`, `gearRestrictions` | Pick weapons, armour, helm, shield, useful items; Load and Parry shown | Weapons, armour, gear lines (items, mount) |
| `heroVariants` | Optional choice on the culture step | Valour, Wisdom, extra Favoured skill, extra Callings, rules on the sheet; `effects` applied in combat and journeys |
| `startingVirtues`, `culturalVirtues`, `startingRewards` | Choose Virtues (with any picks they need) and Rewards (and the item each goes on) | Virtues and Rewards with their text; raised Hope/Endurance/Parry, extra Favoured skills, a lowered TN, upgraded gear |

Valour and Wisdom start at 1 for every new hero unless a variant says otherwise. Lagalag sets
this itself; it isn't in the culture.

## Validation

Lagalag rejects a pack, and says which field is at fault, if a required field is missing or
any field has the wrong type. A malformed optional field is an error too, not silently
ignored, so a typo surfaces instead of making a section quietly disappear. Unknown extra
fields are ignored.
