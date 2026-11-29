import { useState } from 'react';
import type { GitHubAPI } from '../api/github';
import { allowlistedRepos } from '../nightshift/allowlist';
import {
  labelSyncStatus,
  syncNightshiftLabels,
  type LabelSyncResult,
} from '../nightshift/labelSync';

interface LabelSyncProps {
  api: GitHubAPI;
  repos?: string[];
}

export function LabelSync({ api, repos = allowlistedRepos }: LabelSyncProps) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<LabelSyncResult[]>([]);

  const run = async () => {
    setRunning(true);
    setResults([]);
    for (const repo of repos) {
      const result = await syncNightshiftLabels(api, repo);
      setResults((r) => [...r, result]);
    }
    setRunning(false);
  };

  return (
    <div className="label-sync">
      <button
        type="button"
        className="btn btn-sm"
        onClick={run}
        disabled={running || repos.length === 0}
        title={
          repos.length === 0
            ? 'No repos in nightshift/repos.json'
            : `Create missing night-shift labels in ${repos.join(', ')}`
        }
      >
        {running ? 'Syncing…' : 'Sync night-shift labels'}
      </button>
      {results.length > 0 && (
        <ul className="label-sync-results" aria-live="polite">
          {results.map((r) => {
            const status = labelSyncStatus(r);
            return (
              <li key={r.repo}>
                <span className="widget-issue-repo">{r.repo}</span>{' '}
                <span
                  className={status === 'failed' ? 'label-sync-failed' : ''}
                >
                  {status}
                </span>
                {!r.error && (
                  <span className="label-sync-counts">
                    {' '}
                    ({r.created.length} created, {r.present.length} already
                    present, {r.failed.length} failed)
                  </span>
                )}
                {r.error && <div className="label-sync-failed">{r.error}</div>}
                {r.failed.map((f) => (
                  <div key={f.label} className="label-sync-failed">
                    {f.label}: {f.message}
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
