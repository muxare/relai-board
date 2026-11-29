import { describe, expect, it } from 'vitest';
import { sourcesOf, tiersOf, verifyCommand } from './proposal';

const label = (name: string) => ({ name, color: '' });

describe('verifyCommand', () => {
  it('reads the command in the form the template uses', () => {
    const body = [
      '## Problem',
      'x',
      '',
      '## Verify with',
      '',
      '```sh',
      'npm test -- foo',
      '```',
      '',
      '## Tier',
      'A1',
    ].join('\n');
    expect(verifyCommand(body)).toBe('npm test -- foo');
  });

  it('accepts CRLF line ends, tildes and a heading in another case', () => {
    expect(
      verifyCommand('## verify With\r\n~~~\r\nmake check\r\n~~~\r\n'),
    ).toBe('make check');
  });

  it.each([
    ['no body', null],
    ['no heading', '## Problem\n```sh\nnpm test\n```'],
    ['a heading without a fence', '## Verify with\nrun the tests'],
    ['an empty fence', '## Verify with\n```sh\n\n```'],
    ['an unclosed fence', '## Verify with\n```sh\nnpm test'],
    [
      'a fence only under the next heading',
      '## Verify with\n\n## Tier\n```sh\nnpm test\n```',
    ],
  ])('returns null for %s', (_, body) => {
    expect(verifyCommand(body)).toBeNull();
  });
});

describe('labels', () => {
  it('finds tiers and sources among other labels', () => {
    const labels = ['bug', 'A3', 'src:smellfix', 'A1', 'proposed'].map(label);
    expect(tiersOf(labels)).toEqual(['A1', 'A3']);
    expect(sourcesOf(labels)).toEqual(['src:smellfix']);
  });
});
