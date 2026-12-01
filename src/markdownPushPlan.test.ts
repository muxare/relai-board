import { describe, expect, it } from 'vitest';
import type { MarkdownItem } from './parse/markdown';
import {
  issueFailure,
  issueRequest,
  planIssues,
  planSetup,
  setupFailure,
  type IssueOp,
} from './markdownPushPlan';

function item(over: Partial<MarkdownItem>): MarkdownItem {
  return {
    type: 'story',
    title: 'T',
    labels: [],
    milestone: '',
    body: '',
    ...over,
  };
}

const tree: MarkdownItem[] = [
  item({
    type: 'epic',
    title: 'E',
    labels: ['epic', 'phase-1'],
    milestone: 'M1',
    body: 'epic body',
    children: [
      item({
        type: 'feature',
        title: 'F',
        labels: ['feature', 'phase-1'],
        milestone: 'M2',
        children: [item({ title: 'S', labels: ['story'], milestone: 'M1' })],
      }),
    ],
  }),
  item({ type: 'epic', title: 'E2', labels: ['epic'] }),
];

describe('planSetup', () => {
  it('collects each label once, depth-first, with its GitHub colour', () => {
    const { labels } = planSetup(tree, {});
    expect(labels).toEqual([
      { name: 'epic', color: '6F42C1' },
      { name: 'phase-1', color: expect.any(String) },
      { name: 'feature', color: '0E8A16' },
      { name: 'story', color: '1D76DB' },
    ]);
  });

  it('lists only milestones missing from the map', () => {
    expect(planSetup(tree, {}).milestones).toEqual(['M1', 'M2']);
    expect(planSetup(tree, { M1: 3 }).milestones).toEqual(['M2']);
  });

  it('tolerates an item without labels', () => {
    const bare = { ...item({}), labels: undefined } as unknown as MarkdownItem;
    expect(planSetup([bare], {}).labels).toEqual([]);
  });
});

describe('setupFailure', () => {
  it('says nothing on success', () => {
    expect(setupFailure('label', 'x', { ok: true })).toEqual({});
    expect(setupFailure('milestone', 'x', { ok: true })).toEqual({});
  });

  it('stays silent for a label that already exists', () => {
    expect(
      setupFailure('label', 'x', { ok: false, exists: true, error: 'e' }),
    ).toEqual({});
  });

  it('reports any other label failure', () => {
    expect(
      setupFailure('label', 'x', { ok: false, exists: false, error: 'boom' }),
    ).toEqual({
      log: 'Failed label: x',
      report: 'Could not create label "x": boom',
    });
  });

  it('reports a milestone failure even when it already exists', () => {
    expect(
      setupFailure('milestone', 'M1', {
        ok: false,
        exists: true,
        error: 'exists',
      }),
    ).toEqual({
      log: 'Failed milestone: M1',
      report:
        'Could not create milestone "M1", so it was not set on its issues: exists',
    });
  });
});

describe('planIssues', () => {
  it('flattens parents before children with prefixed titles', () => {
    const ops = planIssues(tree, { M1: 5 });
    expect(ops.map((o) => [o.title, o.parentIndex])).toEqual([
      ['Epic: E', null],
      ['Feature: F', 0],
      ['Story: S', 1],
      ['Epic: E2', null],
    ]);
  });

  it('looks up milestone numbers and leaves unknown ones unset', () => {
    const ops = planIssues(tree, { M1: 5 });
    expect(ops.map((o) => o.milestone)).toEqual([5, undefined, 5, undefined]);
  });

  it('keeps the body and labels', () => {
    const [epic] = planIssues(tree, {});
    expect(epic.body).toBe('epic body');
    expect(epic.labels).toEqual(['epic', 'phase-1']);
  });
});

describe('issueRequest', () => {
  const op = (over: Partial<IssueOp>): IssueOp => ({
    title: 'Story: S',
    body: 'b',
    labels: ['story'],
    parentIndex: null,
    ...over,
  });

  it('sends a top-level op as it is', () => {
    expect(issueRequest(op({ milestone: 2 }), [])).toEqual({
      title: 'Story: S',
      body: 'b',
      labels: ['story'],
      milestone: 2,
    });
  });

  it('prepends the parent number when the parent was created', () => {
    expect(issueRequest(op({ parentIndex: 0 }), [42])?.body).toBe(
      'Parent: #42\n\nb',
    );
  });

  it('skips an op whose parent was not created', () => {
    expect(issueRequest(op({ parentIndex: 0 }), [undefined])).toBeNull();
    expect(issueRequest(op({ parentIndex: 1 }), [7])).toBeNull();
  });
});

describe('issueFailure', () => {
  it('names the issue in the log line', () => {
    expect(issueFailure('Story: S')).toEqual({ log: 'Failed: Story: S' });
  });
});
