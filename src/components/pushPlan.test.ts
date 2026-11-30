import { describe, expect, it } from 'vitest';
import type { TreeNode } from '../types/github';
import { planPush, pushResult, type PushOp } from './pushPlan';

function node(over: Partial<TreeNode>): TreeNode {
  return {
    number: 0,
    title: 'T',
    body: 'B',
    state: 'open',
    labels: [],
    milestone: null,
    html_url: '',
    type: 'story',
    labelNames: ['story'],
    parentNumber: null,
    children: [],
    ...over,
  };
}

describe('planPush', () => {
  it('builds the update payload from a modified item', () => {
    const [updating] = planPush(
      [node({ number: 7, title: 'A', body: null, state: 'closed' })],
      [],
      {},
    );
    expect(updating).toEqual({
      phase: 'updating',
      ops: [
        {
          kind: 'update',
          number: 7,
          updates: {
            title: 'A',
            body: null,
            labels: ['story'],
            state: 'closed',
          },
          title: 'A',
          type: 'story',
        },
      ],
    });
  });

  it('defaults a missing body to an empty string for creates', () => {
    const [, creating] = planPush([], [node({ body: null })], {});
    expect(creating.phase).toBe('creating');
    expect(creating.ops[0]).toMatchObject({ kind: 'create', body: '' });
  });

  it('resolves the milestone by title, by string, or not at all', () => {
    const map = { M1: 3, Zero: 0 };
    const items = [
      node({ milestone: { number: 99, title: 'M1', state: 'open' } }),
      node({ milestone: 'M1' as unknown as TreeNode['milestone'] }),
      node({ milestone: { number: 1, title: 'Missing', state: 'open' } }),
      node({ milestone: { number: 2, title: 'Zero', state: 'open' } }),
      node({ milestone: null }),
    ];
    const [, creating] = planPush([], items, map);
    expect(
      creating.ops.map((op) => (op.kind === 'create' ? op.milestone : 'x')),
    ).toEqual([3, 3, undefined, undefined, undefined]);
  });

  it('returns both phases even when they are empty', () => {
    expect(planPush([], [], {})).toEqual([
      { phase: 'updating', ops: [] },
      { phase: 'creating', ops: [] },
    ]);
  });
});

describe('pushResult', () => {
  const update: PushOp = {
    kind: 'update',
    number: 7,
    updates: { title: 'A', body: 'B', labels: [], state: 'open' },
    title: 'A',
    type: 'story',
  };
  const create: PushOp = {
    kind: 'create',
    title: 'N',
    body: '',
    labels: [],
    type: 'epic',
  };

  it('reports a successful update with the item number', () => {
    expect(pushResult(update, { ok: true, number: 999 })).toEqual({
      title: 'A',
      number: 7,
      type: 'story',
      ok: true,
    });
  });

  it('keeps the item number on a failed update', () => {
    expect(pushResult(update, { ok: false, error: 'boom' })).toEqual({
      title: 'A',
      number: 7,
      type: 'story',
      error: 'boom',
    });
  });

  it('reports a successful create with the returned number', () => {
    expect(pushResult(create, { ok: true, number: 42 })).toEqual({
      title: 'N',
      number: 42,
      type: 'epic',
      ok: true,
    });
  });

  it('reports a failed create without a number', () => {
    const result = pushResult(create, { ok: false, error: 'nope' });
    expect(result).toEqual({ title: 'N', type: 'epic', error: 'nope' });
    expect('number' in result).toBe(false);
  });
});
