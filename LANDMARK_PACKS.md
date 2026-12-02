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
  "format": "wayfarer-export",
  "schemaVersion": 15,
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
| `region`, `sourceReference` | | Shown as a caption. |
| `rumour` | | **What folk say**: the only text shown before anyone goes there. Use the book's Rumour box. |
| `startLocation` | ✓ | Where a visit begins. |
| `locations` | ✓ | See below. |
| `people` | | Who can be met. Shown only once a `person` step introduces them. |
| `reveals` | | Secrets the heroes can earn with a roll. |
| `situations` | | What happens: the book's scenes and Schemes and Trouble. |
| `adversaries` | | Stat blocks the landmark's fights use: the bestiary format (`SCHEMAS.md`), each with an `id`. |

### Location

`{ id, name, arrival, exits: [{ to, label, requires }] }`. `arrival` is what the heroes see
on entering, written for the player: the book's description *minus* anything the Loremaster
would keep back. An exit shows only when its `requires` is met, so a path can stay hidden
until the heroes learn of it.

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
| `roll` | `prompt`, `skills`, `success`, `failure` | One hero rolls one of the skills; a branch runs. |
| `shadow` | `source`, `points`, `onFail`? | Every hero gains Shadow from `Dread`, `Greed`, `Sorcery` or `Misdeed`. Except for a Misdeed, each makes a Shadow test (Valour for Dread, Wisdom otherwise, core p.137): a success cancels 1 point plus 1 per Success icon. Shadow never rises past maximum Hope. `onFail` runs once if anyone failed. |
| `resource` | `field`, `amount`, `cultures`?, `text`? | Endurance, Hope, Fatigue or Shadow change for every hero, or only those of the named cultures. |
| `combat` | `name`, `foes: [{adversary, count}]` | A fight begins on the Battle tab. `count` is a number, `"perHero"` or `"perTwoHeroes"`, as books scale foes. |
| `council` | `prompt`, `resistance`, `skills`, `attempts`, `success`, `failure` | Rolls accumulate successes (1 + one per Success icon, core p.106) toward `resistance`; `attempts` 0 means no limit. |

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
