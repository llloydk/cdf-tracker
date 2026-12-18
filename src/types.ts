export interface ExpenditureAttachment {
  id: string;
  name: string;
  type: string;
  size?: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface DailyExpenditure {
  id: string;
  date: string;
  amount: number;
  whereItGoes: string;
  materialsUsed: string;
  contractorName: string;
  contractorContact?: string;
  attachments?: ExpenditureAttachment[];
  notes?: string;
  recordedBy: string;
  recordedAt: string;
}

export type ProjectMilestoneStage = 'baseline' | 'mid_construction' | 'handover';

export interface MilestonePhoto {
  id: string;
  stage: ProjectMilestoneStage;
  caption: string;
  imageUrl: string;
  takenAt: string;
  uploadedBy: string;
  lat?: number;
  lng?: number;
  accuracyMeters?: number;
  captureSource?: 'browser_gps' | 'exif_jpeg' | 'manual';
  linkedIpcNumber?: string;
  linkedContractId?: string;
  citizenConfirmations?: number;
  citizenDisputes?: number;
  gpsDistanceKm?: number;
  gpsVerified?: boolean;
  gpsStatus?: 'verified' | 'mismatch' | 'unverified';
}

export interface Project {
  id: string;
  name: string;
  constituency: string;
  province: string;
  sector: string;
  budget: number;
  spent: number;
  baseSpent?: number;
  remaining?: number;
  pct: number;
  transparencyPct?: number;
  status: 'planned' | 'ongoing' | 'stalled' | 'complete';
  mp: string;
  contractor?: string;
  dailyLogs?: DailyExpenditure[];
  milestonePhotos?: MilestonePhoto[];
  lastUpdated?: string;
  lat?: number;
  lng?: number;
  flagged?: boolean;
  flaggedAt?: string;
  /** Reference ID of the Citizen ProjectRequest that automatically graduated into this Project. */
  sourceRequestId?: string;
  /** Unique deterministic tracking code printed on QR slips & tables. */
  trackingCode?: string;
}

export type SupportPipelineStage =
  | 'Intake & WDC Screening'
  | 'CDFC & PLGO Approval'
  | 'Requisition & Voucher Prepared'
  | 'Funding Released'
  | 'Utilization Verification'
  | 'Active Tracking'
  | 'Rejected / Deferred';

export type ProjectPipelineStage =
  | 'WDC Intake & Desk Appraisal'
  | 'CDFC & Field Approval'
  | 'PLGO Ratification & Procurement'
  | 'Funding & Treasury Release'
  | 'Site Mobilization & Tracking'
  | 'Live in Public Registry'
  | 'Rejected / Deferred';

export type TenderPipelineStage =
  | 'Bid Received & TPIN Screening'
  | 'WDC & Technical Evaluation'
  | 'CDFC Procurement Review'
  | 'PLGO Approval & Contract Award'
  | 'Mobilization & IPC Tracking'
  | 'Active Contract Delivery'
  | 'Rejected / Disqualified';

export interface PipelineStageHistoryEntry {
  stage: string;
  updatedAt: string;
  actor: string;
  note?: string;
}

export interface DepartmentalReviewEntry {
  stage: string;
  department: string;
  reviewedBy: string;
  meetingOrRefNo: string;
  checksCompleted: string[];
  remarks: string;
  outcome: 'Approved & Advanced' | 'Deferred / Rejected';
  reviewedAt: string;
}

export interface Report {
  id: string;
  constituency: string;
  type: string;
  proj: string;
  amount: string;
  contact: string;
  email?: string;
  desc: string;
  date: string;
  status: 'Received' | 'Under review' | 'Escalated to ACC' | 'Closed';
  acc: boolean;
  /** Optional evidence photo attached by the whistleblower, stored as a data URL. */
  photoUrl?: string;
  trackingCode?: string;
}

export interface ProjectRequest {
  id: string;
  submitterName: string;
  submitterContact: string;
  submitterEmail?: string;
  constituency: string;
  sector: string;
  name: string;
  cost: string;
  beneficiaries: string;
  desc: string;
  date: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Under Review';
  /** Number of community upvotes ("I support this too") this request has received. */
  votes?: number;
  /** Number of community downvotes ("I don't support this") this request has received. */
  rejects?: number;
  /** Citizen comments/discussion on this request — surfaced to admins for review. */
  comments?: RequestComment[];
  /**
   * One vote per identified user, keyed by their lowercased account identity
   * (citizen account email, or admin email/username). Each identity can only
   * appear once — voting locks in either 'yes' or 'no' and cannot be changed
   * or repeated. Anonymous (logged-out) visitors cannot vote.
   */
  voters?: Record<string, 'yes' | 'no'>;
  pipelineStage?: ProjectPipelineStage;
  stageUpdatedAt?: string;
  stageHistory?: PipelineStageHistoryEntry[];
  departmentalReviews?: DepartmentalReviewEntry[];
  /** Auto-generated Project ID when all stages pass and request lands in Projects & Constituencies tabs. */
  linkedProjectId?: string;
  adminDecisionNote?: string;
  decisionEmailSentAt?: string;
  decisionEmailStatus?: 'Sent' | 'Failed' | 'No Email';
  trackingCode?: string;
}

export interface DeletedProjectRequest extends ProjectRequest {
  deletedAt: string;
  deletedBy: string;
  deletionReason?: string;
  hadDownstreamRecords?: boolean;
}

export interface RequestComment {
  id: string;
  author: string;
  text: string;
  date: string;
}

export interface ConstituencyAdmin {
  constituency: string;
  name: string;
  email: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  icon: string;
  color: string;
  detailLabel: string;
  detail: string;
  note: string;
}

export interface CitizenAccount {
  email: string;
  name: string;
  /** Login identifier used for the fast username+password path (premium citizens). Defaults to the email's local part if not set explicitly. */
  username: string;
  /** SHA-256 hash of the citizen's password — the plaintext is never stored or transmitted anywhere. */
  passwordHash: string;
  wallet: string;
  plan: 'monthly' | 'yearly';
  amount: number;
  verified: boolean;
  premium: boolean;
  createdAt: string;
  paymentProvider?: string;
  paymentReference?: string;
  paymentChannel?: string;
  paymentMode?: 'live' | 'sandbox';
  paymentVerifiedAt?: string;
  paymentSignature?: string;
  watchlistConstituencies?: string[];
  watchlistProjectIds?: string[];
}

export interface SystemUser {
  username: string;
  role: 'Admin' | 'Officer' | 'ACC' | 'Constituency Admin';
  name: string;
  constituency?: string;
  email?: string;
}

export interface Application {
  id: string;
  category: 'Grant' | 'Bursary' | 'Agricultural Support' | 'Empowerment Loan';
  applicantName: string;
  nrc: string;
  contact: string;
  email: string;
  constituency: string;
  amount: string;
  purpose: string;
  // Specific to Grant / Empowerment Loan:
  businessName?: string;
  businessSector?: string;
  loanRepaymentMonths?: string;
  loanCollateral?: string;
  groupMemberCount?: number;
  registrationCertNo?: string;
  interestRatePct?: number;
  // Specific to Bursary:
  institution?: string;
  levelOfStudy?: string;
  guardianName?: string;
  acceptanceLetterRef?: string;
  vulnerabilityCategory?: string;
  // Constituency residency proof (MLGRD 6+ months rule):
  residencyMonths?: number;
  // Specific to Agricultural Support:
  farmSize?: string;
  farmingType?: string;
  // Geolocation details
  lat?: number;
  lng?: number;
  date: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Under Review';
  pipelineStage?: SupportPipelineStage;
  stageUpdatedAt?: string;
  stageHistory?: PipelineStageHistoryEntry[];
  departmentalReviews?: DepartmentalReviewEntry[];
  adminDecisionNote?: string;
  decisionEmailSentAt?: string;
  decisionEmailStatus?: 'Sent' | 'Failed' | 'No Email';
  trackingCode?: string;
}

export interface LiveUpdate {
  id: string;
  adminName: string;
  actionType:
    | 'create_project' | 'update_project' | 'delete_project'
    | 'create_report' | 'update_report' | 'delete_report'
    | 'create_request' | 'update_request' | 'delete_request' | 'vote_request' | 'comment_request'
    | 'create_application' | 'update_application' | 'delete_application'
    | 'create_announcement' | 'delete_announcement'
    | 'create_tender_bid' | 'update_tender_bid' | 'delete_tender_bid'
    | 'create_constituency' | 'update_constituency' | 'delete_constituency'
    | 'create_payment' | 'update_payment' | 'delete_payment'
    | 'create_citizen' | 'update_citizen'
    | 'icdfmis_appraisal' | 'icdfmis_committee' | 'icdfmis_ipc' | 'icdfmis_voucher' | 'icdfmis_cashbook'
    | 'icdfmis_support_tracker' | 'icdfmis_loan_repayment' | 'icdfmis_requisition' | 'icdfmis_bursary' | 'icdfmis_workflow'
    | 'login' | 'logout' | 'failed_login'
    | 'general';
  targetId: string;
  targetName: string;
  description: string;
  timestamp: string;
  /** Constituency this entry belongs to ('' / missing = national). Drives who can see it. */
  constituency?: string;
  /** 'public' entries show on the public transparency feed; 'private' are admin-only. */
  visibility?: 'public' | 'private';
  /** Set when a project's disbursed amount changed — powers the before → after highlight. */
  spentBefore?: number;
  spentAfter?: number;
}

export interface AnnouncementAttachment {
  id: string;
  name: string;
  type: string;
  size?: number;
  url: string;
  uploadedAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  type: 'Tender' | 'Meeting' | 'Budget Release' | 'General';
  constituency?: string; // blank/'' = national / all constituencies
  postedBy: string; // display name shown publicly
  /** Reliable identifier of the publishing admin (SystemUser.username), used to scope
   *  what a Constituency Admin can see in the admin panel (their own posts only). */
  postedByUsername?: string;
  date: string;
  attachments?: AnnouncementAttachment[];
  tenderCode?: string;
  tenderSector?: string;
  tenderBudget?: number;
  tenderClosingDate?: string;
  tenderRequirements?: string;
  linkedProjectId?: string;
  linkedRequestId?: string;
  tenderStatus?: 'Open' | 'Closed' | 'Awarded';
}

export interface ContractorTenderApplication {
  id: string;
  tenderId: string;
  tenderTitle: string;
  tenderCode?: string;
  constituency: string;
  sector?: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  tpin: string;
  nccGrade: 'NCC Grade 1' | 'NCC Grade 2' | 'NCC Grade 3' | 'NCC Grade 4' | 'NCC Grade 5' | 'NCC Grade 6';
  bankOrMobile: string;
  accountNumber: string;
  bidAmount: number;
  durationWeeks: number;
  proposalSummary: string;
  methodologyNote?: string;
  complianceConfirmed: boolean;
  contractorHomeConstituency?: string;
  pacraRegNo?: string;
  zppaRegNo?: string;
  zraTaxClearanceRef?: string;
  workersCompCertNo?: string;
  lat?: number;
  lng?: number;
  submittedDate: string;
  status: 'Pending' | 'Under Evaluation' | 'Awarded' | 'Rejected';
  pipelineStage?: TenderPipelineStage;
  stageUpdatedAt?: string;
  stageHistory?: PipelineStageHistoryEntry[];
  departmentalReviews?: DepartmentalReviewEntry[];
  linkedProjectId?: string;
  linkedRequestId?: string;
  linkedContractId?: string;
  linkedSupplierId?: string;
  trackingCode?: string;
}

export type IcdfmisCdfAccountType =
  | 'Community Projects Account'
  | 'Bursary Account'
  | 'Empowerment Grant Account'
  | 'Empowerment Loan & Revolving Fund'
  | 'Administration Account'
  | 'Disaster Account';

export type IcdfmisAppraisalStage =
  | 'WDC Intake'
  | 'Desk Appraisal'
  | 'Field Appraisal'
  | 'CDFC Approved'
  | 'PLGO Ratified'
  | 'Disbursed'
  | 'Deferred / Rejected';

export interface WdcCommittee {
  id: string;
  province: string;
  district: string;
  constituency: string;
  wardName: string;
  zoneName?: string;
  chairpersonName: string;
  chairpersonPhone: string;
  secretaryName: string;
  memberCount: number;
  activeGroupMembers: number;
  status: 'Active' | 'Pending Reconstitution' | 'Suspended';
  lastSittingDate: string;
}

export interface AppraisalRecord {
  id: string;
  targetType: 'Project' | 'Application' | 'Request';
  targetId: string;
  targetTitle: string;
  component:
    | 'Community Projects'
    | 'Secondary School Bursaries'
    | 'Skills Development Bursaries'
    | 'Empowerment Grants'
    | 'Empowerment Loans'
    | 'Agricultural Support';
  constituency: string;
  wardName: string;
  stage: IcdfmisAppraisalStage;
  appraisalType: 'Desk Appraisal' | 'Engineers Field Appraisal' | 'Grant Field Appraisal';
  appraisedBy: string;
  roleLevel: 'WDC' | 'CDFC' | 'PLGO' | 'LA Technical';
  docsVerified: boolean;
  siteVerified: boolean;
  estimatedCost: number;
  remarks: string;
  date: string;
}

export interface ContractIpcRecord {
  id: string;
  projectId: string;
  projectName: string;
  constituency: string;
  contractorName: string;
  contractorGrade: 'NCC Grade 1' | 'NCC Grade 2' | 'NCC Grade 3' | 'NCC Grade 4' | 'NCC Grade 5' | 'NCC Grade 6';
  contractType: 'Works' | 'Goods' | 'Consultancy';
  contractSum: number;
  variationAmount: number;
  ipcNumber: string;
  ipcCertifiedGross: number;
  retentionPct: number;
  ipcStatus: 'Draft' | 'Engineer Certified' | 'LA Verified' | 'Paid';
  completionDate: string;
  updatedAt: string;
}

export interface CashbookVoucherRecord {
  id: string;
  entryKind: 'Payment Voucher' | 'Cashbook Receipt' | 'Cashbook Payment';
  voucherNo: string;
  accountType: IcdfmisCdfAccountType;
  constituency: string;
  district: string;
  payeeOrSource: string;
  particulars: string;
  amount: number;
  repaymentReturned?: number;
  status: 'Pending CDFC' | 'Audit Verified' | 'LA Approved' | 'Paid';
  date: string;
  recordedBy: string;
  paymentChannel?: 'Bank EFT' | 'Treasury Cheque' | 'MTN MoMo' | 'Airtel Money' | 'Council Bank Deposit';
  treasuryRefNo?: string;
  cashbookFolio?: string;
  preAuditBy?: string;
  preAuditRef?: string;
  preAuditNote?: string;
  preAuditAt?: string;
  auditClearedBy?: string;
  auditClearanceRef?: string;
  auditNote?: string;
  auditClearedAt?: string;
  laApprovedBy?: string;
  laApprovalRef?: string;
  laApprovedAt?: string;
  treasuryReleasedBy?: string;
  treasuryReleasedAt?: string;
  linkedCashbookEntryId?: string;
  linkedSourceId?: string;
}

export interface FundUtilizationItem {
  id: string;
  date: string;
  category: 'Equipment & Tools' | 'Stock & Inventory' | 'Farm Inputs' | 'Tuition & Boarding' | 'Civil Materials & Labour' | 'Operating Expense';
  description: string;
  supplierName: string;
  receiptNo: string;
  amount: number;
  verified: boolean;
}

export type LoanPaymentChannel =
  | 'MTN MoMo'
  | 'Airtel Money'
  | 'Zamtel Kwacha'
  | 'Council Bank Deposit'
  | 'LA Cashbook Receipt';

export interface LoanRepaymentInstallment {
  id: string;
  date: string;
  amount: number;
  channel: LoanPaymentChannel;
  receiptNo: string;
  notes?: string;
  recordedBy: string;
}

export interface SupportFundTrackerRecord {
  id: string;
  sourceKind: 'Application' | 'Request';
  sourceId: string;
  category: 'Empowerment Loan' | 'Grant' | 'Bursary' | 'Agricultural Support' | 'Community Request';
  title: string;
  beneficiaryName: string;
  nrc?: string;
  phone?: string;
  email?: string;
  constituency: string;
  sourceStatus: string;
  approvedAmount: number;
  disbursedAmount: number;
  disbursementDate?: string;
  repaymentTermMonths: number;
  gracePeriodMonths: number;
  repaymentStartDate?: string;
  businessName?: string;
  businessSector?: string;
  loanCollateral?: string;
  institution?: string;
  levelOfStudy?: string;
  guardianName?: string;
  farmSize?: string;
  farmingType?: string;
  projectSector?: string;
  beneficiaries?: string;
  lat?: number;
  lng?: number;
  applicationDate?: string;
  utilizationItems: FundUtilizationItem[];
  loanRepayments: LoanRepaymentInstallment[];
  notes?: string;
  pipelineStage?: string;
  stageUpdatedAt?: string;
  linkedProjectId?: string;
  updatedAt: string;
}

export interface IcdfmisSupplierAccount {
  id: string;
  name: string;
  tpin: string;
  category: 'Civil Contractor' | 'Hardware & Materials' | 'Training & School' | 'Agri-Inputs' | 'General Services';
  bankOrMobile: string;
  accountNumber: string;
  constituency: string;
  status: 'Active' | 'Pending Audit' | 'Suspended';
  createdAt: string;
}

export interface IcdfmisRequisitionRecord {
  id: string;
  reqNo: string;
  stream: 'REQUISITIONS-SEP' | 'REQUISITIONS-PROJECTS' | 'OPERATING-COST';
  accountType: IcdfmisCdfAccountType;
  title: string;
  supplierId?: string;
  supplierName: string;
  constituency: string;
  amount: number;
  purpose: string;
  status: 'Draft' | 'WDC Verified' | 'CDFC Approved' | 'LA Payment' | 'Paid';
  date: string;
  createdBy: string;
}

export interface IcdfmisBursaryScheduleRecord {
  id: string;
  stream: 'Primary Bursary' | 'Secondary Boarding Bursary' | 'Skills Development Bursary';
  learnerName: string;
  nrcOrStudentId: string;
  institution: string;
  constituency: string;
  wardName: string;
  academicTerm: string;
  tuitionFee: number;
  boardingOrToolsFee: number;
  status: 'WDC Shortlisted' | 'CDFC Approved' | 'Voucher Queued' | 'School Paid' | 'Completed' | 'Deferred / Rejected';
  date: string;
}

export interface IcdfmisProcessWorkflowRecord {
  id: string;
  referenceId: string;
  title: string;
  stream: 'Projects' | 'Grants' | 'Empowerment Loans' | 'Primary Bursary' | 'Secondary Bursary' | 'Skills Bursary';
  constituency: string;
  district: string;
  wardName: string;
  currentTier: 'WDC Menu' | 'CDFC Menu' | 'LA Admin Menu' | 'PLGO Menu' | 'Finance Menu';
  progressPct: number;
  dataEntryOfficer: string;
  remarks: string;
  lastActionDate: string;
}

export interface WardMeetingResolution {
  id: string;
  summary: string;
  sector: string;
  priorityRank: number;
  linkedRequestId?: string;
  linkedProjectId?: string;
  recordedAt: string;
}

export interface WardMeeting {
  id: string;
  constituency: string;
  wardName: string;
  title: string;
  meetingDate: string;
  startTime?: string;
  venue: string;
  agendaSummary: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  rsvpCount: number;
  chairpersonName: string;
  resolutions: WardMeetingResolution[];
  recordedAt: string;
}


