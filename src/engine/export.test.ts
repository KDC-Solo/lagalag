import { beforeEach, describe, expect, it } from 'vitest';
import { createChronicle } from './chronicle.ts';
import { createLoreTable, updateLoreCell } from './loreTable.ts';
import { createDicePack, setPackFace } from './dicePack.ts';
import { createCombat, foeFromTemplate } from './combat.ts';
import { createFellowshipPhase } from './fellowshipPhase.ts';
import { createJourney, saveAsRoute } from './journey.ts';
import { createLogEntry } from './log.ts';
import { createOracleTable } from './oracleTable.ts';
import { createStepTemplate } from './stepTemplate.ts';
import {
  appendLogEntry,
  clearAll,
  getAllCombats,
  getAllFellowshipPhases,
  getAllJourneys,
  getAllLogEntries,
  getAllDicePacks,
  getAllLoreTables,
  getAllOracleTables,
  getAllRoutes,
  getAllStepTemplates,
  getChronicle,
  putChronicle,
  putCombat,
  putFellowshipPhase,
  putJourney,
  putDicePack,
  putLoreTable,
  putOracleTable,
  putRoute,
  putStepTemplate,
} from './persistence.ts';
import { exportState, importState, ImportError, parseStateEnvelope, serializeState } from './export.ts';

beforeEach(async () => {
  await clearAll();
});

function seedJourneyContent() {
  const table = createOracleTable({ name: 'Lore Table', rollExpression: '1d12' });
  const template = createStepTemplate('Standard Leg');
  const journey = createJourney({
    origin: 'Bree',
    destination: 'Rivendell',
    season: 'winter',
    waypoints: [{ name: 'Weathertop', distance: 3, terrain: 'hills' }],
    stepTemplateId: template.id,
  });
  const route = saveAsRoute(journey, 'Winter path');
  const fellowshipPhase = createFellowshipPhase({
    year: 2954,
    location: 'Bree',
    stepTemplateId: template.id,
    heroIds: ['h1'],
  });
  const combat = createCombat({ name: 'Ambush', heroIds: ['h1'], foes: [foeFromTemplate({ id: 'o', name: 'Orc', attributeLevel: 3, endurance: 12, might: 1, hate: 2, parry: 0, armour: 1, attacks: [], fellAbilities: '', sourceReference: '' })] });
  const loreTable = updateLoreCell(createLoreTable(), '4', 2, 'focus', 'Journey');
  const dicePack = setPackFace(createDicePack('Hand-inked'), 'feat-rune', 'data:image/png;base64,iVBORw0KGgo=');
  return { table, template, journey, route, fellowshipPhase, combat, loreTable, dicePack };
}

describe('exportState', () => {
  it('refuses to export when nothing has been created yet', async () => {
    await expect(exportState()).rejects.toThrow('No chronicle to export');
  });

  it('bundles the current chronicle, log, oracle tables, step templates, journeys, routes, fellowship phases, and combats', async () => {
    const chronicle = createChronicle();
    await putChronicle(chronicle);
    const entry = createLogEntry({ type: 'system' });
    await appendLogEntry(entry);
    const { table, template, journey, route, fellowshipPhase, combat, loreTable, dicePack } = seedJourneyContent();
    await putOracleTable(table);
    await putStepTemplate(template);
    await putJourney(journey);
    await putRoute(route);
    await putFellowshipPhase(fellowshipPhase);
    await putCombat(combat);
    await putLoreTable(loreTable);
    await putDicePack(dicePack);

    const envelope = await exportState();
    expect(envelope.format).toBe('lagalag');
    expect(envelope.chronicle).toEqual(chronicle);
    expect(envelope.log).toEqual([entry]);
    expect(envelope.oracleTables).toEqual([table]);
    expect(envelope.stepTemplates).toEqual([template]);
    expect(envelope.journeys).toEqual([journey]);
    expect(envelope.routes).toEqual([route]);
    expect(envelope.fellowshipPhases).toEqual([fellowshipPhase]);
    expect(envelope.combats).toEqual([combat]);
    expect(envelope.loreTables).toEqual([loreTable]);
    expect(envelope.dicePacks).toEqual([dicePack]);
  });
});

