import test from 'node:test';
import assert from 'node:assert/strict';
import { Project } from '../types';
import {
  areAllVisibleSelected,
  areSomeVisibleSelected,
  chunkArray,
  prepareBulkProjectStatusUpdates,
  pruneSelectedProjectIds,
  toggleAdminSelection,
  toggleSelectAllVisible,
} from './adminBulkUpdate';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'P001',
    name: 'Classroom Block',
    constituency: 'Matero',
    province: 'Lusaka',
    sector: 'Education',
    budget: 1_000_000,
    spent: 500_000,
    pct: 50,
    status: 'ongoing',
    mp: 'Hon. Sample MP',
    transparencyPct: 45,
    ...overrides,
  };
}

test('toggleAdminSelection adds and removes project IDs uniquely', () => {
  assert.deepEqual(toggleAdminSelection([], 'P001'), ['P001']);
  assert.deepEqual(toggleAdminSelection(['P001'], 'P002'), ['P001', 'P002']);
  assert.deepEqual(toggleAdminSelection(['P001', 'P002'], 'P001'), ['P002']);
  assert.deepEqual(toggleAdminSelection(['P001'], ''), ['P001']);
});

test('visible selection helpers detect none, some (indeterminate), and all states', () => {
  const visible = ['P001', 'P002', 'P003'];
  assert.equal(areAllVisibleSelected([], visible), false);
  assert.equal(areSomeVisibleSelected([], visible), false);

  assert.equal(areAllVisibleSelected(['P002'], visible), false);
  assert.equal(areSomeVisibleSelected(['P002'], visible), true);

  assert.equal(areAllVisibleSelected(['P001', 'P002', 'P003', 'P099'], visible), true);
  assert.equal(areSomeVisibleSelected(['P001', 'P002', 'P003', 'P099'], visible), false);

  assert.equal(areAllVisibleSelected(['P001'], []), false);
  assert.equal(areSomeVisibleSelected(['P001'], []), false);
});

test('toggleSelectAllVisible selects remaining visible items or clears only visible items', () => {
  // Partial -> Select all visible while preserving hidden selected item P099
  assert.deepEqual(
    toggleSelectAllVisible(['P099', 'P001'], ['P001', 'P002', 'P003']),
    ['P099', 'P001', 'P002', 'P003']
  );

  // All visible selected -> Deselect only visible items, preserve P099
  assert.deepEqual(
    toggleSelectAllVisible(['P099', 'P001', 'P002', 'P003'], ['P001', 'P002', 'P003']),
    ['P099']
  );
});

test('pruneSelectedProjectIds removes out-of-scope or deleted IDs cleanly', () => {
  const available = [{ id: 'P001' }, { id: 'P003' }];
  assert.deepEqual(
    pruneSelectedProjectIds(['P001', 'P002', 'P003', 'P001'], available),
    ['P001', 'P003']
  );
});

test('chunkArray splits large selections cleanly for Firestore writeBatch limits', () => {
  const ids = Array.from({ length: 950 }, (_, idx) => `P${String(idx + 1).padStart(3, '0')}`);
  const chunks = chunkArray(ids, 450);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 450);
  assert.equal(chunks[1].length, 450);
  assert.equal(chunks[2].length, 50);
  assert.deepEqual(chunkArray([], 450), []);
});

test('prepareBulkProjectStatusUpdates recalculates synchronized metrics and transparencyPct', () => {
  const projects = [
    makeProject({ id: 'P001', budget: 1_000_000, spent: 500_000, status: 'ongoing' }),
    makeProject({ id: 'P002', budget: 1_000_000, spent: 500_000, status: 'planned' }),
    makeProject({ id: 'P003', budget: 1_000_000, spent: 1_000_000, status: 'ongoing' }),
  ];

  const stalledUpdates = prepareBulkProjectStatusUpdates(projects, ['P001', 'P002', 'MISSING'], 'stalled');
  assert.equal(stalledUpdates.length, 2);
  assert.equal(stalledUpdates[0].id, 'P001');
  assert.equal(stalledUpdates[0].previousStatus, 'ongoing');
  assert.equal(stalledUpdates[0].fields.status, 'stalled');
  assert.equal(stalledUpdates[0].fields.pct, 50);
  assert.equal(stalledUpdates[0].fields.remaining, 500_000);
  // 50% spent (25 pts) + stalled baseline (5 pts) - stalled penalty (20 pts) = 10%
  assert.equal(stalledUpdates[0].fields.transparencyPct, 10);

  const completeUpdates = prepareBulkProjectStatusUpdates(projects, ['P003'], 'complete');
  assert.equal(completeUpdates.length, 1);
  // 100% spent (50 pts) + complete baseline (35 pts) = 85%
  assert.equal(completeUpdates[0].fields.transparencyPct, 85);
});
