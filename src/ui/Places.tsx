import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { changeResource, recordSkillRoll, spendHopeIfUsed } from '../engine/actions.ts';
import { createCombat, foeFromTemplate, type Combat } from '../engine/combat.ts';
import { preferredFoeTactics } from './foeTacticsPref.ts';
import {
  attemptReveal,
  availableChoices,
  availableExits,
  availableReveals,
  chanceOutcome,
  chooseSituation,
  completeStep,
  councilAttempt,
  councilState,
  currentSituationId,
  setAsideSituation,
  currentStep,
  enterLocation,
  foeCount,
  rest,
  shadowGain,
  startVisit,
  type Landmark,
  type LandmarkVisit,
  type Reveal,
  type Step,
  landmarksByBook,
} from '../engine/landmark.ts';
import { createLogEntry } from '../engine/log.ts';
import type { Chronicle, Hero, LogEntry } from '../engine/types.ts';
import type { DicePack } from '../engine/dicePack.ts';
import { HomeLine, SafeHavenPrompt } from './SafeHaven.tsx';
import { PatronPanel } from './PatronPanel.tsx';
import { TalePanel } from './TalePanel.tsx';
import { chapterProgress, currentChapter, type Tale } from '../engine/tale.ts';
import type { Patron } from '../engine/patron.ts';
import { RollPanel } from './RollPanel.tsx';
import { ActorPicker } from './ActorPicker.tsx';
import { FeatChip } from './DieChips.tsx';
import { rollFeatDie, type FeatDieFace } from '../engine/dice.ts';
import { faceArt, featFaceKey } from '../engine/dicePack.ts';
import { chooseWorldMap, type WorldMap } from '../engine/worldMap.ts';
import { hexAt, shortestPath } from '../engine/hexGrid.ts';
import { WorldMapView } from './WorldMapView.tsx';
import { LandmarkSketch } from './LandmarkSketch.tsx';
import { actionKeys, visitChanges, type VisitChanges } from '../engine/visitChanges.ts';

interface Props {
  chronicle: Chronicle;
  landmarks: Landmark[];
  /** World maps from the player's own map (content packs). */
  maps: WorldMap[];
  /** Opens the Road with a journey planned to this landmark. */
  onJourney?: (landmarkId: string) => void;
  /** Ids of maps that are pictures (of foes, of folk), never the world map. */
  pictureIds?: string[];
  dicePack: DicePack | null;
  /** Save the chronicle (visits live on it) and append these entries. */
  onApply: (chronicle: Chronicle, entries: LogEntry[]) => Promise<void> | void;
  onBeginCombat: (combat: Combat) => void;
  onImportPacks: (files: File[]) => void;
  /** A fight is in progress on the Battle tab. */
  fightUnderWay?: string | null;
  /** Every fight, so a visit can tell when the one it began is over. */
  combats?: Combat[];
  onOpenBattle?: () => void;
  /** Patrons from the player's pack: who sends the company out, and the quest it is on. */
  patrons?: Patron[];
  /** Tales to follow, a chapter at a time (tale.ts). */
  tales?: Tale[];
}

const DANGER: Record<Landmark['landDanger'], { label: string; what: string }> = {
  border: { label: 'Border Land', what: 'Near to safety. Journey events here are kinder, and the Eye is slow to notice you.' },
  wild: { label: 'Wild Land', what: 'Far from help. Journeys here are harder, and the Eye notices sooner.' },
  dark: { label: 'Dark Land', what: "Under the Shadow's hand. Journeys here go badly, and the Eye is close." },
};

/**
 * Places from the player's own books, run as a Loremaster would: it says
 * what the heroes see, keeps the book's secrets until a roll earns them,
 * and springs what the book has waiting there. The player never reads the
 * landmark itself, only what a visit uncovers. When the heroes do
 * something the book never imagined, the Oracle answers, as in any
 * Strider Mode game.
 */
