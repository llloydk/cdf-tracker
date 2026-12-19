import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Shield,
  UserPlus,
  KeyRound,
  Eye,
  EyeOff,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Ban,
  Search,
  Mail,
  Lock,
  Copy,
  Check,
  Pencil,
} from 'lucide-react';
import { ConstituencyInfo } from '../constituencies';
import { fetchApiJson } from '../lib/apiBase';

export type ManagedOfficerRole = 'Constituency Admin' | 'Officer' | 'ACC' | 'Admin';

export interface ManagedOfficerRecord {
  username: string;
  name: string;
  role: ManagedOfficerRole;
  constituency: string;
  email: string;
  otpEnabled: boolean;
  disabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServerAllowlistEntry {
  constituencyKey: string;
  constituency: string;
  email: string;
  otpEnabled: boolean;
  disabled: boolean;
  source: 'render';
  updatedAt?: string;
}

interface RenderSyncResult {
  configured: boolean;
  synced: boolean;
  status: 'synced' | 'not_configured' | 'failed';
  message: string;
}

interface AdminAccessControlPanelProps {
  adminToken: string | null;
  currentUsername: string;
  constituencies: ConstituencyInfo[];
}

function generateStrongPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits + '-_!@#';
  const buf = new Uint32Array(length);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(buf);
  } else {
    throw new Error('Secure random generator is unavailable in this browser.');
  }
  const chars = [
    upper[buf[0] % upper.length],
    lower[buf[1] % lower.length],
    digits[buf[2] % digits.length],
  ];
  for (let i = 3; i < length; i++) {
    chars.push(all[buf[i] % all.length]);
  }
  // Fisher-Yates shuffle using crypto random values
  for (let i = chars.length - 1; i > 0; i--) {
    const j = buf[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export const AdminAccessControlPanel: React.FC<AdminAccessControlPanelProps> = ({
  adminToken,
  currentUsername,
  constituencies,
}) => {
  const [officers, setOfficers] = useState<ManagedOfficerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [actionError, setActionError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | ManagedOfficerRole>('all');

  // Create form state
  const [name, setName] = useState('');
  const [role, setRole] = useState<ManagedOfficerRole>('Constituency Admin');
  const [constituency, setConstituency] = useState(() => constituencies[0]?.name || '');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [otpEnabled, setOtpEnabled] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Edit / Reset modal state
  const [editing, setEditing] = useState<ManagedOfficerRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<ManagedOfficerRole>('Constituency Admin');
  const [editConstituency, setEditConstituency] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editOtpEnabled, setEditOtpEnabled] = useState(false);
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete inline confirmation
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(null);
  const [busyUser, setBusyUser] = useState<string | null>(null);

  // Inner tab & server-configured constituency email allowlist state
  const [innerTab, setInnerTab] = useState<'accounts' | 'emails'>('accounts');
  const [serverAllowlist, setServerAllowlist] = useState<ServerAllowlistEntry[]>([]);
  const [renderSyncConfigured, setRenderSyncConfigured] = useState(false);
  const [renderExportValue, setRenderExportValue] = useState('');
  const [allowSearch, setAllowSearch] = useState('');
  const [allowConst, setAllowConst] = useState(() => constituencies[0]?.name || '');
  const [allowEmail, setAllowEmail] = useState('');
  const [allowOtpEnabled, setAllowOtpEnabled] = useState(true);
  const [savingAllow, setSavingAllow] = useState(false);
  const [editingAllow, setEditingAllow] = useState<ServerAllowlistEntry | null>(null);
  const [editAllowEmail, setEditAllowEmail] = useState('');
  const [editAllowOtp, setEditAllowOtp] = useState(true);
  const [editAllowDisabled, setEditAllowDisabled] = useState(false);
  const [confirmDeleteAllowKey, setConfirmDeleteAllowKey] = useState<string | null>(null);
  const [busyAllowKey, setBusyAllowKey] = useState<string | null>(null);

  useEffect(() => {
    if (!constituency && constituencies.length > 0) {
      setConstituency(constituencies[0].name);
    }
  }, [constituencies, constituency]);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    }),
    [adminToken]
  );

  const loadOfficers = useCallback(async () => {
    if (!adminToken) {
      setLoadError('Your session expired. Sign in again as National Administrator.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    const result = await fetchApiJson<{
      ok?: boolean;
      officers?: ManagedOfficerRecord[];
      serverAllowlist?: ServerAllowlistEntry[];
      renderSyncConfigured?: boolean;
      renderExportValue?: string;
      error?: string;
    }>('/api/auth/admin/officers', {
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (result.ok && result.data?.ok && Array.isArray(result.data.officers)) {
      setOfficers(result.data.officers);
      setServerAllowlist(Array.isArray(result.data.serverAllowlist) ? result.data.serverAllowlist : []);
      setRenderSyncConfigured(Boolean(result.data.renderSyncConfigured));
      setRenderExportValue(typeof result.data.renderExportValue === 'string' ? result.data.renderExportValue : '');
    } else {
      setLoadError(result.error || result.data?.error || 'Could not load accounts.');
    }
    setLoading(false);
  }, [adminToken]);

  useEffect(() => {
    void loadOfficers();
  }, [loadOfficers]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard blocked in some browsers
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    setStatusMessage('');

    const cleanName = name.trim();
    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();
    const targetConst = role === 'Admin' ? '' : constituency.trim();

    if (!cleanName || !/^[a-z0-9._-]{3,40}$/i.test(cleanUsername)) {
      setActionError('Enter a display name and a username (3–40 letters, numbers, dot, dash, or underscore).');
      return;
    }
    if (role === 'Constituency Admin' && !targetConst) {
      setActionError('Select the assigned constituency for this account.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setActionError('Enter a valid email address or leave it blank.');
      return;
    }
    if (otpEnabled && !cleanEmail) {
      setActionError('Enter an approved email address to allow email code sign-in.');
      return;
    }
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setActionError('Password must be at least 10 characters and include both letters and numbers.');
      return;
    }

    setCreating(true);
    try {
      const result = await fetchApiJson<{ ok?: boolean; officer?: ManagedOfficerRecord; error?: string }>(
        '/api/auth/admin/officers',
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: cleanName,
            role,
            constituency: targetConst,
            username: cleanUsername,
            email: cleanEmail,
            otpEnabled: role === 'Constituency Admin' ? Boolean(cleanEmail && otpEnabled) : false,
            password,
          }),
        }
      );
      if (!result.ok || !result.data?.ok || !result.data.officer) {
        setActionError(result.error || result.data?.error || 'Could not create account.');
        return;
      }
      const officerRes = result.data as {
        officer: ManagedOfficerRecord;
        serverAllowlist?: ServerAllowlistEntry[];
        renderExportValue?: string;
        renderSync?: RenderSyncResult;
      };
      setOfficers((prev) => [officerRes.officer, ...prev]);
      if (Array.isArray(officerRes.serverAllowlist)) setServerAllowlist(officerRes.serverAllowlist);
      if (typeof officerRes.renderExportValue === 'string') setRenderExportValue(officerRes.renderExportValue);
      setStatusMessage(
        `Account "${officerRes.officer.username}" created${officerRes.officer.constituency ? ` for ${officerRes.officer.constituency}` : ''}.${officerRes.renderSync?.message ? ` ${officerRes.renderSync.message}` : ' Share the credentials privately before closing this tab.'}`
      );
      setName('');
      setUsername('');
      setEmail('');
      setOtpEnabled(false);
      setPassword('');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (acct: ManagedOfficerRecord) => {
    setActionError('');
    setStatusMessage('');
    setEditing(acct);
    setEditName(acct.name);
    setEditRole(acct.role);
    setEditConstituency(acct.constituency || constituencies[0]?.name || '');
    setEditEmail(acct.email || '');
    setEditOtpEnabled(Boolean(acct.otpEnabled && acct.email));
    setEditPassword('');
    setShowEditPassword(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setActionError('');
    setStatusMessage('');

    const cleanName = editName.trim();
    const cleanEmail = editEmail.trim().toLowerCase();
    const targetConst = editRole === 'Admin' ? '' : editConstituency.trim();

    if (!cleanName) {
      setActionError('Display name cannot be empty.');
      return;
    }
    if (editRole === 'Constituency Admin' && !targetConst) {
      setActionError('Please assign a constituency.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setActionError('Please enter a valid approved email address.');
      return;
    }
    if (editPassword && (editPassword.length < 10 || !/[A-Za-z]/.test(editPassword) || !/\d/.test(editPassword))) {
      setActionError('New password must be at least 10 characters and include letters and numbers.');
      return;
    }

    setSavingEdit(true);
    try {
      const result = await fetchApiJson<{ ok?: boolean; officer?: ManagedOfficerRecord; error?: string }>(
        `/api/auth/admin/officers/${encodeURIComponent(editing.username)}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            name: cleanName,
            role: editRole,
            constituency: targetConst,
            email: cleanEmail,
            otpEnabled: editRole === 'Constituency Admin' ? Boolean(cleanEmail && editOtpEnabled) : false,
            ...(editPassword ? { password: editPassword } : {}),
          }),
        }
      );
      if (!result.ok || !result.data?.ok || !result.data.officer) {
        setActionError(result.error || result.data?.error || 'Could not save account changes.');
        return;
      }
      setOfficers((prev) =>
        prev.map((row) =>
          row.username.toLowerCase() === result.data!.officer!.username.toLowerCase()
            ? result.data!.officer!
            : row
        )
      );
      setStatusMessage(
        `Updated "${result.data.officer.username}". Any previous active session for this account has been signed out.`
      );
      setEditing(null);
      setEditPassword('');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleField = async (
    acct: ManagedOfficerRecord,
    patch: Partial<{ disabled: boolean; otpEnabled: boolean }>
  ) => {
    setActionError('');
    setStatusMessage('');
    setBusyUser(acct.username);
    try {
      const result = await fetchApiJson<{ ok?: boolean; officer?: ManagedOfficerRecord; error?: string }>(
        `/api/auth/admin/officers/${encodeURIComponent(acct.username)}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify(patch),
        }
      );
      if (!result.ok || !result.data?.ok || !result.data.officer) {
        setActionError(result.error || result.data?.error || 'Could not update account status.');
        return;
      }
      setOfficers((prev) =>
        prev.map((row) =>
          row.username.toLowerCase() === acct.username.toLowerCase() ? result.data!.officer! : row
        )
      );
      if (typeof patch.disabled === 'boolean') {
        setStatusMessage(
          patch.disabled
            ? `Account "${acct.username}" disabled and signed out.`
            : `Account "${acct.username}" re-enabled.`
        );
      } else if (typeof patch.otpEnabled === 'boolean') {
        setStatusMessage(
          patch.otpEnabled
            ? `Email code sign-in enabled for "${acct.username}".`
            : `Email code sign-in turned off for "${acct.username}".`
        );
      }
    } finally {
      setBusyUser(null);
    }
  };

  const handleDelete = async (acct: ManagedOfficerRecord) => {
    setActionError('');
    setStatusMessage('');
    setBusyUser(acct.username);
    try {
      const result = await fetchApiJson<{ ok?: boolean; error?: string }>(
        `/api/auth/admin/officers/${encodeURIComponent(acct.username)}`,
        {
          method: 'DELETE',
          headers: authHeaders,
        }
      );
      if (!result.ok || !result.data?.ok) {
        setActionError(result.error || result.data?.error || 'Could not delete account.');
        return;
      }
      const delData = result.data as {
        serverAllowlist?: ServerAllowlistEntry[];
        renderExportValue?: string;
        renderSync?: RenderSyncResult;
      };
      setOfficers((prev) => prev.filter((row) => row.username.toLowerCase() !== acct.username.toLowerCase()));
      if (Array.isArray(delData.serverAllowlist)) setServerAllowlist(delData.serverAllowlist);
      if (typeof delData.renderExportValue === 'string') setRenderExportValue(delData.renderExportValue);
      setConfirmDeleteUser(null);
      setStatusMessage(
        `Account "${acct.username}" removed.${delData.renderSync?.message ? ` ${delData.renderSync.message}` : ''}`
      );
    } finally {
      setBusyUser(null);
    }
  };

  const applyAllowlistPayload = (data: {
    serverAllowlist?: ServerAllowlistEntry[];
    renderExportValue?: string;
    renderSync?: RenderSyncResult;
  }, prefix: string) => {
    if (Array.isArray(data.serverAllowlist)) setServerAllowlist(data.serverAllowlist);
    if (typeof data.renderExportValue === 'string') setRenderExportValue(data.renderExportValue);
    setStatusMessage(data.renderSync?.message ? `${prefix} ${data.renderSync.message}` : prefix);
  };

  const handleUpsertAllowlist = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    setStatusMessage('');
    const cleanConst = allowConst.trim();
    const cleanEmail = allowEmail.trim().toLowerCase();
    if (!cleanConst || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setActionError('Select a constituency and enter a valid approved email address.');
      return;
    }
    setSavingAllow(true);
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        serverAllowlist?: ServerAllowlistEntry[];
        renderExportValue?: string;
        renderSync?: RenderSyncResult;
        error?: string;
      }>('/api/auth/admin/allowlist', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          constituency: cleanConst,
          email: cleanEmail,
          otpEnabled: allowOtpEnabled,
          disabled: false,
        }),
      });
      if (!result.ok || !result.data?.ok) {
        setActionError(result.error || result.data?.error || 'Could not save approved email.');
        return;
      }
      applyAllowlistPayload(result.data, `Updated approved email for ${cleanConst}.`);
      setAllowEmail('');
    } finally {
      setSavingAllow(false);
    }
  };

  const handleSaveEditAllowlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAllow) return;
    setActionError('');
    setStatusMessage('');
    const cleanEmail = editAllowEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setActionError('Enter a valid approved email address.');
      return;
    }
    setSavingAllow(true);
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        serverAllowlist?: ServerAllowlistEntry[];
        renderExportValue?: string;
        renderSync?: RenderSyncResult;
        error?: string;
      }>('/api/auth/admin/allowlist', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          constituency: editingAllow.constituency,
          email: cleanEmail,
          otpEnabled: editAllowOtp,
          disabled: editAllowDisabled,
        }),
      });
      if (!result.ok || !result.data?.ok) {
        setActionError(result.error || result.data?.error || 'Could not save changes.');
        return;
      }
      applyAllowlistPayload(result.data, `Updated ${editingAllow.constituency}.`);
      setEditingAllow(null);
    } finally {
      setSavingAllow(false);
    }
  };

  const handleRemoveAllowlist = async (entry: ServerAllowlistEntry) => {
    setActionError('');
    setStatusMessage('');
    setBusyAllowKey(entry.constituencyKey);
    try {
      const result = await fetchApiJson<{
        ok?: boolean;
        serverAllowlist?: ServerAllowlistEntry[];
        renderExportValue?: string;
        renderSync?: RenderSyncResult;
        error?: string;
      }>(`/api/auth/admin/allowlist/${encodeURIComponent(entry.constituencyKey)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (!result.ok || !result.data?.ok) {
        setActionError(result.error || result.data?.error || 'Could not remove entry.');
        return;
      }
      setConfirmDeleteAllowKey(null);
      applyAllowlistPayload(result.data, `Removed approved email for ${entry.constituency}.`);
    } finally {
      setBusyAllowKey(null);
    }
  };

  const filteredAllowlist = useMemo(() => {
    const q = allowSearch.trim().toLowerCase();
    if (!q) return serverAllowlist;
    return serverAllowlist.filter(
      (entry) =>
        entry.constituency.toLowerCase().includes(q) || entry.email.toLowerCase().includes(q)
    );
  }, [serverAllowlist, allowSearch]);

  const filteredOfficers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return officers.filter((acct) => {
      if (roleFilter !== 'all' && acct.role !== roleFilter) return false;
      if (!q) return true;
      return (
        acct.username.toLowerCase().includes(q) ||
        acct.name.toLowerCase().includes(q) ||
        acct.constituency.toLowerCase().includes(q) ||
        acct.email.toLowerCase().includes(q)
      );
    });
  }, [officers, searchQuery, roleFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-serif font-bold text-base text-forest flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-600" />
            Constituency &amp; Staff Access Control
          </h3>
          <p className="text-xs text-mu max-w-2xl">
            Assign unique usernames, passwords, and optional approved email addresses to each constituency.
            Only emails listed here for a matching constituency can request a one-time login code.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOfficers()}
          className="px-3 py-2 rounded-lg border border-bo text-xs font-semibold text-ink hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {statusMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl p-3 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{statusMessage}</span>
        </div>
      )}

      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-xs font-medium">
          {actionError}
        </div>
      )}

      {/* Inner Switcher: Password Accounts vs Approved Constituency Emails */}
      <div className="flex flex-wrap gap-2 border-b border-bo pb-3">
        <button
          type="button"
          onClick={() => setInnerTab('accounts')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            innerTab === 'accounts'
              ? 'bg-forest text-white'
              : 'bg-white border border-bo text-mu hover:text-ink hover:bg-slate-50'
          }`}
        >
          Staff &amp; Password Accounts ({officers.length})
        </button>
        <button
          type="button"
          onClick={() => setInnerTab('emails')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            innerTab === 'emails'
              ? 'bg-forest text-white'
              : 'bg-white border border-bo text-mu hover:text-ink hover:bg-slate-50'
          }`}
        >
          Approved Constituency Emails ({serverAllowlist.length})
        </button>
      </div>

      {innerTab === 'emails' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleUpsertAllowlist}
            className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3.5"
          >
            <div className="border-b border-bo pb-2.5 flex items-center gap-2">
              <Mail className="w-4 h-4 text-forest" />
              <h4 className="font-serif font-bold text-sm text-ink">Add or Update Approved Email</h4>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-mu block">Constituency</label>
              <select
                value={allowConst}
                onChange={(e) => setAllowConst(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
              >
                {constituencies.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-mu block">Approved Email</label>
              <input
                type="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={allowEmail}
                onChange={(e) => setAllowEmail(e.target.value)}
                placeholder="officer@council.gov.zm"
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-mu cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allowOtpEnabled}
                onChange={(e) => setAllowOtpEnabled(e.target.checked)}
                className="mt-0.5 accent-forest"
              />
              <span>Allow one-time email code sign-in for this constituency.</span>
            </label>
            <button
              type="submit"
              disabled={savingAllow}
              className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-xs shadow cursor-pointer"
            >
              {savingAllow ? 'Saving…' : 'Save Approved Email'}
            </button>
            <div className="pt-2 border-t border-bo space-y-2">
              <p className="text-[11px] text-mu leading-relaxed">
                {renderSyncConfigured
                  ? 'Automatic host sync is active. Edits apply immediately on this site and update your host environment.'
                  : 'Edits apply immediately on this site. To keep them updated in your host environment settings as well, click Copy Host Value below or connect automatic sync on the server.'}
              </p>
              <button
                type="button"
                disabled={!renderExportValue}
                onClick={() => void copyText('render-export', renderExportValue)}
                className="w-full px-3 py-2 rounded-xl border border-bo bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {copiedKey === 'render-export' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copied Updated Host Value
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Host Value
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-bo pb-3">
              <div>
                <h4 className="font-serif font-bold text-sm text-ink">Active Constituency Email List</h4>
                <p className="text-[11px] text-mu">
                  Showing {filteredAllowlist.length} of {serverAllowlist.length} constituencies
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-mu absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={allowSearch}
                  onChange={(e) => setAllowSearch(e.target.value)}
                  placeholder="Search constituency or email"
                  className="pl-8 pr-3 py-1.5 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest w-56"
                />
              </div>
            </div>

            {loading ? (
              <div className="text-xs text-mu py-8 text-center">Loading approved emails…</div>
            ) : filteredAllowlist.length === 0 ? (
              <div className="text-xs text-mu py-8 text-center">
                No matching constituency emails found. Add one using the form or in your server settings.
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {filteredAllowlist.map((entry) => {
                  const isBusy = busyAllowKey === entry.constituencyKey;
                  return (
                    <div
                      key={entry.constituencyKey}
                      className={`border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        entry.disabled ? 'border-red-200 bg-red-50/40' : 'border-bo bg-slate-50/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink">{entry.constituency}</span>
                          {entry.disabled ? (
                            <span className="text-[11px] font-bold text-red-700">Disabled</span>
                          ) : !entry.otpEnabled ? (
                            <span className="text-[11px] font-semibold text-mu">Email Code Off</span>
                          ) : null}
                        </div>
                        <div className="text-xs text-mu truncate font-mono">{entry.email}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setActionError('');
                            setEditingAllow(entry);
                            setEditAllowEmail(entry.email);
                            setEditAllowOtp(entry.otpEnabled);
                            setEditAllowDisabled(entry.disabled);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-[11px] font-semibold text-ink inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        {confirmDeleteAllowKey === entry.constituencyKey ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRemoveAllowlist(entry)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAllowKey(null)}
                              className="px-2 py-1.5 rounded-lg border border-bo bg-white text-[11px] font-semibold text-mu cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteAllowKey(entry.constituencyKey)}
                            aria-label={`Remove ${entry.constituency}`}
                            className="p-1.5 rounded-lg border border-bo bg-white hover:bg-red-50 hover:border-red-200 text-mu hover:text-red-700 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {innerTab === 'accounts' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Account Form */}
        <form
          onSubmit={handleCreateAccount}
          className="lg:col-span-5 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3.5"
        >
          <div className="border-b border-bo pb-2.5 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-forest" />
            <h4 className="font-serif font-bold text-sm text-ink">Create Account</h4>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-mu block">Role</label>
            <select
              value={role}
              onChange={(e) => {
                const nextRole = e.target.value as ManagedOfficerRole;
                setRole(nextRole);
                if (nextRole !== 'Constituency Admin') setOtpEnabled(false);
              }}
              className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
            >
              <option value="Constituency Admin">Constituency Admin (locked to 1 constituency)</option>
              <option value="Officer">National Officer</option>
              <option value="ACC">ACC Oversight</option>
              <option value="Admin">National Administrator</option>
            </select>
          </div>

          {role !== 'Admin' && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-mu block">
                {role === 'Constituency Admin' ? 'Assigned Constituency' : 'Optional Constituency Focus'}
              </label>
              <select
                value={constituency}
                onChange={(e) => setConstituency(e.target.value)}
                required={role === 'Constituency Admin'}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
              >
                {role !== 'Constituency Admin' && <option value="">All Constituencies</option>}
                {constituencies.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-mu block">Officer Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kabwata CDF Officer"
              className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-mu block">Username</label>
            <input
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. kabwata.admin"
              className="w-full px-3 py-2 border border-bo rounded-xl text-sm font-mono focus:outline-none focus:border-forest"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-mu">Password</label>
              <button
                type="button"
                onClick={() => {
                  const generated = generateStrongPassword(14);
                  setPassword(generated);
                  setShowPassword(true);
                }}
                className="text-[11px] font-semibold text-forest hover:underline cursor-pointer"
              >
                Generate strong password
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="10+ chars with letters & numbers"
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm font-mono pr-16 focus:outline-none focus:border-forest"
              />
              <div className="absolute top-1/2 -translate-y-1/2 right-2 flex items-center gap-1">
                {password && (
                  <button
                    type="button"
                    onClick={() => void copyText('new-pw', password)}
                    title="Copy password"
                    className="p-1 text-mu hover:text-ink cursor-pointer"
                  >
                    {copiedKey === 'new-pw' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1 text-mu hover:text-ink cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {role === 'Constituency Admin' && (
            <div className="space-y-2 border border-bo rounded-xl p-3 bg-slate-50/70">
              <label className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-forest" />
                Approved Email (optional)
              </label>
              <input
                type="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => {
                  const val = e.target.value;
                  setEmail(val);
                  if (!val.trim()) setOtpEnabled(false);
                }}
                placeholder="official@council.gov.zm"
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
              />
              <label className="flex items-start gap-2 text-xs text-mu cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={otpEnabled}
                  disabled={!email.trim()}
                  onChange={(e) => setOtpEnabled(e.target.checked)}
                  className="mt-0.5 accent-forest"
                />
                <span>
                  Allow one-time email code sign-in for this exact email on <strong>{constituency || 'this constituency'}</strong> only. Leave unchecked for password-only login.
                </span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={creating}
            className="w-full bg-forest hover:bg-leaf disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl text-xs shadow cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" />
            {creating ? 'Creating Account…' : 'Create & Save Account'}
          </button>

          <p className="text-[11px] text-mu leading-relaxed">
            Passwords are never shown again after saving—copy and share them directly through a private channel.
          </p>
        </form>

        {/* Accounts List */}
        <div className="lg:col-span-7 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-bo pb-3">
            <div>
              <h4 className="font-serif font-bold text-sm text-ink">Assigned Accounts</h4>
              <p className="text-[11px] text-mu">
                {officers.length} saved account{officers.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-mu absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search constituency or name"
                  className="pl-8 pr-3 py-1.5 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest w-48"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | ManagedOfficerRole)}
                className="px-2.5 py-1.5 border border-bo rounded-lg text-xs bg-white focus:outline-none focus:border-forest"
              >
                <option value="all">All Roles</option>
                <option value="Constituency Admin">Constituency Admin</option>
                <option value="Officer">National Officer</option>
                <option value="ACC">ACC Oversight</option>
                <option value="Admin">National Admin</option>
              </select>
            </div>
          </div>

          {loadError ? (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{loadError}</div>
          ) : loading ? (
            <div className="text-xs text-mu py-8 text-center">Loading accounts…</div>
          ) : filteredOfficers.length === 0 ? (
            <div className="text-xs text-mu py-8 text-center">
              No matching accounts yet. Use the form to create a constituency administrator login.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredOfficers.map((acct) => {
                const isSelf = acct.username.toLowerCase() === currentUsername.toLowerCase();
                const isBusy = busyUser === acct.username;
                return (
                  <div
                    key={acct.username}
                    className={`border rounded-xl p-3.5 transition-colors ${
                      acct.disabled ? 'border-red-200 bg-red-50/40' : 'border-bo bg-slate-50/40'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink truncate">{acct.name}</span>
                          <span className="text-[11px] font-semibold text-forest">{acct.role}</span>
                          {acct.disabled && (
                            <span className="text-[11px] font-bold text-red-700">Disabled</span>
                          )}
                          {isSelf && (
                            <span className="text-[11px] font-medium text-mu">(You)</span>
                          )}
                        </div>
                        <div className="text-xs text-mu flex flex-wrap gap-x-4 gap-y-1">
                          <span>
                            Username: <strong className="font-mono text-ink">{acct.username}</strong>
                          </span>
                          {acct.constituency && (
                            <span>
                              Constituency: <strong className="text-ink">{acct.constituency}</strong>
                            </span>
                          )}
                        </div>
                        {acct.role === 'Constituency Admin' && (
                          <div className="text-[11px] text-mu flex items-center gap-1.5">
                            <Mail className="w-3 h-3 shrink-0" />
                            {acct.email ? (
                              <span>
                                Approved email: <strong className="text-ink">{acct.email}</strong> (
                                {acct.otpEnabled ? 'email code allowed' : 'password only'})
                              </span>
                            ) : (
                              <span>Password sign-in only (email codes blocked)</span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(acct)}
                          className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-[11px] font-semibold text-ink inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit / Reset
                        </button>
                        {acct.role === 'Constituency Admin' && acct.email && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleField(acct, { otpEnabled: !acct.otpEnabled })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-[11px] font-semibold text-ink cursor-pointer disabled:opacity-50"
                          >
                            {acct.otpEnabled ? 'Disable Email Code' : 'Allow Email Code'}
                          </button>
                        )}
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleField(acct, { disabled: !acct.disabled })}
                            className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-[11px] font-semibold text-ink inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Ban className="w-3 h-3" />
                            {acct.disabled ? 'Enable' : 'Disable'}
                          </button>
                        )}
                        {!isSelf &&
                          (confirmDeleteUser === acct.username ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(acct)}
                                className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Confirm Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(null)}
                                className="px-2 py-1.5 rounded-lg border border-bo bg-white text-[11px] font-semibold text-mu cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteUser(acct.username)}
                              aria-label={`Remove ${acct.username}`}
                              className="p-1.5 rounded-lg border border-bo bg-white hover:bg-red-50 hover:border-red-200 text-mu hover:text-red-700 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-mu border-t border-bo pt-3 leading-relaxed">
            For permanent accounts across server restarts on free hosting, attach persistent storage or configure approved constituency emails in your server settings.
          </p>
        </div>
      </div>
      )}

      {/* Edit Approved Constituency Email Modal */}
      {editingAllow && (
        <div
          className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Approved Constituency Email"
        >
          <form
            onSubmit={handleSaveEditAllowlist}
            className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-3.5 relative"
          >
            <button
              type="button"
              onClick={() => setEditingAllow(null)}
              aria-label="Close dialog"
              className="absolute top-4 right-4 text-mu hover:text-ink font-bold cursor-pointer"
            >
              ✕
            </button>
            <div className="space-y-0.5">
              <h4 className="font-serif font-bold text-base text-forest">
                Edit Approved Email — {editingAllow.constituency}
              </h4>
              <p className="text-[11px] text-mu">
                Saving updates access immediately, signs out any older session for this constituency, and syncs to your host when connected.
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-mu block">Approved Email</label>
              <input
                type="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={editAllowEmail}
                onChange={(e) => setEditAllowEmail(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-mu cursor-pointer select-none">
              <input
                type="checkbox"
                checked={editAllowOtp}
                onChange={(e) => setEditAllowOtp(e.target.checked)}
                className="mt-0.5 accent-forest"
              />
              <span>Allow one-time email code sign-in for this constituency.</span>
            </label>
            <label className="flex items-start gap-2 text-xs text-mu cursor-pointer select-none">
              <input
                type="checkbox"
                checked={editAllowDisabled}
                onChange={(e) => setEditAllowDisabled(e.target.checked)}
                className="mt-0.5 accent-forest"
              />
              <span>Temporarily disable email login for this constituency.</span>
            </label>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAllow(null)}
                className="flex-1 bg-white border border-bo text-ink py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAllow}
                className="flex-1 bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {savingAllow ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit / Reset Password Modal */}
      {editing && (
        <div
          className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Account"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-3.5 relative"
          >
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Close edit dialog"
              className="absolute top-4 right-4 text-mu hover:text-ink font-bold cursor-pointer"
            >
              ✕
            </button>
            <div className="space-y-0.5">
              <h4 className="font-serif font-bold text-base text-forest flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                Edit Account — <span className="font-mono text-sm">{editing.username}</span>
              </h4>
              <p className="text-[11px] text-mu">
                Saving changes to role, constituency, approved email, or password signs out any active session for this account.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-mu block">Display Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-forest"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-mu block">Role</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as ManagedOfficerRole)}
                className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
              >
                <option value="Constituency Admin">Constituency Admin</option>
                <option value="Officer">National Officer</option>
                <option value="ACC">ACC Oversight</option>
                <option value="Admin">National Administrator</option>
              </select>
            </div>

            {editRole !== 'Admin' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-mu block">Assigned Constituency</label>
                <select
                  value={editConstituency}
                  onChange={(e) => setEditConstituency(e.target.value)}
                  required={editRole === 'Constituency Admin'}
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
                >
                  {editRole !== 'Constituency Admin' && <option value="">All Constituencies</option>}
                  {constituencies.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {editRole === 'Constituency Admin' && (
              <div className="space-y-2 border border-bo rounded-xl p-3 bg-slate-50/70">
                <label className="text-xs font-semibold text-ink block">Approved Email (optional)</label>
                <input
                  type="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={editEmail}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditEmail(val);
                    if (!val.trim()) setEditOtpEnabled(false);
                  }}
                  placeholder="official@council.gov.zm"
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm bg-white focus:outline-none focus:border-forest"
                />
                <label className="flex items-start gap-2 text-xs text-mu cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editOtpEnabled}
                    disabled={!editEmail.trim()}
                    onChange={(e) => setEditOtpEnabled(e.target.checked)}
                    className="mt-0.5 accent-forest"
                  />
                  <span>Allow one-time email code sign-in for this exact address.</span>
                </label>
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-mu">Reset Password (optional)</label>
                <button
                  type="button"
                  onClick={() => {
                    setEditPassword(generateStrongPassword(14));
                    setShowEditPassword(true);
                  }}
                  className="text-[11px] font-semibold text-forest hover:underline cursor-pointer"
                >
                  Generate strong password
                </button>
              </div>
              <div className="relative">
                <input
                  type={showEditPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full px-3 py-2 border border-bo rounded-xl text-sm font-mono pr-16 focus:outline-none focus:border-forest"
                />
                <div className="absolute top-1/2 -translate-y-1/2 right-2 flex items-center gap-1">
                  {editPassword && (
                    <button
                      type="button"
                      onClick={() => void copyText('edit-pw', editPassword)}
                      title="Copy password"
                      className="p-1 text-mu hover:text-ink cursor-pointer"
                    >
                      {copiedKey === 'edit-pw' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((prev) => !prev)}
                    aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                    className="p-1 text-mu hover:text-ink cursor-pointer"
                  >
                    {showEditPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 bg-white border border-bo text-ink py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="flex-1 bg-forest hover:bg-leaf disabled:opacity-60 text-white py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {savingEdit ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
