# Lagalag content schemas

**Contract version: 15** (matches `schemaVersion` in exports; source of truth: `src/engine/types.ts`)

This document is the stable public contract PRD requirement **C4** promises: everything a
third party needs to author content packs — oracle tables, step templates, or full state
files — that Lagalag can import. Everything here is user-supplied content; per **C1/C5**,
packs must contain no licensed text and Lagalag never uploads them anywhere.

## Stability policy

- Field names and meanings documented here do not change within a major contract version.
- New **optional** fields may appear at any time; readers must ignore fields they don't know.
- Lagalag imports any envelope with `schemaVersion` ≤ its own and refuses newer ones.
- IDs are strings; Lagalag generates UUIDs, but any unique string is accepted on import.

## Oracle table

```jsonc
{
  "id": "any-unique-string",
  "name": "Solo Journey Events",
  "rollExpression": "1d12",        // "NdM", "NdM+X", "NdM-X"; informational for Feat-face tables
  "sourceReference": "Strider Mode p.17",  // book/page pointer, never quoted content
  "rows": [
    // A row matches EITHER an inclusive numeric range…
    { "min": 1, "max": 3, "category": "optional grouping", "text": "user-entered result" },
    // …OR one of the Feat die's special faces (mutually exclusive with min/max):
    { "featFace": "eye", "text": "" },
    { "featFace": "rune", "text": "" }
  ]
}
```

Rows with empty `text` are legal — that is exactly what a shipped *skeleton* (C2) looks
like; the app reports "needs manual result" when one is rolled.

## Bulk row import (paste / text file)

Plain text, UTF-8, one result per line. Two shapes, per table:

- **Keyed** — each line starts with its range, then optional `:`, `.`, or `|`, then text.
  `1-3 A grey rider on the road`, `7: Wolves at dusk`, `eye Nothing stirs`, `rune …`
  (en/em dashes accepted in ranges). Keyed lines matching an existing row's exact range
  fill that row in place; others append new rows.
- **Fill** — bare text lines assigned to the table's existing rows in order. The import
  refuses (rather than guesses) if there are more lines than rows.

Auto-detection uses *keyed* only when every line parses as keyed.

## Lore table

The Lore Table (two-die oracle: Feat die section, Success die row, three columns) is its
own entity, not an oracle-table variant:

```jsonc
{
  "id": "any-unique-string",
  "name": "Lore Table",
  "sourceReference": "Strider Mode p.11-12",
  "sections": {
    // Keys: "eye", "1" … "10", "rune" — always all 12, each exactly 6 rows.
    "1": [
      { "action": "", "aspect": "", "focus": "" }
      // … 5 more rows
    ]
    // … 11 more sections
  }
}
```

All 216 cells ship empty (C2); users transcribe their own copy in the editor.

## Culture and Calling

Character creation is driven entirely by these. The app ships none, because every field is
rulebook content: a player builds a **culture pack** from their own books and loads it on
the welcome screen.

The full field-by-field guide, with what each field does in the app, is
**[CULTURE_PACKS.md](CULTURE_PACKS.md)**. A JSON Schema is in
[`schemas/culture-pack.schema.json`](schemas/culture-pack.schema.json), and a complete invented
example is [`examples/culture-pack.example.json`](examples/culture-pack.example.json). The shape
in brief:

```jsonc
// cultures[]
{
  "id": "…", "name": "…", "sourceReference": "…",
  "summary": "…", "description": "…", "characteristics": "…",
  "adventuringAge": { "min": 18, "max": 49, "note": "…" },
  "blessing": { "name": "…", "text": "…" },
  "bonusAttributePoints": 0,
  "traits": [{ "name": "…", "text": "…" }],
  "standardOfLiving": { "tier": "Common", "text": "…" },
  "attributeSets": [{ "roll": 1, "strength": 5, "heart": 5, "wits": 4 }],
  "derived": { "endurance": 20, "hope": 8, "parry": 12 },   // added to STR / HEART / WITS
  "skills": { "Awe": 1 },
  "favouredSkillChoices": ["…", "…"],                        // pick one
  "combatProficiencies": [{ "rank": 2, "choices": ["…", "…"] }],
  "distinctiveFeatures": ["…"], "distinctiveFeatureCount": 2,
  "languages": "…",
  "names": [{ "label": "Family names", "names": ["…"] }],
  "culturalVirtues": [{ "name": "…", "text": "…" }]
}

// callings[]
{
  "id": "…", "name": "…", "sourceReference": "…", "description": "…",
  "favouredSkillChoices": ["…", "…", "…"], "favouredSkillCount": 2,
  "additionalFeature": { "name": "…", "text": "…", "choices": [] },
  "shadowPath": { "name": "…", "text": "…" }
}
```

