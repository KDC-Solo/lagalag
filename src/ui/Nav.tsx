import { useEffect, useRef } from 'react';
export type TabId = 'company' | 'places' | 'oracle' | 'journey' | 'combat' | 'fellowship' | 'chronicle' | 'templates';

interface TabDef {
  id: TabId;
  label: string;
  icon: string;
}

export const TABS: TabDef[] = [
  { id: 'company', label: 'The Company', icon: '🧑‍🤝‍🧑' },
  { id: 'places', label: 'Places', icon: '🏞️' },
  { id: 'oracle', label: 'The Oracle', icon: '🔮' },
  { id: 'journey', label: 'The Road', icon: '🗺️' },
  { id: 'combat', label: 'Battle', icon: '⚔️' },
  { id: 'fellowship', label: 'Fellowship', icon: '🏕️' },
  { id: 'chronicle', label: 'The Red Book', icon: '📜' },
  { id: 'templates', label: 'Setup', icon: '⚙️' },
];

/**
 * While the character-creation pass is in flight the rest of the app is
 * gated out of the way — not deleted. Everything still builds, tests and
 * works; it is simply not reachable, so the beginning can be got right
 * without the other screens competing for attention. Flip this to false
 * to bring them all back.
 */
export const FOCUS_ON_CREATION = true;

// Landmarks run as the Loremaster, so they need the Oracle (for what the
// book doesn't cover) and Battle (for what waits there); the Red Book is
// where play is kept, and it was missed when it was hidden (audit of 85668c8).
const FOCUSED_TABS: readonly TabId[] = ['company', 'places', 'journey', 'oracle', 'combat', 'chronicle', 'templates'];

interface Props {
  active: TabId;
  onChange: (tab: TabId) => void;
  liveJourney: boolean;
  liveCombat: boolean;
  liveFellowship: boolean;
  /** The Fellowship Phase can be used now: shown even in focus mode. */
  restAvailable: boolean;
}

export function Nav({ active, onChange, liveJourney, liveCombat, liveFellowship, restAvailable }: Props) {
  const nav = useRef<HTMLElement>(null);
  // On a phone the tabs scroll sideways: keep the current one in view, so the
  // player can always see where they are (a tab opened from elsewhere, e.g.
  // "Go to Battle", would otherwise be off the edge).
  useEffect(() => {
    const current = nav.current?.querySelector<HTMLElement>('button.active');
    if (current && nav.current && nav.current.scrollWidth > nav.current.clientWidth) {
      current.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }, [active]);
  const tabs = FOCUS_ON_CREATION
    ? TABS.filter((t) => FOCUSED_TABS.includes(t.id) || (t.id === 'fellowship' && (restAvailable || active === 'fellowship')))
    : TABS;
  if (tabs.length < 2) return null;
  return (
    <nav ref={nav} className="nav" aria-label="Sections">
      {tabs.map((tab) => {
        const live =
          (tab.id === 'journey' && liveJourney) ||
          (tab.id === 'combat' && liveCombat) ||
          (tab.id === 'fellowship' && liveFellowship);
        return (
          <button
            key={tab.id}
            className={tab.id === active ? 'active' : ''}
            onClick={() => onChange(tab.id)}
            aria-current={tab.id === active ? 'page' : undefined}
          >
            {tab.label}
            {live && <span className="count" title="In progress">●</span>}
          </button>
        );
      })}
    </nav>
  );
}
