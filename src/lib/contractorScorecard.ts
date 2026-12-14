import { Announcement, ContractorTenderApplication, ExpenditureAttachment, Project } from '../types';
import { calculateProjectMetrics } from './cdfCalculations';

export interface ContractorAttachmentRecord {
  projectId: string;
  projectName: string;
  date: string;
  attachment: ExpenditureAttachment;
}

export interface ContractorScorecardItem {
  key: string;
  name: string;
  contacts: string[];
  constituencies: string[];
  sectors: string[];
  projectsCount: number;
  completedCount: number;
  ongoingCount: number;
  stalledCount: number;
  plannedCount: number;
  flaggedCount: number;
  overBudgetCount: number;
  totalBudgetAllocated: number;
  totalDisbursed: number;
  costVariancePct: number;
  onTimeCompletionRatePct: number;
  avgTransparencyPct: number;
  documentationCount: number;
  deliveryScore: number;
  riskLevel: 'Strong' | 'Watchlist' | 'High Risk';
  projects: Project[];
  attachments: ContractorAttachmentRecord[];
  tenderAnnouncements: Announcement[];
  tpin?: string;
  nccGrade?: string;
}

function normalizeContractorKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function compileContractorScorecards(
  projects: Project[],
  announcements: Announcement[] = [],
  tenderBids: ContractorTenderApplication[] = []
): ContractorScorecardItem[] {
  const groups = new Map<
    string,
    {
      displayName: string;
      contacts: Set<string>;
      extraConstituencies: Set<string>;
      extraSectors: Set<string>;
      tpin?: string;
      nccGrade?: string;
      projectMap: Map<string, Project>;
      attachments: ContractorAttachmentRecord[];
    }
  >();

  const ensureGroup = (rawName: string) => {
    const clean = rawName.trim();
    const key = normalizeContractorKey(clean);
    if (!key || key === 'unassigned' || key === 'tbd' || key === 'n/a') return null;
    let group = groups.get(key);
    if (!group) {
      group = {
        displayName: clean,
        contacts: new Set<string>(),
        extraConstituencies: new Set<string>(),
        extraSectors: new Set<string>(),
        projectMap: new Map<string, Project>(),
        attachments: [],
      };
      groups.set(key, group);
    }
    return group;
  };

  for (const proj of projects) {
    if (proj.contractor && proj.contractor.trim()) {
      const grp = ensureGroup(proj.contractor);
      if (grp) {
        grp.projectMap.set(proj.id, proj);
      }
    }

    for (const log of proj.dailyLogs || []) {
      if (!log.contractorName || !log.contractorName.trim()) continue;
      const grp = ensureGroup(log.contractorName);
      if (!grp) continue;
      grp.projectMap.set(proj.id, proj);
      if (log.contractorContact && log.contractorContact.trim()) {
        grp.contacts.add(log.contractorContact.trim());
      }
      for (const att of log.attachments || []) {
        grp.attachments.push({
          projectId: proj.id,
          projectName: proj.name,
          date: log.date,
          attachment: att,
        });
      }
    }
  }

  for (const bid of tenderBids) {
    if (bid.status !== 'Awarded') continue;
    const grp = ensureGroup(bid.companyName);
    if (!grp) continue;
    if (bid.phone?.trim()) grp.contacts.add(bid.phone.trim());
    if (bid.email?.trim()) grp.contacts.add(bid.email.trim());
    if (bid.constituency?.trim()) grp.extraConstituencies.add(bid.constituency.trim());
    if (bid.sector?.trim()) grp.extraSectors.add(bid.sector.trim());
    if (bid.tpin?.trim()) grp.tpin = bid.tpin.trim();
    if (bid.nccGrade) grp.nccGrade = bid.nccGrade;
  }

  const tenderNotices = announcements.filter((a) => a.type === 'Tender');
  const results: ContractorScorecardItem[] = [];

  for (const [key, grp] of groups.entries()) {
    const projList = Array.from(grp.projectMap.values());
    const constituencies = Array.from(
      new Set([...projList.map((p) => p.constituency), ...Array.from(grp.extraConstituencies)])
    ).sort();
    const sectors = Array.from(
      new Set([...projList.map((p) => p.sector), ...Array.from(grp.extraSectors)])
    ).sort();

    let completedCount = 0;
    let ongoingCount = 0;
    let stalledCount = 0;
    let plannedCount = 0;
    let flaggedCount = 0;
    let overBudgetCount = 0;
    let totalBudgetAllocated = 0;
    let totalDisbursed = 0;
    let transparencySum = 0;

    for (const proj of projList) {
      const m = calculateProjectMetrics(proj);
      totalBudgetAllocated += m.budget;
      totalDisbursed += m.spent;
      transparencySum += m.transparencyPct;
      if (proj.status === 'complete') completedCount++;
      else if (proj.status === 'ongoing') ongoingCount++;
      else if (proj.status === 'stalled') stalledCount++;
      else plannedCount++;

      if (proj.flagged) flaggedCount++;
      if (m.overBudget) overBudgetCount++;
    }

    const projectsCount = projList.length;
    const avgTransparencyPct = projectsCount > 0 ? Math.round(transparencySum / projectsCount) : 0;
    const costVariancePct =
      totalBudgetAllocated > 0
        ? Number((((totalDisbursed - totalBudgetAllocated) / totalBudgetAllocated) * 100).toFixed(1))
        : 0;

    const settledDenominator = completedCount + stalledCount;
    const onTimeCompletionRatePct =
      settledDenominator > 0
        ? Math.round((completedCount / settledDenominator) * 100)
        : Math.round((completedCount / Math.max(1, projectsCount)) * 100);

    // Deterministic accountability score combining transparency, non-stalled delivery, and budget adherence
    const completionHealth =
      projectsCount > 0
        ? Math.max(0, Math.min(100, Math.round(((completedCount * 100 + ongoingCount * 75 + plannedCount * 55) / projectsCount))))
        : 0;
    const budgetAdherence = Math.max(0, 100 - overBudgetCount * 35);
    const penalty = stalledCount * 12 + flaggedCount * 15;
    const rawScore = avgTransparencyPct * 0.45 + completionHealth * 0.35 + budgetAdherence * 0.2 - penalty;
    const deliveryScore = Math.max(0, Math.min(100, Math.round(rawScore)));

    const riskLevel: ContractorScorecardItem['riskLevel'] =
      stalledCount > 0 || flaggedCount > 0 || overBudgetCount > 0 || deliveryScore < 50
        ? 'High Risk'
        : deliveryScore >= 75
          ? 'Strong'
          : 'Watchlist';

    const nameToken = key.split(' ').filter((part) => part.length > 3)[0] || key;
    const matchingTenders = tenderNotices.filter((notice) => {
      const text = `${notice.title} ${notice.body}`.toLowerCase();
      if (text.includes(key) || (nameToken.length > 3 && text.includes(nameToken))) {
        return true;
      }
      return Boolean(notice.constituency && constituencies.includes(notice.constituency));
    });

    results.push({
      key,
      name: grp.displayName,
      contacts: Array.from(grp.contacts),
      constituencies,
      sectors,
      projectsCount,
      completedCount,
      ongoingCount,
      stalledCount,
      plannedCount,
      flaggedCount,
      overBudgetCount,
      totalBudgetAllocated,
      totalDisbursed,
      costVariancePct,
      onTimeCompletionRatePct,
      avgTransparencyPct,
      documentationCount: grp.attachments.length,
      deliveryScore,
      riskLevel,
      projects: projList,
      attachments: grp.attachments,
      tenderAnnouncements: matchingTenders,
      ...(grp.tpin ? { tpin: grp.tpin } : {}),
      ...(grp.nccGrade ? { nccGrade: grp.nccGrade } : {}),
    });
  }

  return results.sort((a, b) => b.deliveryScore - a.deliveryScore || b.totalDisbursed - a.totalDisbursed);
}

