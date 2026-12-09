import type { Patron } from './patron.ts';
import type { Tale } from './tale.ts';
import type { WorldMap } from './worldMap.ts';
import { openDB, type DBSchema, type IDBPDatabase, type StoreNames } from 'idb';
import type { Chronicle, LogEntry } from './types.ts';
import type { OracleTable } from './oracleTable.ts';
import type { StepTemplate } from './stepTemplate.ts';
import type { Journey, Route } from './journey.ts';
import type { FellowshipPhase } from './fellowshipPhase.ts';
import type { Combat } from './combat.ts';
import type { LoreTable } from './loreTable.ts';
import type { DicePack } from './dicePack.ts';
import type { Calling, Culture } from './culture.ts';
import type { CreationRules, HeroVariant } from './creation.ts';
import type { Landmark } from './landmark.ts';
import type { AdversaryTemplate, Armour, Weapon } from './gear.ts';

// IndexedDB for chronicle + log + oracle tables + step templates + journeys
// + routes + Fellowship phases (PRD §9 — volume grows unbounded over a
// campaign); localStorage is reserved for small settings only. One
// database = one campaign; the app does not manage multiple chronicles.

// IndexedDB has no rename: a new name is simply a new, empty database, so
// once players exist this name (and the 'lagalag.*' localStorage keys and
// the 'lagalag' file format) must not change again.
const DB_NAME = 'lagalag';
const DB_VERSION = 14;
const CHRONICLE_STORE = 'chronicle';
const LOG_STORE = 'log';
const ORACLE_TABLE_STORE = 'oracleTables';
const STEP_TEMPLATE_STORE = 'stepTemplates';
const JOURNEY_STORE = 'journeys';
const ROUTE_STORE = 'routes';
const FELLOWSHIP_PHASE_STORE = 'fellowshipPhases';
const COMBAT_STORE = 'combats';
const LORE_TABLE_STORE = 'loreTables';
const DICE_PACK_STORE = 'dicePacks';
const CULTURE_STORE = 'cultures';
const CALLING_STORE = 'callings';
const WEAPON_STORE = 'weapons';
const ARMOUR_STORE = 'armour';
const BESTIARY_STORE = 'bestiary';
const CREATION_RULES_STORE = 'creationRules';
const HERO_VARIANT_STORE = 'heroVariants';
const LANDMARK_STORE = 'landmarks';
const MAP_STORE = 'maps';
const PATRON_STORE = 'patrons';
const TALE_STORE = 'tales';
const SINGLETON_KEY = 'current';

interface LagalagDB extends DBSchema {
  [CHRONICLE_STORE]: {
    key: string;
    value: Chronicle;
  };
  [LOG_STORE]: {
    key: string;
    value: LogEntry;
    indexes: { timestamp: string; sessionId: string };
  };
  [ORACLE_TABLE_STORE]: {
    key: string;
    value: OracleTable;
  };
  [STEP_TEMPLATE_STORE]: {
    key: string;
    value: StepTemplate;
  };
  [JOURNEY_STORE]: {
    key: string;
    value: Journey;
  };
  [ROUTE_STORE]: {
    key: string;
    value: Route;
  };
  [FELLOWSHIP_PHASE_STORE]: {
    key: string;
    value: FellowshipPhase;
  };
  [COMBAT_STORE]: {
    key: string;
    value: Combat;
  };
  [LORE_TABLE_STORE]: {
    key: string;
    value: LoreTable;
  };
  [DICE_PACK_STORE]: {
    key: string;
    value: DicePack;
  };
  [CULTURE_STORE]: {
    key: string;
    value: Culture;
  };
  [CALLING_STORE]: {
    key: string;
    value: Calling;
  };
  [WEAPON_STORE]: {
    key: string;
    value: Weapon;
  };
  [ARMOUR_STORE]: {
    key: string;
    value: Armour;
  };
  [BESTIARY_STORE]: {
    key: string;
    value: AdversaryTemplate;
  };
  [CREATION_RULES_STORE]: {
    key: string;
    value: CreationRules;
  };
  [HERO_VARIANT_STORE]: {
    key: string;
    value: HeroVariant;
  };
  [LANDMARK_STORE]: {
    key: string;
    value: Landmark;
  };
  [MAP_STORE]: {
    key: string;
    value: WorldMap;
  };
  [PATRON_STORE]: {
    key: string;
    value: Patron;
  };
  [TALE_STORE]: {
    key: string;
    value: Tale;
  };
}

