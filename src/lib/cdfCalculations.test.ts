import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CONSTITUENCIES_ENRICHED } from '../constituencies';
import { Project, ProjectRequest } from '../types';
import {
  LEGACY_CONSTITUENCY_ALIASES,
  calculateConstituencyMetrics,
  mergeCanonicalAndDbConstituencies,
  normalizeConstituencyKey,
  resolveCanonicalConstituencyName,
} from './cdfCalculations';
import { mergePromotedRequestProjects } from './systematicPipeline';

test('normalizeConstituencyKey resolves legacy aliases and strips constituency suffixes', () => {
  assert.equal(normalizeConstituencyKey('Choma'), normalizeConstituencyKey('Choma Central'));
  assert.equal(normalizeConstituencyKey('Mansa Central'), normalizeConstituencyKey('Mansa West'));
  assert.equal(normalizeConstituencyKey('Livingstone Constituency'), normalizeConstituencyKey('Livingstone Central'));
  assert.equal(normalizeConstituencyKey('  Lusaka  Central  Constituency '), 'lusaka central');
  assert.equal(normalizeConstituencyKey('Itezhi-Tezhi East'), normalizeConstituencyKey('Itezhi Tezhi East Constituency'));
  assert.ok(Object.keys(LEGACY_CONSTITUENCY_ALIASES).length >= 25);
});

test('resolveCanonicalConstituencyName returns official 226 registry names', () => {
  assert.equal(resolveCanonicalConstituencyName('Choma', ALL_CONSTITUENCIES_ENRICHED), 'Choma Central');
  assert.equal(resolveCanonicalConstituencyName('Mansa Central', ALL_CONSTITUENCIES_ENRICHED), 'Mansa West');
  assert.equal(
    resolveCanonicalConstituencyName('Lusaka Central Constituency', ALL_CONSTITUENCIES_ENRICHED),
    'Lusaka Central'
  );
  assert.equal(resolveCanonicalConstituencyName('Custom Ward Zone', ALL_CONSTITUENCIES_ENRICHED), 'Custom Ward Zone');
});

test('mergeCanonicalAndDbConstituencies always retains all canonical constituencies and synthesizes project constituencies', () => {
  const partialDb = ALL_CONSTITUENCIES_ENRICHED.slice(0, 3);
  const extraProject: Project = {
    id: 'P999',
    name: 'New Settlement Clinic',
    constituency: 'Brand New Frontier Constituency',
    province: 'Western',
    sector: 'Health',
    budget: 500_000,
    spent: 100_000,
    pct: 20,
    status: 'ongoing',
    mp: 'Hon. Custom MP',
  };

  const merged = mergeCanonicalAndDbConstituencies(ALL_CONSTITUENCIES_ENRICHED, partialDb, [extraProject]);
  assert.equal(merged.length, ALL_CONSTITUENCIES_ENRICHED.length + 1);
  assert.ok(merged.some((c) => c.name === 'Choma Central'));
  assert.ok(merged.some((c) => c.name === 'Brand New Frontier'));
});

test('promoted citizen requests reconcile 1:1 with canonical constituency metrics', () => {
  const req: ProjectRequest = {
    id: 'REQ-88',
    constituency: 'Choma',
    name: 'Solar Borehole Cluster',
    sector: 'Water',
    cost: '750000',
    desc: 'Safe water supply for rural wards.',
    submitterName: 'Chomba Mutale',
    submitterContact: '0977000111',
    beneficiaries: '1,200 villagers',
    date: '2026-08-01',
    votes: 14,
    status: 'Approved',
    pipelineStage: 'Live in Public Registry',
    linkedProjectId: 'PRJ-REQ-88',
  };

  const mergedProjects = mergePromotedRequestProjects([], [req], ALL_CONSTITUENCIES_ENRICHED);
  assert.equal(mergedProjects.length, 1);
  assert.equal(mergedProjects[0].constituency, 'Choma Central');

  const chomaConst = ALL_CONSTITUENCIES_ENRICHED.find((c) => c.name === 'Choma Central');
  assert.ok(chomaConst);
  const metrics = calculateConstituencyMetrics(chomaConst!, mergedProjects, []);
  assert.equal(metrics.projectsCount, 1);
  assert.equal(metrics.totalProjectBudget, 750_000);
});
