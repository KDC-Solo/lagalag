import { useMemo, useState } from 'react';
import { changeResource, recordSkillRoll, spendHopeIfUsed } from '../engine/actions.ts';
import { woundSeverity } from '../engine/combat.ts';
import { rollFeatDie, rollSuccessDie, type FavourMode, type FeatDieFace, type SkillRollResult } from '../engine/dice.ts';
import { adjustEyeScore, eyeIncreaseForRoll } from '../engine/eyeAwareness.ts';
import { hexAt, hexCentre, hexCorners, hexKey, landAt, perilousAt, sameHex, shortestPath, type Hex, type HexGrid, type Land } from '../engine/hexGrid.ts';
import { shadowGain, type Landmark } from '../engine/landmark.ts';
import { createLogEntry } from '../engine/log.ts';
import type { OracleTable } from '../engine/oracleTable.ts';
import {
  currentHex, eventOutcome, eventTypeFor, fatigueAtEnd, favourForLand, heroesInRole, hexesLeft, journeyDays, JOURNEY_EVENTS, march,
  pathSummary, ROLE_LABEL, ROLE_TEACH, roleProblems, rollEvent, settleEvent, startJourney,
  type EventSkill, type JourneyRole, type RoadJourney,
} from '../engine/road.ts';
import type { Chronicle, Hero, LogEntry, Season } from '../engine/types.ts';
import type { DicePack } from '../engine/dicePack.ts';
import type { WorldMap } from '../engine/worldMap.ts';
import { FeatChip, SuccessChip } from './DieChips.tsx';
import { SafeHavenPrompt } from './SafeHaven.tsx';
import { RollPanel } from './RollPanel.tsx';
import { WorldMapView } from './WorldMapView.tsx';

interface Props {
  chronicle: Chronicle;
  landmarks: Landmark[];
  maps: WorldMap[];
  oracleTables: OracleTable[];
  dicePack: DicePack | null;
  onApply: (next: Chronicle, entries: LogEntry[]) => void;
  onGoToPlaces: () => void;
  /** A landmark to plan the journey to (from Places' "Journey there"). */
  target?: string | null;
}

const LAND_WORDS: Record<Land, string> = {
  border: 'a Border Land', wild: 'a Wild Land', dark: 'a Dark Land', impassable: 'impassable ground', sea: 'water', off: 'off the map',
};
const FAVOUR_WORDS: Record<FavourMode, string> = {
  favoured: 'Border Land: the Loremaster rolls two Feat dice and keeps the better.',
  normal: 'Wild Land: one Feat die.',
  'ill-favoured': 'Dark Land: two Feat dice, and the worse is kept.',
};
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

const rank = (f: FeatDieFace) => (f === 'eye' ? 0 : f === 'rune' ? 11 : f);
function loremasterFeat(mode: FavourMode): FeatDieFace {
  if (mode === 'normal') return rollFeatDie();
  const a = rollFeatDie();
  const b = rollFeatDie();
  return (mode === 'favoured' ? rank(a) >= rank(b) : rank(a) <= rank(b)) ? a : b;
}

/**
 * Journeys (core rules p.109-115; Strider Mode p.16-19 for a lone hero): plan
 * a path over the map's hex grid, then march it, meeting events as the
 * Guide's Travel rolls decide, and count the cost at the end.
 */
export function Road({ chronicle, landmarks, maps, oracleTables, dicePack, onApply, onGoToPlaces, target }: Props) {
  const world = maps.find((m) => m.hexGrid && m.id === chronicle.mapMarker?.map) ?? maps.find((m) => m.hexGrid) ?? null;
  if (!world || !world.hexGrid) {
    return (
      <section className="road">
        <header className="places-head">
          <h2>The Road</h2>
          <p className="make-teach">
            Journeys are counted in <b>hexes</b> of 20 miles on a hex map, and the land each hex lies in (Border, Wild or Dark)
            colours what happens there. Load your <b>map pack</b> with the journey grid (built from your own Loremaster map) to
            plan a journey here.
          </p>
        </header>
      </section>
    );
  }
  const j = chronicle.road ?? null;
  return j ? (
    <Journey chronicle={chronicle} journey={j} map={world} grid={world.hexGrid} landmarks={landmarks} oracleTables={oracleTables} dicePack={dicePack} onApply={onApply} onGoToPlaces={onGoToPlaces} />
  ) : (
    <Planner key={target ?? 'free'} chronicle={chronicle} map={world} grid={world.hexGrid} landmarks={landmarks} onApply={onApply} target={target ?? null} />
  );
}

// ── Planning ───────────────────────────────────────────────────────────

