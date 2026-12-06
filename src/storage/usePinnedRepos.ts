import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { PinnedRepos } from './pinnedRepos';

const PinnedReposContext = createContext<PinnedRepos | null>(null);

export function PinnedReposProvider({
  store,
  children,
}: {
  store: PinnedRepos;
  children?: ReactNode;
}) {
  return createElement(PinnedReposContext.Provider, { value: store }, children);
}

export function usePinnedStore(): PinnedRepos {
  const store = useContext(PinnedReposContext);
  if (!store) throw new Error('PinnedReposProvider missing');
  return store;
}

export function usePinnedRepos(): string[] {
  const store = usePinnedStore();
  const [pinned, setPinned] = useState<string[]>(() => store.get());
  useEffect(() => {
    setPinned(store.get());
    return store.subscribe(setPinned);
  }, [store]);
  return pinned;
}
