import type { WorldMap } from './engine/worldMap.ts';
import { rememberWhereabouts } from './engine/hexMemory.ts';
import { useEffect, useRef, useState } from 'react';
import { addHero, getActiveHero, removeHero, replaceHero, setActiveHero } from './engine/company.ts';
import { createQuickStartHero } from './engine/hero.ts';
import { advanceYear, createChronicle, currentSessionId, setDiceInputMode, startSession } from './engine/chronicle.ts';
import {
  changeResource,
  recordLoreRoll,
  recordOracleAnswer,
  recordSkillRoll,
  spendHopeIfUsed,
  recordTableRoll,
  undoResourceChange,
  restAtFellowshipStart,
} from './engine/actions.ts';
import { createFellowshipPhase, type FellowshipPhase } from './engine/fellowshipPhase.ts';
import type { Combat } from './engine/combat.ts';
import { createLoreTable, type LoreRollResult, type LoreTable } from './engine/loreTable.ts';
import type { DicePack } from './engine/dicePack.ts';
import { createLogEntry } from './engine/log.ts';
import {
  appendLogEntry,
  clearAll,
  getAllCallings,
  getAllHeroVariants,
  getAllLandmarks,
  getAllMaps,
  getCreationRules,
  getAllArmour,
  getAllBestiary,
  getAllPatrons,
  getAllTales,
  getAllCultures,
  getAllWeapons,
  clearPlayData,
  deleteOracleTable,
  deleteStepTemplate,
  getAllCombats,
  getAllFellowshipPhases,
  getAllJourneys,
  getAllLogEntries,
  getAllDicePacks,
  getAllLoreTables,
  getAllOracleTables,
  getAllStepTemplates,
  getChronicle,
  putChronicle,
  saveChronicleAndEntry,
  putCombat,
  putFellowshipPhase,
  deleteDicePack,
  putDicePack,
  putLoreTable,
  putOracleTable,
  putStepTemplate,
} from './engine/persistence.ts';
import { exportState, importContentPack, importState, serializeState } from './engine/export.ts';
import type { SkillRollResult } from './engine/dice.ts';
import type { TellingTableResult } from './engine/tellingTable.ts';
import { isTableEmpty, type OracleTable } from './engine/oracleTable.ts';
import type { Journey } from './engine/journey.ts';
import type { StepTemplate } from './engine/stepTemplate.ts';
import type { ResourceField } from './engine/resources.ts';
import type { Chronicle, DiceInputMode, Hero, LogEntry } from './engine/types.ts';
import { defaultOracleTables } from './data/oracleTables.ts';
import { defaultJourneyContent } from './data/journeyStepTemplates.ts';
import { defaultFellowshipStepTemplate } from './data/fellowshipStepTemplate.ts';
import { CompanyOverview } from './ui/CompanyOverview.tsx';
import { HeroForm } from './ui/HeroForm.tsx';
import { RollPanel } from './ui/RollPanel.tsx';
import { OraclePanel } from './ui/OraclePanel.tsx';
import { TableRoller } from './ui/TableRoller.tsx';
import { TableEditor } from './ui/TableEditor.tsx';
import { StepTemplateEditor } from './ui/StepTemplateEditor.tsx';
import { FellowshipPlanner } from './ui/FellowshipPlanner.tsx';
import { FellowshipRunner } from './ui/FellowshipRunner.tsx';
import { HeroFileError, heroFileName, isHeroFile, parseHeroFile, serializeHero } from './engine/heroFile.ts';
import { Road } from './ui/Road.tsx';
import type { Patron } from './engine/patron.ts';
import { Battle } from './ui/Battle.tsx';
import { PracticeFight } from './ui/PracticeFight.tsx';
import { ChroniclePanel } from './ui/ChroniclePanel.tsx';
import { LorePanel } from './ui/LorePanel.tsx';
import { DicePackEditor } from './ui/DicePackEditor.tsx';
import { Nav, FOCUS_ON_CREATION, type TabId } from './ui/Nav.tsx';
import { FirstScene } from './ui/FirstScene.tsx';
import { CompanyGlance } from './ui/CompanyGlance.tsx';
import {
  FIRST_SCENE_CLOSING,
  FIRST_SCENE_OPENING,
  FIRST_SCENE_TITLE,
  chooseApproach,
  closeFirstScene,
  finishFirstScene,
  firstSceneShowing,
  outcomeText,
  settleRoll,
  startFirstScene,
  type FirstSceneState,
} from './engine/firstScene.ts';
import { BrandMark } from './ui/BrandMark.tsx';
import { Welcome } from './ui/Welcome.tsx';
import { BuildInfo } from './ui/BuildInfo.tsx';
import { TextSizeControl } from './ui/TextSizeControl.tsx';
import { WorldBand } from './ui/WorldBand.tsx';
import { storyPhase } from './engine/storyPhase.ts';
import { milestoneLimits } from './engine/milestoneEvidence.ts';
import { Toast, type ToastMessage } from './ui/Toast.tsx';
import { ThemePicker } from './ui/ThemePicker.tsx';
import { HeroSheet } from './ui/HeroSheet.tsx';
import { EyePanel } from './ui/EyePanel.tsx';
import { NewCampaign, type NewCampaignChoices } from './ui/NewCampaign.tsx';
import { CampaignCard } from './ui/CampaignCard.tsx';
import { beginCampaign, campaignBeginsProse } from './engine/campaign.ts';
import { chronicleForHeroes, heroAsTheySetOut } from './engine/freshStart.ts';
import type { Tale } from './engine/tale.ts';
import type { CreationRules, HeroVariant } from './engine/creation.ts';
import type { Landmark } from './engine/landmark.ts';
import { Places } from './ui/Places.tsx';
import { CharacterCreation } from './ui/CharacterCreation.tsx';
import { culturePicture, type Calling, type Culture } from './engine/culture.ts';
import type { AdversaryTemplate, Armour, Weapon } from './engine/gear.ts';
import {
  createEyeAwareness,
  eyeIncreaseForRoll,
  huntThreshold,
  resetEyeScore,
  adjustEyeScore,
  type EyeAwarenessState,
} from './engine/eyeAwareness.ts';
import { requestPersistence } from './engine/storage.ts';

const LORE_TABLE_SEEDED_KEY = 'lagalag.seeded.lore-table';
const INITIAL_SEED_KEY = 'lagalag.seeded.initial';

/**
 * Claims the right to seed default content, synchronously and exactly
 * once per browser. `refresh()` used to gate on `tables.length === 0`,
 * which is an *async* read: React's StrictMode double-invokes the mount
 * effect, both passes saw an empty store, and both seeded — leaving two
 * of every default table. localStorage is synchronous, so the second
 * caller loses the race before it can write anything.
 */
function claimInitialSeed(): boolean {
  if (localStorage.getItem(INITIAL_SEED_KEY)) return false;
  localStorage.setItem(INITIAL_SEED_KEY, '1');
  return true;
}
// Which pack is active is a small setting, so localStorage (PRD §9); the
// packs themselves are user content and live in IndexedDB.
const ACTIVE_DICE_PACK_KEY = 'lagalag.dicePack.active';

/** "Ian", "Ian and Happy", "Ian, Happy and Kirsten". */
/**
 * The first-run chronicle, made once however many times the mount effect runs
 * (StrictMode runs it twice in development, and both runs found no chronicle,
 * so the Red Book opened on two "Chronicle created." lines).
 */
