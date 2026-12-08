export interface MarkdownItem {
  type: 'epic' | 'feature' | 'story';
  title: string;
  labels: string[];
  milestone: string;
  body: string;
  children?: MarkdownItem[];
}

const HEADINGS: ReadonlyArray<[RegExp, MarkdownItem['type']]> = [
  [/^#\s+Epic:\s*(.+)/, 'epic'],
  [/^##\s+Feature:\s*(.+)/, 'feature'],
  [/^###\s+Story:\s*(.+)/, 'story'],
];

function matchHeading(
  line: string,
): { type: MarkdownItem['type']; title: string } | null {
  for (const [pattern, type] of HEADINGS) {
    const match = line.match(pattern);
    if (match) return { type, title: match[1].trim() };
  }
  return null;
}

export function parseMarkdown(text: string): MarkdownItem[] {
  return buildTree(parseItems(text.split('\n')));
}

function parseItems(lines: string[]): MarkdownItem[] {
  const items: MarkdownItem[] = [];
  let current: MarkdownItem | null = null;
  let bodyLines: string[] = [];
  let inBody = false;

  function flush() {
    if (current) {
      current.body = bodyLines.join('\n').trim();
      items.push(current);
    }
    current = null;
    bodyLines = [];
    inBody = false;
  }

  for (const line of lines) {
    const heading = matchHeading(line);
    if (heading) {
      flush();
      current = { ...heading, labels: [], milestone: '', body: '' };
      continue;
    }
    if (!current) continue;
    if (inBody) {
      bodyLines.push(line);
      continue;
    }

    const labels = line.match(/^labels:\s*(.+)/);
    const milestone = labels ? null : line.match(/^milestone:\s*(.+)/);
    if (labels) {
      current.labels = labels[1]
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean);
    } else if (milestone) {
      current.milestone = milestone[1].trim();
    } else if (line.trim() === '---') {
      inBody = true;
    }
  }
  flush();

  return items;
}

function buildTree(items: MarkdownItem[]): MarkdownItem[] {
  const tree: MarkdownItem[] = [];
  let cEpic: MarkdownItem | null = null;
  let cFeature: MarkdownItem | null = null;
  for (const item of items) {
    if (item.type === 'epic') {
      cEpic = { ...item, children: [] };
      cFeature = null;
      tree.push(cEpic);
    } else if (item.type === 'feature') {
      cFeature = { ...item, children: [] };
      if (cEpic) cEpic.children!.push(cFeature);
      else tree.push(cFeature);
    } else {
      if (cFeature) cFeature.children!.push(item);
      else if (cEpic) cEpic.children!.push(item);
      else tree.push(item);
    }
  }
  return tree;
}
