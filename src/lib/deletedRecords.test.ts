import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DeletedRecordsMap,
  filterOutDeleted,
  loadDeletedRecordsMap,
  markRecordDeleted,
  markRecordsDeleted,
  toDeletedIdSet,
  unmarkRecordDeleted,
} from './deletedRecords';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

test('markRecordDeleted, markRecordsDeleted, and unmarkRecordDeleted persist tombstones across reloads', () => {
  const storage = createMemoryStorage();

  let map: DeletedRecordsMap = loadDeletedRecordsMap(storage);
  assert.deepEqual(map, {});

  map = markRecordDeleted(map, 'bursaries', 'BUR-SEC-001', storage);
  assert.deepEqual(map.bursaries, ['BUR-SEC-001']);

  map = markRecordsDeleted(
    map,
    [
      { scope: 'bursaries', id: 'BUR-APP-001' },
      { scope: 'bursaries', id: 'BUR-SEC-001' }, // duplicate ignored
      { scope: 'vouchers', id: 'PV-APP-001' },
      { scope: 'contracts', id: 'CTR-001' },
    ],
    storage
  );
  assert.deepEqual(map.bursaries, ['BUR-SEC-001', 'BUR-APP-001']);
  assert.deepEqual(map.vouchers, ['PV-APP-001']);
  assert.deepEqual(map.contracts, ['CTR-001']);

  // Reloading from storage preserves all deleted tombstones
  const reloaded = loadDeletedRecordsMap(storage);
  assert.deepEqual(reloaded, map);

  // Unmarking cleans up empty scopes cleanly
  const afterUnmark = unmarkRecordDeleted(reloaded, 'contracts', 'CTR-001', storage);
  assert.equal(afterUnmark.contracts, undefined);
  assert.deepEqual(loadDeletedRecordsMap(storage).bursaries, ['BUR-SEC-001', 'BUR-APP-001']);
});

test('filterOutDeleted and toDeletedIdSet reliably hide deleted items without mutating inputs', () => {
  const rows = [
    { id: 'BUR-PRIM-001', name: 'Primary A' },
    { id: 'BUR-SEC-001', name: 'Secondary B' },
    { id: 'BUR-SKL-001', name: 'Skills C' },
  ];

  const deletedSet = toDeletedIdSet(['BUR-SEC-001']);
  const visible = filterOutDeleted(rows, deletedSet);
  assert.equal(visible.length, 2);
  assert.deepEqual(
    visible.map((r) => r.id),
    ['BUR-PRIM-001', 'BUR-SKL-001']
  );
  assert.equal(rows.length, 3);
});