export function Places({ chronicle, landmarks, maps, dicePack, onApply, onBeginCombat, onImportPacks, fightUnderWay, onOpenBattle, combats = [], pictureIds = [], onJourney, patrons = [], tales = [] }: Props) {
  const visits = chronicle.landmarkVisits ?? [];
  const active = visits.find((v) => v.status === 'active') ?? null;
  const questTarget = chronicle.patron?.quest?.destination?.landmarkId ?? null;
  const talePanel = (
    <TalePanel
      chronicle={chronicle}
      tales={tales}
      landmarks={landmarks}
      combats={combats}
      dicePack={dicePack}
      onApply={(next, entries) => void onApply(next, entries)}
      onBeginCombat={onBeginCombat}
    />
  );
  // During a visit, the tale folds into a strip that opens when its chapter moves on.
  const taleAside = (() => {
    const state = chronicle.tale;
    const tale = state ? tales.find((t) => t.id === state.taleId) : undefined;
    const chapter = tale && state ? currentChapter(tale, state) : null;
    if (!chapter || !state) return null;
    const ready = chapterProgress(chapter, state, chronicle, combats).done;
    return (
      <details className="make-more tale-aside" open={ready} key={`${chapter.id}-${ready}`}>
        <summary>
          <span className="label-caps">Your tale</span> {chapter.title}
          {ready && <b> · it moves on: read on</b>}
        </summary>
        {talePanel}
      </details>
    );
  })();
  // The landmark the tale's chapter leads to, until the chapter is done.
  const taleTarget = (() => {
    const state = chronicle.tale;
    const tale = state ? tales.find((t) => t.id === state.taleId) : undefined;
    const chapter = tale && state ? currentChapter(tale, state) : null;
    if (!chapter || !state || chapterProgress(chapter, state, chronicle, combats).done) return null;
    return chapter.landmark ?? ('landmark' in chapter.until ? chapter.until.landmark : null);
  })();
  const landmark = active ? (landmarks.find((l) => l.id === active.landmarkId) ?? null) : null;

  function saveVisit(visit: LandmarkVisit, entries: LogEntry[] = [], base: Chronicle = chronicle) {
    const others = (base.landmarkVisits ?? []).filter((v) => v.id !== visit.id);
    return onApply({ ...base, landmarkVisits: [...others, visit] }, entries);
  }

  // How far each landmark is, in hexes along a walkable path, from where the company stands.
  const [choosing, setChoosing] = useState<string | null>(null);
  const [rollingFor, setRollingFor] = useState<string | null>(null);
  const distances = useMemo(() => {
    const map = maps.find((m) => m.hexGrid && m.id === chronicle.mapMarker?.map);
    const grid = map?.hexGrid;
    const marker = chronicle.mapMarker;
    const out = new Map<string, number | null>();
    if (!map || !grid || !marker) return out;
    const aspect = map.width / map.height;
    const from = hexAt(grid, marker.x, marker.y, aspect);
    if (!from) return out;
    for (const l of landmarks) {
      if (l.mapPosition?.map !== map.id) continue;
      const to = hexAt(grid, l.mapPosition.x, l.mapPosition.y, aspect);
      if (!to) continue;
      out.set(l.id, shortestPath(grid, from, to)?.length ?? null);
    }
    return out;
  }, [maps, landmarks, chronicle.mapMarker]);

  /** Arrive at a landmark: a new visit, or back to an old one. */
  function enter(l: Landmark, past: LandmarkVisit | undefined, entries: LogEntry[] = [], base: Chronicle = chronicle) {
    setChoosing(null);
    setRollingFor(null);
    const at = { ...base, currentLocation: l.name, mapMarker: l.mapPosition ?? base.mapMarker };
    if (past) return void saveVisit({ ...past, status: 'active' }, [...entries, prose(past, `The company returns to ${l.name}.`)], at);
    const v = startVisit(l);
    const here = l.locations.find((x) => x.id === v.location);
    void saveVisit(v, [...entries, prose(v, `The company comes to ${l.name}. ${here?.arrival ?? ''}`.trim())], at);
  }

  /** Going somewhere beyond the company's hex asks how, as Strider Mode p.16 does. */
  function goTo(l: Landmark, past: LandmarkVisit | undefined) {
    const d = distances.get(l.id);
    if (d === undefined || d === 0) enter(l, past);
    else setChoosing(l.id);
  }

  function prose(visit: LandmarkVisit, text: string): LogEntry {
    return createLogEntry({ type: 'prose', prose: text, journeyId: visit.id, heroId: chronicle.activeHeroId ?? undefined });
  }



  const worldMap = chooseWorldMap(maps, {
    markerMap: chronicle.mapMarker?.map,
    pinnedTo: landmarks.flatMap((l) => (l.mapPosition ? [l.mapPosition.map] : [])),
    notWorld: new Set([...landmarks.flatMap((l) => (l.sketchMap ? [l.sketchMap] : [])), ...pictureIds]),
  });
  const mapLoader = (
    <label className="pack-picker subtle">
      <span>Load a map pack…</span>
      <input
        type="file"
        accept="application/json,.json"
        multiple
        aria-label="Load a map pack"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          if (files.length) onImportPacks(files);
          e.target.value = '';
        }}
      />
    </label>
  );
  const worldPanel = worldMap ? (
    <section className="where-you-are" aria-label="Where you are">
      <h3>Where you are</h3>
      <WorldMapView
        map={worldMap}
        landmarks={landmarks}
        visits={visits}
        here={chronicle.mapMarker?.map === worldMap.id ? chronicle.mapMarker : null}
        onMove={(p) => void onApply({ ...chronicle, mapMarker: p }, [])}
      />
      <p className="make-hint">
        Drag to look around; pinch or use + and − to zoom. Pins are the places you have loaded (filled once you've been).
        Tap <b>Move us</b>, then the map, to show where the company is between places.
      </p>
    </section>
  ) : (
    <p className="make-hint">
      Have a map of the region from your books? Load a <b>map pack</b> made from your own copy, and Places shows where you are
      on it. {mapLoader}
    </p>
  );

  if (landmarks.length === 0) {
    return (
      <section className="places">
        <header className="places-head">
          <h2>Places</h2>
          <p className="make-teach">
            Your sourcebooks describe places, people and the trouble waiting there. Load a{' '}
            <b>landmark pack</b> made from your own books and Lagalag becomes your Loremaster for
            those places: it tells you what you see, keeps the book's secrets until you earn them,
            and springs what the book has waiting. You never need to read the landmark yourself.
          </p>
        </header>
        {worldMap && worldPanel}
        <label className="pack-picker">
          <span className="primary-like">Load a landmark pack…</span>
          <input
            type="file"
            accept="application/json,.json"
            multiple
            aria-label="Load a landmark pack"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              if (files.length) onImportPacks(files);
              e.target.value = '';
            }}
          />
        </label>
      </section>
    );
  }

  if (!active || !landmark) {
    return (
      <section className="places">
        <header className="places-head">
          <h2>Places</h2>
          <p className="make-teach">
            Places from your books. Go to one and Lagalag plays the Loremaster there: it describes
            what you find, keeps its secrets until a roll earns them, and brings on whatever waits
            there. When you try something the book never imagined, ask the <b>Oracle</b>, as Strider
            Mode does.
          </p>
        </header>
        {worldMap && (
          <SafeHavenPrompt
            chronicle={chronicle}
            map={worldMap}
            onApply={(next) =>
              void onApply(next, [
                createLogEntry({
                  type: 'prose',
                  prose: chronicle.mapMarker
                    ? `${next.safeHaven!.name} becomes the company's home.`
                    : `The story begins at ${next.safeHaven!.name}, the company's safe haven.`,
                }),
              ])
            }
          />
        )}
        {worldMap && (
          <HomeLine
            chronicle={chronicle}
            map={worldMap}
            onApply={(next) =>
              void onApply(next, [
                createLogEntry({
                  type: 'prose',
                  prose:
                    next.safeHaven?.name !== chronicle.safeHaven?.name
                      ? `${next.safeHaven!.name} becomes the company's home.`
                      : `The company goes home to ${next.currentLocation}.`,
                }),
              ])
            }
            onJourneyHome={onJourney ? () => onJourney('home') : undefined}
          />
        )}
        {talePanel}
        <PatronPanel chronicle={chronicle} patrons={patrons} landmarks={landmarks} maps={maps} onApply={(next, entries) => void onApply(next, entries)} />
        {worldPanel}
        {landmarksByBook(landmarks).map((shelf, _i, shelves) => (
          <details
            key={shelf.book}
            className="places-shelf"
            // One book: just show it. Several: open the ones you have already been to.
            open={shelves.length === 1 || shelf.landmarks.some((l) => l.id === questTarget || l.id === taleTarget || visits.some((v) => v.landmarkId === l.id))}
          >
            <summary>
              <span className="places-shelf-title">{shelf.book}</span>
              <span className="places-shelf-count">
                {shelf.landmarks.length} {shelf.landmarks.length === 1 ? 'place' : 'places'}
              </span>
            </summary>
            <div className="places-list">
              {shelf.landmarks.map((l) => {
                const past = visits.find((v) => v.landmarkId === l.id);
                return (
                  <article key={l.id} className={`place-card${questTarget === l.id || taleTarget === l.id ? ' is-quest' : ''}`}>
                    <h3>
                      {l.name}
                      {questTarget === l.id && <span className="badge quest-badge" title={chronicle.patron?.quest?.text}>Your quest leads here</span>}
                      {taleTarget === l.id && <span className="badge quest-badge">Your tale leads here</span>}
                    </h3>
                    <p className="place-meta">
                      {l.region && <>{l.region} · </>}
                      <span title={DANGER[l.landDanger].what}>{DANGER[l.landDanger].label}</span>
                      {distances.has(l.id) && <> · {distanceWords(distances.get(l.id)!)}</>}
                    </p>
                    {l.sourceReference && <p className="place-source">From {l.sourceReference}</p>}
                    {l.rumour && (
                      <blockquote className="place-rumour">
                        <span className="label-caps">What folk say</span>
                        <p>{l.rumour}</p>
                      </blockquote>
                    )}
                    <p className="make-hint">{DANGER[l.landDanger].what}</p>
                    {choosing === l.id ? (
                      <HowToGo
                        landmark={l}
                        hexes={distances.get(l.id) ?? null}
                        chronicle={chronicle}
                        dicePack={dicePack}
                        rolling={rollingFor === l.id}
                        onJourney={onJourney ? () => onJourney(l.id) : undefined}
                        onRoll={() => setRollingFor(l.id)}
                        onArrive={(entries, base) => enter(l, past, entries, base)}
                        onCancel={() => setChoosing(null)}
                      />
                    ) : (
                      <button className="primary" onClick={() => goTo(l, past)}>
                        {past ? 'Return to' : 'Go to'} {l.name}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </details>
        ))}
      </section>
    );
  }

  return (
    <VisitView
      combats={combats}
      fightUnderWay={fightUnderWay ?? null}
      onOpenBattle={onOpenBattle}
      maps={maps}
      worldMap={landmark.mapPosition ? (maps.find((m) => m.id === landmark.mapPosition!.map) ?? null) : null}
      landmarks={landmarks}
      chronicle={chronicle}
      landmark={landmark}
      visit={active}
      dicePack={dicePack}
      save={saveVisit}
      prose={prose}
      onApply={onApply}
      onBeginCombat={onBeginCombat}
      aside={taleAside}
    />
  );
}

function VisitView({
  combats,
  fightUnderWay,
  onOpenBattle,
  maps,
  worldMap,
  landmarks,
  chronicle,
  landmark,
  visit,
  dicePack,
  save,
  prose,
  onBeginCombat,
  aside,
}: {
  aside?: ReactNode;
  combats: Combat[];
  fightUnderWay: string | null;
  onOpenBattle?: () => void;
  maps: WorldMap[];
  worldMap: WorldMap | null;
  landmarks: Landmark[];
  chronicle: Chronicle;
  landmark: Landmark;
  visit: LandmarkVisit;
  dicePack: DicePack | null;
  save: (visit: LandmarkVisit, entries?: LogEntry[], base?: Chronicle) => Promise<void> | void;
  prose: (visit: LandmarkVisit, text: string) => LogEntry;
  onApply: (chronicle: Chronicle, entries: LogEntry[]) => Promise<void> | void;
  onBeginCombat: (combat: Combat) => void;
}) {
  const [trying, setTrying] = useState<Reveal | null>(null);
  /** A roll's consequence waits until the player has seen the dice. */
  const [pending, setPending] = useState<null | (() => void)>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // What the last action changed: said in words at the top, and the new
  // things themselves glow for a moment.
  const before = useRef({ visit, heroes: chronicle.company });
  // What could be done here before the latest scene began: the baseline new
  // actions are judged against (a move resets it, since everything is new).
  const idleActions = useRef(actionKeys(landmark, { ...visit, queue: [] }));
  const idleLocation = useRef(visit.location);
  const [diff, setDiff] = useState<VisitChanges | null>(null);
  const [freshActions, setFreshActions] = useState<Set<string>>(new Set());
  const [diffNo, setDiffNo] = useState(0);
  const changesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = before.current;
    if (prev.visit === visit && prev.heroes === chronicle.company) return;
    before.current = { visit, heroes: chronicle.company };
    const d = visitChanges(landmark, prev, { visit, heroes: chronicle.company });
    // New things to do are judged between two moments the company was free
    // to act, not against the middle of a scene, when there are none.
    let fresh = new Set<string>();
    if (visit.location !== idleLocation.current) {
      idleActions.current = actionKeys(landmark, { ...visit, queue: [] });
      idleLocation.current = visit.location;
    }
    if (visit.queue.length === 0) {
      const keys = actionKeys(landmark, visit);
      fresh = new Set([...keys].filter((k) => !idleActions.current.has(k)));
      idleActions.current = keys;
    }
    setFreshActions(fresh);
    setDiff(d.changes.length || d.learned.size || d.met.size || d.places.size || fresh.size ? d : null);
    setDiffNo((n) => n + 1);
  }, [visit, chronicle.company, landmark]);
  useEffect(() => {
    if (diff?.changes.length) changesRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [diff]);
  const fresh = (on: boolean | undefined) => (on ? ' fresh' : '');
  // Folded away once read; anything new opens them again.
  const [peopleOpen, setPeopleOpen] = useState(true);
  const [flippedLore, setFlippedLore] = useState<Set<string>>(() => new Set());
  const [openPeople, setOpenPeople] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (diff?.learned.size) setFlippedLore(new Set());
    if (diff?.met.size) {
      setPeopleOpen(true);
      setOpenPeople((o) => new Set([...o, ...diff.met]));
    }
  }, [diff]);
  const here = landmark.locations.find((l) => l.id === visit.location);
  const step = currentStep(visit);
  const hero = chronicle.company.find((h) => h.id === chronicle.activeHeroId) ?? chronicle.company[0];
  const learned = visit.revealed
    .map((id) => landmark.reveals.find((r) => r.id === id))
    .filter((r): r is Reveal => !!r);
  const people = visit.peopleMet.map((id) => landmark.people.find((p) => p.id === id)).filter(Boolean);

  function go(to: string, label: string) {
    const next = enterLocation(landmark, visit, to);
    const loc = landmark.locations.find((l) => l.id === to);
    void save(next, [prose(next, `${label}. ${loc?.arrival ?? ''}`.trim())]);
  }

  return (
    <section className="places visit">
      <div className="visit-main">
      <header className="places-head">
        <p className="place-meta">
          {landmark.name} · {DANGER[landmark.landDanger].label}
        </p>
        <h2>{here?.name ?? landmark.name}</h2>
        {landmark.sourceReference && <p className="place-source">From {landmark.sourceReference}</p>}
      </header>
      {aside}

      {diff && (diff.changes.length > 0 || freshActions.size > 0) && (
        <div key={diffNo} ref={changesRef} className="visit-changes fresh" role="status" aria-label="What changed">
          <span className="visit-changes-title">What changed</span>
          <ul>
            {diff.changes.map((c, i) => (
              <li key={i} className={`tone-${c.tone}`}>
                {c.text}
              </li>
            ))}
            {freshActions.size > 0 && (
              <li className="tone-good">
                {freshActions.size === 1 ? 'Something new to try, marked below.' : `${freshActions.size} new things to try, marked below.`}
              </li>
            )}
          </ul>
        </div>
      )}

      {(() => {
        const fought = visit.fight ? combats.find((c) => c.id === visit.fight!.combatId) : null;
        if (!fought || fought.status !== 'ended' || currentSituationId(visit) !== visit.fight!.situationId) return null;
        const fell = /fallen/i.test(fought.outcome ?? '');
        return (
          <div className="fight-banner over" role="status">
            <span>
              <b>{fought.name}</b> is over: {fought.outcome}.{' '}
              {fell
                ? 'What becomes of you now is for the Oracle: ask it (are you left for dead? taken? found?). A hero at 0 Endurance wakes after about an hour with 1 (core p.70); a Wounded one heals as page 101 says.'
                : 'What was meant for the fight may have passed.'}
            </span>
            <button
              className="primary"
              onClick={() =>
                void save(setAsideSituation(landmark, visit), [prose(visit, `With the fight over, the moment passes.`)])
              }
            >
              Let the moment pass
            </button>
          </div>
        );
      })()}

      {fightUnderWay && (
        <div className="fight-banner" role="status">
          <span>
            <b>{fightUnderWay}</b> is under way.
          </span>
          {onOpenBattle && (
            <button className="primary" onClick={onOpenBattle}>
              Go to the battle
            </button>
          )}
        </div>
      )}

      {step ? (
        <StepView
          key={`${visit.queue.length}-${step.situationId}-${step.step.type}`}
          chronicle={chronicle}
          landmark={landmark}
          visit={visit}
          step={step.step}
          title={landmark.situations.find((s) => s.id === step.situationId)?.title ?? ''}
          hero={hero}
              dicePack={dicePack}
          save={save}
          prose={prose}
          onBeginCombat={onBeginCombat}
        />
      ) : (
        <div className="visit-body">
          <div className="visit-scene">
            {here && <p className="visit-arrival">{here.arrival}</p>}
          </div>

          {notice && !trying && <p className="make-hint-plain" role="status">{notice}</p>}
          {trying && hero ? (
            <div className="visit-try">
              <p className="make-teach">{trying.prompt}</p>
              {!pending && (
                <ActorPicker company={chronicle.company} activeId={hero.id} skills={trying.skills} onPick={(id: string) => void save(visit, [], { ...chronicle, activeHeroId: id })} />
              )}
              <RollPanel
                key={hero.id}
                hero={hero}
                companySize={chronicle.company.length}
                diceInputMode={chronicle.diceInputMode}
                dicePack={dicePack}
                skillOptions={pick(hero, trying.skills)}
                skillLabel="Skill"
                oneShot
                onResolved={({ skillName, result, inputMode }) => {
                  const next = attemptReveal(landmark, visit, trying.id, result.success);
                  const hope = spendHopeIfUsed(chronicle, hero.id, result, visit.id);
                  const entries = [recordSkillRoll(hero.id, skillName, result, inputMode, visit.id), ...hope.entries];
                  if (result.success) entries.push(prose(next, trying.text));
                  setPending(() => () => {
                    void save(next, entries, hope.chronicle);
                    setTrying(null);
                    setPending(null);
                    setNotice(result.success ? null : 'Nothing comes of it, this time. You can try again, though not without cost.');
                  });
                }}
              />
              {pending ? (
                <button className="primary" onClick={pending}>
                  Continue
                </button>
              ) : (
                <button className="ghost" onClick={() => setTrying(null)}>
                  Not now
                </button>
              )}
            </div>
          ) : (
            <div className="visit-actions">
              {availableReveals(landmark, visit).map((r) => (
                <button key={r.id} className={`choice${fresh(freshActions.has(`reveal:${r.id}`))}`} onClick={() => { setNotice(null); setTrying(r); }}>
                  <span className="choice-name">{r.prompt}</span>
                  <span className="choice-note">{r.skills.join(' · ')}</span>
                </button>
              ))}
              {availableChoices(landmark, visit).map((s) => (
                <button
                  key={s.id}
                  className={`choice${fresh(freshActions.has(`choice:${s.id}`))}`}
                  onClick={() => void save(chooseSituation(landmark, visit, s.id))}
                >
                  <span className="choice-name">{s.trigger.kind === 'choice' ? s.trigger.label : s.title}</span>
                </button>
              ))}
              {availableExits(landmark, visit).map((e) => (
                <button key={e.to} className={`choice${fresh(freshActions.has(`exit:${e.to}`))}`} onClick={() => go(e.to, e.label)}>
                  <span className="choice-name">{e.label}</span>
                  <span className="choice-note">Move on</span>
                </button>
              ))}
              <button
                className="choice"
                onClick={() => void save(rest(landmark, visit), [prose(visit, `The company makes camp at ${here?.name ?? landmark.name}.`)])}
              >
                <span className="choice-name">Make camp here</span>
                <span className="choice-note">Rest the night</span>
              </button>
              <button
                className="choice"
                onClick={() =>
                  void save({ ...visit, status: 'left' }, [prose(visit, `The company leaves ${landmark.name}.`)], {
                    ...chronicle,
                    mapMarker: landmark.mapPosition ?? chronicle.mapMarker,
                  })
                }
              >
                <span className="choice-name">Leave {landmark.name}</span>
                <span className="choice-note">You can come back</span>
              </button>
            </div>
          )}

          <p className="make-hint">
            Something the book doesn't cover? Ask the <b>Oracle</b> a yes/no question, as in any Strider
            Mode game.
          </p>


        </div>
      )}


      <section className="visit-where" aria-label="Where you are">
        <LandmarkSketch
          background={landmark.sketchMap ? (maps.find((m) => m.id === landmark.sketchMap) ?? null) : null}
          landmark={landmark}
          visit={visit}
          fresh={diff?.places}
          canGoTo={(id) => !step && !trying && availableExits(landmark, visit).some((e) => e.to === id)}
          onGo={(id) => {
            const e = availableExits(landmark, visit).find((x) => x.to === id);
            if (e) go(e.to, e.label);
          }}
        />
        {worldMap && (
          <details className="where-in-world">
            <summary>Where {landmark.name} lies on {worldMap.name}</summary>
            <WorldMapView
              map={worldMap}
              landmarks={landmarks}
              visits={chronicle.landmarkVisits ?? []}
              here={landmark.mapPosition ?? null}
              hereLabel={landmark.name}
            />
          </details>
        )}
      </section>
      </div>

      <aside className="visit-side" aria-label="People and what you know">

      {people.length > 0 && (
        <details className="visit-people" open={peopleOpen} onToggle={(e) => setPeopleOpen(e.currentTarget.open)}>
          <summary>
            People you have met <span className="count-note">({people.length})</span>
          </summary>
          <div className="people-list">
            {people.map((p) => (
              <details
                key={p!.id}
                className={`person-card${fresh(diff?.met.has(p!.id))}`}
                open={openPeople.has(p!.id)}
                onToggle={(e) => {
                  const isOpen = e.currentTarget.open;
                  setOpenPeople((o) => {
                    const n = new Set(o);
                    if (isOpen) n.add(p!.id);
                    else n.delete(p!.id);
                    return n;
                  });
                }}
              >
                <summary>
                  <span className="choice-name">{p!.name}</span>
                  {p!.occupation && <span className="choice-note">{p!.occupation}</span>}
                </summary>
                {p!.appearance && <span className="choice-blurb">{p!.appearance}</span>}
                {p!.features.length > 0 && (
                  <span className="choice-blurb">
                    <i>{p!.features.join(', ')}</i>
                  </span>
                )}
              </details>
            ))}
          </div>
        </details>
      )}

      {learned.length > 0 && (
        <section className="visit-learned" aria-label="What you have learned">
          <h3>
            What you have learned <span className="count-note">({learned.length})</span>
          </h3>
          {/* Newest first and open; earlier ones fold to their first line
              until tapped, so the list stays short. */}
          {[...learned].reverse().map((r, i) => (
            <details
              key={r.id}
              className={`learned-item${fresh(diff?.learned.has(r.id))}`}
              open={(i === 0) !== flippedLore.has(r.id)}
              onToggle={(e) => {
                // Remember only what the player changed from the default.
                const flipped = e.currentTarget.open !== (i === 0);
                setFlippedLore((o) => {
                  if (flipped === o.has(r.id)) return o;
                  const n = new Set(o);
                  if (flipped) n.add(r.id);
                  else n.delete(r.id);
                  return n;
                });
              }}
            >
              <summary>{r.text}</summary>
            </details>
          ))}
        </section>
      )}
      </aside>
    </section>
  );
}

/** The listed skills with this hero's ranks, for a roll limited to them. */
/** The ranks a roll may use. Valour and Wisdom are ratings, not skills, but
 * a book may call for either (looking into a Seeing Stone takes Wisdom). */
function pick(hero: Hero, skills: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of skills) out[s] = s === 'Valour' ? hero.valour : s === 'Wisdom' ? hero.wisdom : (hero.skills[s] ?? 0);
  return out;
}

/** Valour is rolled with Heart and Wisdom with Wits, as in a Shadow test. */
function ratingAttribute(skills: string[]): 'heart' | 'wits' | undefined {
  if (skills[0] === 'Valour') return 'heart';
  if (skills[0] === 'Wisdom') return 'wits';
  return undefined;
}

function StepView({
  chronicle,
  landmark,
  visit,
  step,
  title,
  hero,
  dicePack,
  save,
  prose,
  onBeginCombat,
}: {
  chronicle: Chronicle;
  landmark: Landmark;
  visit: LandmarkVisit;
  step: Step;
  title: string;
  hero: Hero | undefined;
  dicePack: DicePack | null;
  save: (visit: LandmarkVisit, entries?: LogEntry[], base?: Chronicle) => Promise<void> | void;
  prose: (visit: LandmarkVisit, text: string) => LogEntry;
  onBeginCombat: (combat: Combat) => void;
}) {
  /** The Loremaster's Feat die, for a chance step. */
  const [chanceFace, setChanceFace] = useState<FeatDieFace | null>(null);
  const [volleys, setVolleys] = useState<number | null>(null);
  // A Shadow step walks the company one hero at a time.
  const [shadowIndex, setShadowIndex] = useState(0);
  const [shadowFailed, setShadowFailed] = useState(false);
  const [shadowBase, setShadowBase] = useState<Chronicle>(chronicle);
  const [shadowEntries, setShadowEntries] = useState<LogEntry[]>([]);
  /** A roll's consequence waits until the player has seen the dice. */
  const [pending, setPending] = useState<null | (() => void)>(null);
  const then = (action: () => void) => setPending(() => () => {
    setPending(null);
    action();
  });
  const continueButton = pending && (
    <button className="primary" onClick={pending}>
      Continue
    </button>
  );

  const frame = (body: React.ReactNode) => (
    <div className="visit-step" role="region" aria-label={title || 'What happens'}>
      {title && <p className="label-caps">{title}</p>}
      {body}
    </div>
  );

  if (step.type === 'narrate') {
    return frame(
      <>
        <p className="visit-narration">{step.text}</p>
        <button className="primary" onClick={() => void save(completeStep(landmark, visit), [prose(visit, step.text)])}>
          Continue
        </button>
      </>,
    );
  }

  if (step.type === 'choice') {
    return frame(
      <>
        <p className="visit-narration">{step.prompt}</p>
        <div className="visit-actions">
          {step.options.map((o) => (
            <button
              key={o.label}
              className="choice"
              onClick={() => void save(completeStep(landmark, visit, o.steps), [prose(visit, `${step.prompt} — ${o.label}.`)])}
            >
              <span className="choice-name">{o.label}</span>
            </button>
          ))}
        </div>
      </>,
    );
  }

  if (step.type === 'roll' && hero) {
    return frame(
      <>
        <p className="visit-narration">{step.prompt}</p>
        {!pending && <ActorPicker company={chronicle.company} activeId={hero.id} skills={step.skills} onPick={(id: string) => void save(visit, [], { ...chronicle, activeHeroId: id })} />}
        <RollPanel
          key={hero.id}
          hero={hero}
          companySize={chronicle.company.length}
          diceInputMode={chronicle.diceInputMode}
          dicePack={dicePack}
          skillOptions={pick(hero, step.skills)}
          initialAttribute={ratingAttribute(step.skills)}
          skillLabel="Skill"
          oneShot
          onResolved={({ skillName, result, inputMode }) =>
            then(() => {
              const hope = spendHopeIfUsed(chronicle, hero.id, result, visit.id);
              void save(
                completeStep(landmark, visit, result.success ? step.success : step.failure),
                [recordSkillRoll(hero.id, skillName, result, inputMode, visit.id), ...hope.entries],
                hope.chronicle,
              );
            })
          }
        />
        {continueButton}
      </>,
    );
  }

  if (step.type === 'council' && hero) {
    const state = councilState(visit);
    const p = visit.councilProgress ?? { successes: 0, attempts: 0 };
    return frame(
      <>
        <p className="visit-narration">{step.prompt}</p>
        <p className="make-hint-plain">
          <b>
            {p.successes} of {step.resistance} successes
          </b>
          {step.attempts > 0 && <> · {Math.max(0, step.attempts - p.attempts)} attempts left</>}. Each
          successful roll counts once, plus once for every six (Success icon) on it.
        </p>
        {continueButton}
        {state === 'open' && !pending && (
          <ActorPicker company={chronicle.company} activeId={hero.id} skills={step.skills} onPick={(id: string) => void save(visit, [], { ...chronicle, activeHeroId: id })} />
        )}
        {state === 'open' && !pending ? (
          <RollPanel
            key={`${p.attempts}-${hero.id}`}
            hero={hero}
            companySize={chronicle.company.length}
            diceInputMode={chronicle.diceInputMode}
            dicePack={dicePack}
            skillOptions={pick(hero, step.skills)}
            skillLabel="Skill"
            oneShot
            onResolved={({ skillName, result, inputMode }) =>
              then(() => {
                const hope = spendHopeIfUsed(chronicle, hero.id, result, visit.id);
                void save(
                  councilAttempt(visit, result.success, result.sixCount),
                  [recordSkillRoll(hero.id, skillName, result, inputMode, visit.id), ...hope.entries],
                  hope.chronicle,
                );
              })
            }
          />
        ) : state === 'open' ? null : (
          <button
            className="primary"
            onClick={() =>
              void save(completeStep(landmark, visit, state === 'won' ? step.success : step.failure), [
                // Marked, so the Fellowship Phase can count it as a Council (Strider p.21).
                { ...prose(visit, state === 'won' ? `The council is won: ${step.prompt}` : `The council fails: ${step.prompt}`), payload: { council: state } },
              ])
            }
          >
            {state === 'won' ? 'They are won over. Continue' : 'They will not be moved. Continue'}
          </button>
        )}
        {/* Never a dead end: the player may always give up, which is
            failing to persuade. */}
        {state === 'open' && !pending && (
          <button
            className="ghost"
            onClick={() =>
              void save(completeStep(landmark, visit, step.failure), [
                { ...prose(visit, `${step.prompt} — you stop trying.`), payload: { council: 'lost' } },
              ])
            }
          >
            Stop trying (counts as failing)
          </button>
        )}
      </>,
    );
  }

  if (step.type === 'combat') {
    const foes = step.foes.flatMap((f) => {
      const template = landmark.adversaries.find((a) => a.id === f.adversary);
      return template ? Array.from({ length: foeCount(f.count, chronicle.company.length) }, () => template) : [];
    });
    return frame(
      <>
        <p className="visit-narration">
          {step.name}: {summarise(foes.map((f) => f.name))}.
        </p>
        <label className="make-field">
          <span className="label-caps">Opening volleys</span>
          <input
            type="number"
            min={0}
            max={4}
            value={volleys ?? step.volleys ?? 1}
            onChange={(e) => setVolleys(Math.min(4, Math.max(0, Number(e.target.value) || 0)))}
          />
        </label>
        <p className="make-hint">
          Before the lines meet, each side gets a chance to shoot or throw spears: usually one volley, more if they start far
          apart, none if the fight begins hand to hand or by surprise. Playing alone, you decide, as the Loremaster would.
        </p>
        <p className="make-hint">
          <b>To arms!</b> starts the fight and takes you to the Battle tab. When it's over, or if you want to try
          something other than blades while it lasts, come back here: the story goes on.
        </p>
        <button
          className="primary"
          onClick={() => {
            const combat = createCombat({
              name: step.name,
              heroIds: chronicle.company.map((h) => h.id),
              foes: foes.map((f) => foeFromTemplate(f)),
              openingVolleys: volleys ?? step.volleys ?? 1,
              foeTactics: preferredFoeTactics(),
            });
            const situationId = visit.queue[0]?.situationId ?? '';
            void save({ ...completeStep(landmark, visit), fight: { combatId: combat.id, situationId } }, [
              prose(visit, `${step.name}: ${summarise(foes.map((f) => f.name))}.`),
            ]);
            onBeginCombat(combat);
          }}
        >
          To arms!
        </button>
      </>,
    );
  }

  if (step.type === 'resource') {
    const who = chronicle.company.filter(
      (h) => !step.cultures?.length || step.cultures.some((c) => c.toLowerCase() === h.culture.toLowerCase()),
    );
    const label = { endurance: 'Endurance', hope: 'Hope', fatigue: 'Fatigue', shadow: 'Shadow' }[step.field];
    return frame(
      <>
        {step.text && <p className="visit-narration">{step.text}</p>}
        <p className="make-hint-plain">
          {who.length === 0
            ? 'No one in the company is affected.'
            : `${who.map((h) => h.name).join(', ')}: ${step.amount > 0 ? '+' : ''}${step.amount} ${label}.`}
        </p>
        <button
          className="primary"
          onClick={() => {
            let base = chronicle;
            const entries: LogEntry[] = [];
            for (const h of who) {
              const r = changeResource(base, h.id, step.field, step.amount, chronicle.diceInputMode, visit.id);
              base = r.chronicle;
              entries.push(r.logEntry);
            }
            void save(completeStep(landmark, visit), entries, base);
          }}
        >
          Continue
        </button>
      </>,
    );
  }

  if (step.type === 'chance') {
    const outcome = chanceFace === null ? null : chanceOutcome(step, chanceFace);
    const faceName = chanceFace === 'eye' ? 'the Eye' : chanceFace === 'rune' ? 'the Rune' : String(chanceFace);
    return frame(
      <>
        <p className="visit-narration">{step.prompt}</p>
        {chanceFace === null ? (
          <>
            <p className="make-teach">
              The book leaves this to chance. As your Loremaster, the app rolls the <b>Feat die</b>, and its face
              decides what you come across.
            </p>
            <button className="primary" onClick={() => setChanceFace(rollFeatDie())}>
              Roll the Feat die
            </button>
          </>
        ) : (
          <>
            <p className="chance-result">
              <FeatChip face={chanceFace} art={faceArt(dicePack, featFaceKey(chanceFace))} foe />{' '}
              <b>{outcome ? outcome.label : 'Nothing comes of it'}</b>
            </p>
            <button
              className="primary"
              onClick={() => {
                setChanceFace(null);
                void save(completeStep(landmark, visit, outcome?.steps ?? []), [
                  prose(visit, `${step.prompt} The Feat die shows ${faceName}: ${outcome ? outcome.label : 'nothing comes of it'}.`),
                ]);
              }}
            >
              Continue
            </button>
          </>
        )}
      </>,
    );
  }

  if (step.type === 'shadow') {
    const company = shadowBase.company;
    const current = company[shadowIndex];
    const testable = step.source !== 'Misdeed';
    const ability = step.source === 'Dread' ? 'Valour' : 'Wisdom';
    const finish = (base: Chronicle, entries: LogEntry[], failed: boolean) =>
      void save(completeStep(landmark, visit, failed ? (step.onFail ?? []) : []), entries, base);
    const applyGain = (reduce: number, extra: LogEntry[], startFrom: Chronicle = shadowBase) => {
      const h = startFrom.company[shadowIndex];
      const gain = shadowGain(step.points, reduce, h.resources.shadow, h.resources.hopeMax || h.resources.hope);
      let base = startFrom;
      const entries = [...shadowEntries, ...extra];
      if (gain > 0) {
        const r = changeResource(base, h.id, 'shadow', gain, chronicle.diceInputMode, visit.id);
        base = r.chronicle;
        entries.push(r.logEntry);
      }
      const failed = shadowFailed || reduce === 0;
      if (shadowIndex + 1 >= company.length) {
        finish(base, entries, failed);
      } else {
        setShadowBase(base);
        setShadowEntries(entries);
        setShadowFailed(failed);
        setShadowIndex(shadowIndex + 1);
      }
    };
    if (!current) return null;
    return frame(
      <>
        <p className="make-teach">
          <b>Shadow ({step.source}).</b> {current.name} gains {step.points} Shadow.{' '}
          {testable ? (
            <>
              A <b>Shadow test</b> can resist it: roll {ability}. A success cancels 1 point, plus 1 for
              each six.
            </>
          ) : (
            <>A misdeed can't be resisted.</>
          )}
        </p>
        {testable ? (
          <RollPanel
            key={current.id}
            hero={current}
            companySize={chronicle.company.length}
            diceInputMode={chronicle.diceInputMode}
            dicePack={dicePack}
            skillOptions={{ [ability]: ability === 'Valour' ? current.valour : current.wisdom }}
            skillLabel="Shadow test"
            initialAttribute={ability === 'Valour' ? 'heart' : 'wits'}
            oneShot
            onResolved={({ skillName, result, inputMode }) =>
              then(() => {
                const hope = spendHopeIfUsed(shadowBase, current.id, result, visit.id);
                applyGain(
                  result.success ? 1 + result.sixCount : 0,
                  [recordSkillRoll(current.id, skillName, result, inputMode, visit.id), ...hope.entries],
                  hope.chronicle,
                );
              })
            }
          />
        ) : (
          <button className="primary" onClick={() => applyGain(0, [])}>
            Continue
          </button>
        )}
        {continueButton}
      </>,
    );
  }

  return frame(
    <button className="primary" onClick={() => void save(completeStep(landmark, visit))}>
      Continue
    </button>,
  );
}

function summarise(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, c]) => (c > 1 ? `${c} × ${n}` : n)).join(', ') || 'nobody';
}

