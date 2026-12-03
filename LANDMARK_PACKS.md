# Landmark packs: authoring guide

A **landmark pack** turns a place from a *The One Ring* sourcebook into something Lagalag
can run as a Loremaster: it describes what the heroes see, keeps the book's secrets until a
roll earns them, and springs the book's situations ("Schemes and Trouble") when their moment
comes. When the heroes do something the book never imagined, Strider Mode's Oracle answers,
as in any solo game.

The design goal: **the player never reads the landmark.** Everything below is shown only as
a visit uncovers it. Write every text field for the moment it appears.

Packs are made from your **own** copy of the books and stay on your device. Never publish one
that contains rulebook text: share this format and invented examples instead.

- Complete, invented example: [`examples/landmark-pack.example.json`](examples/landmark-pack.example.json)
  (a unit test validates and plays it)
- Source of truth: `src/engine/landmark.ts` (`validateLandmark` and the visit functions)

## The file

```jsonc
{
  "format": "lagalag",
  "schemaVersion": 16,
  "landmarks": [ /* Landmark objects */ ]
}
```

A landmark pack can share a file with cultures, tables and gear. Load it from the **Places**
tab, or with Import. Loading again replaces a landmark with the same `id`; keep ids stable so
a visit in progress still finds its place.

## Landmark

| Field | Req. | Meaning |
|---|---|---|
| `id`, `name` | ✓ | |
| `landDanger` | ✓ | `"border"`, `"wild"` or `"dark"`, from the book's map. Explained to the player; drives journeys and the Eye. |
| `region` | | Shown as a caption. |
| `sourceReference` | | Book and pages, e.g. `"Ruins of the Lost Realm, p.85-89"`. Shown on the place card and while there, as "From …", so the player knows which book it is from. |
| `rumour` | | **What folk say**: the only text shown before anyone goes there. Use the book's Rumour box. |
| `startLocation` | ✓ | Where a visit begins. |
| `locations` | ✓ | See below. |
| `people` | | Who can be met. Shown only once a `person` step introduces them. |
| `reveals` | | Secrets the heroes can earn with a roll. |
| `situations` | | What happens: the book's scenes and Schemes and Trouble. |
| `adversaries` | | Stat blocks the landmark's fights use: the bestiary format (`SCHEMAS.md`), each with an `id`. |
| `sketchMap` | | The `id` of a map (see **Maps**) that is the landmark's own picture, e.g. the sourcebook's map of it. The sketch is drawn on it, and each location's `position` is then a point on that picture. Unexplored parts stay under a haze, so the picture gives nothing away; a picture with place names printed on it would, so use one without (books usually print the names as text over the art, which leaves the art itself clean). A landmark pack may carry its map in its own `maps`. |
| `mapPosition` | | `{ map, x, y }`: where it lies on a world map (see **Maps** below). `x`/`y` are fractions of the map, 0-1 from the left and top. Gives the landmark a pin, and puts the company there while they visit. |

### Location

`{ id, name, arrival, exits: [{ to, label, requires }], position? }`. `arrival` is what the heroes see
on entering, written for the player: the book's description *minus* anything the Loremaster
would keep back. An exit shows only when its `requires` is met, so a path can stay hidden
until the heroes learn of it.

`position` (`{ x, y }`, fractions 0-1 across and down) places it on the landmark's sketch, the plan
the player sees during a visit. Follow the book's directions (the west end on the left, north at the
top). Without it, places are laid out by how many steps they are from the start. The sketch only
ever draws places the heroes have been, plus a **?** where a path they have found leads, so positions
give nothing away.

### Person

`{ id, name, occupation, appearance, features }`. Only what can be seen. A person's secrets
belong in `reveals` and `situations`.

### Reveal

`{ id, location?, prompt, skills, text, setsFlag?, requires }`

- `prompt` is the player-safe invitation ("Nalien has gone quiet. Help her through the memory.").
  It is all the player sees until the roll succeeds.
