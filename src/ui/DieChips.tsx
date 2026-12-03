import type { FeatDieFace } from '../engine/dice.ts';

// The two kinds of dice must read apart at a glance: the Feat die (a d12)
// is a dark pentagon, the shape of a d12's face, with its number; Success
// dice (d6) are pale squares with pips, like the dice on the table. A dice
// pack's art (F7.4) still replaces the face when the player has drawn one.

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export function FeatChip({
  face,
  art,
  label,
  foe,
}: {
  face: FeatDieFace;
  art?: string | null;
  label?: string;
  /** A foe's roll: the Eye is their best face, so no good/bad colouring. */
  foe?: boolean;
}) {
  const text = label ?? (face === 'eye' ? 'Eye' : face === 'rune' ? 'Rune' : String(face));
  return (
    <span
      className={`die-chip feat${typeof face === 'number' ? '' : ' word'}${!foe && face === 'rune' ? ' rune' : ''}${!foe && face === 'eye' ? ' eye' : ''}`}
      role="img"
      aria-label={`Feat die: ${text}`}
    >
      {art ? (
        <img src={art} alt="" aria-hidden="true" />
      ) : (
        <svg className="die-shape" viewBox="0 0 100 100" aria-hidden="true">
          <polygon points="50,4 96,38 78,94 22,94 4,38" />
        </svg>
      )}
      <span aria-hidden="true">{text}</span>
    </span>
  );
}

export function SuccessChip({ face, negated, art }: { face: number; negated?: boolean; art?: string | null }) {
  return (
    <span
      className={`die-chip success${face === 6 ? ' six' : ''}${negated ? ' negated' : ''}`}
      role="img"
      aria-label={`Success die: ${face}${negated ? ', counts as 0 (Weary)' : ''}`}
    >
      {art ? (
        <>
          <img src={art} alt="" aria-hidden="true" />
          <span aria-hidden="true">{face}</span>
        </>
      ) : (
        <svg className="die-pips" viewBox="0 0 100 100" aria-hidden="true">
          {(PIPS[face] ?? []).map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={face === 1 ? 13 : 10} />
          ))}
        </svg>
      )}
    </span>
  );
}

/** A labelled group, so a beginner can tell which die is which. */
export function DiceGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="dice-group">
      <span className="dice-group-dice">{children}</span>
      <span className="dice-group-label">{label}</span>
    </span>
  );
}
