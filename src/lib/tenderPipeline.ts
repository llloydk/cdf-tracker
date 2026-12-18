import {
  Announcement,
  AppraisalRecord,
  CashbookVoucherRecord,
  ContractIpcRecord,
  ContractorTenderApplication,
  IcdfmisAppraisalStage,
  IcdfmisProcessWorkflowRecord,
  IcdfmisRequisitionRecord,
  IcdfmisSupplierAccount,
  Project,
  TenderPipelineStage,
} from '../types';
import { ConstituencyInfo } from '../constituencies';
import { calculateProjectMetrics, normalizeConstituencyKey, resolveCanonicalConstituencyName } from './cdfCalculations';
import { filterOutDeleted, toDeletedIdSet } from './deletedRecords';
import { inferDistrictForConstituency } from './icdfmisData';
import {
  getAppraisalStageRank,
  getContractIpcRank,
  getRequisitionStatusRank,
  getVoucherStatusRank,
  getWorkflowRank,
  normalizeProjectSector,
} from './systematicPipeline';
import { resolveConstituencyCenter } from './zambiaGeo';

export const TENDER_PIPELINE_STAGES: readonly TenderPipelineStage[] = [
  'Bid Received & TPIN Screening',
  'WDC & Technical Evaluation',
  'CDFC Procurement Review',
  'PLGO Approval & Contract Award',
  'Mobilization & IPC Tracking',
  'Active Contract Delivery',
] as const;

export function resolveTenderStage(
  bid: Pick<ContractorTenderApplication, 'status' | 'pipelineStage'>
): TenderPipelineStage {
  if (
    bid.pipelineStage &&
    (TENDER_PIPELINE_STAGES.includes(bid.pipelineStage) ||
      bid.pipelineStage === 'Rejected / Disqualified')
  ) {
    return bid.pipelineStage;
  }
  if (bid.status === 'Rejected') return 'Rejected / Disqualified';
  if (bid.status === 'Awarded') return 'PLGO Approval & Contract Award';
  if (bid.status === 'Under Evaluation') return 'WDC & Technical Evaluation';
  return 'Bid Received & TPIN Screening';
}

export function getTenderStageIndex(stage: TenderPipelineStage): number {
  return TENDER_PIPELINE_STAGES.indexOf(stage);
}

export function getNextTenderStage(current: TenderPipelineStage): TenderPipelineStage | null {
  if (current === 'Rejected / Disqualified') return TENDER_PIPELINE_STAGES[0];
  const idx = TENDER_PIPELINE_STAGES.indexOf(current);
  if (idx < 0 || idx >= TENDER_PIPELINE_STAGES.length - 1) return null;
  return TENDER_PIPELINE_STAGES[idx + 1];
}

export function mapTenderStageToStatus(
  stage: TenderPipelineStage
): ContractorTenderApplication['status'] {
  if (stage === 'Rejected / Disqualified') return 'Rejected';
  if (stage === 'Bid Received & TPIN Screening') return 'Pending';
  if (stage === 'WDC & Technical Evaluation' || stage === 'CDFC Procurement Review') {
    return 'Under Evaluation';
  }
  return 'Awarded';
}

export function mapVoucherStatusToTenderStage(
  status: CashbookVoucherRecord['status']
): TenderPipelineStage | null {
  if (status === 'Paid') return 'Mobilization & IPC Tracking';
  if (status === 'LA Approved' || status === 'Audit Verified') return 'PLGO Approval & Contract Award';
  return null;
}

export function buildAutoTenderCode(
  constituency: string,
  existingAnnouncements: Pick<Announcement, 'type' | 'tenderCode'>[]
): string {
  const prefix = (constituency || 'NAT')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'NAT';
  const count =
    existingAnnouncements.filter((a) => a.type === 'Tender' || Boolean(a.tenderCode)).length + 1;
  return `CDF/${prefix}/2026/T${String(count).padStart(3, '0')}`;
}

export function buildTenderPromotedProjectId(bid: Pick<ContractorTenderApplication, 'linkedProjectId' | 'linkedRequestId' | 'tenderId'>): string {
  if (bid.linkedProjectId && bid.linkedProjectId.trim()) return bid.linkedProjectId.trim();
  if (bid.linkedRequestId && bid.linkedRequestId.trim()) return `PRJ-${bid.linkedRequestId.trim()}`;
  return `PRJ-${bid.tenderId}`;
}