- `skills` are the ones the book suggests. The player rolls one with their hero.
- On a success, `text` is shown (and written into the Red Book) and `setsFlag` is set.
- On a failure, nothing is shown, the player may try again, and the failure counts toward
  any `failures` situation (the book's "if the heroes persistently fail…").
- No `location` means it can be sought anywhere in the landmark.

### Conditions (`requires`)

`{ flags?: [...], notFlags?: [...], visited?: [...] }`: all must hold. Flags are set by
reveals and by `flag` steps.

### Situation

`{ id, title, trigger, repeat, requires, steps }`

- `title` is shown while it plays out, so it must not give anything away.
- `repeat: false` (the default) plays once per visit.
- `trigger`:
  - `{ "kind": "arrive", "location": "…" }`: on entering that location.
  - `{ "kind": "rest", "location"?: "…" }`: when the company makes camp (anywhere, or only there).
  - `{ "kind": "choice", "location": "…", "label": "…" }`: an action the player can choose there.
  - `{ "kind": "failures", "atLeast": 3 }`: after that many failed reveal attempts.

### Steps

A situation is a list of steps, played in order. Branching steps nest their consequences.

| `type` | Fields | What happens |
|---|---|---|
| `narrate` | `text` | Shown; the player continues. Written into the Red Book. |
| `person` | `person` | That person is now met (shown at the location). |
| `flag` | `set` | Sets a flag. |
| `reveal` | `reveal` | Grants a reveal without a roll (e.g. a vision). |
| `goto` | `location` | Moves the company (and fires that location's arrival). |
| `choice` | `prompt`, `options: [{label, steps}]` | The player decides; the chosen option's steps run next. |
| `roll` | `prompt`, `skills`, `success`, `failure` | One hero rolls one of the skills; a branch runs. `skills` may name `Valour` or `Wisdom`: the hero's rating is rolled, with Heart or Wits, as in a Shadow test. |
| `shadow` | `source`, `points`, `onFail`? | Every hero gains Shadow from `Dread`, `Greed`, `Sorcery` or `Misdeed`. Except for a Misdeed, each makes a Shadow test (Valour for Dread, Wisdom otherwise, core p.137): a success cancels 1 point plus 1 per Success icon. Shadow never rises past maximum Hope. `onFail` runs once if anyone failed. |
| `resource` | `field`, `amount`, `cultures`?, `text`? | Endurance, Hope, Fatigue or Shadow change for every hero, or only those of the named cultures. |
| `combat` | `name`, `foes: [{adversary, count}]`, `volleys?` | A fight begins on the Battle tab. `count` is a number, `"perHero"` or `"perTwoHeroes"`, as books scale foes. `volleys` (0-4, default 1) is how many opening volleys come before close quarters (core p.94): 0 for an ambush or a fight that starts hand to hand. The player can change it before the fight. |
| `council` | `prompt`, `resistance`, `skills`, `attempts`, `success`, `failure` | Rolls accumulate successes (1 + one per Success icon, core p.106) toward `resistance`; `attempts` 0 means no limit. |
| `chance` | `prompt`, `outcomes: [{faces, label, steps}]` | The Loremaster rolls the Feat die, as for a book's table of chance encounters. `faces` lists the faces each outcome covers (1-10, `"eye"`, `"rune"`); `label` is shown with the die, so keep it player-safe. A face no outcome lists means nothing comes of it. |

## Maps

A **map pack** carries an image of a map from your own copy (for example the Player Map of
Eriador): Places shows it with a pin for each landmark that names it in `mapPosition`, and a
marker for the company the player can move between places. Map art is licensed, so a map pack
stays on your devices like the rest.

```jsonc
{
  "format": "lagalag",
  "schemaVersion": 16,
  "maps": [
    { "id": "eriador", "name": "Eriador", "image": "data:image/jpeg;base64,…", "width": 4096, "height": 2647 }
  ]
}
```

| Field | Req. | Meaning |
|---|---|---|
| `id`, `name` | ✓ | Landmarks point at the map by `id`. |
| `image` | ✓ | The picture, embedded as a `data:` URL (JPEG, PNG or WebP). A link is refused: nothing is fetched from elsewhere. Around 4000 pixels wide is plenty to zoom into. |
| `width`, `height` | ✓ | The image's size in pixels (for its shape). |
| `sourceReference` | | Shown as a caption. |

Invented example: [`examples/map-pack.example.json`](examples/map-pack.example.json); the example
landmark is pinned on it.

## Writing so the player never needs the book

- Put **only what the heroes perceive** in `arrival`, `appearance`, `prompt` and `title`.
- Put **what they must earn** in `reveals`.
- Put **what the Loremaster knows** into consequences, never into text: a villain's plan
  becomes the situations it causes.
- Never leave a dead end. If the main path depends on a person, give a second way to learn
  what they know: a vision on a failed Shadow test, a Lore roll, a search.
- Fights scale with the company the way the book says ("one for each Player-hero").

Every reference is checked on import: an exit to a missing location, a step naming an
unknown adversary, reveal or person, or a trigger at a missing location is refused, so a
visit can never strand the player.