Packs may also carry `creationRules` (Previous Experience, Standard of Living rows, starting
gear, Distinctive Feature descriptions, starting Virtues and Rewards with their effects) and
`heroVariants` (special kinds of hero such as an Elf-lord, with mechanical `effects` applied
in play); see CULTURE_PACKS.md.

All of these are rejected on import, with the offending field named, if a required field is
missing or any field is malformed.

## Map hex grid (journeys)

A world map in a pack's `maps` may carry the journey grid the Road plans on (core rules
p.109-113), laid over the map image:

```jsonc
"hexGrid": {
  "hexWidth": 0.0171,  // a hex's width, as a fraction of the map's width
  "originX": 0.003, "originY": 0.0077,  // centre of hex (0, 0), as fractions of the map
  "cols": 59, "rows": 44,  // pointy-topped hexes; odd rows shift right by half a hex
  "land": ["--sbbww…", …],  // one letter per hex: b(order) w(ild) d(ark) x (impassable) s(ea) - (off the map)
  "perilous": [{ "name": "…", "rating": 2, "hexes": [[34, 19], [35, 19]] }],
  "mileage": 20,           // miles across a hex
  "sourceReference": "…"
}
```

A map may also list **safe havens** (core rules p.53), offered to a new company as the place
its story begins: `"havens": [{ "name": "…", "x": 0.65, "y": 0.42, "note": "…", "recommended": true }]`
(positions as fractions of the map; `recommended` marks the book's own first choice).

The Road finds paths through `b`, `w` and `d` hexes only. Entering a perilous area stops the
march and costs `rating` events. Landmark `mapPosition`s on the same map give their hex.

## Landmarks

Places from the player's sourcebooks, run as the Loremaster on the **Places** tab: what the
heroes see, secrets earned by rolls, and the book's situations triggered on arrival, at rest,
by choice or after repeated failure. The full guide is **[LANDMARK_PACKS.md](LANDMARK_PACKS.md)**;
a complete invented example is
[`examples/landmark-pack.example.json`](examples/landmark-pack.example.json). The app ships
none. A visit's progress is saved on the chronicle (`landmarkVisits`), so a full export
carries it.

## Patrons

Who sends the company adventuring (core rules p.52, p.212-219) and the quests they give a solo
hero (Strider Mode p.5-7). A content pack lists them under `patrons`; the app ships none. An
invented example: [`examples/patron-pack.example.json`](examples/patron-pack.example.json).

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | string | The patron's name; also their identity (`id` is made from it unless given). |
| `about` | string | A few plain sentences: who they are, why they would care about the heroes. |
| `agenda` | string | What they want done in the world. |
| `favouredCallings` | string[] | Callings that suit them; the app marks patrons whose Callings match the company's. |
| `fellowshipBonus` | integer | Added to the Fellowship score. Shown, not computed. |
| `advantage` | string | Their particular help, in words. |
| `foundAt` | `{name, x?, y?}[]` | Where they can be met; `x`/`y` are fractions of the world map. |
| `quests` | string[6] | Exactly six, in Success-die order 1 to 6. |
| `picture` | string? | Id of a picture in the same pack's `maps` (a portrait). |
| `sourceReference` | string | Book and page. |

The company's choice and quest live on the chronicle as `patron`:
`{patronId, patronName, quest: {index, text, how, acceptedAt, destination?, notes?} | null, done: number[]}`.
Taking and finishing a quest log entries with `payload.patronQuest` = `accepted` / `completed` /
`abandoned`, which the Experience milestones count.

## Tales

A story told to the player a chapter at a time, as a Loremaster would, so they never read ahead.
Each chapter opens with narration, gives one goal, and ends when play reaches it; then its
closing is told and the next chapter begins. A content pack lists them under `tales`; the app
ships none (a tale written from a sourcebook is licensed content). An invented example:
[`examples/tale-pack.example.json`](examples/tale-pack.example.json).

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | string | The tale's title; `id` is made from it unless given. Shown before it begins, so keep it spoiler-free. |
| `about` | string | Spoiler-free: what kind of tale, how long, where it roams. |
| `sourceReference` | string | The book it draws on. |
| `chapters` | chapter[] | In order; the first is where the tale begins. |

A chapter:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Unique within the tale. |
| `title` | string | |
| `opening` | string | Told as the chapter begins. Blank lines separate paragraphs. |
| `goal` | string | What to do, in one plain sentence. |
| `hint` | string? | How to do it in the app, if not obvious. |
| `landmark` | string? | A landmark id: its card in Places says the tale leads there. |
| `until` | trigger | What ends the chapter (below). |
| `closing` | string | Told when the chapter is done. |
| `closingIfLost` | string? | Told instead when a `fight` is lost (the company falls or escapes). |
| `next` | string? | The next chapter's id. With neither `next` nor `choices`, the tale ends here. |
| `nextIfLost` | string? | Where a `fight` chapter goes instead when the fight is lost. |
| `choices` | `{label, next}[]`? | The player chooses where the tale goes. |

Triggers (`until`):

| `kind` | Fields | Done when |
| --- | --- | --- |
| `arrive` | `landmark` | A visit to it began after the chapter did, or the company is there now. |
| `lore` | `landmark`, `all?: string[]`, `any?: string[]` | Those reveals (by id) were learned there, at any visit. |
| `flag` | `landmark`, `flag` | A scene there set that flag, at any visit. |
| `rest` | | A Fellowship Phase began after the chapter did. |
| `test` | `prompt`, `skills`, `success`, `failure`, `failureCost?: {endurance?, shadow?}` | The hero rolled one of the skills in the tale; `success` or `failure` is told before the closing. Either way the tale goes on. |
| `fight` | `name`, `foes: {adversary, count}[]`, `volleys` | The fight it began has ended. `adversary` is a whole bestiary entry. |
| `ready` | | At once: there is nothing to do but read on. |

The player can always tell a chapter as done themselves, so a tale never blocks play. The
company's place in the tale lives on the chronicle as `tale`:
`{taleId, chapterId, startedAt, phaseCountAtStart, test?, combatId?, skipped?, done: string[], finished}`.
Every opening and closing is also written to the log as prose (`payload.tale`, `payload.chapter`,
`payload.part`), so the story ends up in the chronicle.

## Weapons, armour and bestiary

Reference libraries. All rulebook content, so the app ships none; combat works without
them (asking for damage and Injury by hand) and fills those in once they exist.

```jsonc
// weapons[]
{ "id": "w1", "name": "Sword", "damage": 4, "injury": "16", "load": 2,
  "proficiency": "Swords", "notes": "", "sourceReference": "core rules, p.52" }

// armour[] — slot: "armour" (one suit), "helm" (adds Protection), "shield" (adds parry)
{ "id": "a1", "name": "Mail-shirt", "slot": "armour", "protection": 3, "parry": 0, "load": 9,
  "type": "Mail armour", "minStandardOfLiving": "Common", "protectionBonus": 0, "notes": "",
  "sourceReference": "core rules, p.100" }

// bestiary[] (also accepted as "adversaries")
{ "id": "b1", "name": "Orc Soldier", "attributeLevel": 4, "endurance": 12, "might": 1,
  "hate": 2, "parry": 3, "armour": 2,
  "attacks": [{ "name": "Axe", "rating": 3, "damage": 5, "injury": 18, "special": "" }],
  "fellAbilities": "…", "sourceReference": "core rules, p.150",
  "picture": "orc-art" }   // optional
```

`picture` is the `id` of a picture carried in a pack's `maps` (the same store as world
maps: `{ id, name, image, width, height }`, an embedded `data:` URL, never a link). Battle
shows it on the foe's card; a tap shows it whole. Many entries can share one picture,
which is stored once, so a book's single illustration of a family of creatures can serve
every entry in it. A culture may name a `picture` the same way (see `CULTURE_PACKS.md`):
its heroes show it on their sheet and battle card.

