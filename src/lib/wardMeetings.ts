import { WardMeeting } from '../types';
import { normalizeConstituencyKey } from './cdfCalculations';

export const DEFAULT_WARD_MEETINGS: WardMeeting[] = [
  {
    id: 'WM-2026-LSK-01',
    constituency: 'Lusaka Central',
    wardName: 'Lubwa Ward',
    title: 'Q3 Community Needs Prioritization & Bursary Vetting Sitting',
    meetingDate: '2026-12-22',
    startTime: '09:30',
    venue: 'Lubwa Community Resource Hall',
    agendaSummary:
      'Review Ward 4 drainage proposals, vet secondary boarding bursary residency forms, and confirm youth tailoring cooperative registration.',
    status: 'Scheduled',
    rsvpCount: 38,
    chairpersonName: 'Mrs. Mwamba Chanda (WDC Chair)',
    resolutions: [],
    recordedAt: '2026-12-10',
  },
  {
    id: 'WM-2026-LSK-02',
    constituency: 'Lusaka Central',
    wardName: 'Independence Ward',
    title: 'Kabulonga Clinic Annex Contractor Inspection & Resolution Sitting',
    meetingDate: '2026-11-28',
    startTime: '10:00',
    venue: 'Independence Ward Ground Pavilion',
    agendaSummary:
      'Inspected Kabulonga Clinic Extension roof framing, verified borehole solar pump tender priority, and cleared 14 TEVETA skills applicants.',
    status: 'Completed',
    rsvpCount: 64,
    chairpersonName: 'Mr. Kelvin Phiri (WDC Chair)',
    resolutions: [
      {
        id: 'RES-LSK-01',
        summary: 'Endorsed maternal wing solar backup & perimeter wall completion for CDFC allocation.',
        sector: 'Health',
        priorityRank: 1,
        linkedProjectId: 'P002',
        recordedAt: '2026-11-28',
      },
      {
        id: 'RES-LSK-02',
        summary: 'Recommended 14 ward youths for TEVETA mechanical and plumbing skills bursaries.',
        sector: 'Education',
        priorityRank: 2,
        recordedAt: '2026-11-28',
      },
    ],
    recordedAt: '2026-11-28',
  },
  {
    id: 'WM-2026-CHM-01',
    constituency: 'Choma Central',
    wardName: 'Mbabala Ward',
    title: 'Rural Borehole Siting & Women Cooperative Empowerment Sitting',
    meetingDate: '2026-12-28',
    startTime: '09:00',
    venue: 'Mbabala Primary School Assembly Ground',
    agendaSummary:
      'Select 3 drought-resilient borehole sites with hydrogeology unit and verify 10-member women hammer-mill grant dossiers.',
    status: 'Scheduled',
    rsvpCount: 51,
    chairpersonName: 'Mr. Haggai Munsanje (WDC Chair)',
    resolutions: [],
    recordedAt: '2026-12-11',
  },
  {
    id: 'WM-2026-KWE-01',
    constituency: 'Nkana',
    wardName: 'Rokana Ward',
    title: 'Market Shelter Drainage & Youth Welding Workshop Resolution',
    meetingDate: '2026-12-03',
    startTime: '14:00',
    venue: 'Rokana Civic Hall',
    agendaSummary:
      'Audited Nkana borehole drilling progress and prioritized stormwater culvert repairs along Kitwe feeder road.',
    status: 'Completed',
    rsvpCount: 47,
    chairpersonName: 'Ms. Beatrice Mulenga (WDC Chair)',
    resolutions: [
      {
        id: 'RES-NKN-01',
        summary: 'Verified contractor milestone #2 on Nkana Borehole Network; authorized IPC site clearance note.',
        sector: 'Water',
        priorityRank: 1,
        linkedProjectId: 'P008',
        recordedAt: '2026-12-03',
      },
    ],
    recordedAt: '2026-12-03',
  },
  {
    id: 'WM-2026-SOL-01',
    constituency: 'Solwezi Central',
    wardName: 'Kimiteto Ward',
    title: '5% Disaster Contingency Drainage Clearance & CDFC Feedback Forum',
    meetingDate: '2027-01-06',
    startTime: '10:00',
    venue: 'Kimiteto Market Shelter',
    agendaSummary:
      'Public briefing on rainy-season emergency culvert clearing under the 5% disaster contingency reserve and urban drainage handover.',
    status: 'Scheduled',
    rsvpCount: 29,
    chairpersonName: 'Mr. Lawrence Kapijimpanga (WDC Chair)',
    resolutions: [],
    recordedAt: '2026-12-12',
  },
];

export function mergeWardMeetings(dbMeetings: WardMeeting[]): WardMeeting[] {
  const byId = new Map<string, WardMeeting>();
  for (const m of DEFAULT_WARD_MEETINGS) {
    byId.set(m.id, m);
  }
  for (const m of dbMeetings) {
    if (m && m.id) byId.set(m.id, m);
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (a.status === 'Scheduled' && b.status !== 'Scheduled') return -1;
    if (a.status !== 'Scheduled' && b.status === 'Scheduled') return 1;
    return (b.meetingDate || '').localeCompare(a.meetingDate || '');
  });
}

export function filterWardMeetings(
  meetings: WardMeeting[],
  filters: { constituency?: string | null; status?: string; search?: string }
): WardMeeting[] {
  const targetKey = filters.constituency ? normalizeConstituencyKey(filters.constituency) : '';
  const q = (filters.search || '').trim().toLowerCase();
  return meetings.filter((m) => {
    if (targetKey && normalizeConstituencyKey(m.constituency) !== targetKey) return false;
    if (filters.status && filters.status !== 'ALL' && m.status !== filters.status) return false;
    if (
      q &&
      !`${m.title} ${m.wardName} ${m.constituency} ${m.venue} ${m.agendaSummary}`
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    return true;
  });
}
