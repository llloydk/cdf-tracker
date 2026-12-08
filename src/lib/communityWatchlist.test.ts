import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterWatchlistFeed,
  recordProjectSiteVerification,
  toggleWatchedConstituency,
  toggleWatchedProject,
} from './communityWatchlist';

describe('communityWatchlist', () => {
  it('toggles watched constituencies/projects and filters relevant feed updates', () => {
    let wl = { constituencies: [], projectIds: [] };
    wl = toggleWatchedConstituency(wl, 'Matero');
    wl = toggleWatchedProject(wl, 'P001');
    assert.deepEqual(wl.constituencies, ['Matero']);
    assert.deepEqual(wl.projectIds, ['P001']);

    const feed = filterWatchlistFeed(
      wl,
      [
        {
          id: 'U1',
          adminName: 'Admin',
          actionType: 'update_project',
          targetId: 'P001',
          targetName: 'Matero School',
          description: 'Updated',
          timestamp: '2026-12-08',
          constituency: 'Matero',
          visibility: 'public',
        },
        {
          id: 'U2',
          adminName: 'Admin',
          actionType: 'update_project',
          targetId: 'P999',
          targetName: 'Other Project',
          description: 'Hidden',
          timestamp: '2026-12-08',
          constituency: 'Choma',
          visibility: 'public',
        },
      ],
      [
        {
          id: 'A1',
          title: 'Matero CDFC Meeting',
          body: 'Town hall',
          type: 'Meeting',
          constituency: 'Matero',
          postedBy: 'Admin',
          date: '2026-12-08',
        },
        {
          id: 'A2',
          title: 'Choma Tender',
          body: 'Other',
          type: 'Tender',
          constituency: 'Choma',
          postedBy: 'Admin',
          date: '2026-12-08',
        },
      ]
    );

    assert.equal(feed.updates.length, 1);
    assert.equal(feed.announcements.length, 1);

    wl = toggleWatchedConstituency(wl, 'matero');
    assert.deepEqual(wl.constituencies, []);
  });

  it('records and toggles citizen site verification check-ins accurately', () => {
    let map = {};
    map = recordProjectSiteVerification(map, 'P001', 'verified');
    assert.equal(map['P001'].verifiedCount, 1);
    assert.equal(map['P001'].myVote, 'verified');

    map = recordProjectSiteVerification(map, 'P001', 'issue');
    assert.equal(map['P001'].verifiedCount, 0);
    assert.equal(map['P001'].flaggedCount, 1);
    assert.equal(map['P001'].myVote, 'issue');

    map = recordProjectSiteVerification(map, 'P001', 'issue');
    assert.equal(map['P001'].flaggedCount, 0);
  });
});