`injury` is free text because the book gives some weapons a grip-dependent rating
("16 (1h)/18 (2h)"). Total Protection is the best `armour` piece plus every `helm`; a
`shield` adds its `parry` to the hero's Parry instead. A bestiary entry is a *template*: spawning a foe copies it into the fight, so the
library is never mutated by combat.

## Step template

```jsonc
{
  "id": "any-unique-string",
  "name": "Standard Leg",
  "steps": [ /* ordered; executed top to bottom */ ]
}
```

Every step has `id` (string), `label` (string), `enabled` (boolean — disabled steps are
kept but skipped), and `type`, which selects one of:

| `type` | Extra fields | Meaning |
|---|---|---|
| `prompt` | `message: string` | Show text, wait for acknowledgement |
| `roll` | `skillName: string` (blank = chosen live), `role?: "guide"\|"scout"\|"hunter"\|"lookout"` | A skill roll; `role` routes to the hero holding it (ignored for a company of one) |
| `table-draw` | `tableId: string` | Roll on the referenced oracle table |
| `resource-change` | `field: "endurance"\|"hope"\|"fatigue"\|"shadow"\|"shadowScars"`, `amount: number`, `scope: "active-hero"\|"whole-company"\|role`, `mode?: "delta"\|"set"` | Adjust (default) or set a hero resource |
| `attack` | *(none)* | Combat attack; target, proficiency, TN, damage are all live input. Only meaningful in combat templates |
| `conditional-branch` | `when: "previous-roll-failed"\|"previous-roll-succeeded"`, `skipCount: number` | Skip the next N enabled steps when the last roll/draw outcome matches |