function distanceWords(hexes: number | null): string {
  if (hexes === null) return 'no way there on foot';
  if (hexes === 0) return 'you are here';
  return `${hexes} ${hexes === 1 ? 'hex' : 'hexes'} away`;
}

/**
 * How to get somewhere (Strider Mode p.16): a full journey across dangerous
 * lands, a single Travel roll when there is some risk but not enough for a
 * journey, or no rolls at all through safe country or on the way home.
 */
function HowToGo({ landmark: l, hexes, chronicle, dicePack, rolling, onJourney, onRoll, onArrive, onCancel }: {
  landmark: Landmark; hexes: number | null; chronicle: Chronicle; dicePack: DicePack | null; rolling: boolean;
  onJourney?: () => void; onRoll: () => void; onArrive: (entries: LogEntry[], base?: Chronicle) => void; onCancel: () => void;
}) {
  const hero = chronicle.company.find((h) => h.id === chronicle.activeHeroId) ?? chronicle.company[0];
  if (rolling && hero) {
    return (
      <div className="how-to-go">
        <p className="make-teach">
          <b>{hero.name}</b> rolls <b>Travel</b> for the way there. On a failure the road takes its toll: everyone gains
          <b> 1 Fatigue</b>. (The book leaves the cost of a failure to you; Lagalag uses 1 Fatigue.)
        </p>
        <RollPanel
          hero={hero}
          companySize={chronicle.company.length}
          diceInputMode={chronicle.diceInputMode}
          dicePack={dicePack}
          skillOptions={{ Travel: hero.skills.Travel ?? 0 }}
          initialSkillName="Travel"
          oneShot
          onResolved={({ skillName, result, inputMode }) => {
            const hope = spendHopeIfUsed(chronicle, hero.id, result, undefined);
            let c = hope.chronicle;
            const entries: LogEntry[] = [recordSkillRoll(hero.id, skillName, result, inputMode), ...hope.entries];
            if (!result.success) {
              for (const h of c.company) {
                const r = changeResource(c, h.id, 'fatigue', 1, c.diceInputMode);
                c = r.chronicle;
                entries.push(r.logEntry);
              }
            }
            onArrive(entries, c);
          }}
        />
      </div>
    );
  }
  return (
    <div className="how-to-go">
      <p className="make-teach">
        {hexes === null
          ? <>{l.name} cannot be reached on foot from where you are on the map. </>
          : <>{l.name} is <b>{hexes} {hexes === 1 ? 'hex' : 'hexes'}</b> away, about {hexes * 20} miles. </>}
        How do you get there? The books leave it to you: a <b>journey</b> for a trek across dangerous lands; <b>one Travel roll</b>
        when there is some risk but no more; <b>no rolls</b> through safe country, or going home the way you came.
      </p>
      <div className="visit-actions">
        {onJourney && hexes !== null && (
          <button className="choice primary-choice" onClick={onJourney}>
            <span className="choice-name">Journey there</span>
            <span className="choice-blurb">Plan it on the Road: marching rolls, events, Fatigue.</span>
          </button>
        )}
        <button className="choice" onClick={onRoll}>
          <span className="choice-name">One Travel roll</span>
          <span className="choice-blurb">Some risk on the way, not a whole journey.</span>
        </button>
        <button className="choice" onClick={() => onArrive([])}>
          <span className="choice-name">Just go</span>
          <span className="choice-blurb">Safe country, or the way home.</span>
        </button>
      </div>
      <button className="ghost" onClick={onCancel}>Not yet</button>
    </div>
  );
}
