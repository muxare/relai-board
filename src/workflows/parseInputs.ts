import type { WorkflowInput } from '../types/github';

/**
 * Minimal YAML scanner for the `on.workflow_dispatch.inputs:` block of a
 * GitHub Actions workflow file. We don't pull in a real YAML library — we
 * only care about flat key:value pairs (plus `options: [...]`) under each
 * input name.
 *
 * Returns [] if the workflow is not workflow_dispatch-triggered, or has no
 * inputs.
 */
export function parseWorkflowDispatchInputs(yaml: string): WorkflowInput[] {
  const lines = yaml.replace(/\r\n?/g, '\n').split('\n');

  const on = lines.findIndex((l) => /^on\s*:/.test(l));
  if (on === -1) return [];
  // Any inline value (`on: push`, `on: workflow_dispatch`, `on: [...]`)
  // cannot carry inputs.
  if (lines[on].replace(/^on\s*:\s*/, '').trim()) return [];

  const wd = findChild(lines, on, 'workflow_dispatch');
  if (wd === -1) return [];
  const inp = findChild(lines, wd, 'inputs', leadingSpaces(lines[wd]) + 2);
  if (inp === -1) return [];

  const nameIndent = leadingSpaces(lines[inp]) + 2;
  const inputs: WorkflowInput[] = [];
  let current: WorkflowInput | null = null;
  for (const c of children(lines, inp)) {
    if (c.indent === nameIndent) {
      const m = c.text.match(/^\s*([A-Za-z0-9_-]+)\s*:\s*$/);
      current = m ? { name: m[1] } : null;
      if (current) inputs.push(current);
    } else if (current) {
      applyLine(current, c.text);
    }
  }
  return inputs;
}

type Child = { index: number; indent: number; text: string };

/**
 * The non-blank, non-comment lines nested under `lines[parent]`, up to the
 * first line indented no deeper than the parent.
 */
function* children(lines: string[], parent: number): Generator<Child> {
  const base = leadingSpaces(lines[parent]);
  for (let i = parent + 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '' || t.startsWith('#')) continue;
    const indent = leadingSpaces(lines[i]);
    if (indent <= base) return;
    yield { index: i, indent, text: lines[i] };
  }
}

/**
 * Line index of the first `key:` nested under `lines[parent]`, at
 * `exactIndent` if given, else at any depth. -1 if absent.
 */
function findChild(
  lines: string[],
  parent: number,
  key: string,
  exactIndent?: number,
): number {
  const re = new RegExp(`^\\s*${key}\\s*:`);
  for (const c of children(lines, parent)) {
    if (exactIndent !== undefined && c.indent !== exactIndent) continue;
    if (re.test(c.text)) return c.index;
  }
  return -1;
}

/** Applies one property line (`key: value` or `- item`) to an input. */
function applyLine(current: WorkflowInput, text: string): void {
  const prop = text.match(/^\s*([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
  if (prop) {
    const [, key, rawVal] = prop;
    const val = stripQuotes(rawVal.trim());
    if (key === 'description') current.description = val;
    else if (key === 'required') current.required = val === 'true';
    else if (key === 'default') current.default = val;
    else if (key === 'type') current.type = val as WorkflowInput['type'];
    else if (key === 'options') current.options = parseInlineList(val);
    return;
  }
  // A continued options list with `- value` items.
  const item = text.match(/^\s*-\s+(.+)$/);
  if (item) {
    current.options = current.options || [];
    current.options.push(stripQuotes(item[1].trim()));
  }
}

function leadingSpaces(line: string): number {
  return line.length - line.trimStart().length;
}

function stripQuotes(v: string): string {
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  )
    return v.slice(1, -1);
  return v;
}

function parseInlineList(v: string): string[] | undefined {
  if (!v.startsWith('[') || !v.endsWith(']')) return undefined;
  return v
    .slice(1, -1)
    .split(',')
    .map((s) => stripQuotes(s.trim()))
    .filter(Boolean);
}
