import type { TreeNode } from '../types/github';

// The decisions behind "Sync changes to GitHub", kept free of I/O so they can be
// tested with plain values. PushModal is the shell that performs the requests.

export interface PushResult {
  title: string;
  number?: number;
  type: string;
  ok?: boolean;
  error?: string;
}

export type PushOp =
  | {
      kind: 'update';
      number: number;
      updates: {
        title: string;
        body: string | null;
        labels: string[];
        state: TreeNode['state'];
      };
      title: string;
      type: string;
    }
  | {
      kind: 'create';
      title: string;
      body: string;
      labels: string[];
      milestone?: number;
      type: string;
    };

export type PushPhase = { phase: 'updating' | 'creating'; ops: PushOp[] };

export type PushOutcome =
  | { ok: true; number: number }
  | { ok: false; error: string };

function milestoneNumber(
  item: TreeNode,
  milestoneMap: Record<string, number>,
): number | undefined {
  const ms =
    item.milestone &&
    milestoneMap[
      typeof item.milestone === 'object'
        ? item.milestone.title
        : String(item.milestone)
    ];
  return ms || undefined;
}

export function planPush(
  modified: TreeNode[],
  newItems: TreeNode[],
  milestoneMap: Record<string, number>,
): PushPhase[] {
  return [
    {
      phase: 'updating',
      ops: modified.map((item) => ({
        kind: 'update',
        number: item.number,
        updates: {
          title: item.title,
          body: item.body,
          labels: item.labelNames,
          state: item.state,
        },
        title: item.title,
        type: item.type,
      })),
    },
    {
      phase: 'creating',
      ops: newItems.map((item) => ({
        kind: 'create',
        title: item.title,
        body: item.body || '',
        labels: item.labelNames,
        milestone: milestoneNumber(item, milestoneMap),
        type: item.type,
      })),
    },
  ];
}

export function pushResult(op: PushOp, outcome: PushOutcome): PushResult {
  const base = { title: op.title, type: op.type };
  // An update already has its number, so it is reported even on failure; a
  // create only has one if GitHub returned it.
  const number =
    op.kind === 'update' ? op.number : outcome.ok ? outcome.number : undefined;
  const withNumber = number === undefined ? base : { ...base, number };
  return outcome.ok
    ? { ...withNumber, ok: true }
    : { ...withNumber, error: outcome.error };
}
