import { useEffect, useState } from 'react';

export type ToastTone = 'success' | 'error';

export interface ToastMessage {
  text: string;
  tone: ToastTone;
  /** One line per file, when several were loaded at once. */
  details?: string[];
  /** Where to go for what just became possible ("Go to Places"). */
  actions?: { label: string; onClick: () => void }[];
}

/**
 * Confirmation the player can actually see. Status used to be a line of
 * small text in the page footer — below the fold on most screens, and it
 * never cleared, so it read as page furniture rather than a response to
 * what you just did.
 *
 * Successes dismiss themselves; errors stay until acknowledged, because
 * an import that failed is something you need to act on.
 */
export function Toast({ message, onDismiss }: { message: ToastMessage | null; onDismiss: () => void }) {
  // A success goes by itself, but not from under the player: a message with
  // a list or links gets longer, and waits while it is pointed at or focused.
  // It must not stay for good, since it sits over the page.
  const [held, setHeld] = useState(false);
  const autoDismiss = message?.tone === 'success' && !held;
  const long = !!(message?.details?.length || message?.actions?.length);

  useEffect(() => {
    if (!message || !autoDismiss) return;
    const timer = setTimeout(onDismiss, long ? 12000 : 6000);
    return () => clearTimeout(timer);
  }, [message, autoDismiss, long, onDismiss]);

  if (!message) return null;

  return (
    <div
      className={`toast toast-${message.tone}`}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span aria-hidden="true">{message.tone === 'success' ? '✓' : '!'}</span>
      <div className="toast-body">
        <p>{message.text}</p>
        {message.details && message.details.length > 0 && (
          <ul className="toast-details">
            {message.details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
        {message.actions && message.actions.length > 0 && (
          <p className="toast-actions">
            {message.actions.map((a) => (
              <button
                key={a.label}
                className="linklike"
                onClick={() => {
                  onDismiss();
                  a.onClick();
                }}
              >
                {a.label}
              </button>
            ))}
          </p>
        )}
      </div>
      <button className="ghost" onClick={onDismiss} aria-label="Dismiss message">
        ✕
      </button>
    </div>
  );
}
