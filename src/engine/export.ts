import { SCHEMA_VERSION, type Chronicle, type LogEntry } from './types.ts';
import type { OracleTable } from './oracleTable.ts';
import type { StepTemplate } from './stepTemplate.ts';
import type { Journey, Route } from './journey.ts';
import type { FellowshipPhase } from './fellowshipPhase.ts';
import type { Combat } from './combat.ts';
import type { LoreTable } from './loreTable.ts';
import { validateDicePack, type DicePack } from './dicePack.ts';
import { validateCalling, validateCulture, type Calling, type Culture } from './culture.ts';
import { validateLandmark, type Landmark } from './landmark.ts';
import { validatePatron, type Patron } from './patron.ts';
import { validateTale, type Tale } from './tale.ts';
import { validateWorldMap, type WorldMap } from './worldMap.ts';
import { validateCreationRules, validateHeroVariant, type CreationRules, type HeroVariant } from './creation.ts';
import {
  validateAdversaryTemplate,
  validateArmour,
  validateWeapon,
  type AdversaryTemplate,
  type Armour,
  type Weapon,
} from './gear.ts';
import {
  appendLogEntry,
  clearAll,
  getAllCombats,
  getAllCallings,
  getAllArmour,
  getAllBestiary,
  getAllCultures,
  getAllHeroVariants,
  getAllLandmarks,
  getAllMaps,
  getAllPatrons,
  getAllTales,
  getCreationRules,
  getAllWeapons,
  getAllDicePacks,
  getAllFellowshipPhases,
  getAllJourneys,
  getAllLogEntries,
  getAllLoreTables,
  getAllOracleTables,
  getAllRoutes,
  getAllStepTemplates,
  getChronicle,
  putChronicle,
  putCombat,
  putCalling,
  putArmour,
  putBestiaryEntry,
  putCulture,
  putCreationRules,
  putHeroVariant,
  putLandmark,
  putMap,
  putPatron,
  putTale,
  putWeapon,
  putDicePack,
  putFellowshipPhase,
  putJourney,
  putLoreTable,
  putOracleTable,
  putRoute,
  putStepTemplate,
} from './persistence.ts';

/**
 * Full application state as a single portable JSON document (F6.4, N5).
 * Dice packs aren't modeled yet (Phase 7) — the envelope shape reserves
 * room for them so the format doesn't need a breaking change when they land.
 */
export interface StateEnvelope {
  /** Never change this string. It is how an export file is recognised,
   * so renaming it would make every backup a player has already taken
   * unimportable — see the note in persistence.ts. */
  format: 'lagalag';
  schemaVersion: number;
  exportedAt: string;
  chronicle: Chronicle;
  log: LogEntry[];
  oracleTables: OracleTable[];
  stepTemplates: StepTemplate[];
  journeys: Journey[];
  routes: Route[];
  fellowshipPhases: FellowshipPhase[];
  combats: Combat[];
  loreTables: LoreTable[];
  /** F7.4 — optional dice texture packs (Phase 7 polish). Absent in
   * pre-8 exports; readers default to []. */
  dicePacks: DicePack[];
  /** Character-creation data (F1.1). Licensed content, so the app ships
   * none — absent in pre-10 exports; readers default to []. */
  cultures: Culture[];
  callings: Calling[];
  /** Reference libraries (F5.x ergonomics). Licensed content, so the app
   * ships none — absent in pre-11 exports; readers default to []. */
  weapons: Weapon[];
  armour: Armour[];
  bestiary: AdversaryTemplate[];
  /** Creation rules not tied to one culture (Previous Experience, gear by
   * Standard of Living, feature descriptions) and special hero kinds. */
  creationRules: CreationRules | null;
  heroVariants: HeroVariant[];
  /** Places from the player's own sourcebooks (LANDMARK_PACKS.md). */
  landmarks: Landmark[];
  /** World maps from the player's own map (content packs). */
  maps: WorldMap[];
  /** Patrons and their quests (core p.212-220; Strider Mode p.5-7). */
  patrons: Patron[];
  /** Tales told a chapter at a time (tale.ts). */
  tales: Tale[];
}