export interface TenderCascadeArtifacts {
  appraisal: AppraisalRecord;
  workflow: IcdfmisProcessWorkflowRecord;
  supplier?: IcdfmisSupplierAccount;
  contract?: ContractIpcRecord;
  requisition?: IcdfmisRequisitionRecord;
  voucher?: CashbookVoucherRecord;
  updatedProject?: Project;
  announcementAwardUpdate?: {
    id: string;
    tenderStatus: 'Open' | 'Awarded';
  };
}

export function buildTenderStageCascade(
  bid: ContractorTenderApplication,
  tenderAnnouncement: Announcement | undefined,
  constituencies: ConstituencyInfo[],
  existingProjects: Project[],
  actor: string = 'CDF Procurement Engine',
  todayIso: string = new Date().toISOString().split('T')[0]
): TenderCascadeArtifacts {
  const stage = resolveTenderStage(bid);
  const idx = getTenderStageIndex(stage);
  const isRejected = stage === 'Rejected / Disqualified';
  const matchedConst = constituencies.find(
    (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(bid.constituency)
  );
  const resolvedConstName =
    matchedConst?.name || resolveCanonicalConstituencyName(bid.constituency, constituencies) || bid.constituency;
  const province = matchedConst?.province || 'Lusaka';
  const mp = matchedConst?.mp || 'Area MP';
  const district = inferDistrictForConstituency(resolvedConstName, province);
  const actionDate = bid.stageUpdatedAt || bid.submittedDate || todayIso;
  const bidAmount = Math.max(0, Number(bid.bidAmount) || tenderAnnouncement?.tenderBudget || 250000);
  const sector = normalizeProjectSector(bid.sector || tenderAnnouncement?.tenderSector);
  const linkedRequestId = bid.linkedRequestId || tenderAnnouncement?.linkedRequestId;
  const targetProjectId =
    bid.linkedProjectId ||
    tenderAnnouncement?.linkedProjectId ||
    buildTenderPromotedProjectId({ ...bid, linkedRequestId });

  const existingProject = existingProjects.find(
    (p) =>
      p.id === targetProjectId ||
      (linkedRequestId && p.sourceRequestId === linkedRequestId)
  );

  const appraisalStage: IcdfmisAppraisalStage = isRejected
    ? 'Deferred / Rejected'
    : idx >= 4
      ? 'Disbursed'
      : idx === 3
        ? 'PLGO Ratified'
        : idx === 2
          ? 'CDFC Approved'
          : idx === 1
            ? 'Field Appraisal'
            : 'Desk Appraisal';

  const appraisal: AppraisalRecord = {
    id: `APR-${bid.id}`,
    targetType: 'Project',
    targetId: bid.id,
    targetTitle: `${bid.companyName} — Bid for ${bid.tenderTitle}`,
    component: 'Community Projects',
    constituency: bid.constituency,
    wardName: `${bid.constituency} Procurement Committee`,
    stage: appraisalStage,
    appraisalType: idx >= 1 ? 'Engineers Field Appraisal' : 'Desk Appraisal',
    appraisedBy: actor,
    roleLevel: idx >= 3 ? 'PLGO' : idx === 2 ? 'CDFC' : 'WDC',
    docsVerified: !isRejected && bid.complianceConfirmed && idx >= 0,
    siteVerified: !isRejected && idx >= 1,
    estimatedCost: bidAmount,
    remarks: `Tender Bid ${bid.id} (TPIN ${bid.tpin}, ${bid.nccGrade}) — Stage: ${stage}`,
    date: actionDate,
  };

  const currentTier: IcdfmisProcessWorkflowRecord['currentTier'] =
    idx >= 4 ? 'Finance Menu' : idx === 3 ? 'PLGO Menu' : idx === 2 ? 'CDFC Menu' : 'WDC Menu';
  const progressPct = isRejected
    ? 0
    : Math.min(100, Math.round(((idx + 1) / TENDER_PIPELINE_STAGES.length) * 100));

  const workflow: IcdfmisProcessWorkflowRecord = {
    id: `WFL-${bid.id}`,
    referenceId: bid.id,
    title: `Tender Bid: ${bid.companyName} (${bid.tenderCode || bid.tenderId})`,
    stream: 'Projects',
    constituency: bid.constituency,
    district,
    wardName: `${bid.constituency} Central`,
    currentTier,
    progressPct,
    dataEntryOfficer: actor,
    remarks: `Contractor Tender Stage: ${stage}`,
    lastActionDate: actionDate,
  };

  let supplier: IcdfmisSupplierAccount | undefined;
  let contract: ContractIpcRecord | undefined;
  let requisition: IcdfmisRequisitionRecord | undefined;
  let voucher: CashbookVoucherRecord | undefined;
  let updatedProject: Project | undefined;

  if (!isRejected && idx >= 3) {
    const supplierId = bid.linkedSupplierId || `SUP-${bid.tpin.replace(/[^a-zA-Z0-9]/g, '').slice(-8) || bid.id}`;
    supplier = {
      id: supplierId,
      name: bid.companyName,
      tpin: bid.tpin,
      category: 'Civil Contractor',
      bankOrMobile: bid.bankOrMobile || 'Zanaco Business Account',
      accountNumber: bid.accountNumber || 'Verified Procurement Account',
      constituency: bid.constituency,
      status: 'Active',
      createdAt: actionDate,
    };

    const mobilizationAmount = Math.round(bidAmount * 0.2);
    const resolvedContractId =
      bid.linkedContractId ||
      (linkedRequestId ? `CTR-${existingProject?.id || targetProjectId}` : `CTR-${bid.id}`);
    contract = {
      id: resolvedContractId,
      projectId: existingProject?.id || targetProjectId,
      projectName: existingProject?.name || bid.tenderTitle,
      constituency: bid.constituency,
      contractorName: bid.companyName,
      contractorGrade: bid.nccGrade,
      contractType: 'Works',
      contractSum: bidAmount,
      variationAmount: 0,
      ipcNumber: idx >= 5 ? 'IPC-02' : 'IPC-01',
      ipcCertifiedGross: idx >= 4 ? mobilizationAmount : 0,
      retentionPct: 10,
      ipcStatus: idx >= 5 ? 'LA Verified' : idx >= 4 ? 'Engineer Certified' : 'Draft',
      completionDate: '2026-12-30',
      updatedAt: actionDate,
    };

    requisition = {
      id: `REQ-TND-${bid.id}`,
      reqNo: `TRQ-${bid.id}`,
      stream: 'REQUISITIONS-PROJECTS',
      accountType: 'Community Projects Account',
      title: `${bid.tenderTitle} — Awarded Contractor Requisition`,
      supplierId,
      supplierName: bid.companyName,
      constituency: bid.constituency,
      amount: idx >= 4 ? mobilizationAmount : bidAmount,
      purpose: `Contract award (${bid.tenderCode || bid.tenderId}) · ${bid.nccGrade} · ${bid.durationWeeks} weeks`,
      status: idx >= 4 ? 'Paid' : 'CDFC Approved',
      date: actionDate,
      createdBy: actor,
    };

    if (idx >= 3) {
      const isPaid = idx >= 4;
      voucher = {
        id: `PV-TND-${bid.id}`,
        entryKind: 'Payment Voucher',
        voucherNo: `PV-2026-${bid.id}`,
        accountType: 'Community Projects Account',
        constituency: bid.constituency,
        district,
        payeeOrSource: bid.companyName,
        particulars: isPaid
          ? `Mobilization & IPC tranche (${stage}) for ${bid.tenderTitle}`
          : `Prepared Contract Mobilization Voucher awaiting Treasury release (${stage}) — ${bid.tenderTitle}`,
        amount: mobilizationAmount,
        status: isPaid ? 'Paid' : 'Pending CDFC',
        date: actionDate,
        recordedBy: actor,
      };
    }

    if (existingProject) {
      const nextSpent =
        idx >= 4 && existingProject.spent === 0 ? mobilizationAmount : existingProject.spent;
      const draft: Project = {
        ...existingProject,
        constituency:
          resolveCanonicalConstituencyName(existingProject.constituency || resolvedConstName, constituencies) ||
          existingProject.constituency,
        contractor: bid.companyName,
        budget: existingProject.budget > 0 ? existingProject.budget : bidAmount,
        spent: nextSpent,
        baseSpent: existingProject.spent === 0 && nextSpent > 0 ? nextSpent : existingProject.baseSpent ?? nextSpent,
        status: existingProject.status === 'planned' ? 'ongoing' : existingProject.status,
        ...(linkedRequestId && !existingProject.sourceRequestId ? { sourceRequestId: linkedRequestId } : {}),
        lastUpdated: actionDate,
      };
      const m = calculateProjectMetrics(draft);
      updatedProject = {
        ...draft,
        budget: m.budget,
        spent: m.spent,
        remaining: m.remaining,
        pct: m.utilizationPct,
        transparencyPct: m.transparencyPct,
      };
    } else if (stage === 'Active Contract Delivery') {
      const center = resolveConstituencyCenter(resolvedConstName);
      const draft: Project = {
        id: targetProjectId,
        name: bid.tenderTitle,
        constituency: resolvedConstName,
        province,
        sector,
        budget: bidAmount,
        spent: mobilizationAmount,
        baseSpent: mobilizationAmount,
        pct: 0,
        status: 'ongoing',
        mp,
        contractor: bid.companyName,
        lat: bid.lat ?? center.lat,
        lng: bid.lng ?? center.lng,
        ...(linkedRequestId ? { sourceRequestId: linkedRequestId } : {}),
        lastUpdated: actionDate,
      };
      const m = calculateProjectMetrics(draft);
      updatedProject = {
        ...draft,
        budget: m.budget,
        spent: m.spent,
        remaining: m.remaining,
        pct: m.utilizationPct,
        transparencyPct: m.transparencyPct,
      };
    }
  }

  return {
    appraisal,
    workflow,
    supplier,
    contract,
    requisition,
    voucher,
    updatedProject,
    announcementAwardUpdate:
      tenderAnnouncement && !isRejected && idx >= 3
        ? { id: tenderAnnouncement.id, tenderStatus: 'Awarded' }
        : undefined,
  };
}

export function mapAppraisalStageToTenderStage(stage: IcdfmisAppraisalStage): TenderPipelineStage {
  if (stage === 'Deferred / Rejected') return 'Rejected / Disqualified';
  if (stage === 'Disbursed') return 'Mobilization & IPC Tracking';
  if (stage === 'PLGO Ratified') return 'PLGO Approval & Contract Award';
  if (stage === 'CDFC Approved') return 'CDFC Procurement Review';
  if (stage === 'Field Appraisal') return 'WDC & Technical Evaluation';
  return 'Bid Received & TPIN Screening';
}

export function mapWorkflowTierToTenderStage(
  tier: IcdfmisProcessWorkflowRecord['currentTier'],
  progressPct: number = 0
): TenderPipelineStage {
  if (tier === 'Finance Menu') {
    if (progressPct >= 95) return 'Active Contract Delivery';
    return 'Mobilization & IPC Tracking';
  }
  if (tier === 'PLGO Menu' || tier === 'LA Admin Menu') return 'PLGO Approval & Contract Award';
  if (tier === 'CDFC Menu') return 'CDFC Procurement Review';
  if (progressPct >= 30) return 'WDC & Technical Evaluation';
  return 'Bid Received & TPIN Screening';
}

export function mapContractIpcToTenderStage(ipcStatus: ContractIpcRecord['ipcStatus']): TenderPipelineStage {
  if (ipcStatus === 'Paid') return 'Active Contract Delivery';
  if (ipcStatus === 'Engineer Certified' || ipcStatus === 'LA Verified') return 'Mobilization & IPC Tracking';
  return 'PLGO Approval & Contract Award';
}

export interface ContractIpcCascadeResult {
  voucher?: CashbookVoucherRecord;
  updatedProject?: Project;
  nextTenderStage?: TenderPipelineStage;
}

export function buildContractIpcCascade(
  contract: ContractIpcRecord,
  existingProject: Project | undefined,
  linkedBid: ContractorTenderApplication | undefined,
  constituencies: ConstituencyInfo[],
  actor: string = 'CDF Finance & Engineering',
  todayIso: string = new Date().toISOString().split('T')[0]
): ContractIpcCascadeResult {
  const matchedConst = constituencies.find(
    (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(contract.constituency)
  );
  const district = inferDistrictForConstituency(contract.constituency, matchedConst?.province || 'Lusaka');
  const retentionPct = Math.min(25, Math.max(0, Number(contract.retentionPct ?? 10)));
  const gross = Math.max(0, Number(contract.ipcCertifiedGross) || 0);
  const retentionHeld = Math.round((gross * retentionPct) / 100);
  const netPayable = Math.max(0, gross - retentionHeld);

  let voucher: CashbookVoucherRecord | undefined;
  if ((contract.ipcStatus === 'LA Verified' || contract.ipcStatus === 'Paid') && gross > 0) {
    const cleanIpc = contract.ipcNumber.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'IPC';
    voucher = {
      id: `PV-IPC-${contract.id}-${cleanIpc}`,
      entryKind: 'Payment Voucher',
      voucherNo: `PV-${contract.ipcNumber}-${contract.id.slice(-4)}`,
      accountType: 'Community Projects Account',
      constituency: contract.constituency,
      district,
      payeeOrSource: contract.contractorName,
      particulars: `${contract.ipcNumber} (${contract.ipcStatus}) for ${contract.projectName} · Gross K${gross.toLocaleString()} less ${retentionPct}% retention`,
      amount: netPayable > 0 ? netPayable : gross,
      status: contract.ipcStatus === 'Paid' ? 'Paid' : 'LA Approved',
      date: contract.updatedAt || todayIso,
      recordedBy: actor,
    };
  }

  let updatedProject: Project | undefined;
  if (existingProject) {
    const logsTotal = (existingProject.dailyLogs || []).reduce(
      (sum, l) => sum + (Number(l.amount) || 0),
      0
    );
    const paidIpcAmount = contract.ipcStatus === 'Paid' && netPayable > 0 ? netPayable : 0;
    const nextSpent = paidIpcAmount > existingProject.spent ? paidIpcAmount : existingProject.spent;
    const nextBaseSpent =
      paidIpcAmount > existingProject.spent
        ? Math.max(0, paidIpcAmount - logsTotal)
        : existingProject.baseSpent ?? existingProject.spent;
    const nextStatus: Project['status'] =
      existingProject.status === 'planned' && contract.ipcStatus !== 'Draft'
        ? 'ongoing'
        : existingProject.status;

    const draft: Project = {
      ...existingProject,
      contractor: contract.contractorName || existingProject.contractor,
      budget: existingProject.budget > 0 ? existingProject.budget : contract.contractSum,
      spent: nextSpent,
      baseSpent: nextBaseSpent,
      status: nextStatus,
      lastUpdated: contract.updatedAt || todayIso,
    };
    const m = calculateProjectMetrics(draft);
    updatedProject = {
      ...draft,
      budget: m.budget,
      spent: m.spent,
      remaining: m.remaining,
      pct: m.utilizationPct,
      transparencyPct: m.transparencyPct,
    };
  }

  let nextTenderStage: TenderPipelineStage | undefined;
  if (linkedBid) {
    const currentStage = resolveTenderStage(linkedBid);
    const currentIdx = getTenderStageIndex(currentStage);
    const candidateStage = mapContractIpcToTenderStage(contract.ipcStatus);
    const candidateIdx = getTenderStageIndex(candidateStage);
    if (currentIdx >= 0 && candidateIdx > currentIdx) {
      nextTenderStage = candidateStage;
    }
  }

  return {
    voucher,
    updatedProject,
    nextTenderStage,
  };
}

function mergeListById<T extends { id: string }>(
  base: T[],
  generated: T[],
  getRank?: (item: T) => number,
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): T[] {
  const deletedSet = toDeletedIdSet(deletedIds);
  const map = new Map<string, T>();
  for (const item of filterOutDeleted(base, deletedSet)) map.set(item.id, item);
  for (const item of filterOutDeleted(generated, deletedSet)) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else if (getRank) {
      const genRank = getRank(item);
      const exRank = getRank(existing);
      if (genRank > exRank || (genRank === -1 && exRank !== -1)) {
        map.set(item.id, { ...existing, ...item });
      }
    }
  }
  return Array.from(map.values());
}

export function mergeTenderProjects(
  projects: Project[],
  bids: ContractorTenderApplication[],
  announcements: Announcement[],
  constituencies: ConstituencyInfo[],
  deletedProjectIds?: Set<string> | ReadonlyArray<string> | null
): Project[] {
  const deletedProjSet = toDeletedIdSet(deletedProjectIds);
  const next = filterOutDeleted(projects, deletedProjSet);
  const annById = new Map(announcements.map((a) => [a.id, a]));

  for (const bid of bids) {
    const cascade = buildTenderStageCascade(
      bid,
      annById.get(bid.tenderId),
      constituencies,
      next
    );
    if (!cascade.updatedProject) continue;
    const upd = cascade.updatedProject;
    if (deletedProjSet.has(upd.id)) continue;
    const idx = next.findIndex(
      (p) =>
        p.id === upd.id ||
        (upd.sourceRequestId && p.sourceRequestId === upd.sourceRequestId)
    );
    if (idx >= 0) {
      const cur = next[idx];
      const nextSpent = upd.spent > cur.spent ? upd.spent : cur.spent;
      const draft: Project = {
        ...cur,
        constituency:
          upd.constituency ||
          resolveCanonicalConstituencyName(cur.constituency, constituencies) ||
          cur.constituency,
        contractor: upd.contractor || cur.contractor,
        spent: nextSpent,
        baseSpent: cur.spent === 0 && nextSpent > 0 ? nextSpent : cur.baseSpent,
        status: cur.status === 'planned' && upd.status === 'ongoing' ? 'ongoing' : cur.status,
        ...(upd.sourceRequestId && !cur.sourceRequestId ? { sourceRequestId: upd.sourceRequestId } : {}),
        lastUpdated: upd.lastUpdated || cur.lastUpdated,
      };
      const m = calculateProjectMetrics(draft);
      next[idx] = {
        ...draft,
        budget: m.budget,
        spent: m.spent,
        remaining: m.remaining,
        pct: m.utilizationPct,
        transparencyPct: m.transparencyPct,
      };
    } else {
      next.unshift(upd);
    }
  }
  return next;
}

export function mergeTenderSuppliers(
  suppliers: IcdfmisSupplierAccount[],
  bids: ContractorTenderApplication[],
  announcements: Announcement[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): IcdfmisSupplierAccount[] {
  const annById = new Map(announcements.map((a) => [a.id, a]));
  const generated: IcdfmisSupplierAccount[] = [];
  for (const bid of bids) {
    const c = buildTenderStageCascade(bid, annById.get(bid.tenderId), constituencies, []);
    if (c.supplier) generated.push(c.supplier);
  }
  return mergeListById(suppliers, generated, undefined, deletedIds);
}

export function mergeTenderContracts(
  contracts: ContractIpcRecord[],
  bids: ContractorTenderApplication[],
  announcements: Announcement[],
  constituencies: ConstituencyInfo[],
  projects: Project[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): ContractIpcRecord[] {
  const annById = new Map(announcements.map((a) => [a.id, a]));
  const generated: ContractIpcRecord[] = [];
  for (const bid of bids) {
    const c = buildTenderStageCascade(bid, annById.get(bid.tenderId), constituencies, projects);
    if (c.contract) generated.push(c.contract);
  }
  return mergeListById<ContractIpcRecord>(contracts, generated, getContractIpcRank, deletedIds);
}

export function mergeTenderRequisitions(
  requisitions: IcdfmisRequisitionRecord[],
  bids: ContractorTenderApplication[],
  announcements: Announcement[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): IcdfmisRequisitionRecord[] {
  const annById = new Map(announcements.map((a) => [a.id, a]));
  const generated: IcdfmisRequisitionRecord[] = [];
  for (const bid of bids) {
    const c = buildTenderStageCascade(bid, annById.get(bid.tenderId), constituencies, []);
    if (c.requisition) generated.push(c.requisition);
  }
  return mergeListById<IcdfmisRequisitionRecord>(requisitions, generated, getRequisitionStatusRank, deletedIds);
}

export function mergeTenderVouchers(
  vouchers: CashbookVoucherRecord[],
  bids: ContractorTenderApplication[],
  announcements: Announcement[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): CashbookVoucherRecord[] {
  const annById = new Map(announcements.map((a) => [a.id, a]));
  const generated: CashbookVoucherRecord[] = [];
  for (const bid of bids) {
    const c = buildTenderStageCascade(bid, annById.get(bid.tenderId), constituencies, []);
    if (c.voucher) generated.push(c.voucher);
  }
  return mergeListById<CashbookVoucherRecord>(vouchers, generated, getVoucherStatusRank, deletedIds);
}

export function mergeTenderAppraisals(
  appraisals: AppraisalRecord[],
  bids: ContractorTenderApplication[],
  announcements: Announcement[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): AppraisalRecord[] {
  const annById = new Map(announcements.map((a) => [a.id, a]));
  const generated = bids.map(
    (bid) => buildTenderStageCascade(bid, annById.get(bid.tenderId), constituencies, []).appraisal
  );
  return mergeListById<AppraisalRecord>(appraisals, generated, getAppraisalStageRank, deletedIds);
}

export function mergeTenderWorkflows(
  workflows: IcdfmisProcessWorkflowRecord[],
  bids: ContractorTenderApplication[],
  announcements: Announcement[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): IcdfmisProcessWorkflowRecord[] {
  const annById = new Map(announcements.map((a) => [a.id, a]));
  const generated = bids.map(
    (bid) => buildTenderStageCascade(bid, annById.get(bid.tenderId), constituencies, []).workflow
  );
  return mergeListById<IcdfmisProcessWorkflowRecord>(workflows, generated, getWorkflowRank, deletedIds);
}