describe('parseStateEnvelope', () => {
  it('rejects invalid JSON', () => {
    expect(() => parseStateEnvelope('not json')).toThrow(ImportError);
  });

  it('rejects a file that is not a Lagalag export', () => {
    expect(() => parseStateEnvelope(JSON.stringify({ hello: 'world' }))).toThrow(ImportError);
  });

  it('rejects a schema version newer than this app supports', () => {
    const future = { format: 'lagalag', schemaVersion: 999, chronicle: {}, log: [] };
    expect(() => parseStateEnvelope(JSON.stringify(future))).toThrow(/newer version/);
  });
});

describe('export/import round trip', () => {
  it('restores identical chronicle, log, oracle tables, step templates, journeys, routes, fellowship phases, and combats', async () => {
    const chronicle = { ...createChronicle(), currentYear: 2953, currentLocation: 'Bree' };
    await putChronicle(chronicle);
    const entries = [
      createLogEntry({ type: 'roll', heroId: 'h1' }),
      createLogEntry({ type: 'prose', prose: 'The road goes ever on.' }),
    ];
    for (const e of entries) await appendLogEntry(e);
    const { table, template, journey, route, fellowshipPhase, combat, loreTable, dicePack } = seedJourneyContent();
    await putOracleTable(table);
    await putStepTemplate(template);
    await putJourney(journey);
    await putRoute(route);
    await putFellowshipPhase(fellowshipPhase);
    await putCombat(combat);
    await putLoreTable(loreTable);
    await putDicePack(dicePack);

    const json = serializeState(await exportState());

    await clearAll();
    expect(await getChronicle()).toBeUndefined();

    await importState(json);

    expect(await getChronicle()).toEqual(chronicle);
    const restoredLog = await getAllLogEntries();
    expect(restoredLog.map((e) => e.id).sort()).toEqual(entries.map((e) => e.id).sort());
    expect(await getAllOracleTables()).toEqual([table]);
    expect(await getAllStepTemplates()).toEqual([template]);
    expect(await getAllJourneys()).toEqual([journey]);
    expect(await getAllRoutes()).toEqual([route]);
    expect(await getAllFellowshipPhases()).toEqual([fellowshipPhase]);
    expect(await getAllCombats()).toEqual([combat]);
    expect(await getAllLoreTables()).toEqual([loreTable]);
    expect(await getAllDicePacks()).toEqual([dicePack]);
  });

  it('replaces existing state rather than merging with it', async () => {
    await putChronicle(createChronicle());
    await appendLogEntry(createLogEntry({ type: 'system' }));
    const json = serializeState(await exportState());

    // Simulate a different local campaign in progress...
    await clearAll();
    const other = createChronicle();
    await putChronicle(other);
    await appendLogEntry(createLogEntry({ type: 'system' }));
    await appendLogEntry(createLogEntry({ type: 'system' }));

    // ...importing replaces it wholesale, not merges.
    await importState(json);
    expect(await getChronicle()).not.toEqual(other);
    expect(await getAllLogEntries()).toHaveLength(1);
  });
  it('leaves the campaign on the device untouched when the backup has a bad part', async () => {
    const here = createChronicle();
    await putChronicle(here);
    await appendLogEntry(createLogEntry({ type: 'system' }));
    const backup = JSON.parse(serializeState(await exportState()));
    backup.chronicle = createChronicle();
    backup.log = [];
    backup.landmarks = [{ id: 'broken', name: 'A landmark with nothing in it' }];

    await expect(importState(JSON.stringify(backup))).rejects.toThrow();
    expect(await getChronicle()).toEqual(here);
    expect(await getAllLogEntries()).toHaveLength(1);
  });

  it('leaves the campaign untouched when a write fails part-way', async () => {
    const here = createChronicle();
    await putChronicle(here);
    const entry = createLogEntry({ type: 'system' });
    await appendLogEntry(entry);
    const backup = JSON.parse(serializeState(await exportState()));
    backup.chronicle = createChronicle();
    // The same log entry twice: the log only adds, so the second write fails.
    backup.log = [entry, entry];

    await expect(importState(JSON.stringify(backup))).rejects.toThrow();
    expect(await getChronicle()).toEqual(here);
    expect(await getAllLogEntries()).toEqual([entry]);
  });
});