let firstChronicle: Promise<Chronicle> | null = null;
async function chronicleOrNew(): Promise<Chronicle> {
  const stored = await getChronicle();
  if (stored) return stored;
  firstChronicle ??= (async () => {
    const c = createChronicle();
    await putChronicle(c);
    await appendLogEntry(createLogEntry({ type: 'system', prose: 'Chronicle created.' }));
    return c;
  })().finally(() => {
    firstChronicle = null;
  });
  return firstChronicle;
}

/** What a content pack brought, in words, from its counts (by importContentPack's field names). */
function packBits(n: (k: string) => number): string[] {
  return [
    n('tablesFilled') && `filled ${n('tablesFilled')} tables`,
    n('tablesAdded') && `added ${n('tablesAdded')}`,
    n('loreTablesFilled') && 'filled the Lore Table',
    n('culturesAdded') && `${n('culturesAdded')} cultures`,
    n('callingsAdded') && `${n('callingsAdded')} callings`,
    n('weaponsAdded') && `${n('weaponsAdded')} weapons`,
    n('armourAdded') && `${n('armourAdded')} armour`,
    n('bestiaryAdded') && `${n('bestiaryAdded')} adversaries`,
    n('patronsAdded') && `${n('patronsAdded')} patrons`,
    n('talesAdded') && `${n('talesAdded')} ${n('talesAdded') === 1 ? 'tale' : 'tales'}`,
    n('creationRulesLoaded') && 'creation rules',
    n('heroVariantsAdded') && `${n('heroVariantsAdded')} special hero ${n('heroVariantsAdded') === 1 ? 'kind' : 'kinds'}`,
    n('landmarksAdded') && `${n('landmarksAdded')} ${n('landmarksAdded') === 1 ? 'landmark' : 'landmarks'}`,
    n('mapsAdded') && `${n('mapsAdded')} ${n('mapsAdded') === 1 ? 'map' : 'maps'}`,
  ].filter((b): b is string => !!b);
}

/** What the player is told when the browser refuses to save. */
function saveFailureText(err: unknown): string {
  const full = err instanceof DOMException && err.name === 'QuotaExceededError';
  const why = full ? "this browser's storage for Lagalag is full" : err instanceof Error ? err.message : String(err);
  return `That change was not saved: ${why}. What you see is the last thing that was saved. Save a backup from Setup if you can.`;
}