export class ImportError extends Error {}

export async function exportState(): Promise<StateEnvelope> {
  const chronicle = await getChronicle();
  if (!chronicle) throw new Error('No chronicle to export — nothing has been created yet.');
  const [
    log,
    oracleTables,
    stepTemplates,
    journeys,
    routes,
    fellowshipPhases,
    combats,
    loreTables,
    dicePacks,
    cultures,
    callings,
    weapons,
    armour,
    bestiary,
    creationRules,
    heroVariants,
    landmarks,
    maps,
    patrons,
    tales,
  ] =
    await Promise.all([
      getAllLogEntries(),
      getAllOracleTables(),
      getAllStepTemplates(),
      getAllJourneys(),
      getAllRoutes(),
      getAllFellowshipPhases(),
      getAllCombats(),
      getAllLoreTables(),
      getAllDicePacks(),
      getAllCultures(),
      getAllCallings(),
      getAllWeapons(),
      getAllArmour(),
      getAllBestiary(),
      getCreationRules(),
      getAllHeroVariants(),
      getAllLandmarks(),
      getAllMaps(),
      getAllPatrons(),
      getAllTales(),
    ]);
  return {
    format: 'lagalag',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    chronicle,
    log,
    oracleTables,
    stepTemplates,
    journeys,
    routes,
    fellowshipPhases,
    combats,
    loreTables,
    dicePacks,
    cultures,
    callings,
    weapons,
    armour,
    bestiary,
    creationRules,
    heroVariants,
    landmarks,
    maps,
    patrons,
    tales,
  };
}

export function serializeState(envelope: StateEnvelope): string {
  return JSON.stringify(envelope, null, 2);
}

export function parseStateEnvelope(json: string): StateEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new ImportError('File is not valid JSON.');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as Record<string, unknown>).format !== 'lagalag'
  ) {
    throw new ImportError('File is not a Lagalag export.');
  }
  const envelope = parsed as StateEnvelope;
  if (typeof envelope.schemaVersion !== 'number' || envelope.schemaVersion > SCHEMA_VERSION) {
    throw new ImportError(
      `Export was made by a newer version of the app (schema ${envelope.schemaVersion}, this app supports up to ${SCHEMA_VERSION}).`,
    );
  }
  if (!envelope.chronicle || !Array.isArray(envelope.log)) {
    throw new ImportError('Export is missing chronicle or log data.');
  }
  return envelope;
}

/**
 * A *content* import, as opposed to `importState`'s wholesale replace:
 * merges table content into the tables already present and leaves the
 * chronicle, log, journeys and everything else untouched. This is what
 * makes it safe to fill in your tables mid-campaign.
 *
 * Matching is by name, deliberately — the app seeds blank skeletons on
 * first run, so a pack filling "Fortune Table" should populate the
 * existing skeleton rather than sit beside it as a duplicate. Rows,
 * roll expression and source reference are taken from the pack; the
 * local id is kept so step templates that reference a table by id keep
 * working.
 */
export interface ContentPackResult {
  tablesFilled: number;
  tablesAdded: number;
  loreTablesFilled: number;
  culturesAdded: number;
  callingsAdded: number;
  weaponsAdded: number;
  armourAdded: number;
  bestiaryAdded: number;
  creationRulesLoaded: boolean;
  heroVariantsAdded: number;
  landmarksAdded: number;
  mapsAdded: number;
  patronsAdded: number;
  talesAdded: number;
}

