import { useState } from 'react';
import type { StoryPhase } from '../engine/storyPhase.ts';
import { huntThreshold, revelationDue } from '../engine/eyeAwareness.ts';
import type { Chronicle, Season } from '../engine/types.ts';
import { TABS, type TabId } from './Nav.tsx';

interface Props {
  chronicle: Chronicle;
  onChange: (patch: Partial<Pick<Chronicle, 'currentYear' | 'season' | 'currentLocation'>>) => void;
  /** Which phase of the game the company is in, and what it is doing. */
  phase: StoryPhase;
  /** The tab on screen, so "Go there" only shows when it's somewhere else. */
  tab: TabId;
  onGo: (tab: TabId) => void;
}

const SEASONS: { id: Season; label: string; phrase: string }[] = [
  { id: 'spring', label: 'Spring', phrase: 'Spring' },
  { id: 'summer', label: 'Summer', phrase: 'High summer' },
  { id: 'autumn', label: 'Autumn', phrase: 'Autumn' },
  { id: 'winter', label: 'Winter', phrase: 'Deep winter' },
];

/**
 * Where and when the story stands — the first thing on the page, before
 * anything about the app. The sky behind it takes the season's tint, and
 * the hills are original line art (no licensed maps or illustrations).
 * Tapping it lets the player set the year, season and place.
 */
export function WorldBand({ chronicle, onChange, phase, tab, onGo }: Props) {
  const [editing, setEditing] = useState(false);
  const season = SEASONS.find((s) => s.id === chronicle.season) ?? SEASONS[0];
  const year = chronicle.currentYear > 0 ? `${season.phrase} of ${chronicle.currentYear}, Third Age` : `${season.phrase}, in the Third Age`;
  const sessions = chronicle.sessionList.length;

  return (
    <div className={`world-band season-${season.id}`}>
      <svg className="world-hills" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
        <path className="hill-far" d="M0 82 C 160 46, 300 70, 420 52 S 690 22, 820 46 S 1080 78, 1200 44 S 1380 30, 1440 38 L1440 120 L0 120 Z" />
        <path className="hill-near" d="M0 104 C 200 76, 340 98, 520 84 S 860 70, 1000 90 S 1290 104, 1440 86 L1440 120 L0 120 Z" />
        <g className="pines">
          <path d="M1049 82 l-8 0 l8 -14 l-6 0 l6 -12 l-4 0 l4 -10 l4 10 l-4 0 l6 12 l-6 0 l8 14 l-8 0 v4 h-0 z" />
          <path d="M1075 88 l-10 0 l10 -18 l-7 0 l7 -14 l-5 0 l5 -12 l5 12 l-5 0 l7 14 l-7 0 l10 18 l-10 0 v4 z" />
          <path d="M1098 90 l-7 0 l7 -12 l-5 0 l5 -10 l5 10 l-5 0 l7 12 l-7 0 v3 z" />
          <path d="M217 96 l-7 0 l7 -12 l-5 0 l5 -10 l5 10 l-5 0 l7 12 l-7 0 v3 z" />
          <path d="M235 100 l-8 0 l8 -14 l-6 0 l6 -12 l-4 0 l4 -10 l4 10 l-4 0 l6 12 l-6 0 l8 14 l-8 0 v4 z" />
        </g>
      </svg>
      {editing ? (
        <form
          className="world-edit"
          onSubmit={(e) => {
            e.preventDefault();
            setEditing(false);
          }}
        >
          <label>
            Year of the Third Age
            <input
              type="number"
              min={0}
              value={chronicle.currentYear || ''}
              placeholder="e.g. 2965"
              onChange={(e) => onChange({ currentYear: Number(e.target.value) || 0 })}
            />
          </label>
          <label>
            Season
            <select value={season.id} onChange={(e) => onChange({ season: e.target.value as Season })}>
              {SEASONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Where you are
            <input
              value={chronicle.currentLocation}
              placeholder="e.g. The Bree-land"
              onChange={(e) => onChange({ currentLocation: e.target.value })}
            />
          </label>
          <button type="submit" className="primary">
            Done
          </button>
        </form>
      ) : (
        <button type="button" className="world-line" onClick={() => setEditing(true)} aria-label={`${year}. Change the year, season or place`}>
          <span className="world-when">{year}</span>
          <span className="world-where">
            {[
              chronicle.safeHaven && chronicle.currentLocation === chronicle.safeHaven.name
                ? `${chronicle.currentLocation} (home)`
                : chronicle.currentLocation || 'Set where you are',
              chronicle.safeHaven && chronicle.currentLocation !== chronicle.safeHaven.name ? `home ${chronicle.safeHaven.name}` : null,
              sessions > 0 ? `Session ${sessions}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </button>
      )}
      <PhaseLine phase={phase} tab={tab} onGo={onGo} />
      {chronicle.eyeAwareness?.enabled && (
        <button
          type="button"
          className={`world-eye${revelationDue(chronicle.eyeAwareness) ? ' is-due' : ''}`}
          title="The Eye of Mordor: how aware the Enemy is of you (Strider Mode p.13). Open Setup to change it."
          onClick={() => onGo('templates')}
        >
          Eye {chronicle.eyeAwareness.score} / {huntThreshold(chronicle.eyeAwareness)}
          {revelationDue(chronicle.eyeAwareness) && ' · Revelation due'}
        </button>
      )}
    </div>
  );
}

/**
 * The game's two phases, named on every page so the player always knows
 * which one they are in, with what the company is doing and where that is.
 */
function PhaseLine({ phase, tab, onGo }: { phase: StoryPhase; tab: TabId; onGo: (tab: TabId) => void }) {
  const where = TABS.find((t) => t.id === phase.tab)?.label ?? '';
  return (
    <div className="world-phase">
      <p>
        <span className="phase-name">{phase.phase === 'fellowship' ? 'Fellowship Phase' : 'Adventuring Phase'}</span>
        <span className="phase-doing"> · {phase.doing}</span>
        {tab !== phase.tab && (
          <button type="button" className="ghost" onClick={() => onGo(phase.tab)}>
            Go to {where}
          </button>
        )}
      </p>
      <details>
        <summary>What's a phase?</summary>
        <p>
          The game takes turns between two phases. In the <b>Adventuring Phase</b> the company is out in the world:
          travelling, exploring places, talking, fighting. It lasts until the adventure is over, whether you reached
          your goal or turned back.
        </p>
        <p>
          Then comes the <b>Fellowship Phase</b>: the company rests somewhere safe, heals, sheds Shadow and spends the
          experience it earned. Time passes, often a season or more, and then a new adventure begins.
        </p>
        <p>
          {phase.phase === 'fellowship'
            ? 'You are resting now.'
            : phase.canRest
              ? 'You are between places. If this adventure is over, the Fellowship tab lets the company rest. If not, choose where to go next in Places.'
              : phase.doing === 'Between places'
                ? 'You are adventuring, between places. Choose where to go next in Places, or ask the Oracle what happens on the way.'
                : 'You are adventuring now. When this adventure ends, the Fellowship tab appears so the company can rest.'}
        </p>
      </details>
    </div>
  );
}
