import { useEffect, useState } from 'react';
import type { GitHubAPI } from '../api/github';
import { allowlistCapacity, allowlistedRepos } from '../nightshift/allowlist';
import { readyQuery } from '../nightshift/triage';

interface QueueSizeProps {
  api: GitHubAPI;
  /** Changing it refetches the count, for example after a promotion. */
  refreshKey: number;
  repos?: string[];
  capacity?: number;
}

/** "N ready for tonight / capacity M" across the night-shift allowlist. */
export function QueueSize({
  api,
  refreshKey,
  repos = allowlistedRepos,
  capacity = allowlistCapacity,
}: QueueSizeProps) {
  const [ready, setReady] = useState<number | null>(null);
  const [error, setError] = useState('');

  // A string, so that a new array with the same repos does not refetch.
  const repoKey = repos.join(' ');
  useEffect(() => {
    const query = readyQuery(repoKey ? repoKey.split(' ') : []);
    if (!query) {
      setReady(0);
      return;
    }
    let alive = true;
    api
      .countIssues(query)
      .then((n) => {
        if (!alive) return;
        setReady(n);
        setError('');
      })
      .catch((e) => {
        if (alive) setError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [api, refreshKey, repoKey]);

  const over = ready !== null && ready > capacity;
  return (
    <div
      className={`queue-size${over ? ' over' : ''}`}
      title={
        error ||
        (over
          ? `${ready - capacity} will spill over to the next night`
          : 'Issues labelled night:ready across the night-shift allowlist')
      }
    >
      {error ? '⚠' : (ready ?? '…')} ready for tonight / capacity {capacity}
    </div>
  );
}