export async function importContentPack(json: string): Promise<ContentPackResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new ImportError('File is not valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new ImportError('File is not a Lagalag content pack.');
  }
  const pack = parsed as Partial<StateEnvelope>;
  const incomingTables = pack.oracleTables ?? [];
  const incomingLore = pack.loreTables ?? [];
  const incomingCultures = pack.cultures ?? [];
  const incomingCallings = pack.callings ?? [];
  const incomingWeapons = pack.weapons ?? [];
  const incomingArmour = pack.armour ?? [];
  // Accept "adversaries" as well: it reads more naturally when authoring
  // a pack by hand, and a silent mismatch here imports nothing.
  const incomingBestiary =
    pack.bestiary ?? ((pack as { adversaries?: AdversaryTemplate[] }).adversaries ?? []);
  const incomingRules = (pack as { creationRules?: unknown }).creationRules ?? null;
  const incomingVariants = (pack as { heroVariants?: unknown[] }).heroVariants ?? [];
  const incomingLandmarks = (pack as { landmarks?: unknown[] }).landmarks ?? [];
  const incomingMaps = (pack as { maps?: unknown[] }).maps ?? [];
  const incomingPatrons = (pack as { patrons?: unknown[] }).patrons ?? [];
  const incomingTales = (pack as { tales?: unknown[] }).tales ?? [];
  const totalIncoming =
    incomingTales.length +
    incomingPatrons.length +
    incomingMaps.length +
    incomingLandmarks.length +
    (incomingRules ? 1 : 0) +
    incomingVariants.length +
    incomingTables.length +
    incomingLore.length +
    incomingCultures.length +
    incomingCallings.length +
    incomingWeapons.length +
    incomingArmour.length +
    incomingBestiary.length;
  if (totalIncoming === 0) {
    throw new ImportError('No tables, cultures, callings, creation rules, landmarks, maps, patrons, tales, gear or adversaries found in this file.');
  }

  const existing = await getAllOracleTables();
  const byName = new Map(existing.map((t) => [t.name.trim().toLowerCase(), t]));
  const result: ContentPackResult = {
    tablesFilled: 0,
    tablesAdded: 0,
    loreTablesFilled: 0,
    culturesAdded: 0,
    callingsAdded: 0,
    weaponsAdded: 0,
    armourAdded: 0,
    bestiaryAdded: 0,
    creationRulesLoaded: false,
    heroVariantsAdded: 0,
    landmarksAdded: 0,
    mapsAdded: 0,
    patronsAdded: 0,
    talesAdded: 0,
  };

  // Validate everything before writing anything, so a pack with one bad
  // entry doesn't land half-imported.
  const cultures = incomingCultures.map(validateCulture);
  const callings = incomingCallings.map(validateCalling);
  const creationRules = incomingRules ? validateCreationRules(incomingRules) : null;
  const variants = incomingVariants.map(validateHeroVariant);
  const landmarks = incomingLandmarks.map(validateLandmark);
  const maps = incomingMaps.map(validateWorldMap);
  const patrons = incomingPatrons.map(validatePatron);
  const tales = incomingTales.map(validateTale);
  const weapons = incomingWeapons.map(validateWeapon);
  const armourPieces = incomingArmour.map(validateArmour);

  for (const table of incomingTables) {
    const match = byName.get(table.name.trim().toLowerCase());
    if (match) {
      await putOracleTable({ ...table, id: match.id });
      result.tablesFilled++;
    } else {
      await putOracleTable(table);
      result.tablesAdded++;
    }
  }

  const existingLore = await getAllLoreTables();
  for (const lore of incomingLore) {
    const match =
      existingLore.find((l) => l.name.trim().toLowerCase() === lore.name.trim().toLowerCase()) ??
      existingLore[0];
    await putLoreTable(match ? { ...lore, id: match.id } : lore);
    result.loreTablesFilled++;
  }

  // Cultures and callings replace by name so re-importing a corrected
  // pack updates in place rather than duplicating.
  const existingCultures = await getAllCultures();
  for (const culture of cultures) {
    const match = existingCultures.find(
      (c) => c.name.trim().toLowerCase() === culture.name.trim().toLowerCase(),
    );
    await putCulture(match ? { ...culture, id: match.id } : culture);
    result.culturesAdded++;
  }
  const existingCallings = await getAllCallings();
  for (const calling of callings) {
    const match = existingCallings.find(
      (c) => c.name.trim().toLowerCase() === calling.name.trim().toLowerCase(),
    );
    await putCalling(match ? { ...calling, id: match.id } : calling);
    result.callingsAdded++;
  }

  // Gear, like cultures, replaces by name so a corrected pack updates in place.
  const existingWeapons = await getAllWeapons();
  for (const weapon of weapons) {
    const match = existingWeapons.find((w) => w.name.trim().toLowerCase() === weapon.name.trim().toLowerCase());
    await putWeapon(match ? { ...weapon, id: match.id } : weapon);
    result.weaponsAdded++;
  }
  const existingArmour = await getAllArmour();
  for (const piece of armourPieces) {
    const match = existingArmour.find((a) => a.name.trim().toLowerCase() === piece.name.trim().toLowerCase());
    await putArmour(match ? { ...piece, id: match.id } : piece);
    result.armourAdded++;
  }
  if (creationRules) {
    await putCreationRules(creationRules);
    result.creationRulesLoaded = true;
  }
  // A landmark keeps its id on re-import, so visits in progress still find it.
  for (const map of maps) {
    await putMap(map);
    result.mapsAdded++;
  }
  for (const landmark of landmarks) {
    await putLandmark(landmark);
    result.landmarksAdded++;
  }
  // A patron keeps its id (from its name), so the company's choice still finds it.
  // A tale keeps its id, so a company part-way through it carries on.
  for (const tale of tales) {
    await putTale(tale);
    result.talesAdded++;
  }
  for (const patron of patrons) {
    await putPatron(patron);
    result.patronsAdded++;
  }
  const existingVariants = await getAllHeroVariants();
  for (const variant of variants) {
    const match = existingVariants.find((v) => v.name.trim().toLowerCase() === variant.name.trim().toLowerCase());
    await putHeroVariant(match ? { ...variant, id: match.id } : variant);
    result.heroVariantsAdded++;
  }
  for (const raw of incomingBestiary) {
    await putBestiaryEntry(validateAdversaryTemplate(raw));
    result.bestiaryAdded++;
  }

  return result;
}

