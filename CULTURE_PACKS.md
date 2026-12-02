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
  "format": "wayfarer-export",   // required discriminator (a historical name; leave it)
  "schemaVersion": 12,
  "packName": "My cultures",     // optional, for your own reference
  "cultures": [ /* Culture objects */ ],
  "callings": [ /* Calling objects */ ]
}
```

A pack may also carry `oracleTables`, `weapons`, `armour` and so on (see `SCHEMAS.md`). Any of
the collections may be empty, but at least one item must be present somewhere.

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
| `adventuringAge` | | `{min?, max?, note?}` | Usual adventuring age in years. `min`/`max` become the age field's hint; `note` is shown as written. Default `{}`. |
| `blessing` | ✓ | `{name, text}` | The Cultural Blessing. `text` holds the flavour and the rule. |
| `bonusAttributePoints` | | number | Points the player adds to **one Attribute of their choice**, when the blessing grants it. Lagalag asks which and applies it **before** working out Endurance, Hope and Parry. Default `0`. |
| `traits` | | `[{name, text}]` | Other culture-wide rules printed with the blessing: restrictions (weapons a folk can't use), burdens (limits on recovering Hope or Shadow). Default `[]`. |
| `standardOfLiving` | ✓ | `{tier, text}` | `tier` is one of Poor, Frugal, Common, Prosperous, Rich, Very Rich. `text` is the explanation. |
| `attributeSets` | ✓ | `[{roll, strength, heart, wits}]` | The book's attribute table, one entry per row. `roll` is the Success-die result that picks that row (defaults to its position, 1-based). |
| `derived` | ✓ | `{endurance, hope, parry}` | The **number added** to the Attribute: for "Endurance = STRENGTH + 20" write `20`. Endurance uses Strength, Hope uses Heart, Parry uses Wits. |
| `skills` | ✓ | `{name: rank}` | Starting rank of every skill, 0–6. |
| `favouredSkillChoices` | | string[] | The (usually two) skills the book marks. The player makes **one** Favoured. Default `[]` (no choice offered). |
| `combatProficiencies` | | `[{rank, choices}]` | One entry per line of the book's box, in order. See below. Default `[]`. |
| `distinctiveFeatures` | ✓ | string[] | The list the player chooses from. |
| `distinctiveFeatureCount` | | number | How many to choose. Default `2`. |
| `languages` | | string | The "Languages and typical names" paragraph. |
| `names` | | `[{label, names}]` | Name lists, e.g. `{"label": "Female names", "names": [...]}`. A list whose label contains **"family"** or **"surname"** is offered as a second name part (given name + family name). Default `[]`. |
| `culturalVirtues` | | `[{name, text}]` | The culture's Virtues. They aren't chosen at creation (they come with higher Wisdom), but belong to the culture. Include every Virtue a hero of this culture may take, even ones shared with another culture. Default `[]`. |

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

Valour and Wisdom start at 1 for every new hero. Lagalag sets this itself; it isn't in the pack.

## Validation

Lagalag rejects a pack, and says which field is at fault, if a required field is missing or
any field has the wrong type. A malformed optional field is an error too, not silently
ignored, so a typo surfaces instead of making a section quietly disappear. Unknown extra
fields are ignored.
