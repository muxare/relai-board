import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type { TreeNode as TreeNodeType } from './types/github';
import { GitHubAPI, isAlreadyExists } from './api/github';
import { parseIssuesToTree } from './parse/tree';
import {
  planSetup,
  setupFailure,
  planIssues,
  issueRequest,
  issueFailure,
  type SetupOutcome,
} from './markdownPushPlan';
import { parseMarkdown } from './parse/markdown';
import { TreeNode } from './components/TreeNode';
import { ConnectScreen } from './components/ConnectScreen';
import { EditModal } from './components/EditModal';
import { PushModal } from './components/PushModal';
import { RepoSelector, pushRecentRepo } from './components/RepoSelector';
import { PinnedSidebar } from './components/PinnedSidebar';
import { Dashboard } from './components/Dashboard';
import { Workflows } from './components/Workflows';
import { OAUTH_WORKER_URL } from './config';

const SESSION_KEY = 'relai-board:session';

function failed(err: unknown): SetupOutcome {
  return {
    ok: false,
    exists: isAlreadyExists(err),
    error: err instanceof Error ? err.message : String(err),
  };
}

function App() {
  const [token, setToken] = useState('');
  const [repo, setRepo] = useState('');
  const [tree, setTree] = useState<TreeNodeType[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('board');
  const [homeView, setHomeView] = useState<'dashboard' | 'workflows'>(
    'dashboard',
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editItem, setEditItem] = useState<TreeNodeType | null>(null);
  const [showPush, setShowPush] = useState(false);
  const [markdown, setMarkdown] = useState('');
  const [milestoneMap, setMilestoneMap] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const [oauthToken, setOauthToken] = useState<string | null>(null);
  const apiRef = useRef<GitHubAPI | null>(null);
  // Bumped by every load and by leaving the repository, so only the latest
  // load may write the board.
  const loadSeq = useRef(0);
  const dashboardApi = useMemo(
    () => (token ? new GitHubAPI(token) : null),
    [token],
  );

  // Handle OAuth callback — exchange code for token
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) return;
    window.history.replaceState({}, '', window.location.pathname);
    fetch(OAUTH_WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
      .then((res) => res.json())
      .then((data: { access_token?: string }) => {
        if (data.access_token) setOauthToken(data.access_token);
      })
      .catch(console.error);
  }, []);

  // Restore session from sessionStorage on mount
  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (!saved) return;
    try {
      const { repo: r, token: t } = JSON.parse(saved) as {
        repo?: string;
        token?: string;
      };
      if (!t) return;
      setToken(t);
      if (r) {
        setRepo(r);
        const api = new GitHubAPI(t, r);
        apiRef.current = api;
        loadBoard(api);
      }
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }, []);

  const persistSession = (t: string, r: string) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ repo: r, token: t }));
  };

  const handleConnect = useCallback((t: string) => {
    setToken(t);
    persistSession(t, '');
  }, []);

  const loadBoard = async (api: GitHubAPI) => {
    const id = ++loadSeq.current;
    const isCurrent = () => id === loadSeq.current;
    setLoading(true);
    setError('');
    try {
      const [issues, milestones] = await Promise.all([
        api.getIssues(),
        api.getMilestones(),
      ]);
      if (!isCurrent()) return;
      const msMap: Record<string, number> = Object.fromEntries(
        milestones.map((m) => [m.title, m.number]),
      );
      setMilestoneMap(msMap);
      setTree(parseIssuesToTree(issues));
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (isCurrent()) setLoading(false);
    }
  };

  const handleToggle = useCallback((key: string) => {
    setExpanded((prev) => ({
      ...prev,
      [key]: prev[key] === false ? true : false,
    }));
  }, []);

  const handleOpen = (item: TreeNodeType) => {
    if (item.html_url) window.open(item.html_url, '_blank');
  };

  const handleEdit = (item: TreeNodeType) => setEditItem(item);

  const handleSave = (updated: TreeNodeType) => {
    function updateInTree(nodes: TreeNodeType[]): TreeNodeType[] {
      return nodes.map((n) => {
        if (n.number === updated.number) return { ...n, ...updated };
        if (n.children) return { ...n, children: updateInTree(n.children) };
        return n;
      });
    }
    setTree((prev) => updateInTree(prev));
    setEditItem(null);
  };

  const handleAddFromMarkdown = () => {
    const parsed = parseMarkdown(markdown);
    async function pushAll() {
      const api = apiRef.current!;
      const failures: string[] = [];
      setLoading(true);
      // Pass 1: labels and milestones
      const setup = planSetup(parsed, milestoneMap);
      const report = (f: { log?: string; report?: string }, err: unknown) => {
        if (f.log) console.error(f.log, err);
        if (f.report) failures.push(f.report);
      };
      for (const label of setup.labels) {
        try {
          await api.createLabel(label.name, label.color);
        } catch (err) {
          report(setupFailure('label', label.name, failed(err)), err);
        }
      }
      const msMap = { ...milestoneMap };
      for (const ms of setup.milestones) {
        try {
          msMap[ms] = (await api.createMilestone(ms)).number;
        } catch (err) {
          report(setupFailure('milestone', ms, failed(err)), err);
        }
      }
      setMilestoneMap(msMap);
      // Pass 2: issues, parents before children
      const ops = planIssues(parsed, msMap);
      const created: (number | undefined)[] = [];
      for (const [i, op] of ops.entries()) {
        const req = issueRequest(op, created);
        if (!req) continue;
        try {
          created[i] = (
            await api.createIssue(
              req.title,
              req.body,
              req.labels,
              req.milestone,
            )
          ).number;
        } catch (err) {
          console.error(issueFailure(op.title).log, err);
        }
      }
      setMarkdown('');
      await loadBoard(api);
      // After loadBoard, which clears the error and may set its own
      if (failures.length > 0)
        setError((prev) => [prev, ...failures].filter(Boolean).join('\n'));
    }
    pushAll();
  };

  const allItems = useMemo(() => {
    function collectItems(nodes: TreeNodeType[]): TreeNodeType[] {
      let items: TreeNodeType[] = [];
      for (const n of nodes) {
        items.push(n);
        if (n.children) items = items.concat(collectItems(n.children));
      }
      return items;
    }
    return collectItems(tree);
  }, [tree]);
  const modifiedCount = allItems.filter((i) => i._modified || i._new).length;
  const hasUnsavedChanges = modifiedCount > 0;

  const handleRepoSelect = useCallback(
    (r: string) => {
      if (hasUnsavedChanges) {
        const ok = window.confirm(
          'You have unsaved changes. Switch repository and discard them?',
        );
        if (!ok) return;
      }
      setRepo(r);
      pushRecentRepo(r);
      persistSession(token, r);
      const api = new GitHubAPI(token, r);
      apiRef.current = api;
      loadBoard(api);
    },
    [hasUnsavedChanges, token],
  );

  const counts = useMemo(() => {
    let e = 0,
      f = 0,
      s = 0;
    allItems.forEach((i) => {
      if (i.type === 'epic') e++;
      else if (i.type === 'feature') f++;
      else if (i.type === 'story') s++;
    });
    return { epics: e, features: f, stories: s, total: allItems.length };
  }, [allItems]);

  if (!token)
    return <ConnectScreen onConnect={handleConnect} oauthToken={oauthToken} />;

  return (
    <div className="app">
      {/* Top bar */}
      <div className="topbar">
        <div className="topbar-logo">
          <span>R</span>
          <span>I</span>
          <span style={{ fontWeight: 500, fontSize: 15, marginLeft: 4 }}>
            Board
          </span>
        </div>
        {repo && (
          <button
            className="btn btn-sm"
            onClick={() => {
              if (hasUnsavedChanges) {
                const ok = window.confirm(
                  'You have unsaved changes. Leave the board and discard them?',
                );
                if (!ok) return;
              }
              loadSeq.current++;
              setLoading(false);
              setRepo('');
              setTree([]);
              apiRef.current = null;
              persistSession(token, '');
            }}
            title="Back to dashboard"
          >
            ◀ Dashboard
          </button>
        )}
        {!repo && (
          <div className="tabs" style={{ border: 'none', padding: 0 }}>
            <button
              className={`tab ${homeView === 'dashboard' ? 'active' : ''}`}
              onClick={() => setHomeView('dashboard')}
            >
              Dashboard
            </button>
            <button
              className={`tab ${homeView === 'workflows' ? 'active' : ''}`}
              onClick={() => setHomeView('workflows')}
            >
              Workflows
            </button>
          </div>
        )}
        <RepoSelector
          currentRepo={repo}
          token={token}
          onSelect={handleRepoSelect}
        />
        <div className="topbar-spacer" />
        {repo && (
          <>
            <div className="topbar-stats">
              <span>{counts.epics} epics</span>
              <span>{counts.features} features</span>
              <span>{counts.stories} stories</span>
            </div>
            {modifiedCount > 0 && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setShowPush(true)}
              >
                Sync {modifiedCount} change{modifiedCount > 1 ? 's' : ''}
              </button>
            )}
            <button
              className="btn btn-sm"
              onClick={() => loadBoard(apiRef.current!)}
            >
              ↻ Refresh
            </button>
          </>
        )}
        <button
          className="btn btn-sm"
          onClick={() => {
            sessionStorage.removeItem(SESSION_KEY);
            setToken('');
            loadSeq.current++;
            setLoading(false);
            setRepo('');
            setTree([]);
            apiRef.current = null;
          }}
        >
          Disconnect
        </button>
      </div>
      <div className="app-body">
        <PinnedSidebar currentRepo={repo} onSelect={handleRepoSelect} />
        <div className="app-content">
          {/* Tabs */}
          {repo && (
            <div className="tabs">
              {['board', 'add issues', 'markdown import'].map((t) => (
                <button
                  key={t}
                  className={`tab ${tab === t ? 'active' : ''}`}
                  onClick={() => setTab(t)}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          )}
          {/* Main content */}
          <div className="main">
            {!repo && dashboardApi && homeView === 'dashboard' && (
              <Dashboard api={dashboardApi} />
            )}
            {!repo && dashboardApi && homeView === 'workflows' && (
              <Workflows api={dashboardApi} />
            )}
            {repo && loading && (
              <div
                style={{
                  padding: 40,
                  textAlign: 'center',
                  color: 'var(--fg3)',
                }}
              >
                Loading issues...
              </div>
            )}
            {error && (
              <div
                style={{
                  padding: 20,
                  color: 'var(--red)',
                  fontSize: 13,
                  whiteSpace: 'pre-line',
                }}
              >
                {error}
              </div>
            )}
            {repo && !loading && tab === 'board' && (
              <div style={{ maxWidth: 960, margin: '0 auto' }}>
                {tree.length === 0 ? (
                  <div
                    style={{
                      padding: 40,
                      textAlign: 'center',
                      color: 'var(--fg3)',
                      fontSize: 14,
                    }}
                  >
                    No issues found. Use &quot;Markdown import&quot; to create
                    your first issues.
                  </div>
                ) : (
                  tree.map((item, i) => (
                    <TreeNode
                      key={item.number || i}
                      item={item}
                      depth={0}
                      expanded={expanded}
                      onToggle={handleToggle}
                      onEdit={handleEdit}
                      onOpen={handleOpen}
                    />
                  ))
                )}
              </div>
            )}
            {repo && !loading && tab === 'add issues' && (
              <div className="panel">
                <div
                  style={{
                    marginBottom: 12,
                    fontSize: 13,
                    color: 'var(--fg2)',
                    lineHeight: 1.6,
                  }}
                >
                  Click &quot;Edit&quot; on any issue in the board tab to modify
                  it, then use &quot;Sync&quot; to push changes to GitHub.
                </div>
                <div
                  style={{
                    padding: 24,
                    background: 'var(--bg2)',
                    borderRadius: 'var(--radius-lg)',
                    border: '1px solid var(--border)',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: 32, marginBottom: 8 }}>✎</div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>
                    Edit issues directly from the board
                  </div>
                  <div
                    style={{ fontSize: 13, color: 'var(--fg2)', marginTop: 4 }}
                  >
                    Hover over any issue and click &quot;Edit&quot; to modify
                    titles, labels, body, or state. Modified issues show an
                    orange badge and can be synced.
                  </div>
                </div>
              </div>
            )}
            {repo && !loading && tab === 'markdown import' && (
              <div className="panel">
                <div
                  style={{
                    marginBottom: 8,
                    fontSize: 12,
                    color: 'var(--fg2)',
                    lineHeight: 1.6,
                  }}
                >
                  Paste a markdown plan using{' '}
                  <code
                    style={{
                      fontFamily: 'var(--mono)',
                      background: 'var(--bg2)',
                      padding: '1px 5px',
                      borderRadius: 4,
                    }}
                  >
                    # Epic:
                  </code>{' '}
                  <code
                    style={{
                      fontFamily: 'var(--mono)',
                      background: 'var(--bg2)',
                      padding: '1px 5px',
                      borderRadius: 4,
                    }}
                  >
                    ## Feature:
                  </code>{' '}
                  <code
                    style={{
                      fontFamily: 'var(--mono)',
                      background: 'var(--bg2)',
                      padding: '1px 5px',
                      borderRadius: 4,
                    }}
                  >
                    ### Story:
                  </code>{' '}
                  headings with{' '}
                  <code
                    style={{
                      fontFamily: 'var(--mono)',
                      background: 'var(--bg2)',
                      padding: '1px 5px',
                      borderRadius: 4,
                    }}
                  >
                    labels:
                  </code>{' '}
                  and{' '}
                  <code
                    style={{
                      fontFamily: 'var(--mono)',
                      background: 'var(--bg2)',
                      padding: '1px 5px',
                      borderRadius: 4,
                    }}
                  >
                    milestone:
                  </code>{' '}
                  metadata.
                </div>
                <textarea
                  className="editor-area"
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                  placeholder={
                    '# Epic: My Epic\nlabels: epic, phase-1\nmilestone: Phase 1\n---\nDescription of the epic.\n\n## Feature: My Feature\nlabels: feature, phase-1, backend\n---\nDescription.\n\n### Story: My Story\nlabels: story, phase-1\n---\nAcceptance criteria...'
                  }
                />
                {markdown && (
                  <div
                    style={{
                      marginTop: 12,
                      display: 'flex',
                      justifyContent: 'flex-end',
                    }}
                  >
                    <button
                      className="btn btn-primary"
                      onClick={handleAddFromMarkdown}
                    >
                      Create issues from markdown
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Modals */}
      {editItem && (
        <EditModal
          item={editItem}
          onSave={handleSave}
          onClose={() => setEditItem(null)}
        />
      )}
      {showPush && (
        <PushModal
          items={allItems}
          api={apiRef.current!}
          milestoneMap={milestoneMap}
          onDone={() => loadBoard(apiRef.current!)}
          onClose={() => setShowPush(false)}
        />
      )}
    </div>
  );
}

export default App;
