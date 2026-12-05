// Tiny change bus: screens reload when data changes; reminders get rebuilt.

type Listener = () => void;
const listeners = new Set<Listener>();

export function onDataChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitDataChanged(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      // a broken listener must not stop the others
    }
  }
}