const SECTOR_CONTRACTORS: Record<string, string[]> = {
  Education: [
    'Lusaka Civic Contractors Ltd',
    'Chambeshi Structural Engineers',
    'Southern Heritage Construction',
  ],
  Health: [
    'Zambezi Civil Works Ltd',
    'Kafue Infrastructure Builders',
    'Eastern Corridor Engineering',
  ],
  Roads: [
    'Copperbelt Roads & Drainage Co.',
    'North-Western Civil & Mining Co.',
    'Barotse Rural Works Ltd',
  ],
  Water: [
    'Luapula Borehole & Water Systems',
    'Bangweulu Hydro & Drilling Ltd',
    'Kafue Hydro Civil Works',
  ],
  Agriculture: [
    'Muchinga Agro-Supply & Civil Ltd',
    'Mazabuka Irrigation & AgriBuild',
    'Eastern Agro-Infrastructure Co.',
  ],
  Youth: [
    'Copperstone Youth & Civic Builders',
    'Kabwata Artisan Contractors Ltd',
    'Northern Skills & Works Co.',
  ],
};

function hashSeedStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

export function resolveSeededContractor(
  proj: Pick<Project, 'id' | 'constituency' | 'sector' | 'contractor'>
): string {
  if (proj.contractor && proj.contractor.trim()) return proj.contractor.trim();
  const pool = SECTOR_CONTRACTORS[proj.sector] || SECTOR_CONTRACTORS.Education;
  const idx = hashSeedStr(`${proj.constituency}_${proj.sector}`) % pool.length;
  return pool[idx];
}

export function enrichSeededProjectsWithContractors(items: Project[]): Project[] {
  return items.map((proj) => {
    const hasExplicit = Boolean(proj.contractor && proj.contractor.trim());
    const hasLogContractor = (proj.dailyLogs || []).some((l) =>
      Boolean(l.contractorName && l.contractorName.trim())
    );
    if (hasExplicit || hasLogContractor) return proj;
    if (!/^(P0\d{2}|PF\d{3})$/.test(proj.id)) return proj;
    return {
      ...proj,
      contractor: resolveSeededContractor(proj),
    };
  });
}
