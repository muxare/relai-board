import { isAlreadyExists, type GitHubAPI } from '../api/github';
import { getLabelStyle, NIGHTSHIFT_LABELS } from '../labels/styles';

export interface LabelSyncResult {
  repo: string;
  created: string[];
  present: string[];
  failed: { label: string; message: string }[];
  /** Set when the labels could not be listed, so nothing was attempted. */
  error?: string;
}

export type LabelSyncStatus = 'created' | 'already present' | 'failed';

export function labelSyncStatus(result: LabelSyncResult): LabelSyncStatus {
  if (result.error || result.failed.length > 0) return 'failed';
  return result.created.length > 0 ? 'created' : 'already present';
}

/**
 * Creates the night-shift labels that `repo` lacks, and leaves existing ones as
 * they are. Never rejects. The requests run one at a time, which is what GitHub
 * asks for when creating content.
 */
export async function syncNightshiftLabels(
  api: GitHubAPI,
  repo: string,
): Promise<LabelSyncResult> {
  const repoApi = api.forRepo(repo);
  const result: LabelSyncResult = {
    repo,
    created: [],
    present: [],
    failed: [],
  };

  let existing: Set<string>;
  try {
    const labels = await repoApi.getLabels();
    // GitHub compares label names without regard to case.
    existing = new Set(labels.map((l) => l.name.toLowerCase()));
  } catch (err) {
    return { ...result, error: (err as Error).message };
  }

  for (const label of NIGHTSHIFT_LABELS) {
    if (existing.has(label.toLowerCase())) {
      result.present.push(label);
      continue;
    }
    try {
      await repoApi.createLabel(label, getLabelStyle(label).ghColor);
      result.created.push(label);
    } catch (err) {
      // The list can be outdated, for example when the browser cached it.
      if (isAlreadyExists(err)) result.present.push(label);
      else result.failed.push({ label, message: (err as Error).message });
    }
  }
  return result;
}
