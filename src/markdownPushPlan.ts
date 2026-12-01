import type { MarkdownItem } from './parse/markdown';
import { getLabelStyle } from './labels/styles';

// The decisions behind "Create issues from markdown", kept free of I/O so they
// can be tested with plain values. App.tsx is the shell that performs the
// requests, in two passes: labels and milestones first, then issues, because
// the issues need the milestone numbers the first pass returns.

export interface SetupPlan {
  labels: { name: string; color: string }[];
  milestones: string[];
}

export type SetupOutcome =
  | { ok: true }
  | { ok: false; exists: boolean; error: string };

export interface IssueOp {
  title: string;
  body: string;
  labels: string[];
  milestone?: number;
  // Index into the same op list; null for a top-level item.
  parentIndex: number | null;
}

export interface IssueRequest {
  title: string;
  body: string;
  labels: string[];
  milestone?: number;
}

const PREFIX: Record<MarkdownItem['type'], string> = {
  epic: 'Epic',
  feature: 'Feature',
  story: 'Story',
};

function walk(items: MarkdownItem[], visit: (item: MarkdownItem) => void) {
  for (const item of items) {
    visit(item);
    if (item.children) walk(item.children, visit);
  }
}

export function planSetup(
  parsed: MarkdownItem[],
  milestoneMap: Record<string, number>,
): SetupPlan {
  const labels = new Set<string>();
  const milestones = new Set<string>();
  walk(parsed, (item) => {
    (item.labels || []).forEach((l) => labels.add(l));
    if (item.milestone) milestones.add(item.milestone);
  });
  return {
    labels: [...labels].map((name) => ({
      name,
      color: getLabelStyle(name).ghColor,
    })),
    milestones: [...milestones].filter((ms) => !milestoneMap[ms]),
  };
}

// What to log and what to report to the user when creating a label or a
// milestone did not succeed. A label that already exists is fine. A milestone
// is reported even when it already exists: without its number the issues
// cannot be assigned to it.
export function setupFailure(
  kind: 'label' | 'milestone',
  name: string,
  outcome: SetupOutcome,
): { log?: string; report?: string } {
  if (outcome.ok) return {};
  if (kind === 'label') {
    if (outcome.exists) return {};
    return {
      log: `Failed label: ${name}`,
      report: `Could not create label "${name}": ${outcome.error}`,
    };
  }
  return {
    log: `Failed milestone: ${name}`,
    report: `Could not create milestone "${name}", so it was not set on its issues: ${outcome.error}`,
  };
}

// Flattens the tree depth-first, parents before their children, which is the
// order the issues must be created in.
export function planIssues(
  parsed: MarkdownItem[],
  msMap: Record<string, number>,
): IssueOp[] {
  const ops: IssueOp[] = [];
  function add(items: MarkdownItem[], parentIndex: number | null) {
    for (const item of items) {
      const index = ops.length;
      ops.push({
        title: `${PREFIX[item.type]}: ${item.title}`,
        body: item.body || '',
        labels: item.labels,
        milestone: msMap[item.milestone] || undefined,
        parentIndex,
      });
      if (item.children && item.children.length > 0) add(item.children, index);
    }
  }
  add(parsed, null);
  return ops;
}

// The request for one op, given the numbers of the issues created so far.
// Returns null when the parent was not created, so its whole subtree is
// skipped.
export function issueRequest(
  op: IssueOp,
  created: (number | undefined)[],
): IssueRequest | null {
  const { title, labels, milestone } = op;
  if (op.parentIndex === null)
    return { title, body: op.body, labels, milestone };
  const parent = created[op.parentIndex];
  if (parent === undefined) return null;
  return {
    title,
    body: `Parent: #${parent}\n\n${op.body}`,
    labels,
    milestone,
  };
}

export function issueFailure(title: string): { log: string } {
  return { log: `Failed: ${title}` };
}
