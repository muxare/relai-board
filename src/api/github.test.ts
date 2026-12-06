import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitHubAPI, isAlreadyExists } from './github';

const ALREADY_EXISTS = JSON.stringify({
  message: 'Validation Failed',
  errors: [{ resource: 'Label', code: 'already_exists', field: 'name' }],
});
const INVALID = JSON.stringify({
  message: 'Validation Failed',
  errors: [{ resource: 'Label', code: 'invalid', field: 'color' }],
});
const FORBIDDEN = JSON.stringify({
  message: 'Resource not accessible by integration',
});

const fetchMock = vi.fn<typeof fetch>();

function respond(status: number, body: string) {
  fetchMock.mockResolvedValueOnce(new Response(body, { status }));
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    (value) => {
      throw new Error(`Expected a rejection, got ${JSON.stringify(value)}`);
    },
    (err: unknown) => err,
  );
}

const api = new GitHubAPI('token', 'owner/repo');

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('createLabel', () => {
  it('posts the label and returns the created object', async () => {
    const label = { name: 'bug', color: 'ff0000' };
    respond(201, JSON.stringify(label));

    await expect(api.createLabel('bug', 'ff0000')).resolves.toEqual(label);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/owner/repo/labels');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual(label);
  });

  it('rejects with the status and response text on a non-ok response', async () => {
    respond(403, FORBIDDEN);

    const err = await rejection(api.createLabel('bug', 'ff0000'));

    expect(err).toMatchObject({ status: 403, body: FORBIDDEN });
    expect((err as Error).message).toContain('403');
    expect((err as Error).message).toContain(FORBIDDEN);
  });

  it('lets a caller tell an existing label from other failures', async () => {
    respond(422, ALREADY_EXISTS);
    respond(422, INVALID);
    respond(403, FORBIDDEN);

    const existing = await rejection(api.createLabel('bug', 'ff0000'));
    const invalid = await rejection(api.createLabel('bug', 'nope'));
    const forbidden = await rejection(api.createLabel('bug', 'ff0000'));

    expect(isAlreadyExists(existing)).toBe(true);
    expect(isAlreadyExists(invalid)).toBe(false);
    expect(isAlreadyExists(forbidden)).toBe(false);
    expect(isAlreadyExists(new TypeError('Failed to fetch'))).toBe(false);
  });
});

describe('createMilestone', () => {
  it('posts the milestone and returns the created object', async () => {
    const milestone = { number: 7, title: 'Phase 1' };
    respond(201, JSON.stringify(milestone));

    await expect(api.createMilestone('Phase 1')).resolves.toEqual(milestone);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/owner/repo/milestones');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual({ title: 'Phase 1' });
  });

  it('rejects with the status and response text on a non-ok response', async () => {
    respond(403, FORBIDDEN);

    const err = await rejection(api.createMilestone('Phase 1'));

    expect(err).toMatchObject({ status: 403, body: FORBIDDEN });
    expect((err as Error).message).toContain('403');
    expect((err as Error).message).toContain(FORBIDDEN);
  });
});

describe('label changes on an issue', () => {
  it('adds labels with POST, which keeps the labels already there', async () => {
    respond(200, '[]');
    await api.addLabels('o/a', 7, ['night:ready']);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/o/a/issues/7/labels');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual({
      labels: ['night:ready'],
    });
  });

  it('removes one label by name, encoded, and sends no replacement list', async () => {
    respond(200, '[]');
    await api.removeLabel('o/a', 7, 'night:ready');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://api.github.com/repos/o/a/issues/7/labels/night%3Aready',
    );
    expect(init?.method).toBe('DELETE');
    expect(init?.body).toBeUndefined();
  });

  it('treats a label that is already gone as removed', async () => {
    respond(404, '{"message":"Label does not exist"}');
    await expect(
      api.removeLabel('o/a', 7, 'proposed'),
    ).resolves.toBeUndefined();
  });

  it('rejects other failures to remove a label', async () => {
    respond(403, FORBIDDEN);
    const err = await rejection(api.removeLabel('o/a', 7, 'proposed'));
    expect(err).toMatchObject({ status: 403 });
  });
});

describe('closeIssue', () => {
  it('sends the reason when one is given', async () => {
    respond(200, '{}');
    await api.closeIssue('o/a', 7, 'not_planned');
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init?.body as string)).toEqual({
      state: 'closed',
      state_reason: 'not_planned',
    });
  });

  it('sends only the state without a reason', async () => {
    respond(200, '{}');
    await api.closeIssue('o/a', 7);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init?.body as string)).toEqual({ state: 'closed' });
  });
});

describe('countIssues', () => {
  it('returns the total count of one page of one', async () => {
    respond(200, JSON.stringify({ total_count: 12, items: [{}] }));
    await expect(api.countIssues('label:"night:ready"')).resolves.toBe(12);
    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `https://api.github.com/search/issues?q=${encodeURIComponent('label:"night:ready"')}&per_page=1`,
    );
  });
});

describe('searchIssues', () => {
  const query = 'is:open is:pr author:me';

  it('asks for 50 recently updated items by default and returns them', async () => {
    respond(
      200,
      JSON.stringify({ total_count: 2, items: [{ id: 1 }, { id: 2 }] }),
    );

    await expect(api.searchIssues(query)).resolves.toEqual([
      { id: 1 },
      { id: 2 },
    ]);

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `https://api.github.com/search/issues?q=${encodeURIComponent(query)}&per_page=50&sort=updated&order=desc`,
    );
  });

  it('passes the options it is given', async () => {
    respond(200, JSON.stringify({ total_count: 0, items: [] }));

    await api.searchIssues(query, {
      perPage: 100,
      sort: 'created',
      order: 'asc',
    });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `https://api.github.com/search/issues?q=${encodeURIComponent(query)}&per_page=100&sort=created&order=asc`,
    );
  });

  it('rejects with the status and response text on a non-ok response', async () => {
    respond(422, '{"message":"Validation Failed"}');

    const err = await rejection(api.searchIssues(query));

    expect(err).toMatchObject({
      status: 422,
      body: '{"message":"Validation Failed"}',
    });
    expect((err as Error).message).toContain('422');
  });
});

describe('paged reads', () => {
  const page = (n: number) =>
    JSON.stringify(Array.from({ length: n }, (_, i) => ({ id: i })));

  it('follows a full page onto a short one and stops there', async () => {
    respond(200, page(100));
    respond(200, page(3));

    await expect(api.getLabels()).resolves.toHaveLength(103);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.github.com/repos/owner/repo/labels?per_page=100&page=1',
      'https://api.github.com/repos/owner/repo/labels?per_page=100&page=2',
    ]);
  });

  it('appends the paging to an endpoint that already has a query', async () => {
    respond(200, page(0));

    await expect(api.getMilestones()).resolves.toEqual([]);

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://api.github.com/repos/owner/repo/milestones?state=all&per_page=100&page=1',
    );
  });

  it('rejects with the status and response text on a non-ok page', async () => {
    respond(404, '{"message":"Not Found"}');

    const err = await rejection(api.getLabels());

    expect(err).toMatchObject({ status: 404, body: '{"message":"Not Found"}' });
    expect((err as Error).message).toContain('404');
  });
});
