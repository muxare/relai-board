import type { Label } from '../types/github';

export const TIERS = ['A1', 'A2', 'A3'] as const;
export type Tier = (typeof TIERS)[number];

/**
 * The command under the "Verify with" heading of a proposal, or null when the
 * heading is missing or has no non-empty fenced block before the next `##`
 * heading. The form is the one in `nightshift/PROPOSAL_TEMPLATE.md`.
 */
export function verifyCommand(body: string | null | undefined): string | null {
  if (!body) return null;
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+verify with\s*$/i.test(l.trim()));
  if (start === -1) return null;

  let fence: string | null = null;
  const command: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const trimmed = line.trim();
    if (fence === null) {
      if (/^##\s/.test(trimmed)) return null;
      const open = /^(`{3,}|~{3,})/.exec(trimmed);
      if (open) fence = open[1];
      continue;
    }
    if (
      trimmed.startsWith(fence[0].repeat(fence.length)) &&
      /^[`~]+$/.test(trimmed)
    ) {
      const text = command.join('\n').trim();
      return text === '' ? null : text;
    }
    command.push(line);
  }
  return null;
}

/** The tier labels on an issue, in tier order. */
export function tiersOf(labels: Label[]): Tier[] {
  const names = new Set(labels.map((l) => l.name));
  return TIERS.filter((t) => names.has(t));
}

/** The `src:*` labels on an issue. */
export function sourcesOf(labels: Label[]): string[] {
  return labels.map((l) => l.name).filter((n) => n.startsWith('src:'));
}