let dbPromise: Promise<IDBPDatabase<LagalagDB>> | null = null;

function getDb(): Promise<IDBPDatabase<LagalagDB>> {
  if (!dbPromise) {
    dbPromise = openDB<LagalagDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore(CHRONICLE_STORE);
          const logStore = db.createObjectStore(LOG_STORE, { keyPath: 'id' });
          logStore.createIndex('timestamp', 'timestamp');
          logStore.createIndex('sessionId', 'sessionId');
        }
        if (oldVersion < 2) {
          db.createObjectStore(ORACLE_TABLE_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 3) {
          db.createObjectStore(STEP_TEMPLATE_STORE, { keyPath: 'id' });
          db.createObjectStore(JOURNEY_STORE, { keyPath: 'id' });
          db.createObjectStore(ROUTE_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 4) {
          db.createObjectStore(FELLOWSHIP_PHASE_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 5) {
          db.createObjectStore(COMBAT_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 6) {
          db.createObjectStore(LORE_TABLE_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 7) {
          db.createObjectStore(DICE_PACK_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 8) {
          db.createObjectStore(CULTURE_STORE, { keyPath: 'id' });
          db.createObjectStore(CALLING_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 9) {
          db.createObjectStore(WEAPON_STORE, { keyPath: 'id' });
          db.createObjectStore(ARMOUR_STORE, { keyPath: 'id' });
          db.createObjectStore(BESTIARY_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 10) {
          // One record (SINGLETON_KEY): the latest pack's rules win.
          db.createObjectStore(CREATION_RULES_STORE);
          db.createObjectStore(HERO_VARIANT_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 11) {
          db.createObjectStore(LANDMARK_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 12) {
          db.createObjectStore(MAP_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 13) {
          db.createObjectStore(PATRON_STORE, { keyPath: 'id' });
        }
        if (oldVersion < 14) {
          db.createObjectStore(TALE_STORE, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getChronicle(): Promise<Chronicle | undefined> {
  const db = await getDb();
  return db.get(CHRONICLE_STORE, SINGLETON_KEY);
}

export async function putChronicle(chronicle: Chronicle): Promise<void> {
  const db = await getDb();
  await db.put(CHRONICLE_STORE, chronicle, SINGLETON_KEY);
}

/**
 * Save the chronicle and the log entry that explains the change together, in
 * one transaction: either both are kept or neither is, so the log never
 * tells of a change the chronicle lost, or the other way round.
 */
export async function saveChronicleAndEntry(chronicle: Chronicle, entry?: LogEntry | LogEntry[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction([CHRONICLE_STORE, LOG_STORE], 'readwrite');
  const writes: Promise<unknown>[] = [tx.objectStore(CHRONICLE_STORE).put(chronicle, SINGLETON_KEY)];
  for (const e of entry === undefined ? [] : Array.isArray(entry) ? entry : [entry]) writes.push(tx.objectStore(LOG_STORE).add(e));
  await allOrNothing(tx, writes);
}

/** The only way to add a log entry — there is deliberately no update/delete
 * for the log store; it is append-only (PRD §9, D7). Undo (F1.17) is
 * implemented by appending a compensating entry, not by mutating history. */
export async function appendLogEntry(entry: LogEntry): Promise<void> {
  const db = await getDb();
  await db.add(LOG_STORE, entry);
}

export async function getAllLogEntries(): Promise<LogEntry[]> {
  const db = await getDb();
  return db.getAll(LOG_STORE);
}

export async function getAllOracleTables(): Promise<OracleTable[]> {
  const db = await getDb();
  return db.getAll(ORACLE_TABLE_STORE);
}

export async function putOracleTable(table: OracleTable): Promise<void> {
  const db = await getDb();
  await db.put(ORACLE_TABLE_STORE, table);
}

export async function deleteOracleTable(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(ORACLE_TABLE_STORE, id);
}

export async function getAllStepTemplates(): Promise<StepTemplate[]> {
  const db = await getDb();
  return db.getAll(STEP_TEMPLATE_STORE);
}

export async function putStepTemplate(template: StepTemplate): Promise<void> {
  const db = await getDb();
  await db.put(STEP_TEMPLATE_STORE, template);
}

export async function deleteStepTemplate(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(STEP_TEMPLATE_STORE, id);
}

export async function getAllJourneys(): Promise<Journey[]> {
  const db = await getDb();
  return db.getAll(JOURNEY_STORE);
}

export async function putJourney(journey: Journey): Promise<void> {
  const db = await getDb();
  await db.put(JOURNEY_STORE, journey);
}

export async function getAllRoutes(): Promise<Route[]> {
  const db = await getDb();
  return db.getAll(ROUTE_STORE);
}

export async function putRoute(route: Route): Promise<void> {
  const db = await getDb();
  await db.put(ROUTE_STORE, route);
}

export async function deleteRoute(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(ROUTE_STORE, id);
}

export async function getAllFellowshipPhases(): Promise<FellowshipPhase[]> {
  const db = await getDb();
  return db.getAll(FELLOWSHIP_PHASE_STORE);
}

export async function putFellowshipPhase(phase: FellowshipPhase): Promise<void> {
  const db = await getDb();
  await db.put(FELLOWSHIP_PHASE_STORE, phase);
}

export async function getAllCombats(): Promise<Combat[]> {
  const db = await getDb();
  return db.getAll(COMBAT_STORE);
}

export async function putCombat(combat: Combat): Promise<void> {
  const db = await getDb();
  await db.put(COMBAT_STORE, combat);
}

export async function getAllLoreTables(): Promise<LoreTable[]> {
  const db = await getDb();
  return db.getAll(LORE_TABLE_STORE);
}

export async function putLoreTable(table: LoreTable): Promise<void> {
  const db = await getDb();
  await db.put(LORE_TABLE_STORE, table);
}

export async function deleteLoreTable(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(LORE_TABLE_STORE, id);
}

export async function getAllDicePacks(): Promise<DicePack[]> {
  const db = await getDb();
  return db.getAll(DICE_PACK_STORE);
}

export async function putDicePack(pack: DicePack): Promise<void> {
  const db = await getDb();
  await db.put(DICE_PACK_STORE, pack);
}

export async function deleteDicePack(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(DICE_PACK_STORE, id);
}

export async function getAllCultures(): Promise<Culture[]> {
  const db = await getDb();
  return db.getAll(CULTURE_STORE);
}

export async function putCulture(culture: Culture): Promise<void> {
  const db = await getDb();
  await db.put(CULTURE_STORE, culture);
}

export async function getAllCallings(): Promise<Calling[]> {
  const db = await getDb();
  return db.getAll(CALLING_STORE);
}

export async function putCalling(calling: Calling): Promise<void> {
  const db = await getDb();
  await db.put(CALLING_STORE, calling);
}

export async function getCreationRules(): Promise<CreationRules | null> {
  const db = await getDb();
  return (await db.get(CREATION_RULES_STORE, SINGLETON_KEY)) ?? null;
}

export async function putCreationRules(rules: CreationRules): Promise<void> {
  const db = await getDb();
  await db.put(CREATION_RULES_STORE, rules, SINGLETON_KEY);
}

export async function getAllHeroVariants(): Promise<HeroVariant[]> {
  const db = await getDb();
  return db.getAll(HERO_VARIANT_STORE);
}

export async function putHeroVariant(variant: HeroVariant): Promise<void> {
  const db = await getDb();
  await db.put(HERO_VARIANT_STORE, variant);
}

export async function getAllLandmarks(): Promise<Landmark[]> {
  const db = await getDb();
  return db.getAll(LANDMARK_STORE);
}

export async function putLandmark(landmark: Landmark): Promise<void> {
  const db = await getDb();
  await db.put(LANDMARK_STORE, landmark);
}

export async function getAllMaps(): Promise<WorldMap[]> {
  const db = await getDb();
  return db.getAll(MAP_STORE);
}

export async function putMap(map: WorldMap): Promise<void> {
  const db = await getDb();
  await db.put(MAP_STORE, map);
}

export async function getAllWeapons(): Promise<Weapon[]> {
  const db = await getDb();
  return db.getAll(WEAPON_STORE);
}

export async function putWeapon(weapon: Weapon): Promise<void> {
  const db = await getDb();
  await db.put(WEAPON_STORE, weapon);
}

export async function getAllArmour(): Promise<Armour[]> {
  const db = await getDb();
  return db.getAll(ARMOUR_STORE);
}

export async function putArmour(armour: Armour): Promise<void> {
  const db = await getDb();
  await db.put(ARMOUR_STORE, armour);
}

export async function getAllPatrons(): Promise<Patron[]> {
  const db = await getDb();
  return db.getAll(PATRON_STORE);
}

export async function getAllTales(): Promise<Tale[]> {
  const db = await getDb();
  return db.getAll(TALE_STORE);
}

export async function putTale(tale: Tale): Promise<void> {
  const db = await getDb();
  await db.put(TALE_STORE, tale);
}

export async function putPatron(patron: Patron): Promise<void> {
  const db = await getDb();
  await db.put(PATRON_STORE, patron);
}

export async function getAllBestiary(): Promise<AdversaryTemplate[]> {
  const db = await getDb();
  return db.getAll(BESTIARY_STORE);
}

export async function putBestiaryEntry(entry: AdversaryTemplate): Promise<void> {
  const db = await getDb();
  await db.put(BESTIARY_STORE, entry);
}

/**
 * Clears everything belonging to the *campaign* — the chronicle, the
 * log, and every run through it — while keeping the content the player
 * authored: their transcribed oracle and Lore tables, step templates,
 * and dice packs.
 *
 * That split is the whole point of a "new campaign" command. Table text
 * copied out of your own rulebook is expensive to produce and applies
 * to every campaign you will ever run; a chronicle belongs to exactly
 * one. Wiping both would make starting a second campaign as costly as
 * starting the first.
 */
export async function clearPlayData(): Promise<void> {
  const db = await getDb();
  await db.clear(CHRONICLE_STORE);
  await db.clear(LOG_STORE);
  await db.clear(JOURNEY_STORE);
  await db.clear(ROUTE_STORE);
  await db.clear(FELLOWSHIP_PHASE_STORE);
  await db.clear(COMBAT_STORE);
}

/** Full local-state reset — play data *and* authored content. */
/** Wait for a transaction's writes; on any failure undo all of them. */
async function allOrNothing(tx: { done: Promise<void>; abort: () => void }, writes: Promise<unknown>[]): Promise<void> {
  try {
    await Promise.all(writes);
  } catch (err) {
    try {
      tx.abort();
    } catch {
      // Already finished or aborted by the browser itself.
    }
    await tx.done.catch(() => undefined);
    throw err;
  }
  await tx.done;
}

/** Everything a backup restores, already checked: what `replaceAllData` writes. */
export interface WholeState {
  chronicle: Chronicle;
  log: LogEntry[];
  oracleTables: OracleTable[];
  stepTemplates: StepTemplate[];
  journeys: Journey[];
  routes: Route[];
  fellowshipPhases: FellowshipPhase[];
  combats: Combat[];
  loreTables: LoreTable[];
  dicePacks: DicePack[];
  cultures: Culture[];
  callings: Calling[];
  weapons: Weapon[];
  armour: Armour[];
  bestiary: AdversaryTemplate[];
  creationRules: CreationRules | null;
  heroVariants: HeroVariant[];
  landmarks: Landmark[];
  maps: WorldMap[];
  patrons: Patron[];
  tales: Tale[];
}

/**
 * Replace the whole campaign in one transaction: every store is cleared and
 * refilled together, so a failure part-way (a full disk, a record the
 * browser refuses) leaves the campaign exactly as it was, never half wiped.
 */
export async function replaceAllData(state: WholeState): Promise<void> {
  const db = await getDb();
  const many: [StoreNames<LagalagDB>, { id: string }[]][] = [
    [ORACLE_TABLE_STORE, state.oracleTables],
    [STEP_TEMPLATE_STORE, state.stepTemplates],
    [JOURNEY_STORE, state.journeys],
    [ROUTE_STORE, state.routes],
    [FELLOWSHIP_PHASE_STORE, state.fellowshipPhases],
    [COMBAT_STORE, state.combats],
    [LORE_TABLE_STORE, state.loreTables],
    [DICE_PACK_STORE, state.dicePacks],
    [CULTURE_STORE, state.cultures],
    [CALLING_STORE, state.callings],
    [WEAPON_STORE, state.weapons],
    [ARMOUR_STORE, state.armour],
    [BESTIARY_STORE, state.bestiary],
    [HERO_VARIANT_STORE, state.heroVariants],
    [LANDMARK_STORE, state.landmarks],
    [MAP_STORE, state.maps],
    [PATRON_STORE, state.patrons],
    [TALE_STORE, state.tales],
  ];
  const names: StoreNames<LagalagDB>[] = [CHRONICLE_STORE, LOG_STORE, CREATION_RULES_STORE, ...many.map(([name]) => name)];
  const tx = db.transaction(names, 'readwrite');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const store = (name: StoreNames<LagalagDB>) => tx.objectStore(name) as any;
  const writes: Promise<unknown>[] = names.map((name) => store(name).clear());
  writes.push(store(CHRONICLE_STORE).put(state.chronicle, SINGLETON_KEY));
  for (const entry of state.log) writes.push(store(LOG_STORE).add(entry));
  if (state.creationRules) writes.push(store(CREATION_RULES_STORE).put(state.creationRules, SINGLETON_KEY));
  for (const [name, records] of many) for (const record of records) writes.push(store(name).put(record));
  await allOrNothing(tx, writes);
}

export async function clearAll(): Promise<void> {
  const db = await getDb();
  await db.clear(CHRONICLE_STORE);
  await db.clear(LOG_STORE);
  await db.clear(ORACLE_TABLE_STORE);
  await db.clear(STEP_TEMPLATE_STORE);
  await db.clear(JOURNEY_STORE);
  await db.clear(ROUTE_STORE);
  await db.clear(FELLOWSHIP_PHASE_STORE);
  await db.clear(COMBAT_STORE);
  await db.clear(LORE_TABLE_STORE);
  await db.clear(DICE_PACK_STORE);
  await db.clear(CULTURE_STORE);
  await db.clear(CALLING_STORE);
  await db.clear(WEAPON_STORE);
  await db.clear(ARMOUR_STORE);
  await db.clear(BESTIARY_STORE);
  await db.clear(CREATION_RULES_STORE);
  await db.clear(HERO_VARIANT_STORE);
  await db.clear(LANDMARK_STORE);
  await db.clear(MAP_STORE);
  await db.clear(PATRON_STORE);
  await db.clear(TALE_STORE);
}
