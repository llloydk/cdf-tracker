import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, FileText, MapPin, Plus, Users } from 'lucide-react';
import { ProjectRequest, WardMeeting, WardMeetingResolution } from '../types';
import { ConstituencyInfo } from '../constituencies';
import { CORE_SECTORS } from '../lib/statutoryCompliance';
import { filterWardMeetings } from '../lib/wardMeetings';

interface WardMeetingsPanelProps {
  meetings: WardMeeting[];
  constituencies: ConstituencyInfo[];
  requests?: ProjectRequest[];
  constScope?: string | null;
  isAdmin: boolean;
  onRsvpMeeting: (meetingId: string) => Promise<void>;
  onSaveMeeting?: (meeting: WardMeeting) => Promise<void>;
  onJumpToRequests?: () => void;
}

const RSVP_STORAGE_KEY = 'cdf_ward_meeting_rsvps_v1';

function loadLocalRsvps(): Record<string, boolean> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(RSVP_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export const WardMeetingsPanel: React.FC<WardMeetingsPanelProps> = ({
  meetings,
  constituencies,
  requests = [],
  constScope,
  isAdmin,
  onRsvpMeeting,
  onSaveMeeting,
  onJumpToRequests,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Scheduled' | 'Completed'>('ALL');
  const [constFilter, setConstFilter] = useState<string>(constScope || '');
  const [search, setSearch] = useState('');
  const [rsvpedIds, setRsvpedIds] = useState<Record<string, boolean>>(loadLocalRsvps);
  const [busyRsvpId, setBusyRsvpId] = useState<string | null>(null);

  // Admin creation state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newConstituency, setNewConstituency] = useState(
    constScope || constituencies[0]?.name || 'Lusaka Central'
  );
  const [newWardName, setNewWardName] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('2026-12-30');
  const [newTime, setNewTime] = useState('10:00');
  const [newVenue, setNewVenue] = useState('');
  const [newChair, setNewChair] = useState('');
  const [newAgenda, setNewAgenda] = useState('');
  const [savingMeeting, setSavingMeeting] = useState(false);

  // Admin resolution attachment state
  const [resolvingMeetingId, setResolvingMeetingId] = useState<string | null>(null);
  const [resSummary, setResSummary] = useState('');
  const [resSector, setResSector] = useState<string>(CORE_SECTORS[0]);
  const [resLinkedReqId, setResLinkedReqId] = useState('');

  const filteredMeetings = useMemo(
    () =>
      filterWardMeetings(meetings, {
        constituency: constScope || constFilter || null,
        status: statusFilter,
        search,
      }),
    [meetings, constScope, constFilter, statusFilter, search]
  );

  const totalResolutions = useMemo(
    () => meetings.reduce((sum, m) => sum + (m.resolutions?.length || 0), 0),
    [meetings]
  );

  const handleRsvp = async (meeting: WardMeeting) => {
    if (rsvpedIds[meeting.id] || busyRsvpId === meeting.id) return;
    setBusyRsvpId(meeting.id);
    try {
      await onRsvpMeeting(meeting.id);
      const next = { ...rsvpedIds, [meeting.id]: true };
      setRsvpedIds(next);
      try {
        localStorage.setItem(RSVP_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota
      }
    } finally {
      setBusyRsvpId(null);
    }
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveMeeting || !newWardName.trim() || !newTitle.trim() || !newVenue.trim()) return;
    setSavingMeeting(true);
    try {
      const record: WardMeeting = {
        id: `WM-${Date.now().toString(36).toUpperCase()}`,
        constituency: constScope || newConstituency,
        wardName: newWardName.trim(),
        title: newTitle.trim(),
        meetingDate: newDate,
        startTime: newTime,
        venue: newVenue.trim(),
        agendaSummary: newAgenda.trim() || 'Community priority setting and CDF progress verification.',
        status: 'Scheduled',
        rsvpCount: 0,
        chairpersonName: newChair.trim() || 'WDC Chairperson',
        resolutions: [],
        recordedAt: new Date().toISOString().split('T')[0],
      };
      await onSaveMeeting(record);
      setNewWardName('');
      setNewTitle('');
      setNewVenue('');
      setNewAgenda('');
      setShowCreateForm(false);
    } finally {
      setSavingMeeting(false);
    }
  };

  const handleSaveResolution = async (meeting: WardMeeting) => {
    if (!onSaveMeeting || !resSummary.trim()) return;
    setSavingMeeting(true);
    try {
      const newRes: WardMeetingResolution = {
        id: `RES-${Date.now().toString(36).toUpperCase()}`,
        summary: resSummary.trim(),
        sector: resSector,
        priorityRank: (meeting.resolutions?.length || 0) + 1,
        ...(resLinkedReqId ? { linkedRequestId: resLinkedReqId } : {}),
        recordedAt: new Date().toISOString().split('T')[0],
      };
      await onSaveMeeting({
        ...meeting,
        status: 'Completed',
        resolutions: [...(meeting.resolutions || []), newRes],
      });
      setResSummary('');
      setResLinkedReqId('');
      setResolvingMeetingId(null);
    } finally {
      setSavingMeeting(false);
    }
  };

  return (
    <div data-testid="ward-meetings-panel" className="space-y-6 animate-tab-enter">
      <div className="bg-white border border-bo rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bo pb-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-forest flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Stage 2 Need Identification · Public WDC Sittings</span>
            </div>
            <h2 className="font-serif font-bold text-xl text-ink">
              Public Ward Meeting Calendar &amp; Citizen Resolution Log
            </h2>
            <p className="text-xs text-mu max-w-2xl leading-relaxed">
              Confirm attendance for upcoming Ward Development Committee (WDC) consultation sittings or inspect ratified citizen resolutions feeding into constituency project priorities.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-mu tabular-nums">
              {meetings.filter((m) => m.status === 'Scheduled').length} upcoming · {totalResolutions} resolutions logged
            </span>
            {isAdmin && onSaveMeeting && (
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="px-3 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{showCreateForm ? 'Cancel' : 'Schedule Ward Sitting'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Admin Schedule Form */}
        {isAdmin && showCreateForm && onSaveMeeting && (
          <form
            onSubmit={handleCreateMeeting}
            className="border border-bo rounded-xl p-4 bg-slate-50/70 space-y-3 text-xs"
          >
            <h3 className="font-serif font-bold text-sm text-ink">
              Publish Official WDC Ward Meeting
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {!constScope && (
                <select
                  value={newConstituency}
                  onChange={(e) => setNewConstituency(e.target.value)}
                  className="px-3 py-2 border border-bo rounded-lg bg-white text-ink"
                >
                  {constituencies.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                placeholder="Ward Name (e.g. Lubwa Ward)"
                value={newWardName}
                onChange={(e) => setNewWardName(e.target.value)}
                className="px-3 py-2 border border-bo rounded-lg bg-white text-ink"
              />
              <input
                type="text"
                required
                placeholder="Venue (e.g. Primary School Hall)"
                value={newVenue}
                onChange={(e) => setNewVenue(e.target.value)}
                className="px-3 py-2 border border-bo rounded-lg bg-white text-ink"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Sitting Title *"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="sm:col-span-2 px-3 py-2 border border-bo rounded-lg bg-white text-ink"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="flex-1 px-2.5 py-2 border border-bo rounded-lg bg-white font-mono text-ink"
                />
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="px-2.5 py-2 border border-bo rounded-lg bg-white font-mono text-ink"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="WDC Chairperson"
                value={newChair}
                onChange={(e) => setNewChair(e.target.value)}
                className="px-3 py-2 border border-bo rounded-lg bg-white text-ink"
              />
              <input
                type="text"
                placeholder="Agenda summary..."
                value={newAgenda}
                onChange={(e) => setNewAgenda(e.target.value)}
                className="sm:col-span-2 px-3 py-2 border border-bo rounded-lg bg-white text-ink"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMeeting}
                className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                {savingMeeting ? 'Publishing...' : 'Publish Meeting Notice'}
              </button>
            </div>
          </form>
        )}

        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ward, venue, agenda, or constituency..."
            className="flex-1 px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
          />
          {!constScope && (
            <select
              value={constFilter}
              onChange={(e) => setConstFilter(e.target.value)}
              className="px-3 py-2 border border-bo rounded-lg text-xs text-ink bg-white"
            >
              <option value="">All Constituencies</option>
              {constituencies.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            {(['ALL', 'Scheduled', 'Completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  statusFilter === st ? 'bg-white text-ink font-semibold shadow-sm' : 'text-mu hover:text-ink'
                }`}
              >
                {st === 'ALL' ? 'All Sittings' : st}
              </button>
            ))}
          </div>
        </div>

        {/* Meeting Cards & Resolutions */}
        {filteredMeetings.length === 0 ? (
          <div className="border border-bo rounded-xl p-8 text-center text-xs text-mu space-y-2 bg-slate-50/40">
            <p className="font-semibold text-ink">No ward meetings match the current filter.</p>
            <p>Try clearing filters or selecting another constituency.</p>
          </div>
        ) : (
          <div className="divide-y divide-bo border border-bo rounded-xl">
            {filteredMeetings.map((m) => {
              const hasRsvped = Boolean(rsvpedIds[m.id]);
              return (
                <article key={m.id} className="p-4 sm:p-5 bg-white space-y-3 first:rounded-t-xl last:rounded-b-xl">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11px] font-mono text-mu flex flex-wrap items-center gap-1.5">
                        <span className={m.status === 'Scheduled' ? 'text-forest font-semibold' : 'text-ink font-semibold'}>
                          {m.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{m.constituency}</span>
                        <span aria-hidden="true">·</span>
                        <span>{m.wardName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {m.meetingDate} {m.startTime || ''}
                        </span>
                      </div>
                      <h3 className="font-serif font-bold text-base text-ink">{m.title}</h3>
                      <p className="text-xs text-mu flex flex-wrap items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-forest shrink-0" />
                        <span>{m.venue}</span>
                        <span aria-hidden="true">·</span>
                        <span>Chair: {m.chairpersonName}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {m.status === 'Scheduled' && (
                        <button
                          type="button"
                          onClick={() => handleRsvp(m)}
                          disabled={hasRsvped || busyRsvpId === m.id}
                          data-testid={`ward-rsvp-btn-${m.id}`}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            hasRsvped
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default'
                              : 'bg-forest hover:bg-leaf border-forest text-white'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5 shrink-0" />
                          <span className="tabular-nums">
                            {hasRsvped ? `Attending (${m.rsvpCount})` : `RSVP Attend (${m.rsvpCount})`}
                          </span>
                        </button>
                      )}
                      {m.status !== 'Scheduled' && (
                        <span className="text-xs font-mono text-mu tabular-nums">
                          {m.rsvpCount} citizens attended
                        </span>
                      )}
                      {isAdmin && onSaveMeeting && (
                        <button
                          type="button"
                          onClick={() => setResolvingMeetingId(resolvingMeetingId === m.id ? null : m.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 text-ink text-xs font-medium cursor-pointer whitespace-nowrap"
                        >
                          + Log Resolution
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{m.agendaSummary}</p>

                  {/* Resolution Log */}
                  {m.resolutions && m.resolutions.length > 0 && (
                    <div className="bg-slate-50 border border-bo rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
                        <span className="inline-flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-forest shrink-0" />
                          <span>Citizen Resolution Log ({m.resolutions.length})</span>
                        </span>
                        {onJumpToRequests && (
                          <button
                            type="button"
                            onClick={onJumpToRequests}
                            className="text-forest hover:underline cursor-pointer"
                          >
                            View Citizen Requests
                          </button>
                        )}
                      </div>
                      <ul className="space-y-1.5 text-xs">
                        {m.resolutions.map((res) => (
                          <li key={res.id} className="flex items-start gap-2 text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                            <span>
                              <strong className="font-mono text-ink">#{res.priorityRank} {res.sector}:</strong>{' '}
                              {res.summary}
                              {res.linkedProjectId && (
                                <span className="font-mono text-forest ml-1.5">· Linked {res.linkedProjectId}</span>
                              )}
                              {res.linkedRequestId && (
                                <span className="font-mono text-forest ml-1.5">· Req {res.linkedRequestId}</span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Admin Resolution Input */}
                  {isAdmin && resolvingMeetingId === m.id && (
                    <div className="border border-bo rounded-lg p-3 bg-emerald-50/40 space-y-2 text-xs">
                      <div className="font-semibold text-ink">Record Official Ward Resolution</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={resSector}
                          onChange={(e) => setResSector(e.target.value)}
                          className="px-2.5 py-1.5 border border-bo rounded-lg bg-white"
                        >
                          {CORE_SECTORS.map((sec) => (
                            <option key={sec} value={sec}>
                              {sec}
                            </option>
                          ))}
                        </select>
                        <select
                          value={resLinkedReqId}
                          onChange={(e) => setResLinkedReqId(e.target.value)}
                          className="sm:col-span-2 px-2.5 py-1.5 border border-bo rounded-lg bg-white"
                        >
                          <option value="">Optional: Link Citizen Project Request...</option>
                          {requests
                            .filter((r) => r.constituency === m.constituency)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.id} — {r.name}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Resolution summary agreed by ward assembly..."
                          value={resSummary}
                          onChange={(e) => setResSummary(e.target.value)}
                          className="flex-1 px-3 py-1.5 border border-bo rounded-lg bg-white"
                        />
                        <button
                          type="button"
                          disabled={savingMeeting || !resSummary.trim()}
                          onClick={() => handleSaveResolution(m)}
                          className="px-3 py-1.5 rounded-lg bg-forest hover:bg-leaf disabled:opacity-50 text-white font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Save Resolution
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
