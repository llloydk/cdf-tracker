import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Shield, RefreshCw, Search, Lock } from 'lucide-react';
import { ConstituencyInfo } from '../constituencies';
import { fetchApiJson } from '../lib/apiBase';

export interface RenderDirectoryAccount {
  id: string;
  role: 'Admin' | 'Constituency Admin';
  name: string;
  username: string;
  constituency: string;
  email: string;
  status: 'ready' | 'needs_email' | 'needs_password';
  source: 'render';
}

interface AdminAccessControlPanelProps {
  adminToken: string | null;
  currentUsername: string;
  constituencies: ConstituencyInfo[];
}

export const AdminAccessControlPanel: React.FC<AdminAccessControlPanelProps> = ({
  adminToken,
  currentUsername,
}) => {
  const [accounts, setAccounts] = useState<RenderDirectoryAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'Admin' | 'Constituency Admin'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'incomplete'>('all');

  const loadDirectory = useCallback(async () => {
    if (!adminToken) {
      setLoadError('Your session expired. Sign in again as National Administrator.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    const result = await fetchApiJson<{
      ok?: boolean;
      accounts?: RenderDirectoryAccount[];
      error?: string;
    }>('/api/auth/admin/directory', {
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
      cache: 'no-store',
    });
    if (result.ok && result.data?.ok && Array.isArray(result.data.accounts)) {
      setAccounts(result.data.accounts);
    } else {
      setLoadError(result.data?.error || result.error || 'Could not load administrator directory.');
    }
    setLoading(false);
  }, [adminToken]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const counts = useMemo(() => {
    let national = 0;
    let constituency = 0;
    let ready = 0;
    let incomplete = 0;
    for (const acct of accounts) {
      if (acct.role === 'Admin') national += 1;
      else constituency += 1;
      if (acct.status === 'ready') ready += 1;
      else incomplete += 1;
    }
    return { national, constituency, ready, incomplete };
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acct) => {
      if (roleFilter !== 'all' && acct.role !== roleFilter) return false;
      if (statusFilter === 'ready' && acct.status !== 'ready') return false;
      if (statusFilter === 'incomplete' && acct.status === 'ready') return false;
      if (!q) return true;
      return (
        acct.username.toLowerCase().includes(q) ||
        acct.email.toLowerCase().includes(q) ||
        acct.constituency.toLowerCase().includes(q) ||
        acct.name.toLowerCase().includes(q)
      );
    });
  }, [accounts, searchQuery, roleFilter, statusFilter]);

  const renderStatusText = (status: RenderDirectoryAccount['status']) => {
    if (status === 'ready') {
      return <span className="text-emerald-700 font-semibold">Ready</span>;
    }
    if (status === 'needs_email') {
      return <span className="text-amber-700 font-semibold">Missing email</span>;
    }
    return <span className="text-red-700 font-semibold">Missing password</span>;
  };

  return (
    <div className="bg-white border border-bo rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-bo flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
            <Shield className="w-5 h-5 text-forest shrink-0" />
            Preloaded Administrators (Read-Only)
          </h3>
          <p className="text-xs text-mu max-w-2xl leading-relaxed">
            Visible only to the National Administrator. All account additions, removals, email updates, and password changes are made strictly in Render environment settings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDirectory()}
          disabled={loading}
          className="min-h-[40px] px-3.5 py-2 rounded-lg border border-bo text-xs font-semibold text-ink hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Quiet Unboxed Summary Metadata */}
      <div className="px-5 py-3 border-b border-bo bg-slate-50/60 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mu tabular-nums">
        <span>
          Total: <strong className="text-ink">{accounts.length}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          National Admin: <strong className="text-ink">{counts.national}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Constituency Admins: <strong className="text-ink">{counts.constituency}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Ready: <strong className="text-emerald-700">{counts.ready}</strong>
        </span>
        {counts.incomplete > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              Needs update: <strong className="text-amber-700">{counts.incomplete}</strong>
            </span>
          </>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="px-5 py-3.5 border-b border-bo flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search constituency, username, or email"
            className="w-full min-h-[38px] pl-8 pr-3 py-1.5 border border-bo rounded-lg text-xs text-ink focus:outline-none focus:border-forest"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | 'Admin' | 'Constituency Admin')}
            className="min-h-[38px] px-2.5 py-1.5 border border-bo rounded-lg text-xs bg-white text-ink focus:outline-none focus:border-forest"
          >
            <option value="all">All roles</option>
            <option value="Admin">National Admin</option>
            <option value="Constituency Admin">Constituency Admin</option>
          </select>
          <select
            aria-label="Filter by readiness"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'ready' | 'incomplete')}
            className="min-h-[38px] px-2.5 py-1.5 border border-bo rounded-lg text-xs bg-white text-ink focus:outline-none focus:border-forest"
          >
            <option value="all">All statuses</option>
            <option value="ready">Ready</option>
            <option value="incomplete">Needs update in Render</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {loadError ? (
        <div className="p-5 text-xs text-red-700 font-medium">{loadError}</div>
      ) : loading ? (
        <div className="p-5 space-y-2.5">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-5 py-10 text-center space-y-1.5">
          <Lock className="w-5 h-5 text-mu mx-auto" />
          <p className="text-sm font-semibold text-ink">No matching preloaded accounts</p>
          <p className="text-xs text-mu">
            Add or update National and Constituency Admin entries in your Render environment settings, then click Refresh.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-bo text-[11px] font-semibold text-mu bg-slate-50/40">
                <th className="px-5 py-3">Role</th>
                <th className="px-4 py-3">Constituency</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bo text-xs">
              {filtered.map((acct) => {
                const isSelf = acct.username.toLowerCase() === currentUsername.toLowerCase() && acct.role === 'Admin';
                return (
                  <tr key={acct.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3 font-semibold text-ink whitespace-nowrap">
                      {acct.role === 'Admin' ? 'National Admin' : 'Constituency Admin'}
                      {isSelf && <span className="text-mu font-normal ml-1.5">(You)</span>}
                    </td>
                    <td className="px-4 py-3 text-ink whitespace-nowrap">
                      {acct.constituency || 'All constituencies'}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink whitespace-nowrap">
                      {acct.username}
                    </td>
                    <td className="px-4 py-3 font-mono text-mu whitespace-nowrap">
                      {acct.email || 'Not set'}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {renderStatusText(acct.status)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Quiet Read-Only Footer Note */}
      <div className="px-5 py-3 border-t border-bo bg-slate-50/50 text-[11px] text-mu flex items-center gap-2">
        <Lock className="w-3.5 h-3.5 shrink-0" />
        <span>
          Read-only directory · Passwords are never displayed · Edit credentials in Render environment settings
        </span>
      </div>
    </div>
  );
};
