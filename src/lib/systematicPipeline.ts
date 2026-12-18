import {
  Application,
  AppraisalRecord,
  CashbookVoucherRecord,
  ContractIpcRecord,
  IcdfmisAppraisalStage,
  IcdfmisBursaryScheduleRecord,
  IcdfmisCdfAccountType,
  IcdfmisProcessWorkflowRecord,
  IcdfmisRequisitionRecord,
  PipelineStageHistoryEntry,
  Project,
  ProjectPipelineStage,
  ProjectRequest,
  SupportFundTrackerRecord,
  SupportPipelineStage,
} from '../types';
import { ConstituencyInfo } from '../constituencies';
import { calculateProjectMetrics, normalizeConstituencyKey, resolveCanonicalConstituencyName } from './cdfCalculations';
import { filterOutDeleted, toDeletedIdSet } from './deletedRecords';
import { inferDistrictForConstituency } from './icdfmisData';
import { ComputedSupportTrackerMetrics, parseTermMonths } from './icdfmisTrackingEngine';
import { resolveConstituencyCenter } from './zambiaGeo';

export const SUPPORT_PIPELINE_STAGES: readonly SupportPipelineStage[] = [
  'Intake & WDC Screening',
  'CDFC & PLGO Approval',
  'Requisition & Voucher Prepared',
  'Funding Released',
  'Utilization Verification',
  'Active Tracking',
] as const;

export const PROJECT_PIPELINE_STAGES: readonly ProjectPipelineStage[] = [
  'WDC Intake & Desk Appraisal',
  'CDFC & Field Approval',
  'PLGO Ratification & Procurement',
  'Funding & Treasury Release',
  'Site Mobilization & Tracking',
  'Live in Public Registry',
] as const;

