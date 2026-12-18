import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GROUP_KINDS, NODE_KINDS, PROVIDERS } from '../src/web/components/cloud/catalog';
import { parseCloudDiagram, walk, type DItem } from '../src/web/components/cloud/parse';

const SAMPLE = `
provider: aws
title: Prod
nodes:
  - { id: users, type: users, label: Examinees }
  - type: region
    children:
      - type: vpc
        id: vpc
        children:
          - type: az
            children:
              - type: private-subnet
                children:
                  - { id: fn, type: lambda, note: arm64 }
          - { id: vpce, type: vpc-endpoint }
      - { id: ddb, type: dynamodb }
edges:
  - { from: users, to: fn, label: HTTPS }
  - { from: fn, to: [vpce, ddb], style: dashed }
`;

describe('parseCloudDiagram', () => {
  it('builds the tree and expands list edges', () => {
    const r = parseCloudDiagram(SAMPLE);
    if (!r.ok) throw new Error(r.error.code);
    const d = r.diagram;
    expect(d.provider).toBe('aws');
    expect(d.direction).toBe('right');
    const seen: string[] = [];
    walk(d.items, (it: DItem, parent) => seen.push(`${parent?.type ?? '-'}>${it.type}:${it.label}`));
    expect(seen).toEqual([
      '->users:Examinees',
      '->region:Region',
      'region>vpc:VPC',
      'vpc>az:Availability Zone',
      'az>private-subnet:Private subnet',
      'private-subnet>lambda:AWS Lambda',
      'vpc>vpc-endpoint:VPC endpoint',
      'region>dynamodb:Amazon DynamoDB',
    ]);
    expect(d.edges.map((e) => `${e.from}->${e.to}${e.dashed ? ' (dashed)' : ''}`)).toEqual(['users->fn', 'fn->vpce (dashed)', 'fn->ddb (dashed)']);
    expect(d.unknownTypes).toEqual([]);
  });

  it('keeps unknown types but reports them', () => {
    const r = parseCloudDiagram('provider: gcp\nnodes:\n  - { id: a, type: cloud-run }\n  - { id: b, type: mainframe }\n');
    expect(r.ok && r.diagram.unknownTypes).toEqual(['mainframe']);
  });

  it.each([
    ['nodes: []', 'provider'],
    ['provider: oracle\nnodes: [{ id: a, type: user }]', 'provider'],
    ['provider: aws', 'noNodes'],
    ['provider: aws\nnodes: [{ type: lambda }]', 'missingId'],
    ['provider: aws\nnodes: [{ id: a, type: lambda }, { id: a, type: s3 }]', 'duplicateId'],
    ['provider: aws\nnodes: [{ id: a, type: lambda }]\nedges: [{ from: a, to: b }]', 'unknownEndpoint'],
    ['provider: aws\nnodes: [{ id: a, type: lambda }]\nedges: [{ from: a }]', 'badEdge'],
    ['provider: aws\nnodes: [3]', 'badItem'],
    ['- just a list', 'notObject'],
    ['provider: [aws', 'yaml'],
  ])('rejects %j with %s', (src, code) => {
    const r = parseCloudDiagram(src);
    expect(r.ok ? 'ok' : r.error.code).toBe(code);
  });
});

describe('catalog', () => {
  it('resolves every icon', async () => {
    const icons = PROVIDERS.flatMap((p) => [...Object.values(NODE_KINDS[p]), ...Object.values(GROUP_KINDS[p])].map((k) => k.icon));
    const loaded = await Promise.all(icons.map((i) => (i && i.kind !== 'lucide' ? i.load() : Promise.resolve('lucide'))));
    expect(loaded.every(Boolean)).toBe(true);
  });

  it('is documented for the plugin, type by type', () => {
    const doc = fs.readFileSync(path.resolve(__dirname, '../../../plugin/skills/architecture/cloud-diagram.md'), 'utf8');
    const section = (name: string) => doc.split(`<!-- types:${name} -->`)[1]?.split('<!-- /types -->')[0] ?? '';
    const listed = (text: string, marker: string) => [...(text.split(marker)[1]?.split('\n\n')[0] ?? '').matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]);
    const general = listed(section('general'), 'Nodes:');
    expect(general.length).toBeGreaterThan(0);
    for (const p of PROVIDERS) {
      expect(listed(section(p), 'Groups:').sort(), `${p} groups`).toEqual(Object.keys(GROUP_KINDS[p]).sort());
      expect([...new Set([...general, ...listed(section(p), 'Nodes:')])].sort(), `${p} nodes`).toEqual(Object.keys(NODE_KINDS[p]).sort());
    }
  });
});