function Planner({ chronicle, map, grid, landmarks, onApply, target }: { chronicle: Chronicle; map: WorldMap; grid: HexGrid; landmarks: Landmark[]; onApply: Props['onApply']; target: string | null }) {
  const aspect = map.width / map.height;
  const marker = chronicle.mapMarker?.map === map.id ? chronicle.mapMarker : null;
  const [start, setStart] = useState<Hex | null>(marker ? hexAt(grid, marker.x, marker.y, aspect) : null);
  const [dest, setDest] = useState<{ hex: Hex; name: string; landmarkId?: string } | null>(() => {
    if (target === 'home') return homeDest();
    const l = landmarks.find((x) => x.id === target);
    const h = l?.mapPosition?.map === map.id ? hexAt(grid, l.mapPosition.x, l.mapPosition.y, aspect) : null;
    return l && h ? { hex: h, name: l.name, landmarkId: l.id } : null;
  });
  function homeDest() {
    const home = chronicle.safeHaven;
    const h = home?.map === map.id ? hexAt(grid, home.x, home.y, aspect) : null;
    return home && h ? { hex: h, name: home.name } : null;
  }
  const [via, setVia] = useState<Hex[]>([]);
  const [mode, setMode] = useState<'start' | 'dest' | 'via'>(start ? 'dest' : 'start');
  const [season, setSeason] = useState<Season>(chronicle.season);
  const [mounted, setMounted] = useState(false);
  const [forced, setForced] = useState(false);
  const [hard, setHard] = useState(0);
  const heroes = chronicle.company;
  const [roles, setRoles] = useState<Record<string, JourneyRole[]>>(() => suggestRoles(heroes));

  const path = useMemo(() => (start && dest ? shortestPath(grid, start, dest.hex, via) : null), [grid, start, dest, via]);
  const summary = path ? pathSummary(grid, path) : null;
  const solo = heroes.length === 1;
  const problems = solo ? [] : roleProblems(roles, heroes.map((h) => h.id));

  function tap(p: { x: number; y: number }) {
    const h = hexAt(grid, p.x, p.y, aspect);
    if (!h) return;
    if (mode === 'start') {
      setStart(h);
      setMode('dest');
    } else if (mode === 'via') setVia((v) => (v.some((x) => sameHex(x, h)) ? v.filter((x) => !sameHex(x, h)) : [...v, h]));
    else setDest({ hex: h, name: describeHex(grid, h, landmarks, map.id, aspect) });
  }
  function pin(id: string) {
    const l = landmarks.find((x) => x.id === id);
    if (!l?.mapPosition || mode === 'start') return;
    const h = hexAt(grid, l.mapPosition.x, l.mapPosition.y, aspect);
    if (h) setDest({ hex: h, name: l.name, landmarkId: l.id });
  }

  function begin() {
    if (!start || !dest || !path) return;
    const j = startJourney({
      map: map.id, from: start, path, destination: dest.name, landmarkId: dest.landmarkId, season, mounted, forcedMarch: forced,
      hardHexes: hard, heroIds: heroes.map((h) => h.id), roles,
    });
    const at = hexCentre(grid, start, aspect);
    const entry = createLogEntry({
      type: 'prose',
      journeyId: j.id,
      prose: `The company sets out for ${dest.name}: ${path.length} hexes, some ${path.length * grid.mileage} miles${solo ? '' : `, ${guideName(j, heroes)} guiding`}.`,
    });
    onApply({ ...chronicle, season, road: j, mapMarker: { map: map.id, x: at.x, y: at.y } }, [entry]);
  }

  const overlay = (
    <>
      {path?.map((h) => <polygon key={hexKey(h)} className="hex path" points={pts(grid, h, aspect)} />)}
      {summary?.perilous.flatMap((p) => grid.perilous.find((a) => a.name === p.name)!.hexes).map((h) => (
        <polygon key={`p${hexKey(h)}`} className="hex peril" points={pts(grid, h, aspect)} />
      ))}
      {via.map((h) => <polygon key={`v${hexKey(h)}`} className="hex via" points={pts(grid, h, aspect)} />)}
      {start && <polygon className="hex start" points={pts(grid, start, aspect)} />}
      {dest && <polygon className="hex end" points={pts(grid, dest.hex, aspect)} />}
    </>
  );

  return (
    <section className="road">
      <header className="places-head">
        <h2>The Road</h2>
        <p className="make-teach">
          A journey is counted in <b>hexes</b>, each about 20 miles. Choose where you are going: the app finds the shortest way
          on foot, around mountains and water. Then your <b>Guide</b> rolls <b>Travel</b> again and again: each roll says how far
          you get before something happens on the road. What happens depends on the land: kinder in a <b>Border Land</b>, crueller
          in a <b>Dark Land</b>. Tiredness (<b>Fatigue</b>) builds up as you go, and is counted when you arrive.
        </p>
      </header>

      <SafeHavenPrompt
        chronicle={chronicle}
        map={map}
        onApply={(next) => {
          const h = hexAt(grid, next.mapMarker!.x, next.mapMarker!.y, aspect);
          if (h) {
            setStart(h);
            setMode('dest');
          }
          onApply(next, [
            createLogEntry({
              type: 'prose',
              prose: chronicle.mapMarker
                ? `${next.safeHaven!.name} becomes the company's home.`
                : `The story begins at ${next.safeHaven!.name}, the company's safe haven.`,
            }),
          ]);
        }}
      />
      <WorldMapView map={map} landmarks={landmarks} visits={chronicle.landmarkVisits} here={marker} overlay={overlay} onTap={tap} onPin={pin} />

      <div className="road-panel">
        <div className="toolbar subtle">
          <button className={mode === 'start' ? 'primary' : ''} onClick={() => setMode('start')}>
            {start ? 'Change where you start' : 'Tap where you start'}
          </button>
          <button className={mode === 'dest' ? 'primary' : ''} onClick={() => setMode('dest')} disabled={!start}>
            Choose where you are going
          </button>
          <button className={mode === 'via' ? 'primary' : ''} onClick={() => setMode('via')} disabled={!dest}>
            Bend the route through a hex
          </button>
          {chronicle.safeHaven && (
            <button className="ghost" disabled={!start} onClick={() => setDest(homeDest())}>
              Head home to {chronicle.safeHaven.name}
            </button>
          )}
          {via.length > 0 && (
            <button className="ghost" onClick={() => setVia([])}>
              Straighten it again
            </button>
          )}
        </div>
        <p className="make-hint">
          {mode === 'start'
            ? 'Tap the hex where the company is now.'
            : mode === 'via'
              ? 'Tap hexes to take the road through them (to cross a river at a ford, say). Tap one again to drop it.'
              : 'Tap a landmark pin, or any hex, to go there.'}
        </p>

        {dest && !path && <p className="make-hint">There is no way there on foot from here.</p>}
        {path && summary && (
          <>
            <h3>To {dest!.name}</h3>
            <ul className="road-facts">
              <li><b>{path.length}</b> hexes, about <b>{path.length * grid.mileage}</b> miles</li>
              {summary.border > 0 && <li>{summary.border} in Border Lands</li>}
              {summary.wild > 0 && <li>{summary.wild} in Wild Lands</li>}
              {summary.dark > 0 && <li>{summary.dark} in Dark Lands</li>}
            </ul>
            {summary.perilous.length > 0 && (
              <p className="make-teach">
                The way crosses {summary.perilous.map((p) => `${p.name} (peril ${p.rating})`).join(', ')}: a <b>perilous area</b>.
                Stepping into one stops the march, and you face as many events as its peril before you are through.
              </p>
            )}
            <div className="road-options">
              <label className="make-field">
                <span className="label-caps">Season</span>
                <select value={season} onChange={(e) => setSeason(e.target.value as Season)}>
                  {SEASONS.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                </select>
              </label>
              <label className="make-field">
                <span className="label-caps">Hard going</span>
                <input type="number" min={0} max={path.length} value={hard} onChange={(e) => setHard(Math.max(0, Number(e.target.value) || 0))} />
              </label>
              <label className="battle-check"><input type="checkbox" checked={mounted} onChange={(e) => setMounted(e.target.checked)} /> Everyone rides</label>
              <label className="battle-check"><input type="checkbox" checked={forced} onChange={(e) => setForced(e.target.checked)} /> Forced march</label>
            </div>
            <p className="make-hint">
              <b>Hard going:</b> how many of these hexes are hills, woods or marshes on the map; each adds a day. In autumn and
              winter a failed Travel roll gets you less far. Riding halves the days, but only on roads and good paths. A forced
              march halves them too, at 1 Fatigue a day for everyone.
            </p>
          </>
        )}
      </div>

      {path && !solo && (
        <div className="road-panel">
          <h3>Who does what</h3>
          <p className="make-teach">
            Every journey needs four jobs covered. There is exactly one <b>Guide</b>; one hero can do several of the other jobs.
            When something happens on the road, a die picks which job it falls on, and a hero doing that job makes the roll.
          </p>
          <table className="road-roles">
            <thead>
              <tr>
                <th />
                {(['guide', 'scout', 'look-out', 'hunter'] as const).map((r) => <th key={r} title={ROLE_TEACH[r]}>{ROLE_LABEL[r]}</th>)}
              </tr>
            </thead>
            <tbody>
              {heroes.map((h) => (
                <tr key={h.id}>
                  <td>{h.name}</td>
                  {(['guide', 'scout', 'look-out', 'hunter'] as const).map((r) => (
                    <td key={r}>
                      <input
                        type={r === 'guide' ? 'radio' : 'checkbox'}
                        name={r === 'guide' ? 'road-guide' : undefined}
                        aria-label={`${h.name}: ${ROLE_LABEL[r]}`}
                        checked={roles[h.id]?.includes(r) ?? false}
                        onChange={() => setRoles((cur) => toggleRole(cur, h.id, r))}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="road-facts">
            {(['guide', 'scout', 'look-out', 'hunter'] as const).map((r) => <li key={r}><b>{ROLE_LABEL[r]}:</b> {ROLE_TEACH[r]}</li>)}
          </ul>
          {problems.map((p) => <p key={p} className="make-hint">{p}</p>)}
        </div>
      )}

      {path && (
        <button className="primary" disabled={problems.length > 0 || path.length === 0} onClick={begin}>
          Set out for {dest!.name}
        </button>
      )}
    </section>
  );
}

/** A first suggestion: the best Traveller guides, and the other jobs go round,
 * each to the best at its skill among those with the fewest jobs so far. */
function suggestRoles(heroes: Hero[]): Record<string, JourneyRole[]> {
  if (heroes.length < 2) return {};
  const out: Record<string, JourneyRole[]> = Object.fromEntries(heroes.map((h) => [h.id, []]));
  const score = (h: Hero, skill: string) => (h.skills[skill] ?? 0) + (h.favouredSkills?.includes(skill) ? 0.5 : 0);
  const pick = (skill: string) =>
    [...heroes].sort((a, b) => out[a.id].length - out[b.id].length || score(b, skill) - score(a, skill))[0].id;
  out[[...heroes].sort((a, b) => score(b, 'Travel') - score(a, 'Travel'))[0].id].push('guide');
  const jobs: [JourneyRole, string][] = [['scout', 'Explore'], ['look-out', 'Awareness'], ['hunter', 'Hunting']];
  // The scarcest skill picks first, so a specialist is not used up on something else.
  jobs.sort(([, a], [, b]) => Math.max(...heroes.map((h) => score(h, b))) - Math.max(...heroes.map((h) => score(h, a))));
  for (const [role, skill] of jobs) out[pick(skill)].push(role);
  return out;
}

function toggleRole(cur: Record<string, JourneyRole[]>, heroId: string, role: JourneyRole): Record<string, JourneyRole[]> {
  const next = Object.fromEntries(Object.entries(cur).map(([id, rs]) => [id, [...rs]]));
  if (role === 'guide') for (const id of Object.keys(next)) next[id] = next[id].filter((r) => r !== 'guide');
  const mine = next[heroId] ?? [];
  next[heroId] = mine.includes(role) && role !== 'guide' ? mine.filter((r) => r !== role) : [...new Set([...mine, role])];
  return next;
}

function guideName(j: RoadJourney, heroes: Hero[]): string {
  const id = heroesInRole(j, 'guide')[0];
  return heroes.find((h) => h.id === id)?.name ?? 'the Guide';
}

function pts(g: HexGrid, h: Hex, aspect: number): string {
  return hexCorners(g, h, aspect).map((p) => `${p.x},${p.y}`).join(' ');
}

function describeHex(g: HexGrid, h: Hex, landmarks: Landmark[], mapId: string, aspect: number): string {
  const here = landmarks.find((l) => l.mapPosition?.map === mapId && sameHex(hexAt(g, l.mapPosition.x, l.mapPosition.y, aspect) ?? { c: -1, r: -1 }, h));
  if (here) return here.name;
  const area = perilousAt(g, h);
  return area ? area.name : `a place in ${LAND_WORDS[landAt(g, h)]}`;
}

// ── On the road ────────────────────────────────────────────────────────

interface JourneyProps {
  chronicle: Chronicle;
  journey: RoadJourney;
  map: WorldMap;
  grid: HexGrid;
  landmarks: Landmark[];
  oracleTables: OracleTable[];
  dicePack: DicePack | null;
  onApply: Props['onApply'];
  onGoToPlaces: () => void;
}

function Journey({ chronicle, journey: j, map, grid, landmarks, oracleTables, dicePack, onApply, onGoToPlaces }: JourneyProps) {
  const aspect = map.width / map.height;
  const heroes = chronicle.company;
  const hero = (id: string) => heroes.find((h) => h.id === id);
  const here = hexCentre(grid, currentHex(j), aspect);
  const days = journeyDays(j);

  function prose(text: string): LogEntry {
    return createLogEntry({ type: 'prose', prose: text, journeyId: j.id });
  }
  /** Raise the Eye of Mordor for a roll on the road (Strider Mode p.13), when tracked. */
  function withEye(c: Chronicle, result: SkillRollResult | null, shadowGained = 0): Chronicle {
    const eye = c.eyeAwareness;
    if (!eye?.enabled) return c;
    const up = eyeIncreaseForRoll({ eye: result?.eye ?? false, inCombat: false, shadowPointsGained: shadowGained });
    return up > 0 ? { ...c, eyeAwareness: adjustEyeScore(eye, up) } : c;
  }
  function save(next: RoadJourney, entries: LogEntry[], base: Chronicle = chronicle) {
    const at = hexCentre(grid, currentHex(next), aspect);
    onApply({ ...base, road: next, mapMarker: { map: map.id, x: at.x, y: at.y } }, entries);
  }

  const overlay = (
    <>
      {j.path.map((h, i) => <polygon key={hexKey(h)} className={`hex ${i < j.position ? 'walked' : 'path'}`} points={pts(grid, h, aspect)} />)}
      {j.path.length > 0 && <polygon className="hex end" points={pts(grid, j.path[j.path.length - 1], aspect)} />}
    </>
  );

  return (
    <section className="road">
      <header className="places-head">
        <p className="place-meta">The Road · {j.season[0].toUpperCase() + j.season.slice(1)} · {LAND_WORDS[landAt(grid, currentHex(j))]}</p>
        <h2>To {j.destination}</h2>
      </header>
      <WorldMapView map={map} landmarks={landmarks} visits={chronicle.landmarkVisits} here={{ map: map.id, ...here }} hereLabel="on the road" overlay={overlay} focusOn={here} />
      <ul className="road-facts">
        <li><b>{j.position}</b> of {j.path.length} hexes</li>
        <li>{j.events} {j.events === 1 ? 'event' : 'events'} so far</li>
        <li>about <b>{days}</b> {days === 1 ? 'day' : 'days'} in all</li>
        {heroes.map((h) => <li key={h.id} className="road-fatigue">{h.name}: {j.fatigue[h.id] ?? 0} Fatigue from the road</li>)}
      </ul>

      {j.shadowTests.length > 0 ? (
        <ShadowTests chronicle={chronicle} journey={j} dicePack={dicePack} onDone={(c, entries) => save({ ...j, shadowTests: j.shadowTests.slice(1) }, entries, c)} />
      ) : j.phase === 'march' ? (
        <March chronicle={chronicle} journey={j} grid={grid} dicePack={dicePack} hero={hero} onMarched={(next, result, entries) => save(next, entries, withEye(chronicle, result))} prose={prose} />
      ) : j.phase === 'event' ? (
        <Event chronicle={chronicle} journey={j} grid={grid} oracleTables={oracleTables} dicePack={dicePack} hero={hero} save={save} prose={prose} withEye={withEye} />
      ) : (
        <Arrival chronicle={chronicle} journey={j} map={map} grid={grid} landmarks={landmarks} dicePack={dicePack} onApply={onApply} prose={prose} onGoToPlaces={onGoToPlaces} />
      )}

      {j.phase !== 'arrival' && (
        <details className="make-more battle-end">
          <summary>Turn back, or stop here</summary>
          <p className="make-hint-plain">The journey ends where you stand. Fatigue from the road is kept.</p>
          <button
            onClick={() => {
              let c: Chronicle = { ...chronicle, road: null };
              for (const h of heroes) c = { ...c, company: c.company.map((x) => (x.id === h.id ? { ...x, resources: { ...x.resources, fatigue: x.resources.fatigue + (j.fatigue[h.id] ?? 0) } } : x)) };
              onApply(c, [prose(`The journey to ${j.destination} is broken off after ${j.position} hexes.`)]);
            }}
          >
            End the journey here
          </button>
        </details>
      )}
    </section>
  );
}

function March({ chronicle, journey: j, grid, dicePack, hero, onMarched, prose }: {
  chronicle: Chronicle; journey: RoadJourney; grid: HexGrid; dicePack: DicePack | null; hero: (id: string) => Hero | undefined;
  onMarched: (next: RoadJourney, result: SkillRollResult, entries: LogEntry[]) => void; prose: (t: string) => LogEntry;
}) {
  const guideId = j.solo ? chronicle.company[0].id : heroesInRole(j, 'guide')[0];
  const guide = hero(guideId);
  if (!guide) return <p className="make-hint">The Guide is no longer in the company.</p>;
  const failStep = j.season === 'spring' || j.season === 'summer' ? 2 : 1;
  return (
    <div className="road-panel">
      <h3>The marching test</h3>
      <p className="make-teach">
        {j.solo ? 'You roll' : <><b>{guide.name}</b>, the Guide, rolls</>} <b>Travel</b>. A success carries you <b>3 hexes, plus 1 for
        each 6</b>; a failure only {failStep} ({j.season}). If that reaches {j.destination} ({hexesLeft(j)} {hexesLeft(j) === 1 ? 'hex' : 'hexes'} left), you arrive
        with nothing on the way. Otherwise something happens where you stop.
      </p>
      <RollPanel
        key={`march-${j.position}-${j.events}`}
        hero={guide}
        companySize={chronicle.company.length}
        diceInputMode={chronicle.diceInputMode}
        dicePack={dicePack}
        skillOptions={{ Travel: guide.skills.Travel ?? 0 }}
        initialSkillName="Travel"
        oneShot
        onResolved={({ skillName, result, inputMode }) => {
          const next = march(grid, j, result.success, result.sixCount);
          const moved = next.position - j.position;
          const hope = spendHopeIfUsed(chronicle, guide.id, result, j.id);
          const text = next.phase === 'arrival'
            ? `The company reaches ${j.destination}.`
            : next.peril
              ? `After ${moved} ${moved === 1 ? 'hex' : 'hexes'} the way enters ${next.peril.name}: ${next.peril.remaining} ${next.peril.remaining === 1 ? 'event' : 'events'} wait there.`
              : `The company covers ${moved} ${moved === 1 ? 'hex' : 'hexes'}, and something happens on the road.`;
          onMarched(next, result, [recordSkillRoll(guide.id, skillName, result, inputMode, j.id), ...hope.entries, prose(text)]);
        }}
      />
    </div>
  );
}

function Event({ chronicle, journey: j, grid, oracleTables, dicePack, hero, save, prose, withEye }: {
  chronicle: Chronicle; journey: RoadJourney; grid: HexGrid; oracleTables: OracleTable[]; dicePack: DicePack | null;
  hero: (id: string) => Hero | undefined;
  save: (next: RoadJourney, entries: LogEntry[], base?: Chronicle) => void;
  prose: (t: string) => LogEntry;
  withEye: (c: Chronicle, r: SkillRollResult | null, shadow?: number) => Chronicle;
}) {
  const at = currentHex(j);
  const land = landAt(grid, at);
  const mode = favourForLand(land);
  const [chosenSkill, setChosenSkill] = useState<EventSkill>('Explore');
  const [terrain, setTerrain] = useState<'plain' | 'hard' | 'road'>('plain');
  const e = j.event;

  if (!e) {
    return (
      <div className="road-panel">
        <h3>{j.peril ? `In ${j.peril.name}` : 'On the road'}</h3>
        <p className="make-teach">
          {j.peril && <>A perilous area: {j.peril.remaining} {j.peril.remaining === 1 ? 'event' : 'events'} still to face here. </>}
          Something happens in {LAND_WORDS[land]}. The Loremaster rolls the Feat die to see what: {FAVOUR_WORDS[mode]} The higher the
          better: an Eye is the worst that can happen, a rune the best.
          {j.solo ? ' A Success die picks the details.' : ' A Success die picks which job it falls on.'}
        </p>
        <button
          className="primary"
          onClick={() => {
            const feat = loremasterFeat(mode);
            const sd = rollSuccessDie();
            const type = JOURNEY_EVENTS[eventTypeFor(feat)];
            const table = oracleTables.find((t) => t.name === type.detailTable);
            const row = table?.rows.find((r) => r.min !== undefined && r.max !== undefined && sd >= r.min && sd <= r.max);
            save(rollEvent(grid, j, feat, sd, j.solo ? (row?.text?.trim() || null) : null), []);
          }}
        >
          Roll for the event
        </button>
      </div>
    );
  }

  const rule = JOURNEY_EVENTS[e.type];
  const candidates = j.solo ? [chronicle.company[0].id] : heroesInRole(j, e.role!);
  const noteworthy = j.solo && !e.skill;
  const skill: EventSkill = e.skill ?? chosenSkill;

  function resolve(success: boolean, rollerId: string, result: SkillRollResult | null, rollEntries: LogEntry[]) {
    const out = eventOutcome(e!.type, success, j.solo);
    let c: Chronicle = chronicle;
    const entries: LogEntry[] = [...rollEntries];
    const targets = [rollerId];
    if (out.hopeAll) for (const h of c.company) {
      const r = changeResource(c, h.id, 'hope', out.hopeAll, c.diceInputMode, j.id);
      c = r.chronicle;
      entries.push(r.logEntry);
    }
    if (out.woundTarget) {
      const sev = woundSeverity(rollFeatDie());
      const t = c.company.find((h) => h.id === rollerId)!;
      const hurt: Hero = sev.kind === 'grievous' ? { ...t, wounded: true, dying: true } : sev.kind === 'severe' ? { ...t, wounded: true, injuryDays: sev.days } : { ...t, wounded: true };
      c = { ...c, company: c.company.map((h) => (h.id === t.id ? hurt : h)) };
      entries.push(prose(`${t.name} is Wounded: ${sev.kind === 'grievous' ? 'a grievous wound, and dying' : sev.kind === 'severe' ? `a severe injury, ${sev.days} days to mend` : 'a moderate injury'}.`));
    }
    const shadowTests = [
      ...(out.shadowAll ? c.company.map((h) => ({ heroId: h.id, points: out.shadowAll })) : []),
      ...(out.shadowTarget ? targets.map((id) => ({ heroId: id, points: out.shadowTarget })) : []),
    ];
    const name = hero(rollerId)?.name ?? 'The company';
    entries.push(prose(`${rule.label}${e!.peril ? ` in ${e!.peril}` : ''}: ${name} ${noteworthy && !result ? 'met it' : `rolled ${skill}`}, ${success ? 'and succeeded' : 'and failed'}. ${out.text}${e!.type === 'chance-meeting' && success ? ' Ask the Oracle who you meet.' : ''}`));
    const next = { ...settleEvent(j, out, targets), shadowTests };
    save(next, entries, withEye(c, result));
  }

  const roller = hero(candidates[0]);
  return (
    <div className="road-panel">
      <h3>{rule.label}</h3>
      <div className="road-event-dice">
        <FeatChip face={e.featDie} foe />
        <SuccessChip face={typeof e.successDie === 'number' ? e.successDie : 6} />
        <span>
          {e.peril ? `In ${e.peril}, ` : ''}in {LAND_WORDS[e.land]}.{' '}
          {j.solo ? (e.detail ? <i>{e.detail}</i> : 'The detail table for this event is still blank: imagine it, or ask the Oracle.') : <>It falls to the <b>{ROLE_LABEL[e.role!]}</b>: a roll of <b>{e.skill}</b>.</>}
        </span>
      </div>
      <p className="make-teach">
        {j.solo ? rule.solo : rule.company} Everyone gains <b>{rule.fatigue}</b> Fatigue{e.type === 'chance-meeting' ? ' (none, if the roll succeeds)' : ''}.
      </p>
      {noteworthy ? (
        <>
          <p className="make-teach">
            A <b>Noteworthy Encounter</b>: play it out as a scene of its own (rolls, a council, even a fight), asking the Oracle what
            you need to know. Then judge how it went, or settle it with one roll.
          </p>
          <div className="toolbar subtle">
            <button onClick={() => resolve(true, candidates[0], null, [])}>It went well</button>
            <button onClick={() => resolve(false, candidates[0], null, [])}>It went badly</button>
            <label className="make-field">
              <span className="label-caps">Or roll</span>
              <select value={chosenSkill} onChange={(ev) => setChosenSkill(ev.target.value as EventSkill)}>
                {(['Explore', 'Awareness', 'Hunting'] as const).map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
        </>
      ) : null}
      {roller && (
        <>
          <div className="toolbar subtle">
            <label className="make-field">
              <span className="label-caps">Where it happens</span>
              <select value={terrain} onChange={(ev) => setTerrain(ev.target.value as typeof terrain)}>
                <option value="plain">Open country</option>
                <option value="hard">Hard going: hills, woods, marsh (lose 1 die)</option>
                <option value="road">On a road (gain 1 die)</option>
              </select>
            </label>
          </div>
          {candidates.length > 1 && <p className="make-hint">{candidates.map((id) => hero(id)?.name).join(' or ')} can take it; one may support the other (core p.20).</p>}
          <RollPanel
            key={`event-${j.events}-${skill}`}
            hero={roller}
            companySize={chronicle.company.length}
            diceInputMode={chronicle.diceInputMode}
            dicePack={dicePack}
            skillOptions={{ [skill]: roller.skills[skill] ?? 0 }}
            initialSkillName={skill}
            successDiceDelta={terrain === 'hard' ? -1 : terrain === 'road' ? 1 : 0}
            oneShot
            onResolved={({ skillName, result, inputMode }) => {
              const hope = spendHopeIfUsed(chronicle, roller.id, result, j.id);
              resolve(result.success, roller.id, result, [recordSkillRoll(roller.id, skillName, result, inputMode, j.id), ...hope.entries]);
            }}
          />
        </>
      )}
    </div>
  );
}

function ShadowTests({ chronicle, journey: j, dicePack, onDone }: {
  chronicle: Chronicle; journey: RoadJourney; dicePack: DicePack | null;
  onDone: (c: Chronicle, entries: LogEntry[]) => void;
}) {
  const t = j.shadowTests[0];
  const h = chronicle.company.find((x) => x.id === t.heroId);
  if (!h) {
    return (
      <div className="road-panel">
        <button onClick={() => onDone(chronicle, [])}>That hero has left the company: go on</button>
      </div>
    );
  }
  return (
    <div className="road-panel">
      <h3>Shadow (Dread)</h3>
      <p className="make-teach">
        <b>{h.name}</b> gains {t.points} Shadow. A <b>Shadow test</b> can resist it: roll <b>Valour</b>. A success cancels 1 point,
        plus 1 for each 6. Shadow never rises above your maximum Hope.
      </p>
      <RollPanel
        key={`shadow-${h.id}-${j.shadowTests.length}`}
        hero={h}
        companySize={chronicle.company.length}
        diceInputMode={chronicle.diceInputMode}
        dicePack={dicePack}
        skillOptions={{ Valour: h.valour }}
        initialAttribute="heart"
        skillLabel="Shadow test"
        oneShot
        onResolved={({ skillName, result, inputMode }) => {
          const gain = shadowGain(t.points, result.success ? 1 + result.sixCount : 0, h.resources.shadow, h.resources.hopeMax || h.resources.hope);
          const hope = spendHopeIfUsed(chronicle, h.id, result, j.id);
          let c = hope.chronicle;
          const entries = [recordSkillRoll(h.id, skillName, result, inputMode, j.id), ...hope.entries];
          if (gain > 0) {
            const r = changeResource(c, h.id, 'shadow', gain, c.diceInputMode, j.id);
            c = r.chronicle;
            entries.push(r.logEntry);
          }
          const eye = c.eyeAwareness;
          const up = eye?.enabled ? eyeIncreaseForRoll({ eye: result.eye, inCombat: false, shadowPointsGained: gain }) : 0;
          if (eye && up > 0) c = { ...c, eyeAwareness: adjustEyeScore(eye, up) };
          onDone(c, entries);
        }}
      />
    </div>
  );
}

function Arrival({ chronicle, journey: j, map, grid, landmarks, dicePack, onApply, prose, onGoToPlaces }: {
  chronicle: Chronicle; journey: RoadJourney; map: WorldMap; grid: HexGrid; landmarks: Landmark[]; dicePack: DicePack | null;
  onApply: Props['onApply']; prose: (t: string) => LogEntry; onGoToPlaces: () => void;
}) {
  const heroes = chronicle.company;
  const [vigour, setVigour] = useState<Record<string, number>>({});
  const [rolls, setRolls] = useState<Record<string, { success: boolean; icons: number; entries: LogEntry[] }>>({});
  const days = journeyDays(j);
  const next = heroes.find((h) => !rolls[h.id]);
  const aspect = map.width / map.height;

  function finish() {
    let c: Chronicle = chronicle;
    const entries: LogEntry[] = [];
    const kept: string[] = [];
    for (const h of heroes) {
      const r = rolls[h.id];
      entries.push(...r.entries);
      const keep = fatigueAtEnd(j, h.id, j.mounted ? (vigour[h.id] ?? 0) : 0, r);
      kept.push(`${h.name} ${keep}`);
      if (keep > 0) {
        const res = changeResource(c, h.id, 'fatigue', keep, c.diceInputMode, j.id);
        c = res.chronicle;
        entries.push(res.logEntry);
      }
    }
    const l = landmarks.find((x) => x.id === j.landmarkId);
    const end = l?.mapPosition ?? { map: map.id, ...hexCentre(grid, j.path[j.path.length - 1] ?? j.from, aspect) };
    entries.push(prose(`The company arrives at ${j.destination} after ${days} ${days === 1 ? 'day' : 'days'} on the road. Fatigue kept: ${kept.join(', ')}.`));
    onApply({ ...c, road: null, mapMarker: end, currentLocation: j.destination }, entries);
    if (l) onGoToPlaces();
  }

  return (
    <div className="road-panel">
      <h3>Journey's end</h3>
      <p className="make-teach">
        You have reached <b>{j.destination}</b> after about <b>{days}</b> {days === 1 ? 'day' : 'days'}. The road's Fatigue now
        settles on you: {j.mounted ? 'a mount carries some of it (its Vigour), and ' : ''}each hero rolls <b>Travel</b>, and a success
        sheds 1 Fatigue, plus 1 for each 6. What is left goes on your sheet, and lifts by 1 for each long rest in a safe place.
      </p>
      {j.mounted && (
        <div className="road-options">
          {heroes.map((h) => (
            <label key={h.id} className="make-field">
              <span className="label-caps">{h.name}'s mount: Vigour</span>
              <input type="number" min={0} max={5} value={vigour[h.id] ?? 0} onChange={(e) => setVigour((v) => ({ ...v, [h.id]: Math.max(0, Number(e.target.value) || 0) }))} />
            </label>
          ))}
        </div>
      )}
      {next ? (
        <RollPanel
          key={`end-${next.id}`}
          hero={next}
          companySize={heroes.length}
          diceInputMode={chronicle.diceInputMode}
          dicePack={dicePack}
          skillOptions={{ Travel: next.skills.Travel ?? 0 }}
          initialSkillName="Travel"
          oneShot
          onResolved={({ skillName, result, inputMode }) =>
            setRolls((r) => ({ ...r, [next.id]: { success: result.success, icons: result.sixCount, entries: [recordSkillRoll(next.id, skillName, result, inputMode, j.id)] } }))
          }
        />
      ) : (
        <>
          <ul className="road-facts">
            {heroes.map((h) => (
              <li key={h.id}>
                {h.name}: keeps <b>{fatigueAtEnd(j, h.id, j.mounted ? (vigour[h.id] ?? 0) : 0, rolls[h.id])}</b> Fatigue
              </li>
            ))}
          </ul>
          <button className="primary" onClick={finish}>
            {j.landmarkId ? `Arrive, and go on at ${j.destination}` : 'End the journey'}
          </button>
        </>
      )}
    </div>
  );
}
