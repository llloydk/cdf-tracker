import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineSubmission,
  getSavedLowBandwidthMode,
  isNetworkOfflineError,
  loadOfflineQueue,
  loadOfflineSnapshotCache,
  removeOfflineQueueItem,
  saveLowBandwidthMode,
  saveOfflineSnapshotCache,
} from './offlineQueue';
import { Project, ProjectRequest, Report } from '../types';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('offlineQueue and snapshot cache', () => {
  it('saves and loads offline project/report/request snapshot caches cleanly', () => {
    const storage = createMemoryStorage();
    const project: Project = {
      id: 'P1',
      name: 'Kabwata Borehole',
      constituency: 'Kabwata',
      province: 'Lusaka',
      sector: 'Water',
      budget: 200000,
      spent: 100000,
      pct: 50,
      status: 'ongoing',
      mp: 'Hon. MP',
    };
    const ok = saveOfflineSnapshotCache({ projects: [project], reports: [], requests: [], announcements: [] }, storage);
    assert.equal(ok, true);

    const loaded = loadOfflineSnapshotCache(storage);
    assert.ok(loaded);
    assert.equal(loaded.projects.length, 1);
    assert.equal(loaded.projects[0].name, 'Kabwata Borehole');
  });

  it('enqueues and removes offline report and request submissions reliably', () => {
    const storage = createMemoryStorage();
    const report: Report = {
      id: 'RPT-101',
      constituency: 'Matero',
      type: 'Ghost project',
      proj: 'Road Repair',
      amount: '50000',
      contact: 'Anonymous',
      desc: 'Submitted while offline in rural ward without cell coverage.',
      date: '2026-12-06',
      status: 'Received',
      acc: true,
    };
    const request: ProjectRequest = {
      id: 'REQ-102',
      submitterName: 'Chanda',
      submitterContact: '0977000000',
      constituency: 'Matero',
      sector: 'Water',
      name: 'Ward 5 Solar Borehole',
      cost: '120000',
      beneficiaries: '350 households',
      desc: 'Community water access request queued offline.',
      date: '2026-12-06',
      status: 'Pending',
    };

    enqueueOfflineSubmission({ id: report.id, kind: 'report', createdAt: '2026-12-06T08:00:00Z', payload: report }, storage);
    enqueueOfflineSubmission({ id: request.id, kind: 'request', createdAt: '2026-12-06T08:05:00Z', payload: request }, storage);

    assert.equal(loadOfflineQueue(storage).length, 2);

    removeOfflineQueueItem('RPT-101', storage);
    const remaining = loadOfflineQueue(storage);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, 'REQ-102');
  });

  it('persists low-bandwidth preference and detects offline network errors', () => {
    const storage = createMemoryStorage();
    assert.equal(getSavedLowBandwidthMode(storage), false);
    saveLowBandwidthMode(true, storage);
    assert.equal(getSavedLowBandwidthMode(storage), true);

    assert.equal(isNetworkOfflineError({ code: 'unavailable', message: 'Failed to get document because the client is offline.' }), true);
    assert.equal(isNetworkOfflineError(new Error("Could not reach Cloud Firestore backend. Backend didn't respond within 10 seconds.")), true);
    assert.equal(isNetworkOfflineError({ code: 'deadline-exceeded', message: 'Request exceeded deadline' }), true);
    assert.equal(isNetworkOfflineError(new Error('Permission denied')), false);
  });
});
