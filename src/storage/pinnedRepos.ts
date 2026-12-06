const PINNED_KEY = 'relai-board:pinned-repos';

export type Listener = (pinned: string[]) => void;

/** The pinned-repo list, kept in one Storage, with change notifications. */
export interface PinnedRepos {
  get(): string[];
  isPinned(repo: string): boolean;
  pin(repo: string): void;
  unpin(repo: string): void;
  /** Pins or unpins `repo`; returns whether it is pinned afterwards. */
  toggle(repo: string): boolean;
  subscribe(listener: Listener): () => void;
}

/**
 * Creates a store over `storage`. The app creates one in main.tsx and hands it
 * down through PinnedReposProvider; tests create their own, so no listener or
 * data leaks between them.
 */
export function createPinnedRepos(storage: Storage): PinnedRepos {
  const listeners = new Set<Listener>();

  function read(): string[] {
    try {
      const raw = storage.getItem(PINNED_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((s): s is string => typeof s === 'string')
        : [];
    } catch {
      return [];
    }
  }

  function write(next: string[]): void {
    storage.setItem(PINNED_KEY, JSON.stringify(next));
    listeners.forEach((l) => l(next));
  }

  return {
    get: read,
    isPinned: (repo) => read().includes(repo),
    pin(repo) {
      const current = read();
      if (current.includes(repo)) return;
      write([...current, repo]);
    },
    unpin(repo) {
      const current = read();
      const next = current.filter((r) => r !== repo);
      if (next.length === current.length) return;
      write(next);
    },
    toggle(repo) {
      const current = read();
      if (current.includes(repo)) {
        write(current.filter((r) => r !== repo));
        return false;
      }
      write([...current, repo]);
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
