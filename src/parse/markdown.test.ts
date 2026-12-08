import { describe, it, expect } from 'vitest';
import { parseMarkdown } from './markdown';

describe('parseMarkdown', () => {
  it('parses a minimal plan with epic, feature, and story', () => {
    const input = `# Epic: My Epic
labels: epic, phase-1
milestone: Phase 1
---
Epic description.

## Feature: My Feature
labels: feature, backend
---
Feature description.

### Story: My Story
labels: story
---
Acceptance criteria here.`;

    const tree = parseMarkdown(input);

    expect(tree).toHaveLength(1);
    expect(tree[0].type).toBe('epic');
    expect(tree[0].title).toBe('My Epic');
    expect(tree[0].labels).toEqual(['epic', 'phase-1']);
    expect(tree[0].milestone).toBe('Phase 1');
    expect(tree[0].body).toBe('Epic description.');
    expect(tree[0].children).toHaveLength(1);

    const feature = tree[0].children![0];
    expect(feature.type).toBe('feature');
    expect(feature.title).toBe('My Feature');
    expect(feature.labels).toEqual(['feature', 'backend']);
    expect(feature.children).toHaveLength(1);

    const story = feature.children![0];
    expect(story.type).toBe('story');
    expect(story.title).toBe('My Story');
    expect(story.body).toBe('Acceptance criteria here.');
  });

  it('handles orphan features and stories', () => {
    const input = `## Feature: Standalone Feature
labels: feature
---
No epic parent.

### Story: Standalone Story
labels: story
---
Under the feature.`;

    const tree = parseMarkdown(input);
    expect(tree).toHaveLength(1);
    expect(tree[0].type).toBe('feature');
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children![0].type).toBe('story');
  });

  it('keeps metadata-looking lines and separators after --- in the body', () => {
    const input = `# Epic: E
labels: a
---
labels: not-a-label
milestone: not-a-milestone
---
end`;

    const [epic] = parseMarkdown(input);
    expect(epic.labels).toEqual(['a']);
    expect(epic.milestone).toBe('');
    expect(epic.body).toBe(
      'labels: not-a-label\nmilestone: not-a-milestone\n---\nend',
    );
  });

  it('ends an item body at the next heading', () => {
    const input = `# Epic: E
---
epic body
## Feature: F
---
feature body`;

    const [epic] = parseMarkdown(input);
    expect(epic.body).toBe('epic body');
    expect(epic.children![0].title).toBe('F');
    expect(epic.children![0].body).toBe('feature body');
  });

  it('drops lines before the first heading and stray header lines', () => {
    const input = `preamble
labels: ignored
---
# Epic: E
stray header line
milestone: M1
---
body`;

    const tree = parseMarkdown(input);
    expect(tree).toHaveLength(1);
    expect(tree[0].labels).toEqual([]);
    expect(tree[0].milestone).toBe('M1');
    expect(tree[0].body).toBe('body');
  });

  it('only recognises a heading with its own level', () => {
    const tree = parseMarkdown('# Feature: x\n## Epic: y\n### Story: z');
    expect(tree).toHaveLength(1);
    expect(tree[0].type).toBe('story');
    expect(tree[0].title).toBe('z');
  });

  it('attaches a story directly under an epic when no feature is open', () => {
    const [epic] = parseMarkdown('# Epic: E\n### Story: S');
    expect(epic.children).toHaveLength(1);
    expect(epic.children![0].type).toBe('story');
    expect(epic.children![0].children).toBeUndefined();
  });
});