function listInWords(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export default function App() {
  const [tab, setTab] = useState<TabId>('company');
  const [chronicle, setChronicle] = useState<Chronicle | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [oracleTables, setOracleTables] = useState<OracleTable[]>([]);
  const [loreTables, setLoreTables] = useState<LoreTable[]>([]);
  const [dicePacks, setDicePacks] = useState<DicePack[]>([]);
  const [cultures, setCultures] = useState<Culture[]>([]);
  const [practising, setPractising] = useState(false);
  /** A landmark Places asked the Road to plan a journey to. */
  const [roadTarget, setRoadTarget] = useState<string | null>(null);
  const [callings, setCallings] = useState<Calling[]>([]);
  const [weapons, setWeapons] = useState<Weapon[]>([]);
  const [armour, setArmour] = useState<Armour[]>([]);
  const [creationRules, setCreationRules] = useState<CreationRules | null>(null);
  const [heroVariants, setHeroVariants] = useState<HeroVariant[]>([]);
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [maps, setMaps] = useState<WorldMap[]>([]);
  const [bestiary, setBestiary] = useState<AdversaryTemplate[]>([]);
  const [patrons, setPatrons] = useState<Patron[]>([]);
  const [tales, setTales] = useState<Tale[]>([]);
  const [creating, setCreating] = useState(false);
  /** Tapping a skill on the sheet loads it into the roll panel. */
  const [rollRequest, setRollRequest] = useState({ skill: '', nonce: 0 });
  const [activeDicePackId, setActiveDicePackId] = useState<string | null>(
    () => localStorage.getItem(ACTIVE_DICE_PACK_KEY),
  );
  const [stepTemplates, setStepTemplates] = useState<StepTemplate[]>([]);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [activeJourneyId, setActiveJourneyId] = useState<string | null>(null);
  const [fellowshipPhases, setFellowshipPhases] = useState<FellowshipPhase[]>([]);
  const [activeFellowshipPhaseId, setActiveFellowshipPhaseId] = useState<string | null>(null);
  const [combats, setCombats] = useState<Combat[]>([]);
  const [activeCombatId, setActiveCombatId] = useState<string | null>(null);
  const [status, setStatus] = useState<ToastMessage | null>(null);
  const [showHeroForm, setShowHeroForm] = useState(false);
  /** The roll panel opens on demand: from Roll dice, or by tapping a skill on the sheet. */
  const [rollOpen, setRollOpen] = useState(false);
  const diceFab = useRef<HTMLButtonElement>(null);
  /** Close the dice drawer and give focus back to the button that opens it. */
  function closeDice() {
    setRollOpen(false);
    requestAnimationFrame(() => diceFab.current?.focus());
  }
  // Escape closes the drawer, as it does the other cards that open over the page.
  useEffect(() => {
    if (!rollOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) closeDice();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [rollOpen]);
  const [lastResourceChange, setLastResourceChange] = useState<LogEntry | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    const c = await chronicleOrNew();
    setChronicle(c);
    setLog(await getAllLogEntries());

    let tables = await getAllOracleTables();
    let templates = await getAllStepTemplates();
    if (tables.length === 0 && claimInitialSeed()) {
      const { tables: journeyTables, template: journeyTemplate } = defaultJourneyContent();
      tables = [...defaultOracleTables(), ...journeyTables];
      for (const t of tables) await putOracleTable(t);
      const fellowshipTemplate = defaultFellowshipStepTemplate();
      templates = [journeyTemplate, fellowshipTemplate];
      for (const t of templates) await putStepTemplate(t);
    }
    if (tables.length === 0) {
      // Lost the seed race — re-read what the winning pass wrote.
      tables = await getAllOracleTables();
      templates = await getAllStepTemplates();
    }
    setOracleTables(tables);
    setStepTemplates(templates);

    // Same upgrade-seed pattern as the combat template: the Lore Table
    // skeleton appears once for campaigns that predate it.
    let loadedLoreTables = await getAllLoreTables();
    if (loadedLoreTables.length === 0 && !localStorage.getItem(LORE_TABLE_SEEDED_KEY)) {
      localStorage.setItem(LORE_TABLE_SEEDED_KEY, '1');
      const loreTable = createLoreTable();
      await putLoreTable(loreTable);
      loadedLoreTables = [loreTable];
    } else if (loadedLoreTables.length === 0) {
      loadedLoreTables = await getAllLoreTables();
    }
    setLoreTables(loadedLoreTables);

    setDicePacks(await getAllDicePacks());
    setCultures(await getAllCultures());
    setCallings(await getAllCallings());
    setCreationRules(await getCreationRules());
    setHeroVariants(await getAllHeroVariants());
    setLandmarks(await getAllLandmarks());
    setMaps(await getAllMaps());
    setWeapons(await getAllWeapons());
    setArmour(await getAllArmour());
    setBestiary(await getAllBestiary());
    setPatrons(await getAllPatrons());
    setTales(await getAllTales());

    const loadedJourneys = await getAllJourneys();
    setJourneys(loadedJourneys);
    setActiveJourneyId(
      loadedJourneys.find((j) => j.status === 'in-progress' || j.status === 'paused')?.id ?? null,
    );

    const loadedFellowshipPhases = await getAllFellowshipPhases();
    setFellowshipPhases(loadedFellowshipPhases);
    setActiveFellowshipPhaseId(
      loadedFellowshipPhases.find((p) => p.status === 'in-progress')?.id ?? null,
    );

    const loadedCombats = await getAllCombats();
    setCombats(loadedCombats);
    setActiveCombatId(loadedCombats.find((c) => c.status === 'in-progress')?.id ?? null);
  }

  useEffect(() => {
    refresh().catch((err) => setStatus({ tone: 'error', text: `Failed to load: ${String(err)}` }));
    // Ask the browser not to evict this origin. Everything the player
    // owns is local, so eviction is data loss (see engine/storage.ts).
    void requestPersistence();
  }, []);

  /** F6.1 — every entry persisted while a session is open is stamped with
   * it here, at the single persistence choke point, so the pure action
   * layer never needs to know about sessions. */
  function stampSession(entry: LogEntry, c: Chronicle): LogEntry {
    const sessionId = currentSessionId(c);
    return entry.sessionId || !sessionId ? entry : { ...entry, sessionId };
  }

  /** Save the chronicle with the log entries that explain the change, all in one transaction. */
  async function persist(next: Chronicle, entry?: LogEntry | LogEntry[]) {
    const entries = entry === undefined ? [] : Array.isArray(entry) ? entry : [entry];
    const stamped = entries.map((e) => stampSession(e, next));
    try {
      await saveChronicleAndEntry(next, stamped);
    } catch (err) {
      // Nothing was kept, and the screen still shows the last saved state:
      // say so, rather than leave a tap that seems to do nothing.
      setStatus({ tone: 'error', text: saveFailureText(err) });
      throw err;
    }
    if (stamped.length) setLog((l) => [...l, ...stamped]);
    setChronicle(next);
  }

  /** The activation path: name in, playable hero out, straight to the
   * Company tab with a roll ready. */
  /** The activation path: a sample hero, and their first scene ready on the Company tab. */
  async function handleQuickStart(name: string, campaignName = chronicle?.name) {
    if (!chronicle) return;
    const hero = createQuickStartHero(name);
    // The campaign's name comes with it: typed and then straight on to
    // Start playing, its own save would race this one and be overwritten.
    const next = startFirstScene(addHero({ ...chronicle, name: campaignName || undefined }, hero), hero.id);
    await persist(next, [
      createLogEntry({ type: 'company-change', heroId: hero.id, payload: { action: 'add', heroName: hero.name } }),
      createLogEntry({ type: 'prose', prose: `${FIRST_SCENE_TITLE}. ${FIRST_SCENE_OPENING}` }),
    ]);
    setTab('company');
  }

  async function handleSceneChange(scene: FirstSceneState, prose?: string) {
    if (!chronicle) return;
    await persist({ ...chronicle, firstScene: scene }, prose ? createLogEntry({ type: 'prose', prose }) : undefined);
  }

  /** The first scene's roll: logged like any roll, with what came of it in the same save. */
  async function handleSceneRolled(params: { skillName: string; result: SkillRollResult; inputMode: DiceInputMode }) {
    const scene = chronicle?.firstScene;
    if (!chronicle || !scene) return;
    const entry = recordSkillRoll(scene.heroId, params.skillName, params.result, params.inputMode);
    const hope = spendHopeIfUsed(chronicle, scene.heroId, params.result);
    let next = hope.chronicle;
    const entries = [entry, ...hope.entries];
    const settled = settleRoll(scene, params.result.success);
    if (settled.enduranceLost > 0) {
      const lost = changeResource(next, scene.heroId, 'endurance', -settled.enduranceLost, params.inputMode);
      next = lost.chronicle;
      entries.push(lost.logEntry);
    }
    next = { ...next, firstScene: settled.scene };
    entries.push(createLogEntry({ type: 'prose', prose: outcomeText(settled.scene) }));
    await persist(next, entries);
  }

  async function handleAddHero(hero: Hero) {
    if (!chronicle) return;
    const next = addHero(chronicle, hero);
    const entry = createLogEntry({
      type: 'company-change',
      heroId: hero.id,
      payload: { action: 'add', heroName: hero.name },
    });
    await persist(next, entry);
    setShowHeroForm(false);
  }

  async function handleRemoveHero(heroId: string) {
    if (!chronicle) return;
    const hero = chronicle.company.find((h) => h.id === heroId);
    const next = removeHero(chronicle, heroId);
    const entry = createLogEntry({
      type: 'company-change',
      heroId,
      // The whole hero, so a removal by mistake can be undone (Bring back).
      payload: { action: 'remove', heroName: hero?.name, hero },
    });
    await persist(next, entry);
    if (hero) setStatus({ tone: 'success', text: `${hero.name} has left the company.` });
  }

  async function handleBringBack(hero: Hero) {
    await handleAddHero(hero);
    setStatus({ tone: 'success', text: `${hero.name} is back in the company.` });
  }

  /** F1.1 — the full character sheet, edited after creation. Not logged:
   * copying your sheet in isn't a play event, it's setup. */
  async function handleUpdateHero(hero: Hero) {
    if (!chronicle) return;
    await persist(replaceHero(chronicle, hero));
  }

  async function handleSetActive(heroId: string) {
    if (!chronicle) return;
    await persist(setActiveHero(chronicle, heroId));
  }

  async function handleResourceDelta(heroId: string, field: ResourceField, delta: number) {
    if (!chronicle) return;
    const { chronicle: next, logEntry } = changeResource(
      chronicle,
      heroId,
      field,
      delta,
      chronicle.diceInputMode,
    );
    await persist(next, logEntry);
    setLastResourceChange(logEntry);
  }

  async function handleUndo() {
    if (!chronicle || !lastResourceChange) return;
    const { chronicle: next, logEntry } = undoResourceChange(chronicle, lastResourceChange);
    await persist(next, logEntry);
    setLastResourceChange(null); // single-step (F1.17) — no redo/multi-level chain
  }

  async function handleDiceModeChange(mode: DiceInputMode) {
    if (!chronicle) return;
    await persist(setDiceInputMode(chronicle, mode));
  }

  async function handleRollResolved(params: {
    skillName: string;
    result: SkillRollResult;
    inputMode: DiceInputMode;
  }) {
    if (!chronicle) return;
    const activeHero = getActiveHero(chronicle);
    if (!activeHero) return;
    const entry = recordSkillRoll(activeHero.id, params.skillName, params.result, params.inputMode);
    // Hope spent on the roll is taken in the same save (core p.18).
    const hope = spendHopeIfUsed(chronicle, activeHero.id, params.result);
    let next = hope.chronicle;

    // Strider Mode p.13: an Eye on a roll outside combat raises Eye
    // Awareness by 1, win or lose. Rolls made from this panel are always
    // outside combat — battles have their own path.
    const eye = next.eyeAwareness;
    const increase = eye?.enabled ? eyeIncreaseForRoll({ eye: params.result.eye, inCombat: false }) : 0;
    if (eye && increase > 0) next = { ...next, eyeAwareness: adjustEyeScore(eye, increase) };
    await persist(next, [entry, ...hope.entries]);
    if (eye && increase > 0) {
      await appendEyeEntry(
        `The Eye stirs — Eye Awareness ${eye.score} → ${next.eyeAwareness!.score} (threshold ${huntThreshold(next.eyeAwareness!)}).`,
      );
    }
  }

  async function appendEyeEntry(prose: string) {
    if (!chronicle) return;
    const entry = stampSession(createLogEntry({ type: 'eye-awareness', prose }), chronicle);
    await appendLogEntry(entry);
    setLog((l) => [...l, entry]);
  }

  async function handleEyeChange(next: EyeAwarenessState) {
    if (!chronicle) return;
    await persist({ ...chronicle, eyeAwareness: next });
  }

  /** p.14 — face the episode, then reset to the starting value. */
  async function handleRevelation() {
    if (!chronicle?.eyeAwareness) return;
    const next = resetEyeScore(chronicle.eyeAwareness);
    await persist({ ...chronicle, eyeAwareness: next });
    await appendEyeEntry(
      `A Revelation Episode is faced. Eye Awareness resets to ${next.score}.`,
    );
    setStatus({
      tone: 'success',
      text: 'Revelation Episode logged — roll on the Revelation Episode Table for what befalls you.',
    });
  }

  async function handleOracleLog(result: TellingTableResult, prose: string) {
    if (!chronicle) return;
    const entry = recordOracleAnswer(result, chronicle.diceInputMode, prose || undefined);
    await persist(chronicle, entry);
  }

  async function handleTableRollLog(params: {
    tableId: string;
    tableName: string;
    key: number | 'eye' | 'rune';
    text: string;
    prose: string;
  }) {
    if (!chronicle) return;
    const entry = recordTableRoll(
      params.tableId,
      params.tableName,
      params.key,
      { text: params.text },
      chronicle.diceInputMode,
      params.prose || undefined,
    );
    await persist(chronicle, entry);
  }

  async function handleUpdateLoreTable(table: LoreTable) {
    await putLoreTable(table);
    setLoreTables((t) => t.map((existing) => (existing.id === table.id ? table : existing)));
  }

  async function handleLoreRollLog(params: { table: LoreTable; result: LoreRollResult; prose: string }) {
    if (!chronicle) return;
    const entry = recordLoreRoll(
      params.result,
      params.table.id,
      params.table.name,
      chronicle.diceInputMode,
      params.prose || undefined,
    );
    await persist(chronicle, entry);
  }

  async function handleCreateDicePack(pack: DicePack) {
    await putDicePack(pack);
    setDicePacks((p) => [...p, pack]);
  }

  async function handleUpdateDicePack(pack: DicePack) {
    await putDicePack(pack);
    setDicePacks((p) => p.map((existing) => (existing.id === pack.id ? pack : existing)));
  }

  async function handleDeleteDicePack(id: string) {
    await deleteDicePack(id);
    setDicePacks((p) => p.filter((pack) => pack.id !== id));
    if (activeDicePackId === id) handleSetActiveDicePack(null);
  }

  function handleSetActiveDicePack(id: string | null) {
    setActiveDicePackId(id);
    if (id) localStorage.setItem(ACTIVE_DICE_PACK_KEY, id);
    else localStorage.removeItem(ACTIVE_DICE_PACK_KEY);
  }

  async function handleCreateTable(table: OracleTable) {
    await putOracleTable(table);
    setOracleTables((t) => [...t, table]);
  }

  async function handleUpdateTable(table: OracleTable) {
    await putOracleTable(table);
    setOracleTables((t) => t.map((existing) => (existing.id === table.id ? table : existing)));
  }

  async function handleDeleteTable(id: string) {
    await deleteOracleTable(id);
    setOracleTables((t) => t.filter((table) => table.id !== id));
  }

  async function handleCreateStepTemplate(template: StepTemplate) {
    await putStepTemplate(template);
    setStepTemplates((t) => [...t, template]);
  }

  async function handleUpdateStepTemplate(template: StepTemplate) {
    await putStepTemplate(template);
    setStepTemplates((t) => t.map((existing) => (existing.id === template.id ? template : existing)));
  }

  async function handleDeleteStepTemplate(id: string) {
    await deleteStepTemplate(id);
    setStepTemplates((t) => t.filter((template) => template.id !== id));
  }

  /** Landmark visits live on the chronicle; their log entries follow. */
  async function handleLandmarkApply(given: Chronicle, entries: LogEntry[]) {
    // Wherever Places or the Road leave the company, the map remembers it was there.
    const next = rememberWhereabouts(given, maps);
    await putChronicle(next);
    const stamped = entries.map((e) => stampSession(e, next));
    for (const entry of stamped) await appendLogEntry(entry);
    setChronicle(next);
    setLog((l) => [...l, ...stamped]);
  }

  async function handleBeginCombat(combat: Combat) {
    if (!chronicle) return;
    await putCombat(combat);
    const entry = stampSession(
      createLogEntry({
        type: 'combat-event',
        prose: `Combat begins: ${combat.name}.`,
        journeyId: combat.id,
      }),
      chronicle,
    );
    await appendLogEntry(entry);
    setLog((l) => [...l, entry]);
    setCombats((c) => [...c, combat]);
    setActiveCombatId(combat.id);
    setTab('combat');
  }

  async function handleCombatApply(params: { chronicle: Chronicle; combat: Combat; logEntries: LogEntry[] }) {
    await putChronicle(params.chronicle);
    await putCombat(params.combat);
    const stamped = params.logEntries.map((e) => stampSession(e, params.chronicle));
    for (const entry of stamped) {
      await appendLogEntry(entry);
    }
    setChronicle(params.chronicle);
    setCombats((c) => c.map((existing) => (existing.id === params.combat.id ? params.combat : existing)));
    if (stamped.length > 0) {
      setLog((l) => [...l, ...stamped]);
    }
  }

  async function handleBeginFellowshipPhase(stepTemplateId: string, restAtHome = false) {
    if (!chronicle) return;
    const home = chronicle.safeHaven;
    const located = restAtHome && home ? { ...chronicle, mapMarker: { map: home.map, x: home.x, y: home.y }, currentLocation: home.name } : chronicle;
    const advanced = advanceYear(located);
    const phase = createFellowshipPhase({
      year: advanced.currentYear,
      location: advanced.currentLocation,
      stepTemplateId,
      heroIds: advanced.company.map((h) => h.id),
    });
    const { chronicle: nextChronicle, logEntries } = restAtFellowshipStart(advanced, phase.id);
    await putChronicle(nextChronicle);
    await putFellowshipPhase(phase);
    const stamped = logEntries.map((e) => stampSession(e, nextChronicle));
    for (const entry of stamped) await appendLogEntry(entry);
    setLog((l) => [...l, ...stamped]);
    setChronicle(nextChronicle);
    setFellowshipPhases((p) => [...p, phase]);
    setActiveFellowshipPhaseId(phase.id);
    setTab('fellowship');
  }

  async function handleFellowshipApply(params: {
    chronicle: Chronicle;
    phase: FellowshipPhase;
    logEntries: LogEntry[];
  }) {
    await putChronicle(params.chronicle);
    await putFellowshipPhase(params.phase);
    const stamped = params.logEntries.map((e) => stampSession(e, params.chronicle));
    for (const entry of stamped) {
      await appendLogEntry(entry);
    }
    setChronicle(params.chronicle);
    setFellowshipPhases((p) => p.map((existing) => (existing.id === params.phase.id ? params.phase : existing)));
    if (stamped.length > 0) {
      setLog((l) => [...l, ...stamped]);
    }
  }

  async function handleStartSession() {
    if (!chronicle) return;
    const { chronicle: next, sessionId } = startSession(chronicle);
    const entry = createLogEntry({
      type: 'system',
      prose: `Session ${next.sessionList.length} begins.`,
      sessionId,
    });
    await persist(next, entry);
  }

  async function handleAddProse(prose: string) {
    if (!chronicle) return;
    await persist(chronicle, createLogEntry({ type: 'prose', prose }));
  }

  /** The flow persistence.ts has referenced since Milestone 0. Keeping
   * authored content by default is what makes a second campaign cheap. */
  async function handleNewCampaign({ keepContent, keepHeroes, name, havenName, patronId }: NewCampaignChoices) {
    // The same heroes, as they set out: worked out from the log before it goes.
    const carried =
      keepHeroes && chronicle ? chronicleForHeroes(chronicle, chronicle.company.map((h) => heroAsTheySetOut(h, log).hero)) : null;
    // Set up from what is loaded now, before a full clear takes maps and patrons away.
    const havenMap = maps.find((m) => m.havens?.some((h) => h.name === havenName)) ?? null;
    const begun = beginCampaign(carried ?? createChronicle(), {
      name,
      haven: havenMap && havenName ? { map: havenMap, name: havenName } : null,
      patron: patrons.find((p) => p.id === patronId) ?? null,
    });
    if (keepContent) {
      await clearPlayData();
    } else {
      await clearAll();
      // Let the first-run seeding run again for the wiped content.
      localStorage.removeItem(INITIAL_SEED_KEY);
      localStorage.removeItem(LORE_TABLE_SEEDED_KEY);
      localStorage.removeItem(ACTIVE_DICE_PACK_KEY);
      setActiveDicePackId(null);
    }
    // Always written here, heroes or not, so the name, home and patron
    // chosen are there when the welcome screen asks for the heroes.
    await putChronicle(begun);
    await appendLogEntry(createLogEntry({ type: 'system', prose: 'Chronicle created.' }));
    await appendLogEntry(createLogEntry({ type: 'system', prose: campaignBeginsProse(begun) }));
    // Drop every in-memory handle to the old campaign before reloading.
    setActiveJourneyId(null);
    setActiveFellowshipPhaseId(null);
    setActiveCombatId(null);
    setLastResourceChange(null);
    setTab('company');
    await refresh();
    setStatus({
      tone: 'success',
      text: [
        `${begun.name ? `${begun.name} begins` : 'New campaign started'}${
          carried ? ` with ${carried.company.map((h) => h.name).join(' and ')}, as they first set out` : ''
        }.`,
        begun.safeHaven && `Home: ${begun.safeHaven.name}.`,
        begun.patron && `Patron: ${begun.patron.patronName}.`,
        carried ? '' : keepContent ? 'Your tables and templates were kept.' : 'Everything else was cleared.',
      ]
        .filter(Boolean)
        .join(' '),
    });
  }

  /** Naming the campaign is setup, not play: saved, not logged. */
  async function handleRenameCampaign(name: string) {
    if (!chronicle) return;
    await persist({ ...chronicle, name: name || undefined });
  }

  async function handleExport() {
    const envelope = await exportState();
    const blob = new Blob([serializeState(envelope)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lagalag-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportHero(hero: Hero) {
    const blob = new Blob([serializeHero(hero)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = heroFileName(hero);
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportHero(text: string) {
    try {
      const hero = parseHeroFile(text);
      await handleAddHero(hero);
      setCreating(false);
      setTab('company');
      setStatus({ tone: 'success', text: `${hero.name} has joined the company. Saved to this browser.` });
    } catch (err) {
      setStatus({ tone: 'error', text: `Import failed: ${err instanceof Error ? err.message : String(err)}` });
    }
  }

  // Several packs can come at once (the welcome screen takes them all in
  // one pick, since a fresh browser has no Setup tab yet). They load in
  // turn, and one message says what all of them added.
  async function handleImportPacks(files: File[]) {
    if (files.length === 1) {
      // Every Load/Import button also takes a single character's file.
      const text = await files[0].text();
      try {
        if (isHeroFile(JSON.parse(text))) return handleImportHero(text);
      } catch {
        // Not JSON: the pack import below says so.
      }
    }
    const total: Record<string, number> = {};
    const failed: string[] = [];
    const joined: string[] = [];
    /** What became of each file, in the order picked (audit of 85668c8, P1-09). */
    const lines: string[] = [];
    const notLoaded = (file: File, err: unknown) =>
      lines.push(`${file.name}: not loaded. ${(err instanceof Error ? err.message : String(err)).replace(/\.$/, '')}.`);
    // Characters in the pick join the company, each added to the company
    // as the one before left it (not to the chronicle this render began with).
    let company = chronicle;
    for (const file of files) {
      const text = await file.text();
      let hero: Hero | null = null;
      try {
        if (isHeroFile(JSON.parse(text))) hero = parseHeroFile(text);
      } catch (err) {
        if (err instanceof HeroFileError) {
          failed.push(`${file.name}: ${err.message}`);
          notLoaded(file, err);
          continue;
        }
        // Not JSON: the pack import below says so.
      }
      if (hero) {
        if (!company) continue;
        try {
          company = addHero(company, hero);
          await persist(company, createLogEntry({ type: 'company-change', heroId: hero.id, payload: { action: 'add', heroName: hero.name } }));
          joined.push(hero.name);
          lines.push(`${file.name}: ${hero.name} joined the company.`);
        } catch (err) {
          failed.push(`${hero.name}: ${err instanceof Error ? err.message : String(err)}`);
          notLoaded(file, err);
        }
        continue;
      }
      try {
        const r = await importContentPack(text);
        for (const [k, v] of Object.entries(r)) total[k] = (total[k] ?? 0) + Number(v);
        const got = packBits((k) => Number((r as unknown as Record<string, number | boolean>)[k] ?? 0));
        lines.push(`${file.name}: ${got.length ? got.join(', ') : 'nothing new'}.`);
      } catch (err) {
        failed.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
        notLoaded(file, err);
      }
    }
    await refresh();
    const n = (k: string) => total[k] ?? 0;
    const bits = [...packBits(n), ...(joined.length > 0 ? [`${listInWords(joined)} joined the company`] : [])];
    // Where to go for what the files made possible, once there are tabs to go to.
    const actions: { label: string; onClick: () => void }[] = [];
    if ((chronicle?.company.length ?? 0) > 0 || joined.length > 0) {
      if (n('landmarksAdded') || n('patronsAdded') || n('talesAdded')) actions.push({ label: 'Places →', onClick: () => setTab('places') });
      if (n('mapsAdded')) actions.push({ label: 'The Road →', onClick: () => setTab('journey') });
      if (n('tablesFilled') || n('tablesAdded') || n('loreTablesFilled')) actions.push({ label: 'The Oracle →', onClick: () => setTab('oracle') });
      if (n('bestiaryAdded')) actions.push({ label: 'Battle →', onClick: () => setTab('combat') });
      if (n('culturesAdded')) actions.push({ label: 'Make a hero →', onClick: () => { setTab('company'); setShowHeroForm(true); } });
    }
    const details = files.length > 1 ? lines : undefined;
    if (joined.length > 0) {
      setCreating(false);
      setTab('company');
    }
    if (failed.length) {
      const done = bits.length ? ` The rest loaded: ${bits.join(', ')}.` : '';
      setStatus({ tone: 'error', text: `Import failed — ${failed.map((f) => f.replace(/\.$/, '')).join('; ')}.${done}`, details, actions });
      return;
    }
    setStatus({ tone: 'success', text: `Imported — ${bits.join(', ')}. Saved to this browser.`, details, actions });
    // Loading cultures before any hero exists means "I want to make
    // one now" — take them straight into creation.
    if (n('culturesAdded') > 0 && chronicle && chronicle.company.length === 0) setCreating(true);
  }

  // Setup's Load a file takes any kind: content packs (several at once) are
  // merged in like every other "Load" button; a full backup from Export
  // replaces everything, so it must come alone, and it asks first.
  async function handleImportFiles(files: File[]) {
    if (files.length === 1) return handleImportFile(files[0]);
    for (const file of files) {
      try {
        const parsed: unknown = JSON.parse(await file.text());
        if (typeof parsed === 'object' && parsed !== null && 'chronicle' in parsed && 'log' in parsed) {
          setStatus({ tone: 'error', text: `${file.name} is a full backup: load it on its own, since it replaces everything. Nothing was loaded.` });
          return;
        }
      } catch {
        // Not JSON: the pack import says so, file by file.
      }
    }
    return handleImportPacks(files);
  }

  async function handleImportFile(file: File) {
    let isBackup = false;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      isBackup = typeof parsed === 'object' && parsed !== null && 'chronicle' in parsed && 'log' in parsed;
    } catch {
      setStatus({ tone: 'error', text: 'Import failed: that file is not JSON.' });
      return;
    }
    if (!isBackup) return handleImportPacks([file]);
    if (!window.confirm('This is a full backup. Restoring it replaces your current campaign and everything in this browser. Continue?')) return;
    try {
      await importState(await file.text());
      await refresh();
      setStatus({ tone: 'success', text: 'Everything restored from your backup file.' });
    } catch (err) {
      setStatus({ tone: 'error', text: `Import failed: ${err instanceof Error ? err.message : String(err)}` });
    }
  }

  if (!chronicle) return <p>Loading…</p>;

  const activeHero = getActiveHero(chronicle);
  const activeJourney = journeys.find((j) => j.id === activeJourneyId) ?? null;
  const activeFellowshipPhase = fellowshipPhases.find((p) => p.id === activeFellowshipPhaseId) ?? null;
  const activeFellowshipTemplate = activeFellowshipPhase
    ? (stepTemplates.find((t) => t.id === activeFellowshipPhase.stepTemplateId) ?? null)
    : null;
  const activeCombat = combats.find((c) => c.id === activeCombatId) ?? null;
  const activeVisit = chronicle?.landmarkVisits.find((v) => v.status === 'active');
  const activeVisitPlace = activeVisit ? (landmarks.find((l) => l.id === activeVisit.landmarkId)?.name ?? null) : null;
  const phase = chronicle
    ? storyPhase({
        visits: chronicle.landmarkVisits,
        landmarks,
        combat: activeCombat,
        journey: activeJourney,
        road: chronicle.road ?? null,
        fellowship: activeFellowshipPhase,
        lastRestAt: fellowshipPhases.reduce<string | null>((a, p) => (!a || p.createdAt > a ? p.createdAt : a), null),
      })
    : null;

  const activeDicePack = dicePacks.find((p) => p.id === activeDicePackId) ?? null;
  const hasCompany = chronicle.company.length > 0;

  // Everything lives only in this browser, so the backup file is the
  // player's only safety net; Setup is where it lives (not the footer).
  const dataCard = (
    <section className="roll-panel setup-data">
      <h3>Your data</h3>
      <p className="make-hint">
        Your heroes, chronicle and loaded packs are saved only in this browser, on this device. Nothing is sent anywhere. Save a
        backup now and then: if the browser's storage is cleared, or you move to another device, the backup file brings
        everything back.
      </p>
      <div className="toolbar">
        <button className="primary" onClick={handleExport}>
          Save a backup
        </button>
        <button onClick={() => fileInputRef.current?.click()}>Load a file…</button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          multiple
          hidden
          aria-label="Load a file"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            if (files.length) void handleImportFiles(files);
            e.target.value = '';
          }}
        />
      </div>
      <p className="make-hint">
        Load a file takes a backup (on its own: it asks before replacing everything), content packs (cultures, places, maps,
        patrons, tales: pick as many as you like at once, and they are added to what you have), or a character saved with Export
        character.
      </p>
      <p className="make-hint">{log.length} entries in your chronicle so far.</p>
    </section>
  );

  return (
    <>
      <Toast message={status} onDismiss={() => setStatus(null)} />
      <header className="app-header">
        <div className="brand">
          <BrandMark className="brand-mark" />
          <span>Lagalag</span>
        </div>
        {hasCompany && (
          <Nav
            active={tab}
            onChange={setTab}
            liveJourney={!!chronicle.road}
            liveCombat={activeCombat?.status === 'in-progress'}
            liveFellowship={activeFellowshipPhase?.status === 'in-progress'}
            restAvailable={!!phase?.canRest}
          />
        )}
        <TextSizeControl />
      </header>
      {hasCompany && phase && (
        <WorldBand
          chronicle={chronicle}
          onChange={(patch) => void persist({ ...chronicle, ...patch })}
          phase={phase}
          tab={tab}
          onGo={setTab}
        />
      )}
      {/* Shadow gathers at the edges of the world as it nears Hope:
          atmosphere only, the sheet still says "Miserable" in words. */}
      {activeHero && activeHero.resources.shadow > 0 && (
        <div
          className="shadow-veil"
          aria-hidden="true"
          style={{ ['--veil-strength' as string]: String(Math.min(0.7, 0.12 + 0.58 * (activeHero.resources.shadow / Math.max(1, activeHero.resources.hope)))) }}
        />
      )}

      <main>
        {!hasCompany ? (
          <>
            {creating ? (
              <CharacterCreation
                cultures={cultures}
                callings={callings}
                companySize={1}
                creationRules={creationRules}
                heroVariants={heroVariants}
                weaponLibrary={weapons}
                armourLibrary={armour}
                onImportPacks={(files) => void handleImportPacks(files)}
                onCreate={(hero) => {
                  setCreating(false);
                  void handleAddHero(hero);
                }}
                onCancel={() => setCreating(false)}
              />
            ) : showHeroForm ? (
              <HeroForm onCreate={handleAddHero} onCancel={() => setShowHeroForm(false)} />
            ) : (
              <Welcome
                onQuickStart={handleQuickStart}
                onFullSheet={() => setShowHeroForm(true)}
                onGuidedCreation={cultures.length > 0 ? () => setCreating(true) : undefined}
                onImportPacks={(files) => void handleImportPacks(files)}
                onImportFile={(file) => void handleImportFile(file)}
                campaignName={chronicle.name ?? ''}
                onNameCampaign={(name) => void handleRenameCampaign(name)}
                culturesLoaded={cultures.length}
                loaded={[
                  cultures.length > 0 && `${cultures.length} ${cultures.length === 1 ? 'culture' : 'cultures'}`,
                  landmarks.length > 0 && `${landmarks.length} ${landmarks.length === 1 ? 'place' : 'places'}`,
                  maps.some((m) => !!m.hexGrid) && 'a world map',
                  patrons.length > 0 && `${patrons.length} ${patrons.length === 1 ? 'patron' : 'patrons'}`,
                  tales.length > 0 && `${tales.length} ${tales.length === 1 ? 'tale' : 'tales'}`,
                  bestiary.length > 0 && `${bestiary.length} adversaries`,
                  oracleTables.some((t) => !isTableEmpty(t)) && 'oracle tables filled in',
                ].filter((x): x is string => !!x)}
              />
            )}
          </>
        ) : (
          <div className="view">
            {tab === 'company' && (
              <>
                {/* The sheet IS this page. You have just named a hero;
                    the next thing you should meet is that hero, not a
                    dice roller for someone you haven't seen yet. The roll
                    sits alongside on wide screens and directly beneath on
                    narrow ones, so it still costs no clicks. */}
                {showHeroForm ? (
                  cultures.length > 0 ? (
                    <CharacterCreation
                      cultures={cultures}
                      callings={callings}
                      companySize={chronicle.company.length + 1}
                      creationRules={creationRules}
                      heroVariants={heroVariants}
                      weaponLibrary={weapons}
                      armourLibrary={armour}
                      onImportPacks={(files) => void handleImportPacks(files)}
                      onCreate={(hero) => {
                        setShowHeroForm(false);
                        void handleAddHero(hero);
                      }}
                      onCancel={() => setShowHeroForm(false)}
                    />
                  ) : (
                    <HeroForm onCreate={handleAddHero} onCancel={() => setShowHeroForm(false)} />
                  )
                ) : (
                  <>
                {chronicle.company.length > 0 && (
                  <CompanyOverview
                    chronicle={chronicle}
                    onSetActive={handleSetActive}
                    onRemove={handleRemoveHero}
                    onUndo={handleUndo}
                    canUndo={lastResourceChange !== null}
                    onAddHero={() => setShowHeroForm(true)}
                    onLoadHero={(file) => void file.text().then(handleImportHero)}
                    onExportHero={handleExportHero}
                    removed={lastRemovedHero(log, chronicle)}
                    onBringBack={(h) => void handleBringBack(h)}
                />
                )}
                {chronicle.company.length > 1 && <CompanyGlance chronicle={chronicle} onOpen={handleSetActive} />}
                {(() => {
                  const scene = firstSceneShowing(chronicle);
                  const sceneHero = scene && chronicle.company.find((h) => h.id === scene.heroId);
                  if (!scene || !sceneHero) return null;
                  return (
                    <FirstScene
                      scene={scene}
                      hero={sceneHero}
                      companySize={chronicle.company.length}
                      diceInputMode={chronicle.diceInputMode}
                      dicePack={activeDicePack}
                      onChoose={(approach, skill, deed) => void handleSceneChange(chooseApproach(scene, approach, skill, deed))}
                      onBack={() => void handleSceneChange({ ...scene, stage: 'choose' })}
                      onRolled={(params) => void handleSceneRolled(params)}
                      onOracleLog={(result, prose) => void handleOracleLog(result, prose)}
                      onFinish={() => void handleSceneChange(finishFirstScene(scene), FIRST_SCENE_CLOSING)}
                      onClose={() => void handleSceneChange(closeFirstScene(scene))}
                      onGo={(t) => setTab(t)}
                      onMakeHero={cultures.length > 0 ? () => setShowHeroForm(true) : undefined}
                      onImportPacks={(files) => void handleImportPacks(files)}
                    />
                  );
                })()}
                {activeHero && (
                  <div className="at-table">
                    <div className="at-table-sheet">
                      <HeroSheet
                        hero={activeHero}
                        companySize={chronicle.company.length}
                        onRollSkill={(skill) => {
                          setRollRequest((r) => ({ skill, nonce: r.nonce + 1 }));
                          setRollOpen(true);
                        }}
                        onResourceDelta={(field, delta) => handleResourceDelta(activeHero.id, field, delta)}
                        weaponLibrary={weapons}
                        armourLibrary={armour}
                        picture={culturePicture(activeHero.culture, cultures, maps)}
                        onExport={() => handleExportHero(activeHero)}
                        onChange={handleUpdateHero}
                      />
                    </div>
                  </div>
                )}
                {/* The dice float: a button in the corner, and a drawer that
                    slides in over the page (from the side on a wide screen,
                    from the bottom on a phone), so the sheet keeps its room. */}
                {activeHero && rollOpen && (
                  <aside className="dice-drawer" aria-label="Dice">
                    <button className="ghost dice-drawer-close" onClick={closeDice}>
                      Put the dice away
                    </button>
                    <RollPanel
                      key={`${activeHero.id}-${rollRequest.nonce}`}
                      initialSkillName={rollRequest.skill || undefined}
                      hero={activeHero}
                      companySize={chronicle.company.length}
                      diceInputMode={chronicle.diceInputMode}
                      dicePack={activeDicePack}
                      onResolved={handleRollResolved}
                    />
                  </aside>
                )}
                {/* Hidden while the drawer is open: the drawer has its own close,
                    and on a phone the button sat over the drawer's controls. */}
                {activeHero && !rollOpen && (
                  <button ref={diceFab} className="dice-fab" aria-label="Roll dice" aria-expanded={false} onClick={() => setRollOpen(true)}>
                    🎲
                  </button>
                )}

                  </>
                )}
              </>
            )}

            {tab === 'places' && (
              <Places
                chronicle={chronicle}
                landmarks={landmarks}
                maps={maps}
                onJourney={(id) => {
                  setRoadTarget(id);
                  setTab('journey');
                }}
                pictureIds={[...bestiary.flatMap((b) => (b.picture ? [b.picture] : [])), ...cultures.flatMap((c) => (c.picture ? [c.picture] : [])), ...patrons.flatMap((p) => (p.picture ? [p.picture] : []))]}
                dicePack={activeDicePack}
                onApply={handleLandmarkApply}
                patrons={patrons}
                tales={tales}
                onBeginCombat={(c) => void handleBeginCombat(c)}
                onImportPacks={(files) => void handleImportPacks(files)}
                fightUnderWay={activeCombat?.status === 'in-progress' ? activeCombat.name : null}
                onOpenBattle={() => setTab('combat')}
                combats={combats}
              />
            )}

            {tab === 'oracle' && (
              <>
                <div className="view-intro">
                  <h2>Oracle</h2>
                  <p>Ask a yes/no question, or roll on any table — yours or the shipped skeletons.</p>
                </div>
                <OraclePanel diceInputMode={chronicle.diceInputMode} onLog={handleOracleLog} />
                <LorePanel loreTables={loreTables} onUpdate={handleUpdateLoreTable} onLog={handleLoreRollLog} />
                <TableRoller
                  tables={oracleTables}
                  onLog={handleTableRollLog}
                  onUpdateTable={handleUpdateTable}
                />
                <TableEditor
                  tables={oracleTables}
                  onCreate={handleCreateTable}
                  onUpdate={handleUpdateTable}
                  onDelete={handleDeleteTable}
                  onImportPacks={(files) => void handleImportPacks(files)}
                />
              </>
            )}

            {tab === 'journey' && (
              <Road
                chronicle={chronicle}
                landmarks={landmarks}
                maps={maps}
                oracleTables={oracleTables}
                dicePack={activeDicePack}
                onApply={(next, entries) => void handleLandmarkApply(next, entries)}
                onGoToPlaces={() => setTab('places')}
                target={roadTarget}
                onImportPacks={(files) => void handleImportPacks(files)}
              />
            )}
            {tab === 'combat' && practising && activeHero && (
              <PracticeFight
                chronicle={chronicle}
                hero={activeHero}
                dicePack={activeDicePack}
                pictures={maps}
                cultures={cultures}
                bestiary={bestiary}
                onClose={() => setPractising(false)}
              />
            )}
            {tab === 'combat' && !practising && (
              <Battle
                chronicle={chronicle}
                combat={activeCombat}
                bestiary={bestiary}
                log={log.filter((e) => activeCombat && e.journeyId === activeCombat.id)}
                dicePack={activeDicePack}
                onBegin={handleBeginCombat}
                onApply={({ chronicle: c, combat, entries }) => void handleCombatApply({ chronicle: c, combat, logEntries: entries })}
                onDismiss={() => {
                  setActiveCombatId(null);
                  // A fight at a landmark is part of the visit: carry on there.
                  if (activeVisitPlace) setTab('places');
                }}
                returnTo={activeVisitPlace}
                onOpenPlaces={() => setTab('places')}
                pictures={maps}
                cultures={cultures}
                onPractice={activeHero ? () => setPractising(true) : undefined}
              />
            )}

            {tab === 'fellowship' &&
              (activeFellowshipPhase && activeFellowshipTemplate ? (
                <FellowshipRunner
                  chronicle={chronicle}
                  phase={activeFellowshipPhase}
                  template={activeFellowshipTemplate}
                  oracleTables={oracleTables}
                  log={log.filter((e) => e.journeyId === activeFellowshipPhase.id)}
                  proficiencies={creationRules?.proficiencies ?? []}
                  limits={milestoneLimits({
                    // Since the rest before this one began.
                    since: fellowshipPhases
                      .filter((p) => p.id !== activeFellowshipPhase.id && p.createdAt < activeFellowshipPhase.createdAt)
                      .reduce<string | null>((a, p) => (!a || p.createdAt > a ? p.createdAt : a), null),
                    combats,
                    visits: chronicle.landmarkVisits,
                    landmarks,
                    log,
                  })}
                  onApply={handleFellowshipApply}
                  onDismiss={() => setActiveFellowshipPhaseId(null)}
                  patrons={patrons}
                  landmarks={landmarks}
                  maps={maps}
                />
              ) : (
                <FellowshipPlanner
                  companySize={chronicle.company.length}
                  canRest={!!phase?.canRest}
                  stepTemplates={stepTemplates}
                  onBegin={(id, atHome) => void handleBeginFellowshipPhase(id, atHome)}
                  haven={chronicle.safeHaven?.name ?? null}
                  here={chronicle.currentLocation}
                />
              ))}

            {tab === 'chronicle' && (
              <>
                <div className="view-intro">
                  <h2>{chronicle.name ? `The Red Book of ${chronicle.name}` : 'The Red Book'}</h2>
                  <p>The campaign as it happened — filter it, write in it, take it with you.</p>
                </div>
                <ChroniclePanel
                  chronicle={chronicle}
                  log={log}
                  journeys={journeys}
                  fellowshipPhases={fellowshipPhases}
                  combats={combats}
                  onAddProse={handleAddProse}
                  onStartSession={handleStartSession}
                />
              </>
            )}

            {tab === 'templates' && (
              <>
                <div className="view-intro">
                  <h2>Setup</h2>
                  <p>Your campaign, how you like to play (dice, optional rules, your own dice art), your data, and starting a new campaign.</p>
                </div>
                <CampaignCard
                  chronicle={chronicle}
                  entries={log.length}
                  canChooseHome={maps.some((m) => (m.havens?.length ?? 0) > 0)}
                  canChoosePatron={patrons.length > 0}
                  onRename={(name) => void handleRenameCampaign(name)}
                  onGoToPlaces={() => setTab('places')}
                />
                {dataCard}
                <section className="roll-panel setup-look">
                  <h3>Look</h3>
                  <ThemePicker />
                </section>
                <section className="roll-panel setup-dice">
                  <h3>Dice</h3>
                  <label className="make-field">
                    <span className="label-caps">Who rolls</span>
                    <select value={chronicle.diceInputMode} onChange={(e) => void handleDiceModeChange(e.target.value as DiceInputMode)}>
                      <option value="app-rolls">The app rolls everything</option>
                      <option value="player-rolls">I roll my own dice, and tap what they show</option>
                      <option value="hybrid">Hybrid: I roll the Feat die, the app rolls the rest</option>
                    </select>
                  </label>
                  <p className="make-hint">
                    {chronicle.company.length === 1
                      ? 'Playing alone, target numbers are 18 minus the Attribute (Strider Mode); with a company, 20 minus it.'
                      : 'With a company, target numbers are 20 minus the Attribute; a lone hero uses 18 (Strider Mode).'}
                  </p>
                </section>
                <EyePanel
                  state={chronicle.eyeAwareness ?? createEyeAwareness()}
                  onChange={handleEyeChange}
                  onRevelation={handleRevelation}
                />
                {!FOCUS_ON_CREATION && (
                  <StepTemplateEditor
                    templates={stepTemplates}
                    oracleTables={oracleTables}
                    onCreate={handleCreateStepTemplate}
                    onUpdate={handleUpdateStepTemplate}
                    onDelete={handleDeleteStepTemplate}
                  />
                )}
                <NewCampaign
                  chronicle={chronicle}
                  log={log}
                  havenMap={maps.find((m) => (m.havens?.length ?? 0) > 0) ?? null}
                  patrons={patrons}
                  onExport={handleExport}
                  onConfirm={(choices) => void handleNewCampaign(choices)}
                />
                <DicePackEditor
                  packs={dicePacks}
                  activePackId={activeDicePackId}
                  onCreate={handleCreateDicePack}
                  onUpdate={handleUpdateDicePack}
                  onDelete={handleDeleteDicePack}
                  onSetActive={handleSetActiveDicePack}
                />
              </>
            )}
          </div>
        )}

        <footer className="app-footer">
          <span className="disclaimer">
            Unofficial fan-made tool · not affiliated with or endorsed by the publishers of{' '}
            <em>The One Ring</em>
          </span>
          <BuildInfo />
        </footer>
      </main>
    </>
  );
}

/** The hero the last removal took, if the log kept them whole and they have not come back. */
function lastRemovedHero(log: LogEntry[], chronicle: Chronicle): Hero | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.type !== 'company-change' || e.payload.action !== 'remove') continue;
    const hero = e.payload.hero as Hero | undefined;
    return hero && !chronicle.company.some((h) => h.id === hero.id) ? hero : null;
  }
  return null;
}
