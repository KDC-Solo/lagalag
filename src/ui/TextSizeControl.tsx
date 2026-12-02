import { useState } from 'react';
import { readTextScale, saveTextScale, stepTextScale, TEXT_SCALES } from './textScale.ts';

/** A− / A+ for the whole interface; remembered on this device. */
export function TextSizeControl() {
  const [scale, setScale] = useState(readTextScale);

  function step(direction: 1 | -1) {
    const next = stepTextScale(scale, direction);
    setScale(next);
    saveTextScale(next);
  }

  return (
    <div className="text-size" role="group" aria-label="Text size">
      <button type="button" aria-label="Smaller text" onClick={() => step(-1)} disabled={scale === TEXT_SCALES[0]}>
        A−
      </button>
      <span aria-live="polite">{Math.round(scale * 100)}%</span>
      <button
        type="button"
        aria-label="Larger text"
        onClick={() => step(1)}
        disabled={scale === TEXT_SCALES[TEXT_SCALES.length - 1]}
      >
        A+
      </button>
    </div>
  );
}