export function parseMoneyAmount(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.max(0, raw) : 0;
  const cleaned = Number(String(raw || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(cleaned) ? Math.max(0, cleaned) : 0;
}

function addMonthsIso(dateIso: string, months: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateIso;
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().split('T')[0];
}

export function resolveApplicationStage(app: Pick<Application, 'status' | 'pipelineStage'>): SupportPipelineStage {
  if (
    app.pipelineStage &&
    (SUPPORT_PIPELINE_STAGES.includes(app.pipelineStage) || app.pipelineStage === 'Rejected / Deferred')
  ) {
    return app.pipelineStage;
  }
  if (app.status === 'Rejected') return 'Rejected / Deferred';
  if (app.status === 'Approved') return 'Funding Released';
  if (app.status === 'Under Review') return 'CDFC & PLGO Approval';
  return 'Intake & WDC Screening';
}

export function resolveRequestStage(
  req: Pick<ProjectRequest, 'status' | 'pipelineStage' | 'linkedProjectId'>
): ProjectPipelineStage {
  if (
    req.pipelineStage &&
    (PROJECT_PIPELINE_STAGES.includes(req.pipelineStage) || req.pipelineStage === 'Rejected / Deferred')
  ) {
    return req.pipelineStage;
  }
  if (req.linkedProjectId) return 'Live in Public Registry';
  if (req.status === 'Rejected') return 'Rejected / Deferred';
  if (req.status === 'Approved') return 'PLGO Ratification & Procurement';
  if (req.status === 'Under Review') return 'CDFC & Field Approval';
  return 'WDC Intake & Desk Appraisal';
}

export function getSupportStageIndex(stage: SupportPipelineStage): number {
  return SUPPORT_PIPELINE_STAGES.indexOf(stage);
}

export function getProjectStageIndex(stage: ProjectPipelineStage): number {
  return PROJECT_PIPELINE_STAGES.indexOf(stage);
}

export function getNextApplicationStage(current: SupportPipelineStage): SupportPipelineStage | null {
  if (current === 'Rejected / Deferred') return SUPPORT_PIPELINE_STAGES[0];
  const idx = SUPPORT_PIPELINE_STAGES.indexOf(current);
  if (idx < 0 || idx >= SUPPORT_PIPELINE_STAGES.length - 1) return null;
  return SUPPORT_PIPELINE_STAGES[idx + 1];
}

export function getNextRequestStage(current: ProjectPipelineStage): ProjectPipelineStage | null {
  if (current === 'Rejected / Deferred') return PROJECT_PIPELINE_STAGES[0];
  const idx = PROJECT_PIPELINE_STAGES.indexOf(current);
  if (idx < 0 || idx >= PROJECT_PIPELINE_STAGES.length - 1) return null;
  return PROJECT_PIPELINE_STAGES[idx + 1];
}

export function mapApplicationStageToStatus(stage: SupportPipelineStage): Application['status'] {
  if (stage === 'Rejected / Deferred') return 'Rejected';
  if (stage === 'Intake & WDC Screening') return 'Pending';
  if (stage === 'CDFC & PLGO Approval') return 'Under Review';
  return 'Approved';
}

export function mapRequestStageToStatus(stage: ProjectPipelineStage): ProjectRequest['status'] {
  if (stage === 'Rejected / Deferred') return 'Rejected';
  if (stage === 'WDC Intake & Desk Appraisal') return 'Pending';
  if (stage === 'CDFC & Field Approval') return 'Under Review';
  return 'Approved';
}

export function appendStageHistory(
  existing: PipelineStageHistoryEntry[] | undefined,
  stage: string,
  actor: string,
  note?: string,
  dateIso: string = new Date().toISOString().split('T')[0]
): PipelineStageHistoryEntry[] {
  const history = Array.isArray(existing) ? [...existing] : [];
  history.push({
    stage,
    updatedAt: dateIso,
    actor: actor || 'CDF System Admin',
    ...(note ? { note } : {}),
  });
  return history;
}

export function normalizeProjectSector(rawSector?: string): string {
  const s = (rawSector || '').trim().toLowerCase();
  if (s.includes('educat') || s.includes('school') || s.includes('class')) return 'Education';
  if (s.includes('health') || s.includes('clinic') || s.includes('hospital')) return 'Health';
  if (s.includes('road') || s.includes('bridge') || s.includes('grading') || s.includes('tar')) return 'Roads';
  if (s.includes('water') || s.includes('borehole') || s.includes('sanit')) return 'Water';
  if (s.includes('agric') || s.includes('irrig') || s.includes('farm') || s.includes('storage')) return 'Agriculture';
  if (s.includes('youth') || s.includes('sport') || s.includes('skill') || s.includes('hall')) return 'Youth';
  return 'Community';
}

export function buildPromotedProjectId(requestId: string): string {
  return `PRJ-${requestId}`;
}

export function isRequestPromotedToRegistry(req: Pick<ProjectRequest, 'status' | 'pipelineStage' | 'linkedProjectId'>): boolean {
  return resolveRequestStage(req) === 'Live in Public Registry';
}

/**
 * Materializes a full CDF Project entity directly from a Citizen ProjectRequest
 * that has passed all systematic governance & funding stages — works even if no
 * manual project document was separately spawned.
 */
export function deriveProjectFromRequest(
  req: ProjectRequest,
  constituencies: ConstituencyInfo[],
  existingProject?: Project
): Project {
  const matchedConst = constituencies.find(
    (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(req.constituency)
  );
  const resolvedConstName =
    matchedConst?.name || resolveCanonicalConstituencyName(req.constituency, constituencies) || req.constituency;
  const province = existingProject?.province || matchedConst?.province || 'Lusaka';
  const mp = existingProject?.mp || matchedConst?.mp || 'Area MP';
  const parsedCost = parseMoneyAmount(req.cost);
  const budget = existingProject?.budget && existingProject.budget > 0 ? existingProject.budget : parsedCost || 500000;
  const stageIdx = getProjectStageIndex(resolveRequestStage(req));
  const initialReleaseSpent = stageIdx >= 3 ? Math.round(budget * 0.25) : 0;
  const spent =
    existingProject && (existingProject.spent > 0 || (existingProject.dailyLogs && existingProject.dailyLogs.length > 0))
      ? existingProject.spent
      : initialReleaseSpent;
  const center = resolveConstituencyCenter(resolvedConstName);
  const id = existingProject?.id || req.linkedProjectId || buildPromotedProjectId(req.id);

  const draft: Project = {
    ...(existingProject || {}),
    id,
    name: existingProject?.name || req.name,
    constituency: resolvedConstName,
    province,
    sector: existingProject?.sector || normalizeProjectSector(req.sector),
    budget,
    spent,
    baseSpent: existingProject?.baseSpent ?? spent,
    pct: 0,
    status: existingProject?.status || 'ongoing',
    mp,
    contractor: existingProject?.contractor || `${req.constituency} Ward Civil Contractors Ltd`,
    lat: existingProject?.lat ?? center.lat,
    lng: existingProject?.lng ?? center.lng,
    lastUpdated: req.stageUpdatedAt || req.date || new Date().toISOString().split('T')[0],
    sourceRequestId: req.id,
  };

  const metrics = calculateProjectMetrics(draft);
  return {
    ...draft,
    budget: metrics.budget,
    spent: metrics.spent,
    remaining: metrics.remaining,
    pct: metrics.utilizationPct,
    transparencyPct: metrics.transparencyPct,
  };
}

/**
 * Automatically ensures every ProjectRequest whose stage is 'Live in Public Registry'
 * lands in the unified projects dataset (Projects tab, Constituencies tab, Map, Analytics),
 * even without a manual Firestore spawn in the projects collection.
 */
export function mergePromotedRequestProjects(
  projects: Project[],
  requests: ProjectRequest[],
  constituencies: ConstituencyInfo[]
): Project[] {
  const result = [...projects];

  for (const req of requests) {
    if (!isRequestPromotedToRegistry(req)) continue;

    const targetId = req.linkedProjectId || buildPromotedProjectId(req.id);
    const existingIdx = result.findIndex(
      (p) => p.id === targetId || p.sourceRequestId === req.id
    );

    if (existingIdx >= 0) {
      const resolvedConst =
        resolveCanonicalConstituencyName(result[existingIdx].constituency || req.constituency, constituencies) ||
        result[existingIdx].constituency;
      if (!result[existingIdx].sourceRequestId || result[existingIdx].constituency !== resolvedConst) {
        result[existingIdx] = {
          ...result[existingIdx],
          ...(result[existingIdx].sourceRequestId ? {} : { sourceRequestId: req.id }),
          constituency: resolvedConst,
        };
      }
      continue;
    }

    const promoted = deriveProjectFromRequest(req, constituencies);
    result.unshift(promoted);
  }

  return result;
}

export interface StageCascadeArtifacts {
  appraisal: AppraisalRecord;
  workflow: IcdfmisProcessWorkflowRecord;
  tracker: SupportFundTrackerRecord;
  requisition?: IcdfmisRequisitionRecord;
  bursary?: IcdfmisBursaryScheduleRecord;
  contract?: ContractIpcRecord;
  voucher?: CashbookVoucherRecord;
  promotedProject?: Project;
}

function getAppComponent(app: Application): AppraisalRecord['component'] {
  if (app.category === 'Bursary') {
    return (app.levelOfStudy || '').toLowerCase().includes('skill')
      ? 'Skills Development Bursaries'
      : 'Secondary School Bursaries';
  }
  if (app.category === 'Empowerment Loan') return 'Empowerment Loans';
  if (app.category === 'Agricultural Support') return 'Agricultural Support';
  return 'Empowerment Grants';
}

function getAppAccountType(app: Application): IcdfmisCdfAccountType {
  if (app.category === 'Bursary') return 'Bursary Account';
  if (app.category === 'Empowerment Loan') return 'Empowerment Loan & Revolving Fund';
  return 'Empowerment Grant Account';
}

function getAppWorkflowStream(app: Application): IcdfmisProcessWorkflowRecord['stream'] {
  if (app.category === 'Empowerment Loan') return 'Empowerment Loans';
  if (app.category === 'Bursary') {
    const level = (app.levelOfStudy || '').toLowerCase();
    if (level.includes('primary')) return 'Primary Bursary';
    if (level.includes('skill') || level.includes('trade')) return 'Skills Bursary';
    return 'Secondary Bursary';
  }
  return 'Grants';
}

export function buildApplicationStageCascade(
  app: Application,
  constituencies: ConstituencyInfo[],
  existingTracker?: SupportFundTrackerRecord,
  actor: string = 'CDF Pipeline Engine',
  todayIso: string = new Date().toISOString().split('T')[0]
): StageCascadeArtifacts {
  const stage = resolveApplicationStage(app);
  const idx = getSupportStageIndex(stage);
  const isRejected = stage === 'Rejected / Deferred';
  const amount = parseMoneyAmount(app.amount) || existingTracker?.approvedAmount || 15000;
  const matchedConst = constituencies.find(
    (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(app.constituency)
  );
  const district = inferDistrictForConstituency(app.constituency, matchedConst?.province || 'Lusaka');
  const actionDate = app.stageUpdatedAt || todayIso;

  const appraisalStage: IcdfmisAppraisalStage = isRejected
    ? 'Deferred / Rejected'
    : idx >= 3
      ? 'Disbursed'
      : idx === 2
        ? 'PLGO Ratified'
        : idx === 1
          ? 'CDFC Approved'
          : 'Desk Appraisal';

  const appraisal: AppraisalRecord = {
    id: `APR-${app.id}`,
    targetType: 'Application',
    targetId: app.id,
    targetTitle: `${app.applicantName} (${app.category})`,
    component: getAppComponent(app),
    constituency: app.constituency,
    wardName: `${app.constituency} Ward 1`,
    stage: appraisalStage,
    appraisalType: 'Grant Field Appraisal',
    appraisedBy: actor,
    roleLevel: idx >= 2 ? 'PLGO' : idx === 1 ? 'CDFC' : 'WDC',
    docsVerified: !isRejected && idx >= 0,
    siteVerified: !isRejected && idx >= 1,
    estimatedCost: amount,
    remarks: `Systematic stage: ${stage} — ${app.purpose.slice(0, 90)}`,
    date: actionDate,
  };

  const currentTier: IcdfmisProcessWorkflowRecord['currentTier'] =
    idx >= 3 ? 'Finance Menu' : idx === 2 ? 'PLGO Menu' : idx === 1 ? 'CDFC Menu' : 'WDC Menu';
  const progressPct = isRejected ? 0 : Math.min(100, Math.round(((idx + 1) / SUPPORT_PIPELINE_STAGES.length) * 100));

  const workflow: IcdfmisProcessWorkflowRecord = {
    id: `WFL-${app.id}`,
    referenceId: app.id,
    title: `${app.applicantName} — ${app.category}`,
    stream: getAppWorkflowStream(app),
    constituency: app.constituency,
    district,
    wardName: `${app.constituency} Ward 1`,
    currentTier,
    progressPct,
    dataEntryOfficer: actor,
    remarks: `Pipeline Stage: ${stage}`,
    lastActionDate: actionDate,
  };

  const isFundingReleased = !isRejected && idx >= 3;
  const hasTrackerActivity =
    (existingTracker?.utilizationItems?.length || 0) > 0 || (existingTracker?.loanRepayments?.length || 0) > 0;
  const termMonths = app.category === 'Empowerment Loan' ? parseTermMonths(app.loanRepaymentMonths) : 0;
  const graceMonths = app.category === 'Empowerment Loan' ? (existingTracker?.gracePeriodMonths ?? 3) : 0;
  const disbursementDate = isFundingReleased
    ? (existingTracker?.disbursementDate || actionDate)
    : hasTrackerActivity
      ? existingTracker?.disbursementDate
      : undefined;
  const disbursedAmount = isFundingReleased
    ? (existingTracker && existingTracker.disbursedAmount > 0 ? existingTracker.disbursedAmount : amount)
    : hasTrackerActivity
      ? existingTracker?.disbursedAmount || 0
      : 0;

  const tracker: SupportFundTrackerRecord = {
    ...(existingTracker || {}),
    id: existingTracker?.id || `TRK-${app.id}`,
    sourceKind: 'Application',
    sourceId: app.id,
    category: app.category,
    title: app.businessName || app.institution || `${app.category} — ${app.applicantName}`,
    beneficiaryName: app.applicantName,
    nrc: app.nrc,
    phone: app.contact,
    email: app.email,
    constituency: app.constituency,
    sourceStatus: mapApplicationStageToStatus(stage),
    pipelineStage: stage,
    stageUpdatedAt: actionDate,
    approvedAmount: amount,
    disbursedAmount,
    disbursementDate,
    repaymentTermMonths: termMonths,
    gracePeriodMonths: graceMonths,
    repaymentStartDate:
      app.category === 'Empowerment Loan' && disbursementDate
        ? existingTracker?.repaymentStartDate || addMonthsIso(disbursementDate, graceMonths)
        : hasTrackerActivity
          ? existingTracker?.repaymentStartDate
          : undefined,
    businessName: app.businessName || existingTracker?.businessName,
    businessSector: app.businessSector || existingTracker?.businessSector,
    loanCollateral: app.loanCollateral || existingTracker?.loanCollateral,
    institution: app.institution || existingTracker?.institution,
    levelOfStudy: app.levelOfStudy || existingTracker?.levelOfStudy,
    guardianName: app.guardianName || existingTracker?.guardianName,
    farmSize: app.farmSize || existingTracker?.farmSize,
    farmingType: app.farmingType || existingTracker?.farmingType,
    lat: app.lat ?? existingTracker?.lat,
    lng: app.lng ?? existingTracker?.lng,
    applicationDate: app.date || existingTracker?.applicationDate,
    utilizationItems: existingTracker?.utilizationItems || [],
    loanRepayments: existingTracker?.loanRepayments || [],
    notes: existingTracker?.notes || app.purpose,
    updatedAt: actionDate,
  };

  let requisition: IcdfmisRequisitionRecord | undefined;
  if (!isRejected && idx >= 2) {
    requisition = {
      id: `REQ-SEP-${app.id}`,
      reqNo: `SEP-${app.id}`,
      stream: 'REQUISITIONS-SEP',
      accountType: getAppAccountType(app),
      title: `${app.category} Requisition — ${app.applicantName}`,
      supplierName: app.businessName || app.institution || app.applicantName,
      constituency: app.constituency,
      amount,
      purpose: app.purpose.slice(0, 110),
      status: idx >= 3 ? 'Paid' : 'CDFC Approved',
      date: actionDate,
      createdBy: actor,
    };
  }

  let bursary: IcdfmisBursaryScheduleRecord | undefined;
  if (app.category === 'Bursary') {
    const level = (app.levelOfStudy || '').toLowerCase();
    const stream: IcdfmisBursaryScheduleRecord['stream'] = level.includes('primary')
      ? 'Primary Bursary'
      : level.includes('skill') || level.includes('trade')
        ? 'Skills Development Bursary'
        : 'Secondary Boarding Bursary';
    bursary = {
      id: `BUR-${app.id}`,
      stream,
      learnerName: app.applicantName,
      nrcOrStudentId: app.nrc,
      institution: app.institution || 'Government Boarding / TEVETA Institute',
      constituency: app.constituency,
      wardName: `${app.constituency} Ward 1`,
      academicTerm: '2026 Term 2',
      tuitionFee: Math.round(amount * 0.7),
      boardingOrToolsFee: Math.round(amount * 0.3),
      status: isRejected
        ? 'Deferred / Rejected'
        : idx >= 5
          ? 'Completed'
          : idx >= 3
            ? 'School Paid'
            : idx === 2
              ? 'Voucher Queued'
              : idx >= 1
                ? 'CDFC Approved'
                : 'WDC Shortlisted',
      date: actionDate,
    };
  }

  let voucher: CashbookVoucherRecord | undefined;
  if (!isRejected && idx >= 2) {
    voucher = {
      id: `PV-${app.id}`,
      entryKind: 'Payment Voucher',
      voucherNo: `PV-2026-${app.id}`,
      accountType: getAppAccountType(app),
      constituency: app.constituency,
      district,
      payeeOrSource: app.businessName || app.institution || app.applicantName,
      particulars: isFundingReleased
        ? `${app.category} tranche release (${stage}) — ${app.applicantName}`
        : `Prepared Payment Voucher awaiting Treasury release (${stage}) — ${app.applicantName}`,
      amount: isFundingReleased ? disbursedAmount : amount,
      status: isFundingReleased ? 'Paid' : 'Pending CDFC',
      date: actionDate,
      recordedBy: actor,
    };
  }

  return {
    appraisal,
    workflow,
    tracker,
    requisition,
    bursary,
    voucher,
  };
}

export function buildRequestStageCascade(
  req: ProjectRequest,
  constituencies: ConstituencyInfo[],
  existingTracker?: SupportFundTrackerRecord,
  existingProject?: Project,
  actor: string = 'CDF Pipeline Engine',
  todayIso: string = new Date().toISOString().split('T')[0]
): StageCascadeArtifacts {
  const stage = resolveRequestStage(req);
  const idx = getProjectStageIndex(stage);
  const isRejected = stage === 'Rejected / Deferred';
  const amount = parseMoneyAmount(req.cost) || existingTracker?.approvedAmount || 500000;
  const matchedConst = constituencies.find(
    (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(req.constituency)
  );
  const district = inferDistrictForConstituency(req.constituency, matchedConst?.province || 'Lusaka');
  const actionDate = req.stageUpdatedAt || todayIso;
  const projectId = req.linkedProjectId || existingProject?.id || buildPromotedProjectId(req.id);

  const appraisalStage: IcdfmisAppraisalStage = isRejected
    ? 'Deferred / Rejected'
    : idx >= 3
      ? 'Disbursed'
      : idx === 2
        ? 'PLGO Ratified'
        : idx === 1
          ? 'CDFC Approved'
          : 'WDC Intake';

  const appraisal: AppraisalRecord = {
    id: `APR-${req.id}`,
    targetType: 'Request',
    targetId: req.id,
    targetTitle: req.name,
    component: 'Community Projects',
    constituency: req.constituency,
    wardName: `${req.constituency} Central Ward`,
    stage: appraisalStage,
    appraisalType: idx >= 1 ? 'Engineers Field Appraisal' : 'Desk Appraisal',
    appraisedBy: actor,
    roleLevel: idx >= 2 ? 'PLGO' : idx === 1 ? 'CDFC' : 'WDC',
    docsVerified: !isRejected && idx >= 1,
    siteVerified: !isRejected && idx >= 1,
    estimatedCost: amount,
    remarks: `Systematic stage: ${stage} — Submitted by ${req.submitterName || 'Citizen'}`,
    date: actionDate,
  };

  const currentTier: IcdfmisProcessWorkflowRecord['currentTier'] =
    idx >= 3 ? 'Finance Menu' : idx === 2 ? 'PLGO Menu' : idx === 1 ? 'CDFC Menu' : 'WDC Menu';
  const progressPct = isRejected ? 0 : Math.min(100, Math.round(((idx + 1) / PROJECT_PIPELINE_STAGES.length) * 100));

  const workflow: IcdfmisProcessWorkflowRecord = {
    id: `WFL-${req.id}`,
    referenceId: req.id,
    title: req.name,
    stream: 'Projects',
    constituency: req.constituency,
    district,
    wardName: `${req.constituency} Central Ward`,
    currentTier,
    progressPct,
    dataEntryOfficer: actor,
    remarks: `Pipeline Stage: ${stage}`,
    lastActionDate: actionDate,
  };

  const isFundingReleased = !isRejected && idx >= 3;
  const hasTrackerActivity = (existingTracker?.utilizationItems?.length || 0) > 0;
  const plannedReleaseAmount = Math.round(amount * 0.25);
  const releaseAmount = isFundingReleased
    ? (existingTracker && existingTracker.disbursedAmount > 0 ? existingTracker.disbursedAmount : plannedReleaseAmount)
    : hasTrackerActivity
      ? existingTracker?.disbursedAmount || 0
      : 0;

  const tracker: SupportFundTrackerRecord = {
    ...(existingTracker || {}),
    id: existingTracker?.id || `TRK-${req.id}`,
    sourceKind: 'Request',
    sourceId: req.id,
    category: 'Community Request',
    title: req.name,
    beneficiaryName: req.submitterName || existingTracker?.beneficiaryName || 'Community Petitioner',
    phone: req.submitterContact || existingTracker?.phone,
    email: req.submitterEmail || existingTracker?.email,
    constituency: req.constituency,
    sourceStatus: mapRequestStageToStatus(stage),
    pipelineStage: stage,
    stageUpdatedAt: actionDate,
    linkedProjectId: stage === 'Live in Public Registry' ? projectId : existingTracker?.linkedProjectId,
    approvedAmount: amount,
    disbursedAmount: releaseAmount,
    disbursementDate: isFundingReleased
      ? (existingTracker?.disbursementDate || actionDate)
      : hasTrackerActivity
        ? existingTracker?.disbursementDate
        : undefined,
    repaymentTermMonths: 0,
    gracePeriodMonths: 0,
    projectSector: req.sector,
    beneficiaries: req.beneficiaries,
    applicationDate: req.date || existingTracker?.applicationDate,
    utilizationItems: existingTracker?.utilizationItems || [],
    loanRepayments: [],
    notes: existingTracker?.notes || req.desc,
    updatedAt: actionDate,
  };

  let requisition: IcdfmisRequisitionRecord | undefined;
  let contract: ContractIpcRecord | undefined;
  if (!isRejected && idx >= 2) {
    requisition = {
      id: `REQ-PRJ-${req.id}`,
      reqNo: `PRQ-${req.id}`,
      stream: 'REQUISITIONS-PROJECTS',
      accountType: 'Community Projects Account',
      title: `${req.name} — Civil Works Requisition`,
      supplierName: existingProject?.contractor || `${req.constituency} Ward Civil Contractors Ltd`,
      constituency: req.constituency,
      amount: releaseAmount > 0 ? releaseAmount : Math.round(amount * 0.25),
      purpose: `BOQ & procurement requisition (${stage}) for ${normalizeProjectSector(req.sector)} works`,
      status: idx >= 3 ? 'Paid' : 'CDFC Approved',
      date: actionDate,
      createdBy: actor,
    };

    contract = {
      id: `CTR-${projectId}`,
      projectId,
      projectName: req.name,
      constituency: req.constituency,
      contractorName: existingProject?.contractor || `${req.constituency} Ward Civil Contractors Ltd`,
      contractorGrade: 'NCC Grade 4',
      contractType: normalizeProjectSector(req.sector) === 'Education' ? 'Goods' : 'Works',
      contractSum: amount,
      variationAmount: 0,
      ipcNumber: idx >= 4 ? 'IPC-02' : 'IPC-01',
      ipcCertifiedGross: releaseAmount,
      retentionPct: 10,
      ipcStatus: idx >= 5 ? 'LA Verified' : idx >= 3 ? 'Engineer Certified' : 'Draft',
      completionDate: '2026-12-20',
      updatedAt: actionDate,
    };
  }

  let voucher: CashbookVoucherRecord | undefined;
  if (!isRejected && idx >= 2) {
    voucher = {
      id: `PV-${req.id}`,
      entryKind: 'Payment Voucher',
      voucherNo: `PV-2026-${req.id}`,
      accountType: 'Community Projects Account',
      constituency: req.constituency,
      district,
      payeeOrSource: existingProject?.contractor || `${req.constituency} Ward Civil Contractors Ltd`,
      particulars: isFundingReleased
        ? `Project tranche release (${stage}) — ${req.name}`
        : `Prepared Payment Voucher awaiting Treasury release (${stage}) — ${req.name}`,
      amount: isFundingReleased ? releaseAmount : plannedReleaseAmount,
      status: isFundingReleased ? 'Paid' : 'Pending CDFC',
      date: actionDate,
      recordedBy: actor,
    };
  }

  let promotedProject: Project | undefined;
  if (stage === 'Live in Public Registry') {
    promotedProject = deriveProjectFromRequest(
      { ...req, linkedProjectId: projectId },
      constituencies,
      existingProject
    );
  }

  return {
    appraisal,
    workflow,
    tracker,
    requisition,
    contract,
    voucher,
    promotedProject,
  };
}

export function deriveSupportStageFromTracker(
  tracker: Pick<SupportFundTrackerRecord, 'sourceKind' | 'category' | 'pipelineStage' | 'disbursedAmount' | 'utilizationItems'>,
  metrics: Pick<ComputedSupportTrackerMetrics, 'totalUtilized' | 'utilizationState' | 'repaymentStarted'>
): SupportPipelineStage | null {
  if (tracker.sourceKind !== 'Application') return null;
  if (tracker.pipelineStage === 'Rejected / Deferred') return null;
  const disbursed = Math.max(0, Number(tracker.disbursedAmount) || 0);
  if (disbursed <= 0) return null;

  const currentStage = resolveApplicationStage({
    status: 'Approved',
    pipelineStage: tracker.pipelineStage as SupportPipelineStage | undefined,
  });
  const currentIdx = getSupportStageIndex(currentStage);
  if (currentIdx < 0) return null;

  const hasReceipts = (tracker.utilizationItems || []).length > 0 && metrics.totalUtilized > 0;
  const isFullyAccounted = metrics.utilizationState === 'Fully Accounted';

  if (metrics.repaymentStarted || isFullyAccounted) {
    return currentIdx < 5 ? 'Active Tracking' : null;
  }
  if (hasReceipts && currentIdx < 4) {
    return 'Utilization Verification';
  }
  return null;
}

export function deriveRequestStageFromTracker(
  tracker: Pick<SupportFundTrackerRecord, 'sourceKind' | 'pipelineStage' | 'disbursedAmount' | 'utilizationItems' | 'linkedProjectId'>,
  metrics: Pick<ComputedSupportTrackerMetrics, 'totalUtilized' | 'utilizationState'>
): ProjectPipelineStage | null {
  if (tracker.sourceKind !== 'Request') return null;
  if (tracker.pipelineStage === 'Rejected / Deferred') return null;
  const disbursed = Math.max(0, Number(tracker.disbursedAmount) || 0);
  if (disbursed <= 0) return null;

  const currentStage = resolveRequestStage({
    status: 'Approved',
    pipelineStage: tracker.pipelineStage as ProjectPipelineStage | undefined,
    linkedProjectId: tracker.linkedProjectId,
  });
  const currentIdx = getProjectStageIndex(currentStage);
  if (currentIdx < 0) return null;

  const hasReceipts = (tracker.utilizationItems || []).length > 0 && metrics.totalUtilized > 0;
  if (metrics.utilizationState === 'Fully Accounted' && currentIdx < 5) {
    return 'Live in Public Registry';
  }
  if (hasReceipts && currentIdx < 4) {
    return 'Site Mobilization & Tracking';
  }
  return null;
}

export function mapAppraisalStageToApplicationStage(stage: IcdfmisAppraisalStage): SupportPipelineStage {
  if (stage === 'Deferred / Rejected') return 'Rejected / Deferred';
  if (stage === 'Disbursed') return 'Funding Released';
  if (stage === 'PLGO Ratified') return 'Requisition & Voucher Prepared';
  if (stage === 'CDFC Approved' || stage === 'Field Appraisal') return 'CDFC & PLGO Approval';
  return 'Intake & WDC Screening';
}

export function mapAppraisalStageToRequestStage(stage: IcdfmisAppraisalStage): ProjectPipelineStage {
  if (stage === 'Deferred / Rejected') return 'Rejected / Deferred';
  if (stage === 'Disbursed') return 'Funding & Treasury Release';
  if (stage === 'PLGO Ratified') return 'PLGO Ratification & Procurement';
  if (stage === 'CDFC Approved' || stage === 'Field Appraisal') return 'CDFC & Field Approval';
  return 'WDC Intake & Desk Appraisal';
}

export function mapWorkflowTierToApplicationStage(
  tier: IcdfmisProcessWorkflowRecord['currentTier'],
  progressPct: number = 0
): SupportPipelineStage {
  if (tier === 'Finance Menu') {
    if (progressPct >= 95) return 'Active Tracking';
    if (progressPct >= 80) return 'Utilization Verification';
    return 'Funding Released';
  }
  if (tier === 'PLGO Menu' || tier === 'LA Admin Menu') return 'Requisition & Voucher Prepared';
  if (tier === 'CDFC Menu') return 'CDFC & PLGO Approval';
  return 'Intake & WDC Screening';
}

export function mapWorkflowTierToRequestStage(
  tier: IcdfmisProcessWorkflowRecord['currentTier'],
  progressPct: number = 0
): ProjectPipelineStage {
  if (tier === 'Finance Menu') {
    if (progressPct >= 95) return 'Live in Public Registry';
    if (progressPct >= 80) return 'Site Mobilization & Tracking';
    return 'Funding & Treasury Release';
  }
  if (tier === 'PLGO Menu' || tier === 'LA Admin Menu') return 'PLGO Ratification & Procurement';
  if (tier === 'CDFC Menu') return 'CDFC & Field Approval';
  return 'WDC Intake & Desk Appraisal';
}

export function mapBursaryStatusToApplicationStage(
  status: IcdfmisBursaryScheduleRecord['status']
): SupportPipelineStage {
  if (status === 'Deferred / Rejected') return 'Rejected / Deferred';
  if (status === 'Completed') return 'Active Tracking';
  if (status === 'School Paid') return 'Funding Released';
  if (status === 'Voucher Queued') return 'Requisition & Voucher Prepared';
  if (status === 'CDFC Approved') return 'CDFC & PLGO Approval';
  return 'Intake & WDC Screening';
}

export function mapRequisitionStatusToApplicationStage(
  status: IcdfmisRequisitionRecord['status']
): SupportPipelineStage | null {
  if (status === 'Paid') return 'Funding Released';
  if (status === 'LA Payment' || status === 'CDFC Approved') return 'Requisition & Voucher Prepared';
  if (status === 'WDC Verified') return 'CDFC & PLGO Approval';
  return null;
}

export function mapRequisitionStatusToRequestStage(
  status: IcdfmisRequisitionRecord['status']
): ProjectPipelineStage | null {
  if (status === 'Paid') return 'Funding & Treasury Release';
  if (status === 'LA Payment' || status === 'CDFC Approved') return 'PLGO Ratification & Procurement';
  if (status === 'WDC Verified') return 'CDFC & Field Approval';
  return null;
}

export function mapVoucherStatusToApplicationStage(
  status: CashbookVoucherRecord['status']
): SupportPipelineStage | null {
  if (status === 'Paid') return 'Funding Released';
  if (status === 'LA Approved' || status === 'Audit Verified') return 'Requisition & Voucher Prepared';
  return null;
}

export function mapVoucherStatusToRequestStage(
  status: CashbookVoucherRecord['status']
): ProjectPipelineStage | null {
  if (status === 'Paid') return 'Funding & Treasury Release';
  if (status === 'LA Approved' || status === 'Audit Verified') return 'PLGO Ratification & Procurement';
  return null;
}

export function getAppraisalStageRank(a: Pick<AppraisalRecord, 'stage'>): number {
  const order: Record<IcdfmisAppraisalStage, number> = {
    'Deferred / Rejected': -1,
    'WDC Intake': 0,
    'Desk Appraisal': 1,
    'Field Appraisal': 2,
    'CDFC Approved': 3,
    'PLGO Ratified': 4,
    Disbursed: 5,
  };
  return order[a.stage] ?? 0;
}

export function getWorkflowRank(w: Pick<IcdfmisProcessWorkflowRecord, 'currentTier' | 'progressPct'>): number {
  if ((w.progressPct || 0) === 0 && w.currentTier === 'WDC Menu') return 0;
  const tierOrder: Record<IcdfmisProcessWorkflowRecord['currentTier'], number> = {
    'WDC Menu': 0,
    'CDFC Menu': 100,
    'LA Admin Menu': 200,
    'PLGO Menu': 300,
    'Finance Menu': 400,
  };
  return (tierOrder[w.currentTier] ?? 0) + Math.min(99, Math.max(0, Number(w.progressPct) || 0));
}

export function getRequisitionStatusRank(r: Pick<IcdfmisRequisitionRecord, 'status'>): number {
  const order: Record<IcdfmisRequisitionRecord['status'], number> = {
    Draft: 0,
    'WDC Verified': 1,
    'CDFC Approved': 2,
    'LA Payment': 3,
    Paid: 4,
  };
  return order[r.status] ?? 0;
}

export function getBursaryStatusRank(b: Pick<IcdfmisBursaryScheduleRecord, 'status'>): number {
  const order: Record<IcdfmisBursaryScheduleRecord['status'], number> = {
    'Deferred / Rejected': -1,
    'WDC Shortlisted': 0,
    'CDFC Approved': 1,
    'Voucher Queued': 2,
    'School Paid': 3,
    Completed: 4,
  };
  return order[b.status] ?? 0;
}

export function getContractIpcRank(c: Pick<ContractIpcRecord, 'ipcStatus' | 'ipcCertifiedGross'>): number {
  const order: Record<ContractIpcRecord['ipcStatus'], number> = {
    Draft: 0,
    'Engineer Certified': 10,
    'LA Verified': 20,
    Paid: 30,
  };
  return (order[c.ipcStatus] ?? 0) + ((c.ipcCertifiedGross || 0) > 0 ? 1 : 0);
}

export function getVoucherStatusRank(v: Pick<CashbookVoucherRecord, 'status'>): number {
  const order: Record<CashbookVoucherRecord['status'], number> = {
    'Pending CDFC': 0,
    'Audit Verified': 1,
    'LA Approved': 2,
    Paid: 3,
  };
  return order[v.status] ?? 0;
}

/**
 * Merges persisted Firestore records with live systematic stage cascades derived
 * directly from all Applications and ProjectRequests so downstream iCDFMIS admin tabs
 * never drop newly submitted citizen cases, leave stale earlier-stage docs masking
 * newly advanced parent pipeline stages, or resurrect explicitly deleted items.
 */
function mergeById<T extends { id: string }>(
  saved: T[],
  defaults: T[],
  generated: T[],
  getRank?: (item: T) => number,
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): T[] {
  const deletedSet = toDeletedIdSet(deletedIds);
  const map = new Map<string, T>();
  const cleanSaved = filterOutDeleted(saved, deletedSet);
  const base = cleanSaved.length > 0 ? cleanSaved : filterOutDeleted(defaults, deletedSet);
  for (const item of base) {
    map.set(item.id, item);
  }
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

export function mergeSystematicAppraisals(
  saved: AppraisalRecord[],
  defaults: AppraisalRecord[],
  applications: Application[],
  requests: ProjectRequest[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): AppraisalRecord[] {
  const generated: AppraisalRecord[] = [
    ...applications.map((a) => buildApplicationStageCascade(a, constituencies).appraisal),
    ...requests.map((r) => buildRequestStageCascade(r, constituencies).appraisal),
  ];
  return mergeById<AppraisalRecord>(saved, defaults, generated, getAppraisalStageRank, deletedIds);
}

export function mergeSystematicWorkflows(
  saved: IcdfmisProcessWorkflowRecord[],
  defaults: IcdfmisProcessWorkflowRecord[],
  applications: Application[],
  requests: ProjectRequest[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): IcdfmisProcessWorkflowRecord[] {
  const generated: IcdfmisProcessWorkflowRecord[] = [
    ...applications.map((a) => buildApplicationStageCascade(a, constituencies).workflow),
    ...requests.map((r) => buildRequestStageCascade(r, constituencies).workflow),
  ];
  return mergeById<IcdfmisProcessWorkflowRecord>(saved, defaults, generated, getWorkflowRank, deletedIds);
}

export function mergeSystematicRequisitions(
  saved: IcdfmisRequisitionRecord[],
  defaults: IcdfmisRequisitionRecord[],
  applications: Application[],
  requests: ProjectRequest[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): IcdfmisRequisitionRecord[] {
  const generated: IcdfmisRequisitionRecord[] = [];
  for (const a of applications) {
    const rec = buildApplicationStageCascade(a, constituencies).requisition;
    if (rec) generated.push(rec);
  }
  for (const r of requests) {
    const rec = buildRequestStageCascade(r, constituencies).requisition;
    if (rec) generated.push(rec);
  }
  return mergeById<IcdfmisRequisitionRecord>(saved, defaults, generated, getRequisitionStatusRank, deletedIds);
}

export function mergeSystematicBursaries(
  saved: IcdfmisBursaryScheduleRecord[],
  defaults: IcdfmisBursaryScheduleRecord[],
  applications: Application[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): IcdfmisBursaryScheduleRecord[] {
  const generated: IcdfmisBursaryScheduleRecord[] = [];
  for (const a of applications) {
    const rec = buildApplicationStageCascade(a, constituencies).bursary;
    if (rec) generated.push(rec);
  }
  return mergeById<IcdfmisBursaryScheduleRecord>(saved, defaults, generated, getBursaryStatusRank, deletedIds);
}

export function mergeSystematicContracts(
  saved: ContractIpcRecord[],
  defaults: ContractIpcRecord[],
  requests: ProjectRequest[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): ContractIpcRecord[] {
  const generated: ContractIpcRecord[] = [];
  for (const r of requests) {
    const rec = buildRequestStageCascade(r, constituencies).contract;
    if (rec) generated.push(rec);
  }
  return mergeById<ContractIpcRecord>(saved, defaults, generated, getContractIpcRank, deletedIds);
}

export function mergeSystematicVouchers(
  saved: CashbookVoucherRecord[],
  applications: Application[],
  requests: ProjectRequest[],
  constituencies: ConstituencyInfo[],
  deletedIds?: Set<string> | ReadonlyArray<string> | null
): CashbookVoucherRecord[] {
  const generated: CashbookVoucherRecord[] = [];
  for (const a of applications) {
    const rec = buildApplicationStageCascade(a, constituencies).voucher;
    if (rec) generated.push(rec);
  }
  for (const r of requests) {
    const rec = buildRequestStageCascade(r, constituencies).voucher;
    if (rec) generated.push(rec);
  }
  return mergeById<CashbookVoucherRecord>(saved, [], generated, getVoucherStatusRank, deletedIds);
}
