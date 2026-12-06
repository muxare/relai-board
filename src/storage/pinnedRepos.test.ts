import { describe, expect, it, vi } from 'vitest';
import { createPinnedRepos } from './pinnedRepos';

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => store.get(k) ?? null,
    key: (i) => [...store.keys()][i] ?? null,
    removeItem: (k) => {
      store.delete(k);
    },
    setItem: (k, v) => {
      store.set(k, v);
    },
  };
}

describe('createPinnedRepos', () => {
  it('keeps two stores over separate storage independent', () => {
    const a = createPinnedRepos(memoryStorage());
    const b = createPinnedRepos(memoryStorage());
    const heardA = vi.fn();
    const heardB = vi.fn();
    a.subscribe(heardA);
    b.subscribe(heardB);

    a.pin('o/a');
    b.pin('o/b');

    expect(a.get()).toEqual(['o/a']);
    expect(b.get()).toEqual(['o/b']);
    expect(heardA).toHaveBeenCalledExactlyOnceWith(['o/a']);
    expect(heardB).toHaveBeenCalledExactlyOnceWith(['o/b']);
  });

  it('pins, unpins and toggles without duplicate writes', () => {
    const store = createPinnedRepos(memoryStorage());
    const heard = vi.fn();
    const stop = store.subscribe(heard);

    store.pin('o/a');
    store.pin('o/a');
    store.unpin('o/missing');
    expect(heard).toHaveBeenCalledTimes(1);

    expect(store.toggle('o/b')).toBe(true);
    expect(store.isPinned('o/b')).toBe(true);
    expect(store.toggle('o/a')).toBe(false);
    expect(store.get()).toEqual(['o/b']);

    stop();
    store.unpin('o/b');
    expect(heard).toHaveBeenCalledTimes(3);
  });

  it('reads malformed storage as empty', () => {
    const storage = memoryStorage();
    storage.setItem('relai-board:pinned-repos', '{not json');
    expect(createPinnedRepos(storage).get()).toEqual([]);
    storage.setItem('relai-board:pinned-repos', JSON.stringify(['o/a', 3]));
    expect(createPinnedRepos(storage).get()).toEqual(['o/a']);
  });
});
