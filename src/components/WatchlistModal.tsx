import React from 'react';
import { Bell, MapPin, Megaphone, Trash2, X } from 'lucide-react';
import { Announcement, LiveUpdate, Project } from '../types';
import { CommunityWatchlist, filterWatchlistFeed } from '../lib/communityWatchlist';

interface WatchlistModalProps {
  watchlist: CommunityWatchlist;
  projects: Project[];
  updates: LiveUpdate[];
  announcements: Announcement[];
  onRemoveConstituency: (name: string) => void;
  onRemoveProject: (projectId: string) => void;
  onInspectProject: (project: Project) => void;
  onInspectConstituency: (name: string) => void;
  onClose: () => void;
}

export const WatchlistModal: React.FC<WatchlistModalProps> = ({
  watchlist,
  projects,
  updates,
  announcements,
  onRemoveConstituency,
  onRemoveProject,
  onInspectProject,
  onInspectConstituency,
  onClose,
}) => {
  const feed = filterWatchlistFeed(watchlist, updates, announcements);
  const totalFollowing = watchlist.constituencies.length + watchlist.projectIds.length;
  const projectMap = new Map<string, Project>(projects.map((p) => [p.id, p]));

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-[2px] animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Community Watchlist Alerts"
      onClick={onClose}
    >
      <div
        data-testid="watchlist-modal"
        className="bg-white border border-bo w-full max-w-2xl rounded-xl overflow-hidden shadow-xl flex flex-col max-h-[88vh] animate-modal-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-4 border-b border-slate-800 shrink-0">
          <div>
            <div className="text-[11px] font-medium text-emerald-400">
              Citizen Watchlist · Personalized CDF Alerts
            </div>
            <h3 className="font-serif font-bold text-lg text-white mt-0.5 flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-400" />
              <span>Watched Constituencies &amp; Projects ({totalFollowing})</span>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Saved locally on your device. Live spending logs and CDFC notices matching your followed targets appear here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close community watchlist"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {totalFollowing === 0 ? (
            <div className="bg-slate-50 border border-bo rounded-lg p-5 text-xs text-mu space-y-2">
              <p className="font-semibold text-ink">You are not following any constituencies or projects yet.</p>
              <p>
                Open any constituency profile in <strong>Constituencies</strong> or click any project sheet to follow it and filter live expenditure updates and tender notices here.
              </p>
            </div>
          ) : (
            <>
              {/* Followed Constituencies & Projects */}
              <div className="space-y-3">
                <h4 className="font-serif font-bold text-sm text-ink">Following Targets</h4>
                <div className="divide-y divide-bo border border-bo rounded-lg">
                  {watchlist.constituencies.map((cName) => (
                    <div key={cName} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          onInspectConstituency(cName);
                          onClose();
                        }}
                        className="text-left min-w-0 hover:text-forest transition-colors cursor-pointer"
                      >
                        <span className="font-semibold text-ink block truncate">{cName} Constituency</span>
                        <span className="text-[11px] text-mu inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> Constituency Profile
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveConstituency(cName)}
                        aria-label={`Unfollow ${cName}`}
                        className="p-1.5 rounded-md text-mu hover:text-red-700 hover:bg-red-50 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {watchlist.projectIds.map((pid) => {
                    const proj = projectMap.get(pid);
                    return (
                      <div key={pid} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            if (proj) {
                              onInspectProject(proj);
                              onClose();
                            }
                          }}
                          className="text-left min-w-0 hover:text-forest transition-colors cursor-pointer"
                        >
                          <span className="font-semibold text-ink block truncate">
                            {proj ? proj.name : `Project ${pid}`}
                          </span>
                          <span className="text-[11px] text-mu font-mono">
                            {pid}{proj ? ` · ${proj.constituency} · ${proj.sector}` : ''}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveProject(pid)}
                          aria-label={`Unfollow ${proj ? proj.name : pid}`}
                          className="p-1.5 rounded-md text-mu hover:text-red-700 hover:bg-red-50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Relevant Announcements */}
              <div className="space-y-3 border-t border-bo pt-5">
                <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-forest" />
                  <span>Relevant CDFC &amp; National Notices ({feed.announcements.length})</span>
                </h4>
                {feed.announcements.length === 0 ? (
                  <p className="text-xs text-mu">No public announcements matching your followed constituencies yet.</p>
                ) : (
                  <div className="divide-y divide-bo border border-bo rounded-lg">
                    {feed.announcements.map((ann) => (
                      <div key={ann.id} className="p-3.5 space-y-1 text-xs">
                        <div className="text-[11px] text-mu">
                          <span className="font-semibold text-forest">{ann.type}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{ann.constituency || 'National'}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono tabular-nums">{ann.date}</span>
                        </div>
                        <div className="font-semibold text-ink">{ann.title}</div>
                        <p className="text-mu leading-relaxed line-clamp-2">{ann.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Relevant Live Activity */}
              <div className="space-y-3 border-t border-bo pt-5">
                <h4 className="font-serif font-bold text-sm text-ink">
                  Filtered Registry Activity ({feed.updates.length})
                </h4>
                {feed.updates.length === 0 ? (
                  <p className="text-xs text-mu">No public spending or milestone updates recorded yet for your watched targets.</p>
                ) : (
                  <div className="divide-y divide-bo border border-bo rounded-lg">
                    {feed.updates.map((upd) => (
                      <div key={upd.id} className="p-3.5 space-y-1 text-xs">
                        <div className="text-[11px] text-mu flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-ink">{upd.targetName}</span>
                          {upd.constituency && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{upd.constituency}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(upd.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-slate-700">{upd.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="bg-slate-50 px-6 py-3.5 border-t border-bo flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs py-2 px-4 rounded-lg cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
