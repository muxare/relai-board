import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitHubAPI } from '../api/github';
import { LABEL_STYLES, NIGHTSHIFT_LABELS } from '../labels/styles';
import { labelSyncStatus, syncNightshiftLabels } from './labelSync';

const REPO = 'owner/allowed';
const URL_LABELS = `https://api.github.com/repos/${REPO}/labels`;
const ALREADY_EXISTS = JSON.stringify({
  errors: [{ resource: 'Label', code: 'already_exists', field: 'name' }],
});

/** A GitHub that stores labels and, like the real one, ignores their case. */
function fakeGitHub(initial: string[] = []) {
  const labels = initial.map((name) => ({ name, color: '000000' }));
  const posts: { name: string; color: string }[] = [];
  const overrides: {
    list?: () => Response;
    create?: (name: string) => Response | null;
  } = {};
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    expect(url.startsWith(URL_LABELS)).toBe(true);
    if (init?.method !== 'POST')
      return overrides.list?.() ?? new Response(JSON.stringify(labels));
    const body = JSON.parse(init.body as string) as (typeof posts)[number];
    posts.push(body);
    const override = overrides.create?.(body.name);
    if (override) return override;
    if (labels.some((l) => l.name.toLowerCase() === body.name.toLowerCase()))
      return new Response(ALREADY_EXISTS, { status: 422 });
    labels.push(body);
    return new Response(JSON.stringify(body), { status: 201 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { labels, posts, overrides };
}

// Built without a repo, as the dashboard's API is.
let api: GitHubAPI;
beforeEach(() => {
  api = new GitHubAPI('token');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('syncNightshiftLabels', () => {
  it('creates every label with its ghColor in a repo that has none', async () => {
    const gh = fakeGitHub();
    const result = await syncNightshiftLabels(api, REPO);

    expect(result.created).toEqual([...NIGHTSHIFT_LABELS]);
    expect(labelSyncStatus(result)).toBe('created');
    expect(gh.posts).toEqual(
      NIGHTSHIFT_LABELS.map((name) => ({
        name,
        color: LABEL_STYLES[name].ghColor,
      })),
    );
  });

  it('creates nothing on a second run', async () => {
    const gh = fakeGitHub();
    await syncNightshiftLabels(api, REPO);
    gh.posts.length = 0;

    const second = await syncNightshiftLabels(api, REPO);

    expect(gh.posts).toEqual([]);
    expect(second.present).toEqual([...NIGHTSHIFT_LABELS]);
    expect(labelSyncStatus(second)).toBe('already present');
  });

  it('creates only what is missing and ignores case', async () => {
    const gh = fakeGitHub(['Proposed', 'night:ready', 'bug']);
    const result = await syncNightshiftLabels(api, REPO);

    expect(result.present).toEqual(['proposed', 'night:ready']);
    expect(result.created).toHaveLength(NIGHTSHIFT_LABELS.length - 2);
    expect(gh.posts.map((p) => p.name)).toEqual(result.created);
  });

  it('counts a label as present when an outdated list hid it', async () => {
    const gh = fakeGitHub([...NIGHTSHIFT_LABELS]);
    gh.overrides.list = () => new Response('[]');
    const result = await syncNightshiftLabels(api, REPO);

    expect(result.present).toEqual([...NIGHTSHIFT_LABELS]);
    expect(result.created).toEqual([]);
    expect(labelSyncStatus(result)).toBe('already present');
  });

  it('reports a failed label and continues with the rest', async () => {
    const gh = fakeGitHub();
    gh.overrides.create = (name) =>
      name === 'night:ready' ? new Response('nope', { status: 403 }) : null;
    const result = await syncNightshiftLabels(api, REPO);

    expect(result.failed).toHaveLength(1);
    expect(result.failed[0].label).toBe('night:ready');
    expect(result.failed[0].message).toContain('403');
    expect(result.created).toHaveLength(NIGHTSHIFT_LABELS.length - 1);
    expect(labelSyncStatus(result)).toBe('failed');
  });

  it('attempts nothing when the labels cannot be listed', async () => {
    const gh = fakeGitHub();
    gh.overrides.list = () => new Response('missing', { status: 404 });
    const result = await syncNightshiftLabels(api, REPO);

    expect(result.error).toContain('404');
    expect(gh.posts).toEqual([]);
    expect(labelSyncStatus(result)).toBe('failed');
  });
});