The same template schema drives journeys, Fellowship phases, and combat rounds; steps a
runner cannot express in its context (e.g. `attack` outside combat) are offered as a skip,
never an error.

## Full-state export envelope

The Export button writes one JSON document:

```jsonc
{
  "format": "lagalag",     // required discriminator
  "schemaVersion": 16,
  "exportedAt": "ISO-8601",
  "chronicle": { /* campaign container incl. company */ },
  "log": [ /* append-only LogEntry records */ ],
  "oracleTables": [ /* as above */ ],
  "stepTemplates": [ /* as above */ ],
  "journeys": [],
  "routes": [],
  "fellowshipPhases": [],
  "combats": [],                    // absent in pre-6 exports; readers default to []
  "loreTables": [],                 // absent in pre-7 exports; readers default to []
  "cultures": [],                   // absent in pre-10 exports; readers default to []
  "callings": [],                   // absent in pre-10 exports; readers default to []
  "weapons": [],                    // absent in pre-11 exports; readers default to []
  "armour": [],                     // absent in pre-11 exports; readers default to []
  "bestiary": [],                   // also accepted as "adversaries"
  "creationRules": null,            // or one object; see CULTURE_PACKS.md
  "heroVariants": [],
  "landmarks": [],                  // places run as the Loremaster; see LANDMARK_PACKS.md
  "dicePacks": []                   // absent in pre-8 exports; readers default to []
}
```

Import replaces local state wholesale (never merges). For authoring a *content* pack, the
practical envelope is `oracleTables` + `stepTemplates`; the other collections may be empty
— but note that importing an envelope replaces those too, so distribute content packs as
tables/templates JSON for now and expect a dedicated pack-import path in a future version.

## Character file

One hero on their own, from **Export character** on the hero sheet (`heroFile.ts`):

```jsonc
{ "format": "lagalag", "schemaVersion": 16, "hero": { /* a Hero, as the sheet stores it */ } }
```

The hero is stored whole: gear, Virtues and Rewards with their text, blessing and Shadow Path.
Any Load or Import button takes the file (the welcome screen has **Load a character**) and
adds the hero to the company with a fresh `id`, so one file can join a company twice. Only a
name, numeric Strength/Heart/Wits, Endurance and Hope, rank maps for `skills` and
`combatProficiencies`, and lists for `virtues`, `rewards` and `gear` are checked. An optional
`portrait` is the player's own picture of the hero:

```jsonc
"portrait": {
  "image": "data:image/jpeg;base64,…",   // what is shown: the framed square
  "source": "data:image/jpeg;base64,…",  // the picture as chosen, for framing it again
  "crop": { "x": 0.1, "y": 0.05, "size": 0.6 }
}
```

Both images must be embedded JPEG, PNG or WebP (`data:image/…;base64,…`), never links, or the
file is refused. `crop` is the square cut from `source`: its top-left corner as fractions of the
source's width (`x`) and height (`y`), its side as a fraction of the width. The app keeps
`source` at 1200 pixels on its longer side and `image` at most 600 pixels square.

## Dice texture pack

A pack is the player's own face art (F7.4). It is a standalone JSON document — the editor
imports and exports one directly — and also travels inside the full-state envelope's
`dicePacks` collection.

```jsonc
{
  "id": "any-unique-string",
  "name": "Hand-inked",
  "createdAt": "ISO-8601",
  "faces": {
    // Sparse: every key optional. Unmapped faces render as plain numerals,
    // so a half-finished pack is perfectly valid.
    "feat-1": "data:image/png;base64,…",
    "feat-eye": "data:image/svg+xml,…",
    "feat-rune": "data:image/webp;base64,…",
    "success-6": "data:image/jpeg;base64,…"
  }
}
```

**Face keys** — exactly these 18, anything else is rejected on import:
`feat-1` … `feat-10`, `feat-eye`, `feat-rune`, `success-1` … `success-6`.
The Feat die is a d12; its 11th and 12th faces are addressed by name (`feat-eye`,
`feat-rune`) rather than by number, because the player is drawing *the Eye*, not "face 11."

**Values** must be `data:` URLs of type `image/png`, `image/jpeg`, `image/webp`, or
`image/svg+xml`. Remote URLs are rejected: a pack must be self-contained and must not make
the app fetch anything (C5). Keep faces under 512 KB — packs ride along in every full-state
export the player takes.

Packs are applied to the tap-selection dice used in player-rolls and hybrid mode. They are
**not** applied to the optional 3D dice: that renderer maps a single texture atlas over the
die mesh with an undocumented UV layout, so per-face images can't be routed to it without
reverse-engineering that layout. Authoring against this schema is nonetheless stable — if
3D face art lands later it will consume these same packs.
