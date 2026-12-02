import { describe, expect, it } from 'vitest';
import { parseWorkflowDispatchInputs } from './parseInputs';

describe('parseWorkflowDispatchInputs', () => {
  it('returns [] when workflow is not workflow_dispatch', () => {
    const yaml = `name: ci\non: push\njobs: {}\n`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([]);
  });

  it('returns [] for short-form workflow_dispatch with no inputs', () => {
    const yaml = `name: deploy\non: workflow_dispatch\n`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([]);
  });

  it('parses flat inputs under workflow_dispatch', () => {
    const yaml = `name: deploy
on:
  workflow_dispatch:
    inputs:
      environment:
        description: 'Target env'
        required: true
        type: choice
        options: [staging, production]
      version:
        description: 'Version to deploy'
        default: 'latest'
        type: string
      dry_run:
        type: boolean
        default: 'false'
`;
    const inputs = parseWorkflowDispatchInputs(yaml);
    expect(inputs).toHaveLength(3);
    expect(inputs[0]).toMatchObject({
      name: 'environment',
      description: 'Target env',
      required: true,
      type: 'choice',
      options: ['staging', 'production'],
    });
    expect(inputs[1]).toMatchObject({
      name: 'version',
      default: 'latest',
      type: 'string',
    });
    expect(inputs[2]).toMatchObject({
      name: 'dry_run',
      type: 'boolean',
      default: 'false',
    });
  });

  it('parses block-style options list', () => {
    const yaml = `on:
  workflow_dispatch:
    inputs:
      env:
        type: choice
        options:
          - dev
          - staging
          - prod
`;
    const inputs = parseWorkflowDispatchInputs(yaml);
    expect(inputs[0].options).toEqual(['dev', 'staging', 'prod']);
  });

  it('returns [] for an inline trigger list, even one naming workflow_dispatch', () => {
    expect(
      parseWorkflowDispatchInputs(`on: [push, workflow_dispatch]\n`),
    ).toEqual([]);
  });

  it('returns [] when the on: mapping has no workflow_dispatch', () => {
    const yaml = `on:
  push:
    branches: [main]
jobs: {}
`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([]);
  });

  it('finds workflow_dispatch after another trigger in the on: mapping', () => {
    const yaml = `on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      target:
        description: "Where to"
`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([
      { name: 'target', description: 'Where to' },
    ]);
  });

  it('ignores properties under a line at name depth that is not an input name', () => {
    const yaml = `on:
  workflow_dispatch:
    inputs:
      first:
        type: string
      not_a_name: oops
        description: dropped
      second:
        required: false
`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([
      { name: 'first', type: 'string' },
      { name: 'second', required: false },
    ]);
  });

  it('reads a block options list that follows an inline description', () => {
    const yaml = `on:
  workflow_dispatch:
    inputs:
      env:
        description: 'Pick one'
        options:
          - "dev"
          - 'prod'
        # trailing comment
      other:
        type: number
`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([
      { name: 'env', description: 'Pick one', options: ['dev', 'prod'] },
      { name: 'other', type: 'number' },
    ]);
  });

  it('stops reading inputs at the next top-level key', () => {
    const yaml = `on:
  workflow_dispatch:
    inputs:
      a:
        type: string
jobs:
  b:
    type: string
`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([
      { name: 'a', type: 'string' },
    ]);
  });

  it('skips comment lines inside on: and workflow_dispatch: like YAML does', () => {
    const yaml = `on:
# manual trigger below
  workflow_dispatch:
  # inputs follow
    inputs:
      a:
        type: string
`;
    expect(parseWorkflowDispatchInputs(yaml)).toEqual([
      { name: 'a', type: 'string' },
    ]);
  });
});