/** Replaces local state wholesale with the imported envelope. */
export async function importState(json: string): Promise<void> {
  const envelope = parseStateEnvelope(json);
  await clearAll();
  await putChronicle(envelope.chronicle);
  for (const entry of envelope.log) {
    await appendLogEntry(entry);
  }
  for (const table of envelope.oracleTables ?? []) {
    await putOracleTable(table);
  }
  for (const template of envelope.stepTemplates ?? []) {
    await putStepTemplate(template);
  }
  for (const journey of envelope.journeys ?? []) {
    await putJourney(journey);
  }
  for (const route of envelope.routes ?? []) {
    await putRoute(route);
  }
  for (const phase of envelope.fellowshipPhases ?? []) {
    await putFellowshipPhase(phase);
  }
  for (const combat of envelope.combats ?? []) {
    await putCombat(combat);
  }
  for (const loreTable of envelope.loreTables ?? []) {
    await putLoreTable(loreTable);
  }
  for (const culture of envelope.cultures ?? []) {
    await putCulture(validateCulture(culture));
  }
  for (const calling of envelope.callings ?? []) {
    await putCalling(validateCalling(calling));
  }
  for (const weapon of envelope.weapons ?? []) {
    await putWeapon(validateWeapon(weapon));
  }
  for (const piece of envelope.armour ?? []) {
    await putArmour(validateArmour(piece));
  }
  for (const entry of envelope.bestiary ?? (envelope as { adversaries?: AdversaryTemplate[] }).adversaries ?? []) {
    await putBestiaryEntry(validateAdversaryTemplate(entry));
  }
  if (envelope.creationRules) await putCreationRules(validateCreationRules(envelope.creationRules));
  for (const variant of envelope.heroVariants ?? []) {
    await putHeroVariant(validateHeroVariant(variant));
  }
  for (const landmark of envelope.landmarks ?? []) {
    await putLandmark(validateLandmark(landmark));
  }
  for (const map of envelope.maps ?? []) {
    await putMap(validateWorldMap(map));
  }
  for (const tale of envelope.tales ?? []) {
    await putTale(validateTale(tale));
  }
  for (const patron of envelope.patrons ?? []) {
    await putPatron(validatePatron(patron));
  }
  for (const pack of envelope.dicePacks ?? []) {
    // Validated on the way in: packs are the one part of the envelope a
    // third party is expected to author by hand (C4).
    await putDicePack(validateDicePack(pack));
  }
}
