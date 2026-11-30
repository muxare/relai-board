import { useState } from 'react';
import type { TreeNode } from '../types/github';
import type { GitHubAPI } from '../api/github';
import { Pill } from './Pill';
import { planPush, pushResult, type PushResult } from './pushPlan';

interface PushModalProps {
  items: TreeNode[];
  api: GitHubAPI;
  milestoneMap: Record<string, number>;
  onDone: () => void;
  onClose: () => void;
}

export function PushModal({
  items,
  api,
  milestoneMap,
  onDone,
  onClose,
}: PushModalProps) {
  const [progress, setProgress] = useState({
    phase: 'preparing',
    current: 0,
    total: 0,
  });
  const [results, setResults] = useState<PushResult[]>([]);
  const [pushing, setPushing] = useState(false);
  const [done, setDone] = useState(false);

  const modified = items.filter((i) => i._modified && i.number);
  const newItems = items.filter((i) => i._new);

  const startPush = async () => {
    setPushing(true);
    const res: PushResult[] = [];

    for (const { phase, ops } of planPush(modified, newItems, milestoneMap)) {
      setProgress({ phase, current: 0, total: ops.length });
      for (const [i, op] of ops.entries()) {
        try {
          const issue =
            op.kind === 'update'
              ? await api.updateIssue(op.number, op.updates)
              : await api.createIssue(
                  op.title,
                  op.body,
                  op.labels,
                  op.milestone,
                );
          res.push(pushResult(op, { ok: true, number: issue.number }));
        } catch (err) {
          res.push(
            pushResult(op, { ok: false, error: (err as Error).message }),
          );
        }
        setProgress({ phase, current: i + 1, total: ops.length });
      }
    }

    setResults(res);
    setDone(true);
    setPushing(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Sync changes to GitHub</h3>
        {!done && !pushing && (
          <>
            <div
              style={{
                marginBottom: 16,
                fontSize: 13,
                color: 'var(--fg2)',
                lineHeight: 1.6,
              }}
            >
              {modified.length > 0 && (
                <div>
                  {modified.length} issue
                  {modified.length > 1 ? 's' : ''} to update
                </div>
              )}
              {newItems.length > 0 && (
                <div>
                  {newItems.length} new issue
                  {newItems.length > 1 ? 's' : ''} to create
                </div>
              )}
              {modified.length === 0 && newItems.length === 0 && (
                <div>No changes to sync.</div>
              )}
            </div>
            <div
              style={{
                display: 'flex',
                gap: 8,
                justifyContent: 'flex-end',
              }}
            >
              <button className="btn" onClick={onClose}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={modified.length + newItems.length === 0}
                onClick={startPush}
              >
                Push changes
              </button>
            </div>
          </>
        )}
        {pushing && (
          <>
            <div
              style={{
                fontSize: 13,
                marginBottom: 8,
                textTransform: 'capitalize',
              }}
            >
              {progress.phase}... {progress.current}/{progress.total}
            </div>
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{
                  width: progress.total
                    ? `${(progress.current / progress.total) * 100}%`
                    : '0%',
                }}
              />
            </div>
          </>
        )}
        {done && (
          <>
            <div
              style={{
                fontSize: 13,
                color: 'var(--fg2)',
                marginBottom: 12,
              }}
            >
              {results.filter((r) => r.ok).length} of {results.length}{' '}
              operations succeeded.
            </div>
            {results.map((r, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  padding: '4px 0',
                  fontSize: 13,
                }}
              >
                <span
                  style={{
                    color: r.error ? 'var(--red)' : 'var(--green)',
                    width: 16,
                  }}
                >
                  {r.error ? '✕' : '✓'}
                </span>
                <Pill label={r.type} />
                <span style={{ flex: 1 }}>{r.title}</span>
                {r.number && (
                  <span
                    style={{
                      fontFamily: 'var(--mono)',
                      fontSize: 12,
                      color: 'var(--fg3)',
                    }}
                  >
                    #{r.number}
                  </span>
                )}
              </div>
            ))}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                marginTop: 16,
              }}
            >
              <button
                className="btn btn-primary"
                onClick={() => {
                  onDone();
                  onClose();
                }}
              >
                Done — reload board
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
