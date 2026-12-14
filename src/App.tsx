import React, { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  addDoc,
  deleteDoc,
  updateDoc,
  getDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Shield,
  FileText,
  MapPin,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  Unlock,
  CreditCard,
  Lock,
  Download,
  Key,
  LogOut,
  User,
  Plus,
  Eye,
  EyeOff,
  Copy,
  CheckCircle,
  ShieldAlert,
  Trash2,
  X,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Gem,
  HandHeart,
  Landmark,
  Megaphone,
  Menu,
  MessageSquare,
  Search,
  ThumbsDown,
  ThumbsUp,
  ExternalLink,
  FileSpreadsheet,
  Film,
  Music,
  Paperclip,
  Upload,
  Languages,
  Building2,
  Bell,
  Scale,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { db, handleFirestoreError, OperationType } from './lib/firebase';
import { seedDatabase, DEF_PROJECTS, enrichSeededProjectsWithContractors } from './lib/dbSeeder';
import { ALL_CONSTITUENCIES, ALL_CONSTITUENCIES_ENRICHED, ConstituencyInfo } from './constituencies';
import { Project, ProjectPipelineStage, Report, ProjectRequest, PaymentMethod, CitizenAccount, SystemUser, Application, LiveUpdate, Announcement, AnnouncementAttachment, RequestComment, ExpenditureAttachment, WdcCommittee, AppraisalRecord, ContractIpcRecord, CashbookVoucherRecord, SupportFundTrackerRecord, SupportPipelineStage, LoanRepaymentInstallment, IcdfmisSupplierAccount, IcdfmisRequisitionRecord, IcdfmisBursaryScheduleRecord, IcdfmisProcessWorkflowRecord, ContractorTenderApplication, TenderPipelineStage, DepartmentalReviewEntry } from './types';
import { zmw, sClass, sLabel, hashPassword, expCSV } from './utils';
import { sendOtpEmail, sendDecisionEmail } from './lib/emailService';
import { sendDecisionSms } from './lib/smsService';
import { API_BASE_URL, checkGeminiConfigured } from './lib/apiBase';
import {
  calculateProjectMetrics,
  buildSyncedProjectPayload,
  calculateConstituencyMetrics,
  buildConstituencyMpMap,
  resolveProjectMp,
  calculateDashboardSummary,
  normalizeConstituencyKey,
  CDF_PER_CONSTITUENCY,
} from './lib/cdfCalculations';
import { AdminProjectEditModal } from './components/AdminProjectEditModal';
import { ProjectLedgerModal } from './components/ProjectLedgerModal';
import { ProjectCompareModal } from './components/ProjectCompareModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { CitizenLoginModal } from './components/CitizenLoginModal';
import { SynchronizedSummaryBar } from './components/SynchronizedSummaryBar';
import { toggleProjectSelection } from './lib/projectComparison';
import { AdminFlaggedAuditDashboard } from './components/AdminFlaggedAuditDashboard';
import { compileFlaggedProjectsAudit } from './lib/flaggedAudit';
import {
  areAllVisibleSelected,
  areSomeVisibleSelected,
  chunkArray,
  prepareBulkProjectStatusUpdates,
  pruneSelectedProjectIds,
  toggleAdminSelection,
  toggleSelectAllVisible,
} from './lib/adminBulkUpdate';
import { LocationMap, MapMarkerItem } from './components/LocationMap';
import {
  resolveProjectCoordinates,
  resolveApplicationCoordinates,
  resolveConstituencyCenter,
  getProjectStatusColor,
  getApplicationCategoryColor,
  isValidCoordinatePair,
} from './lib/zambiaGeo';
import { ReportMisuseSection, ReportDraftSubmission } from './components/ReportMisuseSection';
import {
  formatFileSize,
  generateNextSequentialId,
  getAttachmentKind,
  sanitizeForFirestore,
  buildCompactAiContext,
} from './lib/appHelpers';
import { resolvePreviewBlobUrl, uploadFileAttachment } from './lib/imageUtils';
import { AnalyticsAiStudio } from './components/AnalyticsAiStudio';
import { AiChatbotWidget, ChatMessage } from './components/AiChatbotWidget';
import { TypedHeroHeadline } from './components/TypedHeroHeadline';
import { ContractorScorecardPanel } from './components/ContractorScorecardPanel';
import { OfflineBandwidthToolbar, useOnlineStatus } from './components/PwaControls';
import { CaseStatusTrackerCard } from './components/CaseStatusTrackerCard';
import { ConstituencyReportCardModal } from './components/ConstituencyReportCardModal';
import { WatchlistModal } from './components/WatchlistModal';
import {
  IcdfmisCashbookVouchersPanel,
  IcdfmisContractsIpcPanel,
  IcdfmisSepDataQueriesPanel,
  IcdfmisWdcAppraisalsPanel,
} from './components/IcdfmisAdminModules';
import { SupportFundTrackerPanel } from './components/SupportFundTrackerPanel';
import {
  IcdfmisBursarySchedulesPanel,
  IcdfmisRequisitionsSuppliersPanel,
} from './components/IcdfmisExtendedAdminModules';
import {
  buildDefaultAppraisals,
  buildDefaultContractsFromProjects,
  buildDefaultWdcCommittees,
  filterIcdfmisByScope,
} from './lib/icdfmisEngine';
import {
  buildDefaultBursarySchedules,
  buildDefaultProcessWorkflows,
  buildDefaultRequisitions,
  buildDefaultSuppliers,
  buildMergedSupportTrackers,
  computeSupportTrackerMetrics,
} from './lib/icdfmisTrackingEngine';
import { PipelineStageStepper } from './components/PipelineStageStepper';
import { AdminTabHandoffBanner } from './components/AdminTabHandoffBanner';
import { CitizenSubmissionNextStageCard } from './components/CitizenSubmissionNextStageCard';
import { DepartmentReviewModal, ReviewableWorkflowRecord } from './components/DepartmentReviewModal';
import { StageMovementTable } from './components/StageMovementTable';
import { InstitutionalRoleLensBar, MacroTreasurySplitPanel } from './components/MacroTreasurySplitPanel';
import {
  computeSubsidizedLoanEstimate,
  MLGRD_GRANT_CEILING_GUIDELINE_ZMW,
  MLGRD_MIN_GROUP_MEMBERS,
  MLGRD_MIN_RESIDENCY_MONTHS,
} from './lib/mlgrdWorkflowRules';
import { FreePaymentCheckoutCard } from './components/FreePaymentCheckoutCard';
import { AdminPaymentGatewaysPanel } from './components/AdminPaymentGatewaysPanel';
import { VerifiedGatewayReceipt } from './lib/paymentGateway';
import {
  appendDepartmentalReview,
  canTransitionSequentially,
} from './lib/sequentialWorkflow';
import {
  AdminTabIncomingItem,
  AdminWorkflowTabId,
  buildStageNotificationSummary,
  computeAdminTabIncomingQueues,
  getStageRouteDescriptor,
} from './lib/stageWorkflowRouting';
import {
  appendStageHistory,
  buildApplicationStageCascade,
  buildPromotedProjectId,
  buildRequestStageCascade,
  deriveRequestStageFromTracker,
  deriveSupportStageFromTracker,
  getProjectStageIndex,
  getSupportStageIndex,
  mapApplicationStageToStatus,
  mapAppraisalStageToApplicationStage,
  mapAppraisalStageToRequestStage,
  mapBursaryStatusToApplicationStage,
  mapRequisitionStatusToApplicationStage,
  mapRequisitionStatusToRequestStage,
  mapRequestStageToStatus,
  mapVoucherStatusToApplicationStage,
  mapVoucherStatusToRequestStage,
  mapWorkflowTierToApplicationStage,
  mapWorkflowTierToRequestStage,
  mergePromotedRequestProjects,
  mergeSystematicAppraisals,
  mergeSystematicBursaries,
  mergeSystematicContracts,
  mergeSystematicRequisitions,
  mergeSystematicVouchers,
  mergeSystematicWorkflows,
  PROJECT_PIPELINE_STAGES,
  resolveApplicationStage,
  resolveRequestStage,
  StageCascadeArtifacts,
  SUPPORT_PIPELINE_STAGES,
} from './lib/systematicPipeline';
import { PortalGuideSection } from './components/PortalGuideSection';
import { ContractorBidDraft, ContractorTenderModal } from './components/ContractorTenderModal';
import { AdminTenderBidsPanel } from './components/AdminTenderBidsPanel';
import {
  buildAutoTenderCode,
  buildContractIpcCascade,
  buildTenderPromotedProjectId,
  buildTenderStageCascade,
  getTenderStageIndex,
  mapAppraisalStageToTenderStage,
  mapTenderStageToStatus,
  mapVoucherStatusToTenderStage,
  mapWorkflowTierToTenderStage,
  mergeTenderAppraisals,
  mergeTenderContracts,
  mergeTenderProjects,
  mergeTenderRequisitions,
  mergeTenderSuppliers,
  mergeTenderVouchers,
  mergeTenderWorkflows,
  resolveTenderStage,
  TENDER_PIPELINE_STAGES,
  TenderCascadeArtifacts,
} from './lib/tenderPipeline';
import { inferDistrictForConstituency } from './lib/icdfmisData';
import { compileContractorScorecards } from './lib/contractorScorecard';
import { computeStatutoryCompliance } from './lib/statutoryCompliance';
import { ConstituencyReportCardInput } from './lib/reportCardGenerator';
import {
  loadRecentSubmissionRefs,
  RecentSubmissionRef,
  saveRecentSubmissionRef,
} from './lib/statusTracker';
import {
  CommunityWatchlist,
  loadProjectVerifications,
  loadWatchlist,
  ProjectVerificationsMap,
  recordProjectSiteVerification,
  toggleWatchedConstituency,
  toggleWatchedProject,
} from './lib/communityWatchlist';
import {
  enqueueOfflineSubmission,
  getSavedLowBandwidthMode,
  isNetworkOfflineError,
  loadOfflineQueue,
  loadOfflineSnapshotCache,
  OfflineQueuedSubmission,
  removeOfflineQueueItem,
  saveLowBandwidthMode,
  saveOfflineSnapshotCache,
} from './lib/offlineQueue';
import {
  ZAMBIAN_LANGUAGES,
  ZambianLanguageCode,
  getSavedHomeLanguage,
  saveHomeLanguage,
} from './lib/i18n';
import {
  AnalyticsAnomalyItem,
  answerChatDeterministically,
  buildGroundedAiAnalyticsPayload,
  evaluateApplicationDeterministic,
  evaluateRequestDeterministic,
  runDeterministicAnomalyScan,
} from './lib/aiAnalyticsEngine';

function cleanAuditText(text: string): string {
  if (!text) return '';
  return text
    // Remove leading hash tags (e.g. ###, ##, #) at the start of any line
    .replace(/^#+\s+/gm, '')
    // Also clean any leftover #
    .replace(/#+/g, '')
    // Remove asterisks on words (e.g. ***, **, *)
    .replace(/\*+/g, '');
}

export default function App() {
  // Navigation & Tabs (persisted in sessionStorage so mobile camera/picker tab reloads resume seamlessly)
  const [activeTab, setActiveTab] = useState<'projects' | 'constituencies' | 'contractors' | 'analytics' | 'report' | 'requests' | 'announcements' | 'support' | 'pricing' | 'admin'>(() => {
    try {
      const saved = sessionStorage.getItem('cdf_active_tab');
      if (saved && ['projects', 'constituencies', 'contractors', 'analytics', 'report', 'requests', 'announcements', 'support', 'pricing', 'admin'].includes(saved)) {
        return saved as any;
      }
    } catch {}
    return 'projects';
  });
  const [showMobileNav, setShowMobileNav] = useState(true);
  const tabsScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);

  const updateTabScrollButtons = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollTabsLeft(el.scrollLeft > 4);
    setCanScrollTabsRight(maxScrollLeft - el.scrollLeft > 4);
  }, []);

  const scrollTabsBy = useCallback((delta: number) => {
    const el = tabsScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);
  const [appToast, setAppToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setAppToast({ type, message });
  };

  // Real-time Database state
  const [liveUpdates, setLiveUpdates] = useState<LiveUpdate[]>([]);
  // Live feed view + filters
  const [feedView, setFeedView] = useState<'admin' | 'public'>('admin');
  const [feedCategory, setFeedCategory] = useState('all');
  const [feedPerson, setFeedPerson] = useState('');
  const [feedFrom, setFeedFrom] = useState('');
  const [feedTo, setFeedTo] = useState('');
  const [feedConst, setFeedConst] = useState('');
  const [projects, setProjects] = useState<Project[]>(DEF_PROJECTS);
  const [reports, setReports] = useState<Report[]>([]);
  const [requests, setRequests] = useState<ProjectRequest[]>([]);

  // Offline PWA, Low-Bandwidth Mode, and Contractor Scorecard state
  const isOnline = useOnlineStatus();
  const [lowBandwidthMode, setLowBandwidthMode] = useState<boolean>(() => getSavedLowBandwidthMode());
  const [offlineCachedAt, setOfflineCachedAt] = useState<string | undefined>(() => loadOfflineSnapshotCache()?.savedAt);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedSubmission[]>(() => loadOfflineQueue());
  const [syncingOfflineQueue, setSyncingOfflineQueue] = useState(false);
  const [contractorFilterSearch, setContractorFilterSearch] = useState('');
  const [watchlist, setWatchlist] = useState<CommunityWatchlist>(() => loadWatchlist());
  const [recentSubmissionRefs, setRecentSubmissionRefs] = useState<RecentSubmissionRef[]>(() => loadRecentSubmissionRefs());
  const [siteVerifications, setSiteVerifications] = useState<ProjectVerificationsMap>(() => loadProjectVerifications());
  const [showWatchlistModal, setShowWatchlistModal] = useState(false);
  const [reportCardTarget, setReportCardTarget] = useState<string | null>(null);

  // Raw unfiltered stores — hydrate from offline snapshot cache when available before Firestore streams
  const initialOfflineSnapshot = useMemo(() => loadOfflineSnapshotCache(), []);
  const [allProjects, setAllProjects] = useState<Project[]>(() =>
    initialOfflineSnapshot?.projects?.length
      ? enrichSeededProjectsWithContractors(initialOfflineSnapshot.projects)
      : DEF_PROJECTS
  );
  const [allReports, setAllReports] = useState<Report[]>(() => initialOfflineSnapshot?.reports || []);
  const [allRequests, setAllRequests] = useState<ProjectRequest[]>(() => initialOfflineSnapshot?.requests || []);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [dbConstituencies, setDbConstituencies] = useState<ConstituencyInfo[]>(ALL_CONSTITUENCIES_ENRICHED);
  const [flaggedProjectIds, setFlaggedProjectIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('cdf_flagged_projects');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch {}
    return new Set();
  });
  const [announcements, setAnnouncements] = useState<Announcement[]>(() => initialOfflineSnapshot?.announcements || []);
  const [allTenderBids, setAllTenderBids] = useState<ContractorTenderApplication[]>([]);
  const [tenderBids, setTenderBids] = useState<ContractorTenderApplication[]>([]);
  const [activeBidTender, setActiveBidTender] = useState<Announcement | null>(null);
  const [reviewModalRecord, setReviewModalRecord] = useState<ReviewableWorkflowRecord | null>(null);
  const [focusedVoucherId, setFocusedVoucherId] = useState<string | null>(null);
  const mergedAllProjects = useMemo(() => {
    const withPromotedRequests = mergePromotedRequestProjects(allProjects, allRequests, dbConstituencies);
    return mergeTenderProjects(withPromotedRequests, allTenderBids, announcements, dbConstituencies);
  }, [allProjects, allRequests, allTenderBids, announcements, dbConstituencies]);
  const allProjectsRef = useRef<Project[]>(mergedAllProjects);
  allProjectsRef.current = mergedAllProjects;
  const flaggedProjectIdsRef = useRef<Set<string>>(flaggedProjectIds);
  flaggedProjectIdsRef.current = flaggedProjectIds;

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProvince, setFilterProvince] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterSector, setFilterSector] = useState('');
  const [showProjectsMap, setShowProjectsMap] = useState<boolean>(() => !getSavedLowBandwidthMode());
  const [compareProjectIds, setCompareProjectIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showSupportMap, setShowSupportMap] = useState<boolean>(() => !getSavedLowBandwidthMode());
  const [supportMapCategoryFilter, setSupportMapCategoryFilter] = useState<'All' | 'Grant' | 'Empowerment Loan' | 'Bursary' | 'Agricultural Support'>('All');

  // Home-tab Zambian language translation state (scoped strictly to Home tab)
  const { t, i18n } = useTranslation();
  const [homeLang, setHomeLang] = useState<ZambianLanguageCode>(() => getSavedHomeLanguage());
  const [translatedProjectNames, setTranslatedProjectNames] = useState<Record<string, Record<string, string>>>({});
  const [translatingProjects, setTranslatingProjects] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const enT = useMemo(() => i18n.getFixedT('en'), [i18n]);
  const isHomeTab = activeTab === 'projects';
  const th = isHomeTab ? t : enT;

  const handleChangeHomeLanguage = useCallback((code: ZambianLanguageCode) => {
    setHomeLang(code);
    saveHomeLanguage(code);
    setTranslateError(null);
    void i18n.changeLanguage(code);
  }, [i18n]);

  // Constituency Tab State
  const [constSearchQuery, setConstSearchQuery] = useState('');
  const [constProvince, setConstProvince] = useState('');
  const [constSortOrder, setConstSortOrder] = useState<'score' | 'name' | 'spent'>('score');
  const [selectedConstName, setSelectedConstName] = useState<string | null>(null);

  // Authentication State
  const [currentUser, setCurrentUser] = useState<SystemUser | null>(null);
  const [citizenAccount, setCitizenAccount] = useState<CitizenAccount | null>(null);
  const [jwtToken, setJwtToken] = useState<string | null>(null);

  // Entry types that are admin-only by default (identities, security, personal data).
  // Everything else (projects, funds, constituencies, announcements, requests) is public.
  const PRIVATE_ACTIONS: LiveUpdate['actionType'][] = [
    'login', 'logout', 'failed_login',
    'create_citizen', 'update_citizen',
    'vote_request', 'comment_request',
    'create_report', 'update_report', 'delete_report',
    'create_application', 'update_application', 'delete_application',
    'create_payment', 'update_payment', 'delete_payment',
    'general',
  ];

  // Logs every action (admin or citizen, logins included) to Firestore so the
  // Live Transparency Feed shows who did what and when across the whole project.
  const logAdminAction = async (
    actionType: LiveUpdate['actionType'],
    targetId: string,
    targetName: string,
    description: string,
    actorOverride?: string,
    meta?: { constituency?: string; visibility?: 'public' | 'private'; spentBefore?: number; spentAfter?: number }
  ) => {
    try {
      const id = 'upd_' + Math.random().toString(36).substr(2, 9);
      const adminName =
        actorOverride ||
        (currentUser ? `${currentUser.name} (${currentUser.role})` : null) ||
        (citizenAccount ? `${citizenAccount.name} (Citizen)` : null) ||
        'Anonymous Visitor';
      const payload: LiveUpdate = {
        id,
        adminName,
        actionType,
        targetId,
        targetName,
        description,
        timestamp: new Date().toISOString(),
        constituency: meta?.constituency ?? currentUser?.constituency ?? '',
        visibility: meta?.visibility ?? (PRIVATE_ACTIONS.includes(actionType) ? 'private' : 'public'),
      };
      // Firestore rejects undefined values, so only add the fund fields when present.
      if (meta?.spentBefore != null && meta?.spentAfter != null) {
        payload.spentBefore = meta.spentBefore;
        payload.spentAfter = meta.spentAfter;
      }
      await setDoc(doc(db, 'updates', id), payload);
    } catch (e) {
      console.warn('Logging action failed:', e);
    }
  };

  // O(1) constituency -> MP lookup map instead of O(N) array scans per project
  const constituencyMpMap = useMemo(
    () => buildConstituencyMpMap(dbConstituencies),
    [dbConstituencies]
  );

  const getProjectMp = useCallback(
    (p: Project): string => resolveProjectMp(p, constituencyMpMap),
    [constituencyMpMap]
  );

  const renderLiveTransparencyFeed = (forcePublic: boolean = false) => {
    // ── Who is looking, and what are they allowed to see? ──
    // Public visitors: public entries only (all constituencies), identities masked.
    // Constituency admins: entries tagged to their own constituency (+ national public notices).
    // National admins (Admin / Officer / ACC): everything.
    const isAdminViewer = !!currentUser && !forcePublic;
    const viewMode: 'admin' | 'public' = isAdminViewer ? feedView : 'public';
    const myConst = currentUser?.constituency || '';
    const isNational = !!currentUser && !myConst;

    const visOf = (u: LiveUpdate) =>
      u.visibility ?? (PRIVATE_ACTIONS.includes(u.actionType) ? 'private' : 'public');

    const categoryOf = (u: LiveUpdate): string => {
      const t = u.actionType;
      if (t === 'login' || t === 'logout' || t === 'failed_login') return 'security';
      if (t.endsWith('_citizen')) return 'accounts';
      if (t.endsWith('_project')) return 'projects';
      if (t.endsWith('_report')) return 'reports';
      if (t.endsWith('_request') || t === 'vote_request' || t === 'comment_request') return 'requests';
      if (t.endsWith('_application')) return 'applications';
      if (t.endsWith('_announcement') || t.endsWith('_tender_bid')) return 'announcements';
      if (t.endsWith('_constituency')) return 'constituencies';
      if (t.endsWith('_payment')) return 'payments';
      return 'other';
    };
    const isFundChange = (u: LiveUpdate) =>
      u.spentBefore != null && u.spentAfter != null && u.spentBefore !== u.spentAfter;

    const localDay = (iso: string) => {
      try { return new Date(iso).toLocaleDateString('en-CA'); } catch { return ''; }
    };
    const fmtK = (n: number) => 'K' + Math.round(n).toLocaleString();
    const maskActor = (name: string) =>
      /\((Citizen|Reporter|Applicant)\)$/.test(name) || name.startsWith('Anonymous') ? 'A citizen' : name;

    // Scope first (security), then user filters.
    let scoped = [...liveUpdates];
    if (viewMode === 'public') {
      scoped = scoped.filter((u) => visOf(u) === 'public');
    } else if (!isNational) {
      scoped = scoped.filter((u) => (u.constituency || '') === myConst || (visOf(u) === 'public' && !u.constituency));
    }
    scoped.sort((x, y) => (y.timestamp || '').localeCompare(x.timestamp || ''));

    let list = scoped;
    if (feedCategory === 'funds') list = list.filter(isFundChange);
    else if (feedCategory !== 'all') list = list.filter((u) => categoryOf(u) === feedCategory);
    if (feedPerson.trim() && viewMode === 'admin') {
      const q = feedPerson.trim().toLowerCase();
      list = list.filter((u) => (u.adminName || '').toLowerCase().includes(q));
    }
    if (feedFrom) list = list.filter((u) => localDay(u.timestamp) >= feedFrom);
    if (feedTo) list = list.filter((u) => localDay(u.timestamp) <= feedTo);
    if (feedConst && viewMode === 'admin' && isNational) list = list.filter((u) => (u.constituency || '') === feedConst);

    // ── Failed-login alerts: 3+ failed attempts on one account within the last hour ──
    const alerts: { target: string; count: number; last: string }[] = [];
    if (viewMode === 'admin') {
      const cutoff = Date.now() - 60 * 60 * 1000;
      const groups: Record<string, { count: number; last: string }> = {};
      scoped.filter((u) => u.actionType === 'failed_login' && new Date(u.timestamp).getTime() >= cutoff).forEach((u) => {
        const g = groups[u.targetId] || { count: 0, last: u.timestamp };
        g.count += 1;
        if (u.timestamp > g.last) g.last = u.timestamp;
        groups[u.targetId] = g;
      });
      Object.entries(groups).forEach(([target, g]) => { if (g.count >= 3) alerts.push({ target, ...g }); });
    }

    // ── CSV export of exactly what the admin is currently looking at ──
    const exportFeedCsv = () => {
      const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['Time (ISO)', 'Who', 'Action', 'Target', 'Target ID', 'Constituency', 'Visibility', 'Description', 'Disbursed before (ZMW)', 'Disbursed after (ZMW)'];
      const rows = list.map((u) => [
        u.timestamp, u.adminName, u.actionType, u.targetName, u.targetId, u.constituency || 'National', visOf(u), u.description,
        u.spentBefore ?? '', u.spentAfter ?? '',
      ].map(esc).join(','));
      const csv = [header.map(esc).join(','), ...rows].join('\r\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cdf-activity-log-${new Date().toLocaleDateString('en-CA')}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    const getActionIcon = (type: string) => {
      if (type === 'login') return '🔑';
      if (type === 'logout') return '🚪';
      if (type === 'failed_login') return '⚠️';
      if (type === 'vote_request') return '🗳️';
      if (type === 'comment_request') return '💬';
      if (type.endsWith('_project')) return type.startsWith('create') ? '➕' : type.startsWith('delete') ? '🗑️' : '🔄';
      if (type.endsWith('_report')) return '🚨';
      if (type.endsWith('_request')) return '📥';
      if (type.endsWith('_application')) return '📝';
      if (type.endsWith('_announcement')) return '📣';
      if (type.endsWith('_tender_bid')) return '🔨';
      if (type.endsWith('_constituency')) return '🗺️';
      if (type.endsWith('_payment')) return '📱';
      if (type.endsWith('_citizen')) return '👤';
      return '🔔';
    };
    const getActionBg = (type: string) => {
      if (type === 'failed_login') return 'bg-red-50 text-red-600 border border-red-300';
      if (type === 'login' || type === 'logout') return 'bg-teal-50 text-teal-600 border border-teal-200';
      if (type.startsWith('delete')) return 'bg-red-50 text-red-600 border border-red-200';
      if (type.startsWith('create')) return 'bg-emerald-50 text-emerald-600 border border-emerald-200';
      if (type.endsWith('_report')) return 'bg-orange-50 text-orange-600 border border-orange-200';
      if (type.endsWith('_request') || type === 'vote_request' || type === 'comment_request') return 'bg-sky-50 text-sky-600 border border-sky-200';
      if (type.endsWith('_constituency')) return 'bg-amber-50 text-amber-600 border border-amber-200';
      if (type.endsWith('_payment')) return 'bg-purple-50 text-purple-600 border border-purple-200';
      if (type.endsWith('_application')) return 'bg-indigo-50 text-indigo-600 border border-indigo-200';
      if (type.endsWith('_project')) return 'bg-blue-50 text-blue-600 border border-blue-200';
      return 'bg-slate-50 text-slate-600 border border-slate-200';
    };
    const formatTime = (isoString: string) => {
      try {
        const d = new Date(isoString);
        return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      } catch {
        return isoString;
      }
    };

    const filtersActive = feedCategory !== 'all' || feedPerson || feedFrom || feedTo || feedConst;
    const inputCls = 'px-2 py-1.5 border border-bo rounded-lg text-[11px] bg-white focus:outline-none focus:border-indigo-400';

    return (
      <div className="bg-white border border-bo rounded-xl p-5">
        <div className="flex items-start justify-between gap-3 border-b border-bo pb-3.5 mb-3.5">
          <div>
            <h3 className="font-serif font-bold text-base flex items-center gap-2 text-ink">
              <Megaphone className="w-4 h-4 text-forest shrink-0" />
              <span>Live Transparency Feed</span>
            </h3>
            <p className="text-xs text-mu mt-0.5">
              {viewMode === 'public'
                ? 'Public record of project, fund and registry changes'
                : isNational
                ? 'Admin view — every action across all constituencies'
                : `Admin view — activity for ${myConst} only`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAdminViewer && (
              <>
                <div className="flex rounded-lg border border-bo overflow-hidden text-[11px] font-semibold">
                  <button
                    onClick={() => setFeedView('admin')}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${feedView === 'admin' ? 'bg-forest text-white' : 'bg-white text-mu hover:bg-bg'}`}
                  >Admin</button>
                  <button
                    onClick={() => setFeedView('public')}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${feedView === 'public' ? 'bg-forest text-white' : 'bg-white text-mu hover:bg-bg'}`}
                  >Public</button>
                </div>
                <button
                  onClick={exportFeedCsv}
                  disabled={list.length === 0}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-bo bg-white text-ink hover:bg-bg disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                  title="Download the entries currently shown as CSV"
                >
                  <Download className="w-3 h-3" />
                  <span>CSV</span>
                </button>
              </>
            )}
            <span className="text-[11px] font-mono font-medium text-emerald-700">Live sync</span>
          </div>
        </div>

        {alerts.length > 0 && (
          <div className="mb-3 space-y-1.5">
            {alerts.map((al) => (
              <div key={al.target} className="flex items-start gap-2 bg-red-50 border border-red-300 text-red-800 rounded-xl px-3 py-2 text-[11px]">
                <span>🚨</span>
                <span>
                  <strong>{al.count} failed sign-in attempts</strong> on <span className="font-mono">{al.target}</span> in the last hour
                  (latest {formatTime(al.last)}). Possible password-guessing attempt.
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 mb-3">
          <select value={feedCategory} onChange={(e) => setFeedCategory(e.target.value)} className={inputCls}>
            <option value="all">All activity</option>
            <option value="funds">💰 Fund changes</option>
            <option value="projects">Projects</option>
            <option value="constituencies">Constituencies</option>
            <option value="announcements">Announcements</option>
            <option value="requests">Requests & votes</option>
            {viewMode === 'admin' && <option value="security">Logins & security</option>}
            {viewMode === 'admin' && <option value="reports">Whistleblower reports</option>}
            {viewMode === 'admin' && <option value="applications">Applications</option>}
            {viewMode === 'admin' && <option value="payments">Payment channels</option>}
            {viewMode === 'admin' && <option value="accounts">Citizen accounts</option>}
          </select>
          {viewMode === 'admin' && (
            <input
              type="text"
              placeholder="Search person…"
              value={feedPerson}
              onChange={(e) => setFeedPerson(e.target.value)}
              className={`${inputCls} w-32`}
            />
          )}
          {viewMode === 'admin' && isNational && (
            <select value={feedConst} onChange={(e) => setFeedConst(e.target.value)} className={inputCls}>
              <option value="">All constituencies</option>
              {dbConstituencies.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          )}
          <input type="date" value={feedFrom} onChange={(e) => setFeedFrom(e.target.value)} className={inputCls} title="From date" />
          <input type="date" value={feedTo} onChange={(e) => setFeedTo(e.target.value)} className={inputCls} title="To date" />
          {filtersActive && (
            <button
              onClick={() => { setFeedCategory('all'); setFeedPerson(''); setFeedFrom(''); setFeedTo(''); setFeedConst(''); }}
              className="text-[10px] font-bold text-indigo-600 hover:underline"
            >Clear</button>
          )}
          <span className="text-[10px] text-mu ml-auto">{list.length} entr{list.length === 1 ? 'y' : 'ies'}</span>
        </div>

        <div className="space-y-3.5 max-h-[550px] overflow-y-auto pr-1 scrollbar-thin">
          {liveUpdates.length === 0 ? (
            <div className="text-center py-8 text-mu text-xs space-y-2">
              <div className="animate-spin inline-block w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full"></div>
              <p>Waiting for live registry updates...</p>
            </div>
          ) : list.length === 0 ? (
            <p className="text-center py-8 text-mu text-xs italic">No entries match your view or filters.</p>
          ) : (
            list.slice(0, 200).map((upd) => (
              <div key={upd.id} className="flex gap-3 text-xs items-start border-b border-bo/40 pb-3 last:border-b-0 last:pb-0">
                <div className={`p-1.5 rounded-xl shrink-0 ${getActionBg(upd.actionType)}`}>
                  <span className="text-xs">{getActionIcon(upd.actionType)}</span>
                </div>
                <div className="space-y-1 flex-grow min-w-0">
                  <div className="flex justify-between items-start gap-1 flex-wrap">
                    <span className="font-semibold text-ink font-mono bg-bg px-1.5 py-0.5 rounded text-[10px] break-words max-w-[200px] truncate">
                      {viewMode === 'public' ? maskActor(upd.adminName) : upd.adminName}
                    </span>
                    <span className="text-[9px] text-mu font-mono whitespace-nowrap">{formatTime(upd.timestamp)}</span>
                  </div>
                  <p className="text-ink leading-relaxed font-sans">{upd.description}</p>
                  {isFundChange(upd) && (
                    <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-2 py-1 text-[11px] font-semibold">
                      💰 Disbursed: {fmtK(upd.spentBefore!)} → {fmtK(upd.spentAfter!)}
                      <span className={upd.spentAfter! >= upd.spentBefore! ? 'text-emerald-600' : 'text-red-600'}>
                        ({upd.spentAfter! >= upd.spentBefore! ? '+' : '−'}{fmtK(Math.abs(upd.spentAfter! - upd.spentBefore!))})
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px]">
                    {upd.targetName && (
                      <span className="text-indigo-600 font-medium truncate">
                        Target: {upd.targetName}{viewMode === 'admin' && <span className="text-mu"> ({upd.targetId})</span>}
                      </span>
                    )}
                    {upd.constituency && <span className="text-mu">📍 {upd.constituency}</span>}
                    {viewMode === 'admin' && visOf(upd) === 'private' && <span className="text-amber-600">🔒 admin-only</span>}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  // Modals state (typing inputs live inside isolated modal components for zero-lag keystrokes)
  const [showLoginModal, setShowLoginModal] = useState(false);

  // Pricing & Signup flows
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [pricingStep, setPricingStep] = useState(1);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState('mtn');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupWallet, setSignupWallet] = useState('');
  const [signupOtpInput, setSignupOtpInput] = useState('');
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const [signupGeneratedOtp, setSignupGeneratedOtp] = useState('');
  const [signupError, setSignupError] = useState('');
  const [signupOtpNotice, setSignupOtpNotice] = useState('');
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [verifiedPaymentReceipt, setVerifiedPaymentReceipt] = useState<VerifiedGatewayReceipt | null>(null);

  // Returning Citizen Login modal open state
  const [showCitizenLoginModal, setShowCitizenLoginModal] = useState(false);

  const [reqName, setReqName] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqCost, setReqCost] = useState('');
  const [reqBeneficiaries, setReqBeneficiaries] = useState('');
  const [reqConst, setReqConst] = useState('');
  const [reqSector, setReqSector] = useState('Education (school, classroom)');
  const [reqSubName, setReqSubName] = useState('');
  const [reqSubContact, setReqSubContact] = useState('');
  const [reqSubEmail, setReqSubEmail] = useState('');
  const [reqFeedback, setReqFeedback] = useState('');
  const [lastSubmittedRequest, setLastSubmittedRequest] = useState<{
    id: string;
    name: string;
    constituency: string;
    stage: ProjectPipelineStage;
  } | null>(null);
  const [requestSortMode, setRequestSortMode] = useState<'votes' | 'date'>('votes');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commenterName, setCommenterName] = useState('');

  // Support Applications state variables
  const [applications, setApplications] = useState<Application[]>([]);
  const [allApplications, setAllApplications] = useState<Application[]>([]);
  const [appCategory, setAppCategory] = useState<'Grant' | 'Bursary' | 'Agricultural Support' | 'Empowerment Loan'>('Grant');
  const [appApplicantName, setAppApplicantName] = useState('');
  const [appNrc, setAppNrc] = useState('');
  const [appContact, setAppContact] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appConst, setAppConst] = useState('');
  const [appAmount, setAppAmount] = useState('');
  const [appPurpose, setAppPurpose] = useState('');
  const [appBusinessName, setAppBusinessName] = useState('');
  const [appBusinessSector, setAppBusinessSector] = useState('Trading / Retail');
  const [appLoanRepaymentMonths, setAppLoanRepaymentMonths] = useState('24 Months');
  const [appLoanCollateral, setAppLoanCollateral] = useState('');
  const [appInstitution, setAppInstitution] = useState('');
  const [appLevelOfStudy, setAppLevelOfStudy] = useState('Secondary School');
  const [appGuardianName, setAppGuardianName] = useState('');
  const [appFarmSize, setAppFarmSize] = useState('');
  const [appFarmingType, setAppFarmingType] = useState('Crop farming');
  const [appResidencyMonths, setAppResidencyMonths] = useState('12');
  const [appGroupMemberCount, setAppGroupMemberCount] = useState('');
  const [appRegistrationCertNo, setAppRegistrationCertNo] = useState('');
  const [appAcceptanceLetterRef, setAppAcceptanceLetterRef] = useState('');
  const [appLat, setAppLat] = useState<number | null>(null);
  const [appLng, setAppLng] = useState<number | null>(null);
  const [appLocating, setAppLocating] = useState(false);
  const [appLocError, setAppLocError] = useState('');
  const [appFeedback, setAppFeedback] = useState('');
  const [lastSubmittedApp, setLastSubmittedApp] = useState<{
    id: string;
    applicantName: string;
    category: Application['category'];
    constituency: string;
    stage: SupportPipelineStage;
  } | null>(null);
  const [selectedApplication, setSelectedApplication] = useState<Application | null>(null);
  const [nrcLookupQuery, setNrcLookupQuery] = useState('');
  const [nrcLookupMessage, setNrcLookupMessage] = useState('');
  const [aiAppAnalysis, setAiAppAnalysis] = useState('');
  const [aiAppAnalysisLoading, setAiAppAnalysisLoading] = useState(false);
  const [aiAppNotice, setAiAppNotice] = useState<string | null>(null);

  // Selected Report / Request Review State (drives the "Review" detail modals)
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<ProjectRequest | null>(null);
  const [reqReviewOpen, setReqReviewOpen] = useState(false);

  // AI Assistant chat widget state — multi-turn & grounded live on verified registry totals
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatTyping, setChatTyping] = useState(false);
  const [chatApiNotice, setChatApiNotice] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Welcome to the CDF Intelligent Advisor. Ask about national totals, provincial comparisons, a constituency like Bangweulu or Mandevu, any project ID (e.g. P001), or stalled projects.',
    },
  ]);

  // AI Request Analyser state (inside the review modal & inline)
  const [aiReqAnalysis, setAiReqAnalysis] = useState('');
  const [aiReqAnalysisLoading, setAiReqAnalysisLoading] = useState(false);
  const [aiReqNotice, setAiReqNotice] = useState<string | null>(null);

  // AI Anomaly detection state (admin panel)
  const [aiAnomalies, setAiAnomalies] = useState('');
  const [aiAnomalyItems, setAiAnomalyItems] = useState<AnalyticsAnomalyItem[]>([]);
  const [aiAnomaliesLoading, setAiAnomaliesLoading] = useState(false);
  const [aiAnomaliesNotice, setAiAnomaliesNotice] = useState<string | null>(null);

  // Admin Actions state
  const [newProjName, setNewProjName] = useState('');
  const [newProjBudget, setNewProjBudget] = useState('');
  const [newProjConst, setNewProjConst] = useState('');
  const [newProjSector, setNewProjSector] = useState('Education');
  const [newProjMp, setNewProjMp] = useState('');
  const [newProjStatus, setNewProjStatus] = useState<'planned' | 'ongoing' | 'stalled' | 'complete'>('planned');

  // Admin Sub-Tab
  const [adminSubTab, setAdminSubTab] = useState<'projects' | 'requests' | 'reports' | 'flagged' | 'constituencies' | 'payments' | 'support' | 'logs' | 'announcements' | 'tender_bids' | 'wdc_appraisals' | 'contracts_ipc' | 'cashbook_vouchers' | 'sep_queries' | 'fund_loan_tracker' | 'requisitions_suppliers' | 'bursary_schedules'>(() => {
    try {
      const saved = sessionStorage.getItem('cdf_admin_subtab');
      if (saved === 'process_workflow') return 'requests';
      if (saved && ['projects', 'requests', 'reports', 'flagged', 'constituencies', 'payments', 'support', 'logs', 'announcements', 'tender_bids', 'wdc_appraisals', 'contracts_ipc', 'cashbook_vouchers', 'sep_queries', 'fund_loan_tracker', 'requisitions_suppliers', 'bursary_schedules'].includes(saved)) {
        return saved as any;
      }
    } catch {}
    return 'projects';
  });

  // GRZ iCDFMIS Admin collections state
  const [dbIcdfmisCommittees, setDbIcdfmisCommittees] = useState<WdcCommittee[]>([]);
  const [dbIcdfmisAppraisals, setDbIcdfmisAppraisals] = useState<AppraisalRecord[]>([]);
  const [dbIcdfmisContracts, setDbIcdfmisContracts] = useState<ContractIpcRecord[]>([]);
  const [dbIcdfmisVouchers, setDbIcdfmisVouchers] = useState<CashbookVoucherRecord[]>([]);
  const [dbIcdfmisSupportTrackers, setDbIcdfmisSupportTrackers] = useState<SupportFundTrackerRecord[]>([]);
  const [focusedTrackerId, setFocusedTrackerId] = useState<string | null>(null);
  const [dbIcdfmisSuppliers, setDbIcdfmisSuppliers] = useState<IcdfmisSupplierAccount[]>([]);
  const [dbIcdfmisRequisitions, setDbIcdfmisRequisitions] = useState<IcdfmisRequisitionRecord[]>([]);
  const [dbIcdfmisBursaries, setDbIcdfmisBursaries] = useState<IcdfmisBursaryScheduleRecord[]>([]);
  const [dbIcdfmisWorkflows, setDbIcdfmisWorkflows] = useState<IcdfmisProcessWorkflowRecord[]>([]);
  const [adminProjSearch, setAdminProjSearch] = useState('');
  const [adminReqSearch, setAdminReqSearch] = useState('');
  const [adminReqStatusFilter, setAdminReqStatusFilter] = useState<'ALL' | 'Pending' | 'Under Review' | 'Approved' | 'Rejected'>('ALL');
  const [adminRepSearch, setAdminRepSearch] = useState('');
  const [adminRepStatusFilter, setAdminRepStatusFilter] = useState<'ALL' | 'Received' | 'Under review' | 'Escalated to ACC' | 'Closed'>('ALL');
  const [adminRepAccOnly, setAdminRepAccOnly] = useState(false);
  const [selectedAdminProjIds, setSelectedAdminProjIds] = useState<string[]>([]);
  const [bulkProjStatus, setBulkProjStatus] = useState<Project['status']>('ongoing');
  const [bulkProjUpdating, setBulkProjUpdating] = useState(false);
  const [reqEmailNotes, setReqEmailNotes] = useState<Record<string, string>>({});
  const [reqEmailBusyId, setReqEmailBusyId] = useState<string | null>(null);
  const [appEmailNotes, setAppEmailNotes] = useState<Record<string, string>>({});
  const [appEmailBusyId, setAppEmailBusyId] = useState<string | null>(null);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnBody, setNewAnnBody] = useState('');
  const [newAnnType, setNewAnnType] = useState<'Tender' | 'Meeting' | 'Budget Release' | 'General'>('General');
  const [newAnnConst, setNewAnnConst] = useState('');
  const [newAnnTenderCode, setNewAnnTenderCode] = useState('');
  const [newAnnTenderSector, setNewAnnTenderSector] = useState('Education');
  const [newAnnTenderBudget, setNewAnnTenderBudget] = useState('');
  const [newAnnTenderClosing, setNewAnnTenderClosing] = useState('');
  const [newAnnTenderReqs, setNewAnnTenderReqs] = useState('NCC Grade 4+, valid ZRA TPIN & ZPPA Certificate');
  const [newAnnLinkedProjectId, setNewAnnLinkedProjectId] = useState('');
  const [newAnnLinkedRequestId, setNewAnnLinkedRequestId] = useState('');
  const [newAnnAttachments, setNewAnnAttachments] = useState<AnnouncementAttachment[]>([]);
  const [uploadingAnnFile, setUploadingAnnFile] = useState(false);
  const [annUploadError, setAnnUploadError] = useState('');

  // Admin Constituencies States
  const [newConstName, setNewConstName] = useState('');
  const [newConstProvince, setNewConstProvince] = useState('Lusaka');
  const [newConstMp, setNewConstMp] = useState('');
  const [newConstAllocated, setNewConstAllocated] = useState('30400000');
  const [editingConstName, setEditingConstName] = useState<string | null>(null);
  const [adminConstSearch, setAdminConstSearch] = useState('');
  const [adminConstProv, setAdminConstProv] = useState('');

  // Admin Payment States
  const [newPayId, setNewPayId] = useState('');
  const [newPayName, setNewPayName] = useState('');
  const [newPayIcon, setNewPayIcon] = useState('📱');
  const [newPayColor, setNewPayColor] = useState('#000000');
  const [newPayLabel, setNewPayLabel] = useState('');
  const [newPayDetail, setNewPayDetail] = useState('');
  const [newPayNote, setNewPayNote] = useState('');
  const [editingPayId, setEditingPayId] = useState<string | null>(null);

  // Selected Project Detail State (Citizen Ledger + Admin Editor + Lightbox)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [editingAdminProject, setEditingAdminProject] = useState<Project | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<ExpenditureAttachment | null>(null);

  const resolvedPreview = useMemo(() => {
    if (!previewAttachment?.dataUrl) return null;
    return resolvePreviewBlobUrl(previewAttachment.dataUrl, previewAttachment.type);
  }, [previewAttachment]);

  useEffect(() => {
    return () => {
      resolvedPreview?.revoke();
    };
  }, [resolvedPreview]);

  // ── INLINE EDIT STATE (controlled inputs — kept synced with Firestore without keystroke double-renders) ────────
  const [projEdits, setProjEdits] = useState<Record<string, {
    name: string; mp: string; budget: string; status: string;
  }>>({});
  const dirtyProjIdsRef = useRef<Record<string, boolean>>({});
  const [constEdits, setConstEdits] = useState<Record<string, {
    mp: string; allocated: string;
  }>>({});
  const dirtyConstNamesRef = useRef<Record<string, boolean>>({});

  // Load and seed database on initial mount
  useEffect(() => {
    seedDatabase();

    // Listen to real-time updates for projects
    const unsubscribeProjects = onSnapshot(collection(db, 'projects'), (snapshot) => {
      const items: Project[] = [];
      snapshot.forEach((doc) => { items.push(doc.data() as Project); });
      const hydrated = enrichSeededProjectsWithContractors(items);
      // Always update — including when a project is deleted (length may become 0)
      setAllProjects(hydrated);
      if (saveOfflineSnapshotCache({ projects: hydrated })) {
        setOfflineCachedAt(new Date().toISOString());
      }
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'projects');
    });

    // Listen to real-time updates for reports
    const unsubscribeReports = onSnapshot(collection(db, 'reports'), (snapshot) => {
      const items: Report[] = [];
      snapshot.forEach((doc) => { items.push(doc.data() as Report); });
      setAllReports(items);
      saveOfflineSnapshotCache({ reports: items });
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'reports');
    });

    // Listen to real-time updates for requests
    const unsubscribeRequests = onSnapshot(collection(db, 'requests'), (snapshot) => {
      const items: ProjectRequest[] = [];
      snapshot.forEach((doc) => { items.push(doc.data() as ProjectRequest); });
      setAllRequests(items);
      saveOfflineSnapshotCache({ requests: items });
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'requests');
    });

    // Listen to real-time updates for payment methods
    const unsubscribePayment = onSnapshot(collection(db, 'paymentMethods'), (snapshot) => {
      const items: PaymentMethod[] = [];
      snapshot.forEach((doc) => {
        items.push(doc.data() as PaymentMethod);
      });
      setPaymentMethods(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'paymentMethods');
    });

    // Listen to real-time updates for constituencies
    const unsubscribeConstituencies = onSnapshot(collection(db, 'constituencies'), (snapshot) => {
      const items: ConstituencyInfo[] = [];
      const byName = new Map(ALL_CONSTITUENCIES_ENRICHED.map((c) => [c.name, c]));
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<ConstituencyInfo>;
        const fallback = byName.get(data.name || docSnap.id);
        // Self-heals legacy/incomplete docs (e.g. seeded before score/allocated
        // existed) instead of silently showing "undefined%" in the rankings.
        items.push({
          name: data.name || docSnap.id,
          province: data.province || fallback?.province || 'Lusaka',
          mp: data.mp || fallback?.mp || 'Hon. MP',
          party: data.party || fallback?.party || 'TBC',
          score: typeof data.score === 'number' ? data.score : 0,
          allocated: typeof data.allocated === 'number' ? data.allocated : (fallback?.allocated ?? CDF_PER_CONSTITUENCY),
        });
      });
      // Always update — including edge cases where count may temporarily drop
      setDbConstituencies(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'constituencies');
    });

    // Listen to real-time updates for the public announcements board
    const unsubscribeAnnouncements = onSnapshot(collection(db, 'announcements'), (snapshot) => {
      const items: Announcement[] = [];
      snapshot.forEach((doc) => { items.push(doc.data() as Announcement); });
      items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setAnnouncements(items);
      saveOfflineSnapshotCache({ announcements: items });
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'announcements');
    });

    // Listen to real-time updates for Contractor Tender Applications
    const unsubscribeTenderBids = onSnapshot(collection(db, 'tender_applications'), (snapshot) => {
      const items: ContractorTenderApplication[] = [];
      snapshot.forEach((docSnap) => { items.push(docSnap.data() as ContractorTenderApplication); });
      items.sort((a, b) => (b.submittedDate || '').localeCompare(a.submittedDate || ''));
      setAllTenderBids(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'tender_applications');
    });

    // Listen to real-time updates for support applications
    const unsubscribeApplications = onSnapshot(collection(db, 'applications'), (snapshot) => {
      const items: Application[] = [];
      snapshot.forEach((doc) => { items.push(doc.data() as Application); });
      setAllApplications(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'applications');
    });

    // Listen to real-time updates for platform activity logs
    const unsubscribeUpdates = onSnapshot(collection(db, 'updates'), (snapshot) => {
      const items: LiveUpdate[] = [];
      snapshot.forEach((doc) => {
        items.push(doc.data() as LiveUpdate);
      });
      items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      setLiveUpdates(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'updates');
    });

    // Listen to GRZ iCDFMIS collections (WDC Committees, Appraisals, Contracts/IPCs, Cashbook Vouchers)
    const unsubscribeCommittees = onSnapshot(collection(db, 'icdfmis_committees'), (snapshot) => {
      const items: WdcCommittee[] = [];
      snapshot.forEach((d) => { items.push(d.data() as WdcCommittee); });
      setDbIcdfmisCommittees(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_committees');
    });

    const unsubscribeAppraisals = onSnapshot(collection(db, 'icdfmis_appraisals'), (snapshot) => {
      const items: AppraisalRecord[] = [];
      snapshot.forEach((d) => { items.push(d.data() as AppraisalRecord); });
      setDbIcdfmisAppraisals(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_appraisals');
    });

    const unsubscribeContracts = onSnapshot(collection(db, 'icdfmis_contracts'), (snapshot) => {
      const items: ContractIpcRecord[] = [];
      snapshot.forEach((d) => { items.push(d.data() as ContractIpcRecord); });
      setDbIcdfmisContracts(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_contracts');
    });

    const unsubscribeVouchers = onSnapshot(collection(db, 'icdfmis_vouchers'), (snapshot) => {
      const items: CashbookVoucherRecord[] = [];
      snapshot.forEach((d) => { items.push(d.data() as CashbookVoucherRecord); });
      items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setDbIcdfmisVouchers(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_vouchers');
    });

    const unsubscribeSupportTrackers = onSnapshot(collection(db, 'icdfmis_support_trackers'), (snapshot) => {
      const items: SupportFundTrackerRecord[] = [];
      snapshot.forEach((d) => { items.push(d.data() as SupportFundTrackerRecord); });
      setDbIcdfmisSupportTrackers(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_support_trackers');
    });

    const unsubscribeSuppliers = onSnapshot(collection(db, 'icdfmis_suppliers'), (snapshot) => {
      const items: IcdfmisSupplierAccount[] = [];
      snapshot.forEach((d) => { items.push(d.data() as IcdfmisSupplierAccount); });
      setDbIcdfmisSuppliers(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_suppliers');
    });

    const unsubscribeRequisitions = onSnapshot(collection(db, 'icdfmis_requisitions'), (snapshot) => {
      const items: IcdfmisRequisitionRecord[] = [];
      snapshot.forEach((d) => { items.push(d.data() as IcdfmisRequisitionRecord); });
      items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setDbIcdfmisRequisitions(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_requisitions');
    });

    const unsubscribeBursaries = onSnapshot(collection(db, 'icdfmis_bursary_schedules'), (snapshot) => {
      const items: IcdfmisBursaryScheduleRecord[] = [];
      snapshot.forEach((d) => { items.push(d.data() as IcdfmisBursaryScheduleRecord); });
      setDbIcdfmisBursaries(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_bursary_schedules');
    });

    const unsubscribeWorkflows = onSnapshot(collection(db, 'icdfmis_process_workflows'), (snapshot) => {
      const items: IcdfmisProcessWorkflowRecord[] = [];
      snapshot.forEach((d) => { items.push(d.data() as IcdfmisProcessWorkflowRecord); });
      setDbIcdfmisWorkflows(items);
    }, (error) => {
      if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_process_workflows');
    });

    // Check localStorage for logged-in sessions
    const storedCitizen = localStorage.getItem('citizen_account');
    if (storedCitizen) {
      try {
        setCitizenAccount(JSON.parse(storedCitizen));
      } catch (e) {
        console.error(e);
      }
    }

    const storedUser = localStorage.getItem('system_user');
    if (storedUser) {
      try {
        setCurrentUser(JSON.parse(storedUser));
      } catch (e) {
        console.error(e);
      }
    }

    return () => {
      unsubscribeProjects();
      unsubscribeReports();
      unsubscribeRequests();
      unsubscribePayment();
      unsubscribeConstituencies();
      unsubscribeApplications();
      unsubscribeAnnouncements();
      unsubscribeTenderBids();
      unsubscribeUpdates();
      unsubscribeCommittees();
      unsubscribeAppraisals();
      unsubscribeContracts();
      unsubscribeVouchers();
      unsubscribeSupportTrackers();
      unsubscribeSuppliers();
      unsubscribeRequisitions();
      unsubscribeBursaries();
      unsubscribeWorkflows();
    };
  }, []);

  // Keep the open project detail / admin edit modals in sync when Firestore pushes any update,
  // and restore an open AdminProjectEditModal if mobile browser reloaded mid-upload
  useEffect(() => {
    if (selectedProject) {
      const fresh = mergedAllProjects.find(p => p.id === selectedProject.id);
      if (fresh) setSelectedProject(fresh);
      else setSelectedProject(null);
    }
    if (editingAdminProject) {
      const freshAdmin = mergedAllProjects.find(p => p.id === editingAdminProject.id);
      if (freshAdmin) setEditingAdminProject(freshAdmin);
      else setEditingAdminProject(null);
    } else if (currentUser) {
      try {
        const savedEditId = sessionStorage.getItem('cdf_editing_admin_project_id');
        if (savedEditId) {
          const restored = mergedAllProjects.find(p => p.id === savedEditId);
          if (restored) setEditingAdminProject(restored);
        }
      } catch {}
    }
  }, [mergedAllProjects, currentUser]);

  // Persist tab & modal state so mobile activity/camera switches resume on the exact view
  useEffect(() => {
    try { sessionStorage.setItem('cdf_active_tab', activeTab); } catch {}
  }, [activeTab]);

  // Keep top tab scrollbar and arrow controls synced with viewport width & visible tabs
  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;

    const raf = window.requestAnimationFrame(updateTabScrollButtons);
    window.addEventListener('resize', updateTabScrollButtons);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateTabScrollButtons);
      observer.observe(el);
      if (el.firstElementChild) {
        observer.observe(el.firstElementChild);
      }
    }

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateTabScrollButtons);
      observer?.disconnect();
    };
  }, [currentUser, announcements.length, showMobileNav, activeTab, updateTabScrollButtons]);

  // Ensure the currently selected tab (e.g., Admin Dashboard) stays visible in the scrollable rail
  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const activeBtn = el.querySelector<HTMLElement>(`[data-tab-id="${activeTab}"]`);
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
    const timer = window.setTimeout(updateTabScrollButtons, 260);
    return () => window.clearTimeout(timer);
  }, [activeTab, currentUser, updateTabScrollButtons]);

  useEffect(() => {
    try { sessionStorage.setItem('cdf_admin_subtab', adminSubTab); } catch {}
  }, [adminSubTab]);

  useEffect(() => {
    try {
      if (editingAdminProject?.id) {
        sessionStorage.setItem('cdf_editing_admin_project_id', editingAdminProject.id);
      } else {
        sessionStorage.removeItem('cdf_editing_admin_project_id');
      }
    } catch {}
  }, [editingAdminProject?.id]);

  // Auto-dismiss non-blocking toast notifications after 4.5s
  useEffect(() => {
    if (!appToast) return;
    const t = setTimeout(() => setAppToast(null), 4500);
    return () => clearTimeout(t);
  }, [appToast]);

  // Seed & synchronize inline edit maps from live Firestore data so admin inputs never drift from citizen display
  useEffect(() => {
    setProjEdits(prev => {
      const next: typeof prev = {};
      projects.forEach(p => {
        if (dirtyProjIdsRef.current[p.id] && prev[p.id]) {
          next[p.id] = prev[p.id];
        } else {
          next[p.id] = {
            name: p.name,
            mp: getProjectMp(p),
            budget: String(p.budget),
            status: p.status,
          };
        }
      });
      return next;
    });
  }, [projects, getProjectMp]);

  // Keep bulk admin selection free of deleted or out-of-scope project IDs
  useEffect(() => {
    setSelectedAdminProjIds((prev) => {
      const next = pruneSelectedProjectIds(prev, projects);
      return next.length === prev.length ? prev : next;
    });
  }, [projects]);

  useEffect(() => {
    setConstEdits(prev => {
      const next: typeof prev = {};
      dbConstituencies.forEach(c => {
        if (dirtyConstNamesRef.current[c.name] && prev[c.name]) {
          next[c.name] = prev[c.name];
        } else {
          next[c.name] = {
            mp: c.mp,
            allocated: String(c.allocated || CDF_PER_CONSTITUENCY),
          };
        }
      });
      return next;
    });
  }, [dbConstituencies]);

  /**
   * CONSTITUENCY SCOPING — runs whenever raw Firestore data or currentUser changes.
   * If the logged-in user is a Constituency Admin, every data array is filtered to
   * their constituency only. All charts, counts, tables, analytics and admin panels
   * read from these filtered arrays — scope is enforced everywhere automatically.
   * National admins (no constituency) see all data unfiltered.
   */
  useEffect(() => {
    const c = currentUser?.constituency || null;
    if (c) {
      const targetKey = normalizeConstituencyKey(c);
      setProjects(mergedAllProjects.filter(p => normalizeConstituencyKey(p.constituency) === targetKey));
      setReports(allReports.filter(r => normalizeConstituencyKey(r.constituency) === targetKey));
      setRequests(allRequests.filter(r => normalizeConstituencyKey(r.constituency) === targetKey));
      setApplications(allApplications.filter(a => normalizeConstituencyKey(a.constituency) === targetKey));
      setTenderBids(allTenderBids.filter(b => normalizeConstituencyKey(b.constituency) === targetKey));
    } else {
      setProjects(mergedAllProjects);
      setReports(allReports);
      setRequests(allRequests);
      setApplications(allApplications);
      setTenderBids(allTenderBids);
    }
  }, [mergedAllProjects, allReports, allRequests, allApplications, allTenderBids, currentUser]);

  // Set default selects when dbConstituencies updates
  useEffect(() => {
    if (dbConstituencies.length > 0) {
      setReqConst((prev) => prev || dbConstituencies[0].name);
      setAppConst((prev) => prev || dbConstituencies[0].name);
      setNewProjConst((prev) => {
        // Constituency Admins are locked to their own constituency
        const next = currentUser?.constituency || prev || dbConstituencies[0].name;
        const found = dbConstituencies.find((c) => c.name === next);
        if (found) setNewProjMp(found.mp);
        return next;
      });
    }
  }, [dbConstituencies, currentUser?.constituency]);

  // NOTE: the old background simulation that randomly bumped project 'spent'
  // every 45s was removed. Fund totals and ratios now change ONLY when an
  // admin edits a project's disbursed amount.

  // Decodes/generates custom visual secure JWT tokens for session displaying
  useEffect(() => {
    if (currentUser || citizenAccount) {
      const payload = {
        iss: 'zambia-cdf-auth-server',
        sub: currentUser ? currentUser.username : citizenAccount?.email,
        name: currentUser ? currentUser.name : citizenAccount?.name,
        role: currentUser ? currentUser.role : 'Premium Citizen',
        premium: citizenAccount ? citizenAccount.premium : true,
        exp: Math.floor(Date.now() / 1000) + 3600,
      };
      // base64 mock jwt token header & signature representation
      const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const body = btoa(JSON.stringify(payload));
      const signature = 'secure_hmac_sha256_signature_token';
      setJwtToken(`${header}.${body}.${signature}`);
    } else {
      setJwtToken(null);
    }
  }, [currentUser, citizenAccount]);

  // Citizen Premium flow
  const handleSendSignupOtp = async () => {
    setSignupError('');
    setSignupOtpNotice('');
    const cleanEmail = signupEmail.trim();
    const cleanName = signupName.trim();
    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || signupPassword.length < 8) {
      setSignupError('All fields required (valid email and password of at least 8 chars).');
      return;
    }
    // Guard against silently overwriting an existing citizen's record — point them to login instead.
    try {
      const existing = await getDoc(doc(db, 'citizens', signupEmail.trim().toLowerCase()));
      if (existing.exists()) {
        setSignupError('An account with this email already exists. Please use "Already registered? Log in" instead.');
        return;
      }
    } catch (err) {
      console.warn('Could not check for an existing citizen account (continuing anyway):', err);
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    setSignupGeneratedOtp(otp);
    setSignupOtpSent(true);

    const success = await sendOtpEmail({
      toEmail: signupEmail,
      toName: signupName,
      otp,
      purpose: 'Citizen Registration',
    });

    if (success) {
      setSignupOtpNotice(`📧 A registration verification code was sent to ${signupEmail}. Please check your inbox.`);
    } else {
      setSignupOtpNotice(`🔑 Simulation OTP code for ${signupEmail}: ${otp}`);
    }
    setPricingStep(4);
  };

  const handleVerifySignupOtp = async () => {
    setSignupError('');
    if (signupOtpInput.trim() === signupGeneratedOtp) {
      const cleanEmail = signupEmail.trim().toLowerCase();
      const finalUsername = (signupUsername || cleanEmail.split('@')[0]).trim().toLowerCase();
      const passwordHash = await hashPassword(signupPassword);

      let gatewayPremiumGranted = false;
      if (verifiedPaymentReceipt) {
        try {
          const checkRes = await fetch('/api/payments/verify-receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ receipt: verifiedPaymentReceipt }),
          });
          const checkData = await checkRes.json();
          gatewayPremiumGranted = Boolean(checkData?.ok && checkData?.valid);
        } catch {
          gatewayPremiumGranted = false;
        }
      }

      const newAccount: CitizenAccount = {
        email: cleanEmail,
        name: signupName.trim(),
        username: finalUsername,
        passwordHash,
        wallet: verifiedPaymentReceipt?.walletOrPhone || signupWallet,
        plan: selectedPlan,
        amount: selectedPlan === 'monthly' ? 50 : 500,
        verified: true,
        premium: gatewayPremiumGranted,
        createdAt: new Date().toISOString(),
        ...(verifiedPaymentReceipt
          ? {
              paymentProvider: verifiedPaymentReceipt.provider,
              paymentReference: verifiedPaymentReceipt.reference,
              paymentChannel: verifiedPaymentReceipt.channel,
              paymentMode: verifiedPaymentReceipt.mode,
              paymentVerifiedAt: verifiedPaymentReceipt.verifiedAt,
              paymentSignature: verifiedPaymentReceipt.receiptSignature,
            }
          : {}),
      };
      setCitizenAccount(newAccount);
      localStorage.setItem('citizen_account', JSON.stringify(newAccount));
      try {
        await setDoc(doc(db, 'citizens', newAccount.email), sanitizeForFirestore(newAccount));
      } catch (err) {
        console.error(err);
      }
      logAdminAction(
        'create_citizen',
        newAccount.email,
        newAccount.name,
        gatewayPremiumGranted
          ? `Created & auto-activated Premium citizen account via ${verifiedPaymentReceipt?.providerLabel || 'Payment Gateway'} (${verifiedPaymentReceipt?.reference || 'verified'})`
          : `Created a new citizen account (${newAccount.email})`,
        `${newAccount.name} (Citizen)`,
        { constituency: '' }
      );
      if (gatewayPremiumGranted) {
        showToast('💎 Payment verified via gateway & Premium activated automatically!', 'success');
      }
      setSignupOtpNotice('');
      setPricingStep(5);
    } else {
      setSignupError('Incorrect verification code.');
    }
  };

  const handleGatewayUpgradeExistingCitizen = async (receipt: VerifiedGatewayReceipt) => {
    setVerifiedPaymentReceipt(receipt);
    if (!citizenAccount) return;
    let verifiedOnServer = false;
    try {
      const checkRes = await fetch('/api/payments/verify-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt }),
      });
      const checkData = await checkRes.json();
      verifiedOnServer = Boolean(checkData?.ok && checkData?.valid);
    } catch {
      verifiedOnServer = false;
    }
    if (!verifiedOnServer) {
      setSignupError('Could not verify cryptographic payment receipt on server.');
      return;
    }
    const updated: CitizenAccount = {
      ...citizenAccount,
      premium: true,
      wallet: receipt.walletOrPhone || citizenAccount.wallet,
      paymentProvider: receipt.provider,
      paymentReference: receipt.reference,
      paymentChannel: receipt.channel,
      paymentMode: receipt.mode,
      paymentVerifiedAt: receipt.verifiedAt,
      paymentSignature: receipt.receiptSignature,
    };
    setCitizenAccount(updated);
    localStorage.setItem('citizen_account', JSON.stringify(updated));
    try {
      await setDoc(doc(db, 'citizens', citizenAccount.email), sanitizeForFirestore(updated));
    } catch (err) {
      console.error(err);
    }
    logAdminAction(
      'update_citizen',
      citizenAccount.email,
      citizenAccount.name,
      `Upgraded citizen to Premium via ${receipt.providerLabel} (${receipt.reference})`,
      `${citizenAccount.name} (Citizen)`,
      { constituency: '' }
    );
    showToast('💎 Gateway payment confirmed! Premium access activated immediately.', 'success');
  };

  const handleActivatePremium = async () => {
    setSignupError('');
    if (accessCodeInput === 'CDF-PREMIUM-2026' || accessCodeInput === 'CDF-VIP') {
      if (citizenAccount) {
        const updated = { ...citizenAccount, premium: true };
        setCitizenAccount(updated);
        localStorage.setItem('citizen_account', JSON.stringify(updated));
        try {
          await setDoc(doc(db, 'citizens', citizenAccount.email), sanitizeForFirestore(updated));
        } catch (err) {
          console.error(err);
        }
        logAdminAction('update_citizen', citizenAccount.email, citizenAccount.name, `Activated premium on citizen account`, `${citizenAccount.name} (Citizen)`, { constituency: '' });
        showToast('💎 Premium activated successfully! Accessing full analytics & reports.', 'success');
      }
    } else {
      setSignupError('Invalid access code.');
    }
  };

  const handleCitizenLogout = () => {
    if (citizenAccount) logAdminAction('logout', citizenAccount.email, citizenAccount.name, `Citizen signed out`, `${citizenAccount.name} (Citizen)`, { constituency: '' });
    setCitizenAccount(null);
    localStorage.removeItem('citizen_account');
    setPricingStep(1);
    setSignupName('');
    setSignupEmail('');
    setSignupUsername('');
    setSignupPassword('');
    setSignupWallet('');
    setVerifiedPaymentReceipt(null);
  };

  const handleSystemLogout = () => {
    if (currentUser) logAdminAction('logout', currentUser.username, currentUser.name, `Signed out of the admin portal`, undefined, { constituency: currentUser.constituency || '' });
    setCurrentUser(null);
    localStorage.removeItem('system_user');
    setActiveTab((prev) => (prev === 'admin' ? 'projects' : prev));
  };

  // Community voting on project requests ("most-supported shown first").
  //
  // Voting is tied to the voter's actual identity (their citizen account
  // email — the Gmail-style address they registered and logged in with — or
  // an admin's account) rather than to the browser via localStorage. This
  // means:
  //   1. Each identified user (or admin) can vote Yes or No exactly once per
  //      request — never both, and never more than once — enforced against
  //      the request's `voters` map stored in Firestore.
  //   2. The "already voted" (greyed-out) button state only ever appears for
  //      that specific logged-in identity. A visitor who hasn't logged in
  //      with their own account never sees a stale "already voted" state
  //      left over from someone else on the same device/browser.
  const getVoterIdentity = (): string | null => {
    const email = citizenAccount?.email || currentUser?.email || currentUser?.username;
    return email ? email.trim().toLowerCase() : null;
  };

  // Looks up how (if at all) the currently logged-in identity has voted on
  // a given request, straight from the live-synced Firestore data.
  const getMyVoteForRequest = (r: ProjectRequest): 'yes' | 'no' | undefined => {
    const voterId = getVoterIdentity();
    if (!voterId || !r.voters) return undefined;
    return r.voters[voterId];
  };

  const handleVoteRequest = async (id: string, choice: 'yes' | 'no') => {
    const voterId = getVoterIdentity();
    if (!voterId) {
      // Not logged in with a citizen or admin account — voting requires
      // identifying yourself with the email you registered with first.
      setReqFeedback('❌ Please log in with your account email before voting — this keeps one vote per person.');
      setShowCitizenLoginModal(true);
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'requests', id));
      const current = snap.exists() ? (snap.data() as ProjectRequest) : null;
      if (!current) return;
      const existingVoters = current.voters || {};
      if (existingVoters[voterId]) {
        // Already voted (yes or no) — locked, cannot vote again or switch.
        return;
      }
      const nextVoters = { ...existingVoters, [voterId]: choice };
      const nextVotes = (current.votes || 0) + (choice === 'yes' ? 1 : 0);
      const nextRejects = (current.rejects || 0) + (choice === 'no' ? 1 : 0);
      await updateDoc(doc(db, 'requests', id), {
        voters: nextVoters,
        votes: nextVotes,
        rejects: nextRejects,
      });
      logAdminAction('vote_request', id, current.name, `Voted ${choice === 'yes' ? 'YES (support)' : 'NO (reject)'} on community request "${current.name}"`, undefined, { constituency: current.constituency });
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `requests/${id}`);
    }
  };

  const handleUpvoteRequest = (id: string) => handleVoteRequest(id, 'yes');
  const handleDownvoteRequest = (id: string) => handleVoteRequest(id, 'no');

  // Citizen comments on community project requests — visible to admins in the
  // "Citizen Requests Oversight" panel so they can factor community input
  // into approve/reject decisions.
  const handleAddComment = async (id: string) => {
    const text = (commentDrafts[id] || '').trim();
    if (!text) return;
    const newComment: RequestComment = {
      id: 'CMT-' + Date.now().toString(36).toUpperCase(),
      author: commenterName.trim() || 'Anonymous Citizen',
      text,
      date: new Date().toISOString().split('T')[0],
    };
    try {
      const snap = await getDoc(doc(db, 'requests', id));
      const current = snap.exists() ? (snap.data() as ProjectRequest) : null;
      const nextComments = [...(current?.comments || []), newComment];
      await updateDoc(doc(db, 'requests', id), { comments: nextComments });
      logAdminAction('comment_request', id, current?.name || id, `Commented on community request "${current?.name || id}"`, `${newComment.author} (Citizen)`, { constituency: current?.constituency || '' });
      setCommentDrafts((prev) => ({ ...prev, [id]: '' }));
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `requests/${id}`);
    }
  };

  // Announcements board (admin-posted tenders, meetings, budget releases + media/files)
  const handleAnnouncementFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setAnnUploadError('');
    const inputEl = e.currentTarget;
    const files: File[] = inputEl.files ? Array.from(inputEl.files) : [];
    if (files.length === 0) return;
    setUploadingAnnFile(true);
    try {
      const uploaded: AnnouncementAttachment[] = [];
      for (const file of files) {
        const att = await uploadFileAttachment(file, API_BASE_URL);
        uploaded.push(att);
      }
      setNewAnnAttachments((prev) => [...prev, ...uploaded]);
    } catch (err: any) {
      setAnnUploadError(err?.message || 'Could not upload selected file.');
    } finally {
      setUploadingAnnFile(false);
      if (inputEl) inputEl.value = '';
    }
  };

  const handleAddAnnouncement = async () => {
    if (uploadingAnnFile) {
      showToast('Please wait for file uploads to finish before publishing.', 'info');
      return;
    }
    if (!newAnnTitle.trim() || !newAnnBody.trim()) {
      showToast('Provide a title and message for the announcement.', 'error');
      return;
    }
    const id = 'ANN-' + Date.now().toString(36).toUpperCase();
    const annConstituency = currentUser?.constituency || newAnnConst || '';
    const isTender = newAnnType === 'Tender';
    const resolvedTenderCode = isTender
      ? (newAnnTenderCode.trim() || buildAutoTenderCode(annConstituency, announcements))
      : undefined;
    const numericBudget = Number(newAnnTenderBudget);
    const newAnn: Announcement = sanitizeForFirestore({
      id,
      title: newAnnTitle.trim(),
      body: newAnnBody.trim(),
      type: newAnnType,
      constituency: annConstituency,
      postedBy: currentUser?.name || 'CDF Administration',
      postedByUsername: currentUser?.username || '',
      date: new Date().toISOString().split('T')[0],
      ...(newAnnAttachments.length > 0 ? { attachments: newAnnAttachments } : {}),
      ...(isTender
        ? {
            tenderCode: resolvedTenderCode,
            tenderSector: newAnnTenderSector || 'Community',
            ...(Number.isFinite(numericBudget) && numericBudget > 0 ? { tenderBudget: Math.round(numericBudget) } : {}),
            ...(newAnnTenderClosing.trim() ? { tenderClosingDate: newAnnTenderClosing.trim() } : {}),
            ...(newAnnTenderReqs.trim() ? { tenderRequirements: newAnnTenderReqs.trim() } : {}),
            ...(newAnnLinkedProjectId.trim() ? { linkedProjectId: newAnnLinkedProjectId.trim() } : {}),
            ...(newAnnLinkedRequestId.trim() ? { linkedRequestId: newAnnLinkedRequestId.trim() } : {}),
            tenderStatus: 'Open',
          }
        : {}),
    });
    try {
      await setDoc(doc(db, 'announcements', id), newAnn);
      await logAdminAction('create_announcement', id, newAnn.title, `Posted a new ${newAnnType.toLowerCase()} announcement${isTender && resolvedTenderCode ? ` (${resolvedTenderCode})` : ''}${annConstituency ? ` for ${annConstituency}` : ' (national)'}${newAnnAttachments.length > 0 ? ` with ${newAnnAttachments.length} attachment(s)` : ''}`, undefined, { constituency: annConstituency || '' });
      setNewAnnTitle('');
      setNewAnnBody('');
      setNewAnnConst('');
      setNewAnnType('General');
      setNewAnnTenderCode('');
      setNewAnnTenderBudget('');
      setNewAnnTenderClosing('');
      setNewAnnLinkedProjectId('');
      setNewAnnLinkedRequestId('');
      setNewAnnAttachments([]);
      setAnnUploadError('');
      showToast(isTender ? `Tender ${resolvedTenderCode} published live — contractors can now reply with bids!` : 'Announcement published live!', 'success');
    } catch (err: any) {
      console.error('Failed to publish announcement:', err);
      const code = err?.code || '';
      const msg = err?.message || String(err);
      if (code === 'permission-denied' || /insufficient permissions/i.test(msg)) {
        showToast('Firestore rejected the write (permission-denied). Deploy updated firestore.rules.', 'error');
      } else {
        showToast(`Could not publish announcement: ${msg}`, 'error');
      }
    }
  };

  const handleDeleteAnnouncement = async (a: Announcement) => {
    if (!canDeleteAnnouncement(a)) {
      showToast("You can only delete announcements published for your own constituency.", 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'announcements', a.id));
      logAdminAction('delete_announcement', a.id, a.title, `Deleted announcement "${a.title}"`, undefined, { constituency: a.constituency || '' });
      showToast(`Deleted announcement "${a.title}".`, 'info');
    } catch (err) {
      console.error(err);
      showToast('Failed to delete announcement.', 'error');
    }
  };

  // Toggle Low-Bandwidth Mode (saves mobile data on 2G/3G connections)
  const handleToggleLowBandwidthMode = useCallback(() => {
    setLowBandwidthMode((prev) => {
      const next = !prev;
      saveLowBandwidthMode(next);
      if (next) {
        setShowProjectsMap(false);
        setShowSupportMap(false);
        showToast('Low-Bandwidth Mode enabled — map tiles and heavy thumbnails deferred.', 'info');
      } else {
        setShowProjectsMap(true);
        showToast('Standard Mode restored.', 'info');
      }
      return next;
    });
  }, []);

  // Sync queued offline reports & requests when connectivity returns
  const handleSyncOfflineQueue = useCallback(async () => {
    const current = loadOfflineQueue();
    if (current.length === 0 || syncingOfflineQueue) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    setSyncingOfflineQueue(true);
    let syncedCount = 0;
    try {
      for (const item of current) {
        try {
          if (item.kind === 'report') {
            await setDoc(doc(db, 'reports', item.payload.id), sanitizeForFirestore(item.payload));
            logAdminAction(
              'create_report',
              item.payload.id,
              item.payload.proj || 'General report',
              `Synced offline whistleblower report${item.payload.proj ? ` on "${item.payload.proj}"` : ''}`,
              `${item.payload.contact || 'Anonymous'} (Reporter)`,
              { constituency: item.payload.constituency }
            );
          } else {
            await setDoc(doc(db, 'requests', item.payload.id), sanitizeForFirestore(item.payload));
            await syncCascadeBatch(
              buildRequestStageCascade(
                item.payload,
                dbConstituencies,
                undefined,
                undefined,
                item.payload.submitterName || 'Citizen',
                item.payload.date
              )
            );
            logAdminAction(
              'create_request',
              item.payload.id,
              item.payload.name,
              `Synced offline community project request "${item.payload.name}" in ${item.payload.constituency}`,
              `${item.payload.submitterName || 'Citizen'} (Citizen)`,
              { constituency: item.payload.constituency }
            );
          }
          const updated = removeOfflineQueueItem(item.id);
          setOfflineQueue(updated);
          syncedCount++;
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            break;
          }
        }
      }
      if (syncedCount > 0) {
        showToast(`Synced ${syncedCount} offline ${syncedCount === 1 ? 'submission' : 'submissions'} to live CDF registry.`, 'success');
      }
    } finally {
      setSyncingOfflineQueue(false);
    }
  }, [syncingOfflineQueue]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && !syncingOfflineQueue) {
      void handleSyncOfflineQueue();
    }
  }, [isOnline, offlineQueue.length, syncingOfflineQueue, handleSyncOfflineQueue]);

  // Submit report flow (with automatic offline queue fallback)
  const handleSubmitReportPayload = async (
    payload: ReportDraftSubmission
  ): Promise<{ ok: boolean; message: string }> => {
    const targetConst = payload.constituency || dbConstituencies[0]?.name || 'Lusaka Central';
    const id = generateNextSequentialId('RPT-', allReports.map((r) => r.id));
    const newReport: Report = sanitizeForFirestore({
      id,
      constituency: targetConst,
      type: payload.type,
      proj: payload.proj,
      amount: payload.amount,
      contact: payload.contact || 'Anonymous',
      ...(payload.email ? { email: payload.email } : {}),
      desc: payload.desc,
      date: new Date().toISOString().split('T')[0],
      status: 'Received',
      acc: payload.acc,
      ...(payload.photoUrl ? { photoUrl: payload.photoUrl } : {}),
    });

    if (!isOnline) {
      const nextQueue = enqueueOfflineSubmission({
        id: newReport.id,
        kind: 'report',
        createdAt: new Date().toISOString(),
        payload: newReport,
      });
      setOfflineQueue(nextQueue);
      setAllReports((prev) => [newReport, ...prev]);
      setRecentSubmissionRefs(
        saveRecentSubmissionRef({
          id: newReport.id,
          kind: 'report',
          label: payload.proj || payload.type,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      return {
        ok: true,
        message: '✅ Saved offline — your report is queued locally and will sync automatically when connection returns.',
      };
    }

    try {
      await setDoc(doc(db, 'reports', id), newReport);
      setRecentSubmissionRefs(
        saveRecentSubmissionRef({
          id: newReport.id,
          kind: 'report',
          label: payload.proj || payload.type,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      logAdminAction(
        'create_report',
        id,
        payload.proj || 'General report',
        `Submitted a whistleblower report${payload.proj ? ` on "${payload.proj}"` : ''}`,
        `${payload.contact || 'Anonymous'} (Reporter)`,
        { constituency: targetConst }
      );
      return {
        ok: true,
        message: '✅ Report submitted securely and synced to administrative database.',
      };
    } catch (err: any) {
      if (isNetworkOfflineError(err)) {
        const nextQueue = enqueueOfflineSubmission({
          id: newReport.id,
          kind: 'report',
          createdAt: new Date().toISOString(),
          payload: newReport,
        });
        setOfflineQueue(nextQueue);
        setAllReports((prev) => [newReport, ...prev]);
        setRecentSubmissionRefs(
          saveRecentSubmissionRef({
            id: newReport.id,
            kind: 'report',
            label: payload.proj || payload.type,
            constituency: targetConst,
            savedAt: new Date().toISOString(),
          })
        );
        return {
          ok: true,
          message: '✅ Saved offline — your report is queued locally and will sync automatically when connection returns.',
        };
      }
      console.error(err);
      return {
        ok: false,
        message: `Failed to submit report: ${err?.message || 'Check database permissions or photo size.'}`,
      };
    }
  };

  // Submit project request (with automatic offline queue fallback)
  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqFeedback('');
    setLastSubmittedRequest(null);
    if (!reqName.trim() || !reqDesc.trim() || reqDesc.trim().length < 20) {
      setReqFeedback('Provide project name and detailed reasons (min 20 chars).');
      return;
    }

    const targetConst = reqConst || dbConstituencies[0]?.name || 'Lusaka Central';
    const id = generateNextSequentialId('REQ-', [
      ...allRequests.map((r) => r.id),
      ...allProjects.flatMap((p) => [p.sourceRequestId || '', p.id.replace(/^PRJ-/, '')]),
      ...dbIcdfmisAppraisals.map((a) => a.targetId),
      ...dbIcdfmisWorkflows.map((w) => w.referenceId),
      ...dbIcdfmisContracts.map((c) => c.projectId.replace(/^PRJ-/, '')),
    ]);
    const today = new Date().toISOString().split('T')[0];
    const initialStage = PROJECT_PIPELINE_STAGES[0];
    const reqRoute = getStageRouteDescriptor('request', initialStage);
    const newReq: ProjectRequest = sanitizeForFirestore({
      id,
      submitterName: reqSubName.trim() || 'Citizen',
      submitterContact: reqSubContact.trim() || 'Not provided',
      ...(reqSubEmail.trim() ? { submitterEmail: reqSubEmail.trim() } : {}),
      constituency: targetConst,
      sector: reqSector,
      name: reqName.trim(),
      cost: reqCost.trim(),
      beneficiaries: reqBeneficiaries.trim(),
      desc: reqDesc.trim(),
      date: today,
      status: 'Pending',
      pipelineStage: initialStage,
      stageUpdatedAt: today,
      stageHistory: [
        {
          stage: initialStage,
          updatedAt: today,
          actor: reqSubName.trim() || 'Citizen',
          note: 'Filed community project proposal into Stage 1 (WDC Intake & Desk Appraisal).',
        },
      ],
    });

    const resetRequestForm = () => {
      setReqName('');
      setReqDesc('');
      setReqCost('');
      setReqBeneficiaries('');
      setReqSubName('');
      setReqSubContact('');
      setReqSubEmail('');
    };

    if (!isOnline) {
      const nextQueue = enqueueOfflineSubmission({
        id: newReq.id,
        kind: 'request',
        createdAt: new Date().toISOString(),
        payload: newReq,
      });
      setOfflineQueue(nextQueue);
      setAllRequests((prev) => [newReq, ...prev]);
      setRecentSubmissionRefs(
        saveRecentSubmissionRef({
          id: newReq.id,
          kind: 'request',
          label: newReq.name,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      setLastSubmittedRequest({
        id: newReq.id,
        name: newReq.name,
        constituency: targetConst,
        stage: initialStage,
      });
      resetRequestForm();
      setReqFeedback('✅ Saved offline — your project request is queued and will sync automatically when signal returns.');
      return;
    }

    try {
      await setDoc(doc(db, 'requests', id), newReq);
      const cascade = buildRequestStageCascade(newReq, dbConstituencies, undefined, undefined, reqSubName.trim() || 'Citizen', today);
      await syncCascadeBatch(cascade);
      setRecentSubmissionRefs(
        saveRecentSubmissionRef({
          id: newReq.id,
          kind: 'request',
          label: newReq.name,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      setLastSubmittedRequest({
        id: newReq.id,
        name: newReq.name,
        constituency: targetConst,
        stage: initialStage,
      });
      logAdminAction('create_request', id, reqName, `Filed community project request "${reqName}" in ${targetConst} (Stage 1: ${initialStage})`, `${reqSubName || 'Citizen'} (Citizen)`, { constituency: targetConst });
      setReqFeedback(
        `✅ Community request (${id}) landed in ${reqRoute.currentTab.label} at Stage 1 (${initialStage}). Next stage following: ${reqRoute.nextStage} — Admins of ${reqRoute.nextTab?.label || 'WDC & Appraisals'} have been notified until Funding & Treasury Release lands.`
      );
      resetRequestForm();
    } catch (err: any) {
      if (isNetworkOfflineError(err)) {
        const nextQueue = enqueueOfflineSubmission({
          id: newReq.id,
          kind: 'request',
          createdAt: new Date().toISOString(),
          payload: newReq,
        });
        setOfflineQueue(nextQueue);
        setAllRequests((prev) => [newReq, ...prev]);
        setRecentSubmissionRefs(
          saveRecentSubmissionRef({
            id: newReq.id,
            kind: 'request',
            label: newReq.name,
            constituency: targetConst,
            savedAt: new Date().toISOString(),
          })
        );
        setLastSubmittedRequest({
          id: newReq.id,
          name: newReq.name,
          constituency: targetConst,
          stage: initialStage,
        });
        resetRequestForm();
        setReqFeedback('✅ Saved offline — your project request is queued and will sync automatically when signal returns.');
        return;
      }
      console.error(err);
      setReqFeedback(`Failed to submit request: ${err?.message || 'Please try again.'}`);
    }
  };

  // GPS / Geolocation / Map Pickers
  const handlePickGps = () => {
    setAppLocError('');
    setAppLocating(true);
    if (!navigator.geolocation) {
      setAppLocError('Geolocation is not supported by your browser.');
      setAppLocating(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setAppLat(Number(position.coords.latitude.toFixed(6)));
        setAppLng(Number(position.coords.longitude.toFixed(6)));
        setAppLocating(false);
      },
      (error) => {
        console.warn('GPS error:', error);
        setAppLocError('Could not get GPS coordinates. Using simulated high-precision map coordinates instead.');
        setAppLocating(false);
        // Fallback to coordinates
        handlePickMockMap();
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  const handlePickMockMap = () => {
    const center = resolveConstituencyCenter(appConst);
    const randomLat = Number((center.lat + (Math.random() - 0.5) * 0.04).toFixed(6));
    const randomLng = Number((center.lng + (Math.random() - 0.5) * 0.04).toFixed(6));
    setAppLat(randomLat);
    setAppLng(randomLng);
    setAppLocError('');
  };

  // Submit support application
  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppFeedback('');
    setLastSubmittedApp(null);

    if (!appApplicantName.trim() || !appNrc.trim() || !appContact.trim()) {
      setAppFeedback('Please provide your full name, NRC number, and a contact number.');
      return;
    }
    if (!appPurpose.trim() || appPurpose.trim().length < 20) {
      setAppFeedback('Please describe what you need and why, in at least 20 characters.');
      return;
    }

    if ((appCategory === 'Grant' || appCategory === 'Empowerment Loan') && !appBusinessName.trim()) {
      setAppFeedback('Please provide the name of your cooperative, group, or enterprise.');
      return;
    }
    if (appCategory === 'Bursary' && !appInstitution.trim()) {
      setAppFeedback('Please provide the name of your school, college, or university.');
      return;
    }
    if (appCategory === 'Agricultural Support' && !appFarmSize.trim()) {
      setAppFeedback('Please provide your approximate farm size.');
      return;
    }

    const targetConst = appConst || dbConstituencies[0]?.name || 'Lusaka Central';
    const id = generateNextSequentialId('APP-', [
      ...allApplications.map((a) => a.id),
      ...dbIcdfmisAppraisals.map((a) => a.targetId),
      ...dbIcdfmisSupportTrackers.map((t) => t.sourceId),
      ...dbIcdfmisWorkflows.map((w) => w.referenceId),
    ]);
    const today = new Date().toISOString().split('T')[0];
    const initialStage = SUPPORT_PIPELINE_STAGES[0];
    const appRoute = getStageRouteDescriptor('application', initialStage, appCategory);
    const newApp: Application = sanitizeForFirestore({
      id,
      category: appCategory,
      applicantName: appApplicantName.trim(),
      nrc: appNrc.trim(),
      contact: appContact.trim(),
      email: appEmail.trim(),
      constituency: targetConst,
      amount: appAmount,
      purpose: appPurpose.trim(),
      status: 'Pending',
      date: today,
      pipelineStage: initialStage,
      stageUpdatedAt: today,
      stageHistory: [
        {
          stage: initialStage,
          updatedAt: today,
          actor: appApplicantName.trim(),
          note: `Submitted ${appCategory} application into Stage 1 (${initialStage}).`,
        },
      ],
      ...(appCategory === 'Grant'
        ? {
            businessName: appBusinessName.trim(),
            businessSector: appBusinessSector,
            ...(appGroupMemberCount ? { groupMemberCount: Number(appGroupMemberCount) || undefined } : {}),
            ...(appRegistrationCertNo.trim() ? { registrationCertNo: appRegistrationCertNo.trim() } : {}),
          }
        : {}),
      ...(appCategory === 'Empowerment Loan'
        ? {
            businessName: appBusinessName.trim(),
            businessSector: appBusinessSector,
            loanRepaymentMonths: appLoanRepaymentMonths,
            loanCollateral: appLoanCollateral.trim(),
            interestRatePct: 5,
            ...(appRegistrationCertNo.trim() ? { registrationCertNo: appRegistrationCertNo.trim() } : {}),
          }
        : {}),
      ...(appCategory === 'Bursary'
        ? {
            institution: appInstitution.trim(),
            levelOfStudy: appLevelOfStudy,
            guardianName: appGuardianName.trim(),
            ...(appAcceptanceLetterRef.trim() ? { acceptanceLetterRef: appAcceptanceLetterRef.trim() } : {}),
          }
        : {}),
      ...(appCategory === 'Agricultural Support' ? { farmSize: appFarmSize.trim(), farmingType: appFarmingType } : {}),
      ...(appResidencyMonths ? { residencyMonths: Number(appResidencyMonths) || undefined } : {}),
      ...(appLat != null && appLng != null ? { lat: appLat, lng: appLng } : {}),
    });

    try {
      await setDoc(doc(db, 'applications', id), newApp);
      const cascade = buildApplicationStageCascade(newApp, dbConstituencies, undefined, appApplicantName.trim(), today);
      await syncCascadeBatch(cascade);
      setRecentSubmissionRefs(
        saveRecentSubmissionRef({
          id: newApp.id,
          kind: 'application',
          label: `${appCategory} (${newApp.applicantName})`,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      setLastSubmittedApp({
        id: newApp.id,
        applicantName: newApp.applicantName,
        category: newApp.category,
        constituency: targetConst,
        stage: initialStage,
      });
      logAdminAction('create_application', id, appApplicantName.trim(), `Submitted ${appCategory} application in ${targetConst} (Stage 1: ${initialStage})`, `${appApplicantName.trim() || 'Applicant'} (Applicant)`, { constituency: targetConst });
      setAppFeedback(
        `✅ Application ${id} landed in ${appRoute.currentTab.label} at Stage 1 (${initialStage}). Next stage following: ${appRoute.nextStage} — Admins of ${appRoute.nextTab?.label || 'WDC & Appraisals'} have been notified until Funding Released lands.`
      );
      
      // Clear inputs
      setAppApplicantName('');
      setAppNrc('');
      setAppContact('');
      setAppEmail('');
      setAppAmount('');
      setAppPurpose('');
      setAppBusinessName('');
      setAppLoanCollateral('');
      setAppInstitution('');
      setAppGuardianName('');
      setAppFarmSize('');
      setAppGroupMemberCount('');
      setAppRegistrationCertNo('');
      setAppAcceptanceLetterRef('');
      setAppLat(null);
      setAppLng(null);
      setAppLocError('');
    } catch (err: any) {
      console.error(err);
      setAppFeedback(`Failed to submit application: ${err?.message || 'Please check Firestore connection.'}`);
    }
  };

  // Bi-directional helper: propagate an iCDFMIS module save back into its linked Application / Request / Tender Bid
  const syncLinkedPipelineFromModule = async (
    targetId: string,
    targetKindHint: 'Application' | 'Request' | 'Tender' | 'Auto',
    mappedApplicationStage: SupportPipelineStage | null,
    mappedRequestStage: ProjectPipelineStage | null,
    mappedTenderStage: TenderPipelineStage | null,
    note: string,
    overrides?: Partial<StageCascadeArtifacts> & {
      tenderAppraisal?: AppraisalRecord;
      tenderWorkflow?: IcdfmisProcessWorkflowRecord;
      tenderRequisition?: IcdfmisRequisitionRecord;
      tenderVoucher?: CashbookVoucherRecord;
    }
  ) => {
    const cleanId = targetId.trim();
    if (!cleanId) return;
    const today = new Date().toISOString().split('T')[0];
    const actor = currentUser?.name || currentUser?.username || 'CDF Admin';

    const matchedApp =
      targetKindHint === 'Application' || targetKindHint === 'Auto'
        ? allApplications.find((a) => a.id === cleanId)
        : undefined;
    if (matchedApp && mappedApplicationStage) {
      const curStage = resolveApplicationStage(matchedApp);
      const seqCheck = canTransitionSequentially('application', curStage, mappedApplicationStage);
      if (mappedApplicationStage !== curStage) {
        if (!seqCheck.allowed) {
          showToast(seqCheck.reason || 'Sequential departmental verification is required before advancing stages.', 'info');
          return;
        }
        const nextStatus = mapApplicationStageToStatus(mappedApplicationStage);
        const updatedApp: Application = sanitizeForFirestore({
          ...matchedApp,
          status: nextStatus,
          pipelineStage: mappedApplicationStage,
          stageUpdatedAt: today,
          stageHistory: appendStageHistory(matchedApp.stageHistory, mappedApplicationStage, actor, note, today),
        });
        await setDoc(doc(db, 'applications', matchedApp.id), updatedApp, { merge: true });
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Application' && t.sourceId === matchedApp.id
        );
        const cascade = buildApplicationStageCascade(updatedApp, dbConstituencies, existingTracker, actor, today);
        if (overrides?.appraisal) cascade.appraisal = { ...cascade.appraisal, ...overrides.appraisal };
        if (overrides?.workflow) cascade.workflow = { ...cascade.workflow, ...overrides.workflow };
        if (overrides?.requisition && cascade.requisition) {
          cascade.requisition = { ...cascade.requisition, ...overrides.requisition };
        }
        if (overrides?.bursary && cascade.bursary) {
          cascade.bursary = { ...cascade.bursary, ...overrides.bursary };
        }
        if (overrides?.voucher) {
          cascade.voucher = { ...(cascade.voucher || overrides.voucher), ...overrides.voucher };
          if (overrides.voucher.status === 'Paid') {
            cascade.tracker = {
              ...cascade.tracker,
              disbursedAmount: overrides.voucher.amount || cascade.tracker.disbursedAmount,
              disbursementDate: overrides.voucher.date || cascade.tracker.disbursementDate || today,
            };
          }
        }
        await syncCascadeBatch(cascade);
        const notice = buildStageNotificationSummary({
          kind: 'application',
          refId: matchedApp.id,
          itemTitle: updatedApp.applicantName,
          targetStage: mappedApplicationStage,
          appCategory: updatedApp.category,
        });
        showToast(notice.toastMessage, 'success');
        const toEmail = updatedApp.email?.trim();
        if (toEmail) {
          sendDecisionEmail({
            toEmail,
            toName: updatedApp.applicantName,
            refId: matchedApp.id,
            itemLabel: updatedApp.purpose || updatedApp.category || 'Application',
            status: nextStatus,
            kind: 'application',
            category: updatedApp.category,
            pipelineStage: notice.route.stage,
            nextStage: notice.route.nextStage,
            nextAdminTab: notice.route.nextTab?.label || null,
            isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
          }).catch((e) => console.warn('Synced decision email error:', e));
        }
        const toPhone = updatedApp.contact?.trim();
        if (toPhone) {
          sendDecisionSms({
            toPhone,
            toName: updatedApp.applicantName,
            refId: matchedApp.id,
            itemLabel: updatedApp.purpose || updatedApp.category || 'Application',
            status: nextStatus,
            kind: 'application',
            pipelineStage: notice.route.stage,
            nextStage: notice.route.nextStage,
            isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
          });
        }
      }
      return;
    }

    const matchedReq =
      targetKindHint === 'Request' || targetKindHint === 'Auto'
        ? allRequests.find((r) => r.id === cleanId || r.linkedProjectId === cleanId)
        : undefined;
    if (matchedReq && mappedRequestStage) {
      const curStage = resolveRequestStage(matchedReq);
      const seqCheck = canTransitionSequentially('request', curStage, mappedRequestStage);
      if (mappedRequestStage !== curStage) {
        if (!seqCheck.allowed) {
          showToast(seqCheck.reason || 'Sequential departmental verification is required before advancing stages.', 'info');
          return;
        }
        const nextStatus = mapRequestStageToStatus(mappedRequestStage);
        const linkedProjectId =
          mappedRequestStage === 'Live in Public Registry'
            ? matchedReq.linkedProjectId || buildPromotedProjectId(matchedReq.id)
            : matchedReq.linkedProjectId;
        const updatedReq: ProjectRequest = sanitizeForFirestore({
          ...matchedReq,
          status: nextStatus,
          pipelineStage: mappedRequestStage,
          stageUpdatedAt: today,
          stageHistory: appendStageHistory(matchedReq.stageHistory, mappedRequestStage, actor, note, today),
          ...(linkedProjectId ? { linkedProjectId } : {}),
        });
        await setDoc(doc(db, 'requests', matchedReq.id), updatedReq, { merge: true });
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Request' && t.sourceId === matchedReq.id
        );
        const existingProj = allProjectsRef.current.find(
          (p) => p.id === (linkedProjectId || buildPromotedProjectId(matchedReq.id)) || p.sourceRequestId === matchedReq.id
        );
        const cascade = buildRequestStageCascade(updatedReq, dbConstituencies, existingTracker, existingProj, actor, today);
        if (overrides?.appraisal) cascade.appraisal = { ...cascade.appraisal, ...overrides.appraisal };
        if (overrides?.workflow) cascade.workflow = { ...cascade.workflow, ...overrides.workflow };
        if (overrides?.requisition && cascade.requisition) {
          cascade.requisition = { ...cascade.requisition, ...overrides.requisition };
        }
        if (overrides?.voucher) {
          cascade.voucher = { ...(cascade.voucher || overrides.voucher), ...overrides.voucher };
          if (overrides.voucher.status === 'Paid') {
            cascade.tracker = {
              ...cascade.tracker,
              disbursedAmount: overrides.voucher.amount || cascade.tracker.disbursedAmount,
              disbursementDate: overrides.voucher.date || cascade.tracker.disbursementDate || today,
            };
          }
        }
        await syncCascadeBatch(cascade);
        const notice = buildStageNotificationSummary({
          kind: 'request',
          refId: matchedReq.id,
          itemTitle: matchedReq.name,
          targetStage: mappedRequestStage,
        });
        showToast(notice.toastMessage, 'success');
        const reqEmail = matchedReq.submitterEmail?.trim();
        if (reqEmail) {
          sendDecisionEmail({
            toEmail: reqEmail,
            toName: matchedReq.submitterName || 'Citizen Proposer',
            refId: matchedReq.id,
            itemLabel: matchedReq.name,
            status: nextStatus,
            kind: 'request',
            pipelineStage: notice.route.stage,
            nextStage: notice.route.nextStage,
            nextAdminTab: notice.route.nextTab?.label || null,
            isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
          }).catch((e) => console.warn('Synced request email error:', e));
        }
        const reqPhone = matchedReq.submitterContact?.trim();
        if (reqPhone && reqPhone.toLowerCase() !== 'not provided') {
          sendDecisionSms({
            toPhone: reqPhone,
            toName: matchedReq.submitterName || 'Citizen Proposer',
            refId: matchedReq.id,
            itemLabel: matchedReq.name,
            status: nextStatus,
            kind: 'request',
            pipelineStage: notice.route.stage,
            nextStage: notice.route.nextStage,
            isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
          });
        }
      }
      return;
    }

    const matchedBid =
      targetKindHint === 'Tender' || targetKindHint === 'Auto'
        ? allTenderBids.find((b) => b.id === cleanId)
        : undefined;
    if (matchedBid && mappedTenderStage) {
      const curStage = resolveTenderStage(matchedBid);
      const seqCheck = canTransitionSequentially('tender', curStage, mappedTenderStage);
      if (mappedTenderStage !== curStage) {
        if (!seqCheck.allowed) {
          showToast(seqCheck.reason || 'Sequential procurement evaluation is required before advancing bid stages.', 'info');
          return;
        }
        const nextStatus = mapTenderStageToStatus(mappedTenderStage);
        const tenderAnn = announcements.find((a) => a.id === matchedBid.tenderId);
        const provisionalBid: ContractorTenderApplication = {
          ...matchedBid,
          ...(tenderAnn?.linkedProjectId && !matchedBid.linkedProjectId ? { linkedProjectId: tenderAnn.linkedProjectId } : {}),
          ...(tenderAnn?.linkedRequestId && !matchedBid.linkedRequestId ? { linkedRequestId: tenderAnn.linkedRequestId } : {}),
          status: nextStatus,
          pipelineStage: mappedTenderStage,
          stageUpdatedAt: today,
          stageHistory: appendStageHistory(matchedBid.stageHistory, mappedTenderStage, actor, note, today),
        };
        const cascade = buildTenderStageCascade(
          provisionalBid,
          tenderAnn,
          dbConstituencies,
          allProjectsRef.current,
          actor,
          today
        );
        if (overrides?.tenderAppraisal) cascade.appraisal = { ...cascade.appraisal, ...overrides.tenderAppraisal };
        if (overrides?.tenderWorkflow) cascade.workflow = { ...cascade.workflow, ...overrides.tenderWorkflow };
        if (overrides?.tenderRequisition && cascade.requisition) {
          cascade.requisition = { ...cascade.requisition, ...overrides.tenderRequisition };
        }
        if (overrides?.tenderVoucher) {
          cascade.voucher = { ...(cascade.voucher || overrides.tenderVoucher), ...overrides.tenderVoucher };
        }
        const updatedBid: ContractorTenderApplication = sanitizeForFirestore({
          ...provisionalBid,
          ...(cascade.updatedProject
            ? { linkedProjectId: cascade.updatedProject.id }
            : mappedTenderStage === 'Active Contract Delivery'
              ? { linkedProjectId: buildTenderPromotedProjectId(provisionalBid) }
              : {}),
          ...(cascade.contract ? { linkedContractId: cascade.contract.id } : {}),
          ...(cascade.supplier ? { linkedSupplierId: cascade.supplier.id } : {}),
        });
        await setDoc(doc(db, 'tender_applications', matchedBid.id), updatedBid, { merge: true });
        await syncTenderCascadeBatch(cascade);
        const notice = buildStageNotificationSummary({
          kind: 'tender',
          refId: matchedBid.id,
          itemTitle: matchedBid.companyName,
          targetStage: mappedTenderStage,
        });
        showToast(notice.toastMessage, 'success');
        const decisionStatus: 'Approved' | 'Rejected' | 'Under Review' =
          nextStatus === 'Awarded' ? 'Approved' : nextStatus === 'Rejected' ? 'Rejected' : 'Under Review';
        if (updatedBid.email?.trim()) {
          sendDecisionEmail({
            toEmail: updatedBid.email.trim(),
            toName: updatedBid.contactPerson || updatedBid.companyName,
            refId: matchedBid.id,
            itemLabel: `Tender Bid: ${updatedBid.tenderTitle}`,
            status: decisionStatus,
            kind: 'application',
            category: 'Contractor Tender',
            pipelineStage: notice.route.stage,
            nextStage: notice.route.nextStage,
            nextAdminTab: notice.route.nextTab?.label || null,
            isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
          }).catch((e) => console.warn('Synced tender email error:', e));
        }
        if (updatedBid.phone?.trim()) {
          sendDecisionSms({
            toPhone: updatedBid.phone.trim(),
            toName: updatedBid.contactPerson || updatedBid.companyName,
            refId: matchedBid.id,
            itemLabel: updatedBid.tenderTitle,
            status: decisionStatus,
            kind: 'application',
            pipelineStage: notice.route.stage,
            nextStage: notice.route.nextStage,
            isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
          });
        }
      }
    }
  };

  // GRZ iCDFMIS Admin CRUD Handlers (WDC Committees, Appraisals, Contracts/IPCs, Cashbook Vouchers)
  const handleSaveIcdfmisAppraisal = async (record: AppraisalRecord) => {
    await setDoc(doc(db, 'icdfmis_appraisals', record.id), sanitizeForFirestore(record));
    const linkedId = (record.targetId || '').trim() || record.id.replace(/^APR-/, '');
    const hint: 'Application' | 'Request' | 'Tender' | 'Auto' =
      record.id.startsWith('APR-TND-') || allTenderBids.some((b) => b.id === linkedId)
        ? 'Tender'
        : record.targetType === 'Request'
          ? 'Request'
          : record.targetType === 'Application'
            ? 'Application'
            : 'Auto';
    await syncLinkedPipelineFromModule(
      linkedId,
      hint,
      mapAppraisalStageToApplicationStage(record.stage),
      mapAppraisalStageToRequestStage(record.stage),
      mapAppraisalStageToTenderStage(record.stage),
      `WDC/Appraisal Desk updated stage to ${record.stage}`,
      { appraisal: record, tenderAppraisal: record }
    );
    await logAdminAction(
      'icdfmis_appraisal',
      record.id,
      record.targetTitle,
      `Recorded ${record.appraisalType} (${record.stage}) for ${record.targetTitle}`,
      undefined,
      { constituency: record.constituency }
    );
  };

  const handleDeleteIcdfmisAppraisal = async (id: string) => {
    const existing = dbIcdfmisAppraisals.find((a) => a.id === id);
    await deleteDoc(doc(db, 'icdfmis_appraisals', id));
    await logAdminAction(
      'icdfmis_appraisal',
      id,
      existing?.targetTitle || id,
      `Removed appraisal record "${existing?.targetTitle || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  const handleSaveIcdfmisCommittee = async (committee: WdcCommittee) => {
    await setDoc(doc(db, 'icdfmis_committees', committee.id), sanitizeForFirestore(committee));
    await logAdminAction(
      'icdfmis_committee',
      committee.id,
      committee.wardName,
      `Updated WDC Committee "${committee.wardName}" (${committee.constituency})`,
      undefined,
      { constituency: committee.constituency }
    );
  };

  const handleDeleteIcdfmisCommittee = async (id: string) => {
    const existing = dbIcdfmisCommittees.find((c) => c.id === id);
    await deleteDoc(doc(db, 'icdfmis_committees', id));
    await logAdminAction(
      'icdfmis_committee',
      id,
      existing?.wardName || id,
      `Removed WDC Committee "${existing?.wardName || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  const handleSaveIcdfmisContract = async (record: ContractIpcRecord) => {
    await setDoc(doc(db, 'icdfmis_contracts', record.id), sanitizeForFirestore(record));
    const today = new Date().toISOString().split('T')[0];
    const actor = currentUser?.name || currentUser?.username || 'CDF Finance & Engineering';
    const existingProject = allProjectsRef.current.find((p) => p.id === record.projectId);
    const linkedBid = allTenderBids.find(
      (b) => b.linkedContractId === record.id || (b.linkedProjectId && b.linkedProjectId === record.projectId)
    );
    const ipcCascade = buildContractIpcCascade(
      record,
      existingProject,
      linkedBid,
      dbConstituencies,
      actor,
      today
    );

    if (ipcCascade.voucher) {
      await setDoc(
        doc(db, 'icdfmis_vouchers', ipcCascade.voucher.id),
        sanitizeForFirestore(ipcCascade.voucher),
        { merge: true }
      );
    }
    const linkedReq = allRequests.find(
      (r) =>
        (existingProject?.sourceRequestId && r.id === existingProject.sourceRequestId) ||
        buildPromotedProjectId(r.id) === record.projectId ||
        r.linkedProjectId === record.projectId
    );
    const shouldPromoteLinkedRequest =
      Boolean(linkedReq) &&
      (record.ipcStatus === 'LA Verified' || record.ipcStatus === 'Paid') &&
      resolveRequestStage(linkedReq!) !== 'Live in Public Registry';

    if (ipcCascade.updatedProject && !shouldPromoteLinkedRequest) {
      await setDoc(
        doc(db, 'projects', ipcCascade.updatedProject.id),
        sanitizeForFirestore(ipcCascade.updatedProject),
        { merge: true }
      );
    }
    if (ipcCascade.nextTenderStage && linkedBid) {
      await syncLinkedPipelineFromModule(
        linkedBid.id,
        'Tender',
        null,
        null,
        ipcCascade.nextTenderStage,
        `Contract ${record.ipcNumber} updated to ${record.ipcStatus}`
      );
    }
    if (linkedReq && shouldPromoteLinkedRequest) {
      await syncLinkedPipelineFromModule(
        linkedReq.id,
        'Request',
        null,
        'Live in Public Registry',
        null,
        `Contract ${record.ipcNumber} verified (${record.ipcStatus}) — published live`
      );
    }

    await logAdminAction(
      'icdfmis_ipc',
      record.id,
      record.projectName,
      `Updated contract ${record.ipcNumber} (${record.ipcStatus}) for ${record.projectName}`,
      undefined,
      { constituency: record.constituency }
    );
  };

  const handleDeleteIcdfmisContract = async (id: string) => {
    const existing = dbIcdfmisContracts.find((c) => c.id === id);
    await deleteDoc(doc(db, 'icdfmis_contracts', id));
    await logAdminAction(
      'icdfmis_ipc',
      id,
      existing?.projectName || id,
      `Removed contract/IPC record "${existing?.projectName || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  const handleSaveIcdfmisVoucher = async (record: CashbookVoucherRecord) => {
    await setDoc(doc(db, 'icdfmis_vouchers', record.id), sanitizeForFirestore(record));

    if (record.id.startsWith('PV-TND-')) {
      const tenderStage = mapVoucherStatusToTenderStage(record.status);
      if (tenderStage) {
        await syncLinkedPipelineFromModule(
          record.id.replace(/^PV-TND-/, ''),
          'Tender',
          null,
          null,
          tenderStage,
          `Cashbook voucher ${record.voucherNo} updated to ${record.status}`,
          { tenderVoucher: record }
        );
      }
    } else if (record.id.startsWith('PV-IPC-')) {
      const matchedContract = dbIcdfmisContracts.find((c) => {
        const cleanIpc = (c.ipcNumber || 'IPC-01').replace(/[^a-zA-Z0-9_-]/g, '');
        return `PV-IPC-${c.id}-${cleanIpc}` === record.id || `PV-IPC-${c.id}` === record.id;
      });
      if (matchedContract && record.status === 'Paid' && matchedContract.ipcStatus !== 'Paid') {
        await handleSaveIcdfmisContract({
          ...matchedContract,
          ipcStatus: 'Paid',
          updatedAt: record.date || new Date().toISOString().split('T')[0],
        });
      }
    } else if (record.id.startsWith('PV-') && record.entryKind !== 'Cashbook Receipt') {
      const linkedTargetId = record.id.replace(/^PV-/, '');
      await syncLinkedPipelineFromModule(
        linkedTargetId,
        'Auto',
        mapVoucherStatusToApplicationStage(record.status),
        mapVoucherStatusToRequestStage(record.status),
        null,
        `Treasury Payment Voucher ${record.voucherNo} updated to ${record.status}`,
        { voucher: record }
      );
    }

    await logAdminAction(
      record.entryKind === 'Payment Voucher' ? 'icdfmis_voucher' : 'icdfmis_cashbook',
      record.id,
      record.voucherNo,
      `${record.entryKind} ${record.voucherNo} (${record.status}) — ${zmw(record.amount)} on ${record.accountType}`,
      undefined,
      { constituency: record.constituency }
    );
  };

  const handlePostQuarterlyTranche = async (receipts: CashbookVoucherRecord[]) => {
    if (receipts.length === 0) return;
    const batch = writeBatch(db);
    for (const rec of receipts) {
      batch.set(doc(db, 'icdfmis_vouchers', rec.id), sanitizeForFirestore(rec), { merge: true });
    }
    await batch.commit();
    const first = receipts[0];
    const total = receipts.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    await logAdminAction(
      'icdfmis_cashbook',
      first.treasuryRefNo || first.id,
      first.constituency,
      `Posted MoF -> MLGRD Stage 1 ring-fenced quarterly tranche (${zmw(total)}) across 5 CDF bank sub-accounts for ${first.constituency}`,
      undefined,
      { constituency: first.constituency }
    );
  };

  const handleExecuteTreasuryGate = async (
    updatedVoucher: CashbookVoucherRecord,
    cashbookDebitEntry?: CashbookVoucherRecord
  ) => {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'icdfmis_vouchers', updatedVoucher.id),
      sanitizeForFirestore(updatedVoucher),
      { merge: true }
    );
    if (cashbookDebitEntry) {
      batch.set(
        doc(db, 'icdfmis_vouchers', cashbookDebitEntry.id),
        sanitizeForFirestore(cashbookDebitEntry),
        { merge: true }
      );
    }
    await batch.commit();

    if (updatedVoucher.status === 'Paid') {
      if (updatedVoucher.id.startsWith('PV-TND-')) {
        const tenderStage = mapVoucherStatusToTenderStage('Paid');
        if (tenderStage) {
          await syncLinkedPipelineFromModule(
            updatedVoucher.id.replace(/^PV-TND-/, ''),
            'Tender',
            null,
            null,
            tenderStage,
            `Treasury 3-Gate Cashbook Folio ${updatedVoucher.cashbookFolio || ''} (${updatedVoucher.treasuryRefNo || ''}) released mobilization funds`,
            { tenderVoucher: updatedVoucher }
          );
        }
      } else if (updatedVoucher.id.startsWith('PV-IPC-')) {
        const matchedContract = dbIcdfmisContracts.find((c) => {
          const cleanIpc = (c.ipcNumber || 'IPC-01').replace(/[^a-zA-Z0-9_-]/g, '');
          return `PV-IPC-${c.id}-${cleanIpc}` === updatedVoucher.id || `PV-IPC-${c.id}` === updatedVoucher.id;
        });
        if (matchedContract && matchedContract.ipcStatus !== 'Paid') {
          await handleSaveIcdfmisContract({
            ...matchedContract,
            ipcStatus: 'Paid',
            updatedAt: updatedVoucher.date || new Date().toISOString().split('T')[0],
          });
        }
      } else if (updatedVoucher.id.startsWith('PV-') && updatedVoucher.entryKind !== 'Cashbook Receipt') {
        const linkedTargetId = updatedVoucher.id.replace(/^PV-/, '');
        await syncLinkedPipelineFromModule(
          linkedTargetId,
          'Auto',
          mapVoucherStatusToApplicationStage('Paid'),
          mapVoucherStatusToRequestStage('Paid'),
          null,
          `Treasury 3-Gate Cashbook Folio ${updatedVoucher.cashbookFolio || ''} (${updatedVoucher.treasuryRefNo || ''}) released funds`,
          { voucher: updatedVoucher }
        );
      }
      showToast(
        `Funds released & Cashbook Debit ${cashbookDebitEntry?.voucherNo || updatedVoucher.cashbookFolio || ''} posted (${zmw(updatedVoucher.amount)}).`,
        'success'
      );
    } else {
      showToast(
        `Treasury verification recorded: ${updatedVoucher.voucherNo} → ${updatedVoucher.status}.`,
        'success'
      );
    }

    await logAdminAction(
      updatedVoucher.status === 'Paid' ? 'icdfmis_cashbook' : 'icdfmis_voucher',
      updatedVoucher.id,
      updatedVoucher.voucherNo,
      `Treasury Gate update on ${updatedVoucher.voucherNo} → ${updatedVoucher.status}${updatedVoucher.cashbookFolio ? ` (Folio ${updatedVoucher.cashbookFolio})` : ''} — ${zmw(updatedVoucher.amount)}`,
      undefined,
      { constituency: updatedVoucher.constituency }
    );
  };

  const handleDeleteIcdfmisVoucher = async (id: string) => {
    const existing = dbIcdfmisVouchers.find((v) => v.id === id);
    await deleteDoc(doc(db, 'icdfmis_vouchers', id));
    await logAdminAction(
      'icdfmis_cashbook',
      id,
      existing?.voucherNo || id,
      `Deleted cashbook/voucher entry "${existing?.voucherNo || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  // Support Fund Utilization & Loan Repayment Handlers
  const handleSaveSupportTracker = async (record: SupportFundTrackerRecord) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = currentUser?.name || currentUser?.username || 'CDF Fund Tracker';
    const metrics = computeSupportTrackerMetrics(record);

    if (record.sourceKind === 'Application') {
      const matchedApp = allApplications.find((a) => a.id === record.sourceId);
      const derivedStage = deriveSupportStageFromTracker(record, metrics);
      const curStage = matchedApp
        ? resolveApplicationStage(matchedApp)
        : ((record.pipelineStage as SupportPipelineStage | undefined) || 'Funding Released');
      const nextStage: SupportPipelineStage =
        derivedStage && getSupportStageIndex(derivedStage) > getSupportStageIndex(curStage)
          ? derivedStage
          : record.pipelineStage &&
              getSupportStageIndex(record.pipelineStage as SupportPipelineStage) > getSupportStageIndex(curStage)
            ? (record.pipelineStage as SupportPipelineStage)
            : curStage;
      const syncedTracker: SupportFundTrackerRecord = sanitizeForFirestore({
        ...record,
        pipelineStage: nextStage,
        sourceStatus: mapApplicationStageToStatus(nextStage),
        stageUpdatedAt: nextStage !== curStage ? today : record.stageUpdatedAt || today,
        updatedAt: record.updatedAt || today,
      });

      if (matchedApp) {
        const updatedApp: Application = sanitizeForFirestore({
          ...matchedApp,
          applicantName: syncedTracker.beneficiaryName || matchedApp.applicantName,
          nrc: syncedTracker.nrc || matchedApp.nrc,
          contact: syncedTracker.phone || matchedApp.contact,
          email: syncedTracker.email || matchedApp.email,
          businessName: syncedTracker.businessName || matchedApp.businessName,
          businessSector: syncedTracker.businessSector || matchedApp.businessSector,
          loanCollateral: syncedTracker.loanCollateral || matchedApp.loanCollateral,
          institution: syncedTracker.institution || matchedApp.institution,
          levelOfStudy: syncedTracker.levelOfStudy || matchedApp.levelOfStudy,
          guardianName: syncedTracker.guardianName || matchedApp.guardianName,
          farmSize: syncedTracker.farmSize || matchedApp.farmSize,
          farmingType: syncedTracker.farmingType || matchedApp.farmingType,
          status: mapApplicationStageToStatus(nextStage),
          pipelineStage: nextStage,
          stageUpdatedAt: nextStage !== curStage ? today : matchedApp.stageUpdatedAt || today,
          stageHistory:
            nextStage !== curStage
              ? appendStageHistory(
                  matchedApp.stageHistory,
                  nextStage,
                  actor,
                  metrics.repaymentStarted
                    ? 'Loan repayment installment recorded — auto-advanced to Active Tracking'
                    : `Fund utilization receipts updated (${metrics.utilizationPct}% accounted)`,
                  today
                )
              : matchedApp.stageHistory,
        });
        await setDoc(doc(db, 'applications', matchedApp.id), updatedApp, { merge: true });
        const cascade = buildApplicationStageCascade(updatedApp, dbConstituencies, syncedTracker, actor, today);
        cascade.tracker = sanitizeForFirestore({ ...cascade.tracker, ...syncedTracker });
        await syncCascadeBatch(cascade);
      } else {
        await setDoc(doc(db, 'icdfmis_support_trackers', syncedTracker.id), syncedTracker, { merge: true });
      }
    } else if (record.sourceKind === 'Request') {
      const matchedReq = allRequests.find((r) => r.id === record.sourceId);
      const derivedStage = deriveRequestStageFromTracker(record, metrics);
      const curStage = matchedReq
        ? resolveRequestStage(matchedReq)
        : ((record.pipelineStage as ProjectPipelineStage | undefined) || 'Funding & Treasury Release');
      const nextStage: ProjectPipelineStage =
        derivedStage && getProjectStageIndex(derivedStage) > getProjectStageIndex(curStage)
          ? derivedStage
          : record.pipelineStage &&
              getProjectStageIndex(record.pipelineStage as ProjectPipelineStage) > getProjectStageIndex(curStage)
            ? (record.pipelineStage as ProjectPipelineStage)
            : curStage;
      const linkedProjectId =
        nextStage === 'Live in Public Registry'
          ? matchedReq?.linkedProjectId || record.linkedProjectId || buildPromotedProjectId(record.sourceId)
          : matchedReq?.linkedProjectId || record.linkedProjectId;
      const syncedTracker: SupportFundTrackerRecord = sanitizeForFirestore({
        ...record,
        pipelineStage: nextStage,
        sourceStatus: mapRequestStageToStatus(nextStage),
        ...(linkedProjectId ? { linkedProjectId } : {}),
        stageUpdatedAt: nextStage !== curStage ? today : record.stageUpdatedAt || today,
        updatedAt: record.updatedAt || today,
      });

      if (matchedReq) {
        const updatedReq: ProjectRequest = sanitizeForFirestore({
          ...matchedReq,
          submitterName: syncedTracker.beneficiaryName || matchedReq.submitterName,
          submitterContact: syncedTracker.phone || matchedReq.submitterContact,
          submitterEmail: syncedTracker.email || matchedReq.submitterEmail,
          status: mapRequestStageToStatus(nextStage),
          pipelineStage: nextStage,
          ...(linkedProjectId ? { linkedProjectId } : {}),
          stageUpdatedAt: nextStage !== curStage ? today : matchedReq.stageUpdatedAt || today,
          stageHistory:
            nextStage !== curStage
              ? appendStageHistory(
                  matchedReq.stageHistory,
                  nextStage,
                  actor,
                  `Site utilization & expenditure receipts verified (${metrics.utilizationPct}% accounted)`,
                  today
                )
              : matchedReq.stageHistory,
        });
        await setDoc(doc(db, 'requests', matchedReq.id), updatedReq, { merge: true });
        const existingProj = allProjectsRef.current.find(
          (p) => p.id === (linkedProjectId || buildPromotedProjectId(matchedReq.id)) || p.sourceRequestId === matchedReq.id
        );
        const cascade = buildRequestStageCascade(updatedReq, dbConstituencies, syncedTracker, existingProj, actor, today);
        cascade.tracker = sanitizeForFirestore({ ...cascade.tracker, ...syncedTracker });
        await syncCascadeBatch(cascade);
      } else {
        await setDoc(doc(db, 'icdfmis_support_trackers', syncedTracker.id), syncedTracker, { merge: true });
      }
    } else {
      await setDoc(doc(db, 'icdfmis_support_trackers', record.id), sanitizeForFirestore(record));
    }

    await logAdminAction(
      'icdfmis_support_tracker',
      record.id,
      record.title,
      `Updated fund utilization & schedule tracker for ${record.title} (${record.category})`,
      undefined,
      { constituency: record.constituency }
    );
  };

  const handleRecordLoanRepayment = async (
    tracker: SupportFundTrackerRecord,
    installment: LoanRepaymentInstallment
  ) => {
    const updatedTracker: SupportFundTrackerRecord = {
      ...tracker,
      repaymentStartDate: tracker.repaymentStartDate || installment.date,
      loanRepayments: [...(tracker.loanRepayments || []), installment],
      updatedAt: installment.date,
    };
    await handleSaveSupportTracker(updatedTracker);

    // Mirror repayment into Constituency CDF Revolving Fund Cashbook
    const foundConst = dbConstituencies.find((c) => c.name === tracker.constituency);
    const district = inferDistrictForConstituency(tracker.constituency, foundConst?.province || 'Lusaka');
    const voucherId = `RV-${installment.id}`;
    const voucherRec: CashbookVoucherRecord = {
      id: voucherId,
      entryKind: 'Cashbook Receipt',
      voucherNo: installment.receiptNo,
      accountType: 'Empowerment Loan & Revolving Fund',
      constituency: tracker.constituency,
      district,
      payeeOrSource: `${tracker.title} (${tracker.beneficiaryName})`,
      particulars: `Loan repayment via ${installment.channel}${installment.notes ? ` — ${installment.notes}` : ''}`,
      amount: installment.amount,
      repaymentReturned: installment.amount,
      status: 'Paid',
      date: installment.date,
      recordedBy: installment.recordedBy,
    };
    await setDoc(doc(db, 'icdfmis_vouchers', voucherId), sanitizeForFirestore(voucherRec));

    await logAdminAction(
      'icdfmis_loan_repayment',
      updatedTracker.id,
      updatedTracker.title,
      `Recorded loan repayment of ${zmw(installment.amount)} via ${installment.channel} (${installment.receiptNo})`,
      undefined,
      { constituency: tracker.constituency }
    );
  };

  // Extended GRZ iCDFMIS Handlers: Requisitions, Suppliers, Bursary Schedules, Governance Workflow
  const handleSaveIcdfmisRequisition = async (record: IcdfmisRequisitionRecord) => {
    await setDoc(doc(db, 'icdfmis_requisitions', record.id), sanitizeForFirestore(record));
    if (record.id.startsWith('REQ-SEP-')) {
      const appStage = mapRequisitionStatusToApplicationStage(record.status);
      if (appStage) {
        await syncLinkedPipelineFromModule(
          record.id.replace(/^REQ-SEP-/, ''),
          'Application',
          appStage,
          null,
          null,
          `Requisition ${record.reqNo} updated to ${record.status}`,
          { requisition: record }
        );
      }
    } else if (record.id.startsWith('REQ-PRJ-')) {
      const reqStage = mapRequisitionStatusToRequestStage(record.status);
      if (reqStage) {
        await syncLinkedPipelineFromModule(
          record.id.replace(/^REQ-PRJ-/, ''),
          'Request',
          null,
          reqStage,
          null,
          `Project requisition ${record.reqNo} updated to ${record.status}`,
          { requisition: record }
        );
      }
    } else if (record.id.startsWith('REQ-TND-')) {
      const tenderStage: TenderPipelineStage | null =
        record.status === 'Paid'
          ? 'Mobilization & IPC Tracking'
          : record.status === 'CDFC Approved' || record.status === 'LA Payment'
            ? 'PLGO Approval & Contract Award'
            : null;
      if (tenderStage) {
        await syncLinkedPipelineFromModule(
          record.id.replace(/^REQ-TND-/, ''),
          'Tender',
          null,
          null,
          tenderStage,
          `Tender requisition ${record.reqNo} updated to ${record.status}`,
          { tenderRequisition: record }
        );
      }
    }
    await logAdminAction(
      'icdfmis_requisition',
      record.id,
      record.reqNo,
      `${record.stream} ${record.reqNo} (${record.status}) — ${zmw(record.amount)}`,
      undefined,
      { constituency: record.constituency }
    );
  };

  const handleDeleteIcdfmisRequisition = async (id: string) => {
    const existing = dbIcdfmisRequisitions.find((r) => r.id === id);
    await deleteDoc(doc(db, 'icdfmis_requisitions', id));
    await logAdminAction(
      'icdfmis_requisition',
      id,
      existing?.reqNo || id,
      `Deleted requisition "${existing?.reqNo || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  const handleSaveIcdfmisSupplier = async (supplier: IcdfmisSupplierAccount) => {
    await setDoc(doc(db, 'icdfmis_suppliers', supplier.id), sanitizeForFirestore(supplier));
    await logAdminAction(
      'icdfmis_requisition',
      supplier.id,
      supplier.name,
      `Registered supplier "${supplier.name}" (TPIN ${supplier.tpin})`,
      undefined,
      { constituency: supplier.constituency }
    );
  };

  const handleDeleteIcdfmisSupplier = async (id: string) => {
    const existing = dbIcdfmisSuppliers.find((s) => s.id === id);
    await deleteDoc(doc(db, 'icdfmis_suppliers', id));
    await logAdminAction(
      'icdfmis_requisition',
      id,
      existing?.name || id,
      `Removed supplier "${existing?.name || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  const handleSaveIcdfmisBursary = async (record: IcdfmisBursaryScheduleRecord) => {
    await setDoc(doc(db, 'icdfmis_bursary_schedules', record.id), sanitizeForFirestore(record));
    const linkedAppId = record.id.replace(/^BUR-/, '');
    await syncLinkedPipelineFromModule(
      linkedAppId,
      'Application',
      mapBursaryStatusToApplicationStage(record.status),
      null,
      null,
      `Bursary schedule updated to ${record.status} (${record.academicTerm})`,
      { bursary: record }
    );
    await logAdminAction(
      'icdfmis_bursary',
      record.id,
      record.learnerName,
      `Updated ${record.stream} schedule for ${record.learnerName} (${record.status})`,
      undefined,
      { constituency: record.constituency }
    );
  };

  const handleDeleteIcdfmisBursary = async (id: string) => {
    const existing = dbIcdfmisBursaries.find((b) => b.id === id);
    await deleteDoc(doc(db, 'icdfmis_bursary_schedules', id));
    await logAdminAction(
      'icdfmis_bursary',
      id,
      existing?.learnerName || id,
      `Removed bursary schedule "${existing?.learnerName || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  const handleSaveIcdfmisWorkflow = async (record: IcdfmisProcessWorkflowRecord) => {
    await setDoc(doc(db, 'icdfmis_process_workflows', record.id), sanitizeForFirestore(record));
    const linkedId = (record.referenceId || '').trim() || record.id.replace(/^WFL-/, '');
    await syncLinkedPipelineFromModule(
      linkedId,
      'Auto',
      mapWorkflowTierToApplicationStage(record.currentTier, record.progressPct),
      mapWorkflowTierToRequestStage(record.currentTier, record.progressPct),
      mapWorkflowTierToTenderStage(record.currentTier, record.progressPct),
      `Governance workflow moved to ${record.currentTier} (${record.progressPct}%)`,
      { workflow: record, tenderWorkflow: record }
    );
    await logAdminAction(
      'icdfmis_workflow',
      record.id,
      record.title,
      `Updated governance tier to ${record.currentTier} (${record.progressPct}%) for ${record.title}`,
      undefined,
      { constituency: record.constituency }
    );
  };

  const handleDeleteIcdfmisWorkflow = async (id: string) => {
    const existing = dbIcdfmisWorkflows.find((w) => w.id === id);
    await deleteDoc(doc(db, 'icdfmis_process_workflows', id));
    await logAdminAction(
      'icdfmis_workflow',
      id,
      existing?.title || id,
      `Deleted workflow track "${existing?.title || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
  };

  // Systematic batch persistence across iCDFMIS & Public Registry modules
  const syncCascadeBatch = async (cascade: StageCascadeArtifacts) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'icdfmis_appraisals', cascade.appraisal.id), sanitizeForFirestore(cascade.appraisal));
    batch.set(doc(db, 'icdfmis_process_workflows', cascade.workflow.id), sanitizeForFirestore(cascade.workflow));
    batch.set(doc(db, 'icdfmis_support_trackers', cascade.tracker.id), sanitizeForFirestore(cascade.tracker));
    if (cascade.requisition) {
      batch.set(doc(db, 'icdfmis_requisitions', cascade.requisition.id), sanitizeForFirestore(cascade.requisition));
    }
    if (cascade.bursary) {
      batch.set(doc(db, 'icdfmis_bursary_schedules', cascade.bursary.id), sanitizeForFirestore(cascade.bursary));
    }
    if (cascade.contract) {
      batch.set(doc(db, 'icdfmis_contracts', cascade.contract.id), sanitizeForFirestore(cascade.contract));
    }
    if (cascade.voucher) {
      batch.set(doc(db, 'icdfmis_vouchers', cascade.voucher.id), sanitizeForFirestore(cascade.voucher));
    }
    if (cascade.promotedProject) {
      batch.set(doc(db, 'projects', cascade.promotedProject.id), sanitizeForFirestore(cascade.promotedProject), { merge: true });
    }
    await batch.commit();
  };

  // Systematic Contractor Tender Cascade Batch & Lifecycle Handlers
  const syncTenderCascadeBatch = async (cascade: TenderCascadeArtifacts) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'icdfmis_appraisals', cascade.appraisal.id), sanitizeForFirestore(cascade.appraisal));
    batch.set(doc(db, 'icdfmis_process_workflows', cascade.workflow.id), sanitizeForFirestore(cascade.workflow));
    if (cascade.supplier) {
      batch.set(doc(db, 'icdfmis_suppliers', cascade.supplier.id), sanitizeForFirestore(cascade.supplier), { merge: true });
    }
    if (cascade.contract) {
      batch.set(doc(db, 'icdfmis_contracts', cascade.contract.id), sanitizeForFirestore(cascade.contract), { merge: true });
    }
    if (cascade.requisition) {
      batch.set(doc(db, 'icdfmis_requisitions', cascade.requisition.id), sanitizeForFirestore(cascade.requisition), { merge: true });
    }
    if (cascade.voucher) {
      batch.set(doc(db, 'icdfmis_vouchers', cascade.voucher.id), sanitizeForFirestore(cascade.voucher), { merge: true });
    }
    if (cascade.updatedProject) {
      batch.set(doc(db, 'projects', cascade.updatedProject.id), sanitizeForFirestore(cascade.updatedProject), { merge: true });
    }
    if (cascade.announcementAwardUpdate) {
      batch.set(
        doc(db, 'announcements', cascade.announcementAwardUpdate.id),
        { tenderStatus: cascade.announcementAwardUpdate.tenderStatus },
        { merge: true }
      );
    }
    await batch.commit();
  };

  const handleSubmitTenderBid = async (
    draft: ContractorBidDraft
  ): Promise<{ ok: boolean; bidId?: string; message: string }> => {
    const id = generateNextSequentialId('BID-', [
      ...allTenderBids.map((b) => b.id),
      ...allProjects.map((p) => p.id.replace(/^PRJ-TND-/, '')),
      ...dbIcdfmisContracts.map((c) => c.id.replace(/^CTR-/, '')),
      ...dbIcdfmisAppraisals.map((a) => a.targetId),
      ...dbIcdfmisWorkflows.map((w) => w.referenceId),
    ]);
    const today = new Date().toISOString().split('T')[0];
    const initialStage = TENDER_PIPELINE_STAGES[0];
    const tenderAnn = announcements.find((a) => a.id === draft.tenderId);
    const newBid: ContractorTenderApplication = sanitizeForFirestore({
      ...draft,
      ...(tenderAnn?.linkedProjectId && !draft.linkedProjectId ? { linkedProjectId: tenderAnn.linkedProjectId } : {}),
      ...(tenderAnn?.linkedRequestId && !draft.linkedRequestId ? { linkedRequestId: tenderAnn.linkedRequestId } : {}),
      id,
      submittedDate: today,
      status: 'Pending',
      pipelineStage: initialStage,
      stageUpdatedAt: today,
      stageHistory: [
        {
          stage: initialStage,
          updatedAt: today,
          actor: draft.companyName,
          note: `Contractor bid submitted in response to tender ${draft.tenderCode || draft.tenderId}.`,
        },
      ],
    });

    try {
      await setDoc(doc(db, 'tender_applications', id), newBid);
      const cascade = buildTenderStageCascade(
        newBid,
        tenderAnn,
        dbConstituencies,
        allProjectsRef.current,
        draft.companyName,
        today
      );
      await syncTenderCascadeBatch(cascade);
      setRecentSubmissionRefs(
        saveRecentSubmissionRef({
          id,
          kind: 'tender',
          label: `${draft.companyName} (${draft.tenderCode || 'Tender'})`,
          constituency: draft.constituency,
          savedAt: new Date().toISOString(),
        })
      );
      await logAdminAction(
        'create_tender_bid',
        id,
        `${draft.companyName} — ${draft.tenderTitle}`,
        `Submitted contractor tender reply (${id}, ${zmw(draft.bidAmount)}, ${draft.nccGrade}) for "${draft.tenderTitle}"`,
        `${draft.companyName} (Contractor)`,
        { constituency: draft.constituency }
      );
      const bidRoute = getStageRouteDescriptor('tender', initialStage);
      return {
        ok: true,
        bidId: id,
        message: `Contractor bid ${id} landed in ${bidRoute.currentTab.label} at Stage 1 (${initialStage}). Next stage following: ${bidRoute.nextStage} (${bidRoute.nextTab?.label} Admins notified).`,
      };
    } catch (err: any) {
      console.error('Failed to submit contractor tender bid:', err);
      return {
        ok: false,
        message: `Could not submit bid: ${err?.message || 'Check database connection and try again.'}`,
      };
    }
  };

  const handleTransitionTenderStage = async (
    id: string,
    targetStage: TenderPipelineStage,
    note?: string,
    reviewEntry?: DepartmentalReviewEntry
  ) => {
    try {
      const snap = await getDoc(doc(db, 'tender_applications', id));
      const baseBid = snap.exists()
        ? (snap.data() as ContractorTenderApplication)
        : allTenderBids.find((b) => b.id === id) || null;
      if (!baseBid) return;

      const curStage = resolveTenderStage(baseBid);
      const seqCheck = canTransitionSequentially('tender', curStage, targetStage);
      if (!seqCheck.allowed) {
        showToast(seqCheck.reason || 'Sequential procurement evaluation is required.', 'error');
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const actor = reviewEntry?.reviewedBy || currentUser?.name || currentUser?.username || 'CDF Procurement Admin';
      const tenderAnn = announcements.find((a) => a.id === baseBid.tenderId);
      const nextStatus = mapTenderStageToStatus(targetStage);
      const nextHistory = appendStageHistory(
        baseBid.stageHistory,
        targetStage,
        actor,
        reviewEntry?.remarks || note || `Moved contractor bid to ${targetStage}`,
        today
      );
      const nextReviews = reviewEntry
        ? appendDepartmentalReview(baseBid.departmentalReviews, reviewEntry)
        : baseBid.departmentalReviews;

      const provisionalBid: ContractorTenderApplication = {
        ...baseBid,
        ...(tenderAnn?.linkedProjectId && !baseBid.linkedProjectId ? { linkedProjectId: tenderAnn.linkedProjectId } : {}),
        ...(tenderAnn?.linkedRequestId && !baseBid.linkedRequestId ? { linkedRequestId: tenderAnn.linkedRequestId } : {}),
        status: nextStatus,
        pipelineStage: targetStage,
        stageUpdatedAt: today,
        stageHistory: nextHistory,
        ...(nextReviews ? { departmentalReviews: nextReviews } : {}),
      };
      const cascade = buildTenderStageCascade(
        provisionalBid,
        tenderAnn,
        dbConstituencies,
        allProjectsRef.current,
        actor,
        today
      );

      const updatedBid: ContractorTenderApplication = sanitizeForFirestore({
        ...provisionalBid,
        ...(cascade.updatedProject
          ? { linkedProjectId: cascade.updatedProject.id }
          : targetStage === 'Active Contract Delivery'
            ? { linkedProjectId: buildTenderPromotedProjectId(provisionalBid) }
            : {}),
        ...(cascade.contract ? { linkedContractId: cascade.contract.id } : {}),
        ...(cascade.supplier ? { linkedSupplierId: cascade.supplier.id } : {}),
      });

      await setDoc(doc(db, 'tender_applications', id), updatedBid, { merge: true });
      await syncTenderCascadeBatch(cascade);

      // If tender was linked to a citizen Community Request and reaches Award / Mobilization / Delivery, auto-promote that request to Live in Public Registry
      const linkedReqId = updatedBid.linkedRequestId || tenderAnn?.linkedRequestId;
      if (
        linkedReqId &&
        (targetStage === 'PLGO Approval & Contract Award' ||
          targetStage === 'Mobilization & IPC Tracking' ||
          targetStage === 'Active Contract Delivery')
      ) {
        const linkedReq = allRequests.find((r) => r.id === linkedReqId);
        if (linkedReq && resolveRequestStage(linkedReq) !== 'Live in Public Registry') {
          const promotedProjId =
            updatedBid.linkedProjectId ||
            cascade.updatedProject?.id ||
            linkedReq.linkedProjectId ||
            buildPromotedProjectId(linkedReq.id);
          const updatedReq: ProjectRequest = sanitizeForFirestore({
            ...linkedReq,
            status: 'Approved',
            pipelineStage: 'Live in Public Registry',
            linkedProjectId: promotedProjId,
            stageUpdatedAt: today,
            stageHistory: appendStageHistory(
              linkedReq.stageHistory,
              'Live in Public Registry',
              actor,
              `Linked tender awarded to ${updatedBid.companyName} (${updatedBid.id}) — auto-published to Projects & Constituencies`,
              today
            ),
          });
          await setDoc(doc(db, 'requests', linkedReq.id), updatedReq, { merge: true });
          const reqCascade = buildRequestStageCascade(
            updatedReq,
            dbConstituencies,
            undefined,
            cascade.updatedProject || allProjectsRef.current.find((p) => p.id === promotedProjId),
            actor,
            today
          );
          await syncCascadeBatch(reqCascade);
        }
      }

      const notice = buildStageNotificationSummary({
        kind: 'tender',
        refId: id,
        itemTitle: updatedBid.companyName,
        targetStage,
      });

      await logAdminAction(
        'update_tender_bid',
        id,
        updatedBid.companyName,
        notice.auditDescription,
        undefined,
        { constituency: updatedBid.constituency }
      );
      showToast(notice.toastMessage, 'success');

      const decisionStatus: 'Approved' | 'Rejected' | 'Under Review' =
        nextStatus === 'Awarded'
          ? 'Approved'
          : nextStatus === 'Rejected'
            ? 'Rejected'
            : 'Under Review';

      if (updatedBid.email?.trim()) {
        sendDecisionEmail({
          toEmail: updatedBid.email.trim(),
          toName: updatedBid.contactPerson || updatedBid.companyName,
          refId: id,
          itemLabel: `Tender Bid: ${updatedBid.tenderTitle}`,
          status: decisionStatus,
          kind: 'application',
          category: 'Contractor Tender',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          nextAdminTab: notice.route.nextTab?.label || null,
          isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
        }).catch((e) => console.warn('Tender email notice error:', e));
      }
      if (updatedBid.phone?.trim()) {
        sendDecisionSms({
          toPhone: updatedBid.phone.trim(),
          toName: updatedBid.contactPerson || updatedBid.companyName,
          refId: id,
          itemLabel: updatedBid.tenderTitle,
          status: decisionStatus,
          kind: 'application',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
        });
      }
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `tender_applications/${id}`);
    }
  };

  const handleDeleteTenderBid = async (id: string) => {
    try {
      const existing = allTenderBids.find((b) => b.id === id);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'tender_applications', id));
      batch.delete(doc(db, 'icdfmis_appraisals', `APR-${id}`));
      batch.delete(doc(db, 'icdfmis_process_workflows', `WFL-${id}`));
      batch.delete(doc(db, 'icdfmis_requisitions', `REQ-TND-${id}`));
      batch.delete(doc(db, 'icdfmis_vouchers', `PV-TND-${id}`));
      await batch.commit();
      await logAdminAction(
        'delete_tender_bid',
        id,
        existing?.companyName || id,
        `Removed contractor tender application ${id}`,
        undefined,
        { constituency: existing?.constituency || '' }
      );
      showToast(`Deleted contractor bid ${id}.`, 'info');
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.DELETE, `tender_applications/${id}`);
    }
  };

  // Systematic stage progression for Empowerment / Bursary / Agricultural Support Applications
  const handleTransitionApplicationStage = async (
    id: string,
    targetStage: SupportPipelineStage,
    note?: string,
    reviewEntry?: DepartmentalReviewEntry
  ) => {
    try {
      const snap = await getDoc(doc(db, 'applications', id));
      const baseApp = snap.exists()
        ? (snap.data() as Application)
        : allApplications.find((a) => a.id === id) || null;
      if (!baseApp) return;

      const curStage = resolveApplicationStage(baseApp);
      const seqCheck = canTransitionSequentially('application', curStage, targetStage);
      if (!seqCheck.allowed) {
        showToast(seqCheck.reason || 'Sequential departmental verification is required.', 'error');
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const actor = reviewEntry?.reviewedBy || currentUser?.name || currentUser?.username || 'CDF Admin';
      const nextStatus = mapApplicationStageToStatus(targetStage);
      const nextHistory = appendStageHistory(
        baseApp.stageHistory,
        targetStage,
        actor,
        reviewEntry?.remarks || note || `Transitioned to ${targetStage}`,
        today
      );
      const nextReviews = reviewEntry
        ? appendDepartmentalReview(baseApp.departmentalReviews, reviewEntry)
        : baseApp.departmentalReviews;
      const updatedApp: Application = sanitizeForFirestore({
        ...baseApp,
        status: nextStatus,
        pipelineStage: targetStage,
        stageUpdatedAt: today,
        stageHistory: nextHistory,
        ...(nextReviews ? { departmentalReviews: nextReviews } : {}),
      });

      await setDoc(doc(db, 'applications', id), updatedApp, { merge: true });
      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Application' && t.sourceId === id
      );
      const cascade = buildApplicationStageCascade(updatedApp, dbConstituencies, existingTracker, actor, today);
      await syncCascadeBatch(cascade);

      if (selectedApplication?.id === id) {
        setSelectedApplication(updatedApp);
      }

      const notice = buildStageNotificationSummary({
        kind: 'application',
        refId: id,
        itemTitle: updatedApp.applicantName,
        targetStage,
        appCategory: updatedApp.category,
      });

      await logAdminAction(
        'update_application',
        id,
        updatedApp.applicantName,
        notice.auditDescription,
        undefined,
        { constituency: updatedApp.constituency }
      );
      showToast(notice.toastMessage, 'success');

      const toEmail = updatedApp.email?.trim();
      if (toEmail) {
        sendDecisionEmail({
          toEmail,
          toName: updatedApp.applicantName,
          refId: id,
          itemLabel: updatedApp.purpose || updatedApp.category || 'Application',
          status: nextStatus,
          kind: 'application',
          category: updatedApp.category,
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          nextAdminTab: notice.route.nextTab?.label || null,
          isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
        }).catch((e) => console.warn('Decision email error:', e));
      }
      const toPhone = updatedApp.contact?.trim();
      if (toPhone) {
        sendDecisionSms({
          toPhone,
          toName: updatedApp.applicantName,
          refId: id,
          itemLabel: updatedApp.purpose || updatedApp.category || 'Application',
          status: nextStatus,
          kind: 'application',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
        });
      }
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `applications/${id}`);
    }
  };

  // Intake Email Decision for Empowerment / Bursary / Agricultural Support Applications
  // Approved applications start at Stage 2 in their designated department (never skipping straight to Funding Released).
  const handleUpdateApplicationStatus = async (
    id: string,
    nextStatus: 'Pending' | 'Approved' | 'Rejected' | 'Under Review',
    adminNote?: string
  ) => {
    setAppEmailBusyId(id);
    try {
      const snap = await getDoc(doc(db, 'applications', id));
      const baseApp = snap.exists()
        ? (snap.data() as Application)
        : allApplications.find((a) => a.id === id) || null;
      if (!baseApp) return;

      const today = new Date().toISOString().split('T')[0];
      const actor = currentUser?.name || currentUser?.username || 'CDF Intake Desk';
      const trimmedNote = adminNote?.trim();
      const targetStage: SupportPipelineStage =
        nextStatus === 'Rejected'
          ? 'Rejected / Deferred'
          : nextStatus === 'Approved' || nextStatus === 'Under Review'
            ? 'CDFC & PLGO Approval'
            : 'Intake & WDC Screening';

      const notice = buildStageNotificationSummary({
        kind: 'application',
        refId: id,
        itemTitle: baseApp.applicantName,
        targetStage,
        appCategory: baseApp.category,
      });

      const historyNote =
        nextStatus === 'Approved'
          ? `Intake decision: Approved & routed to ${notice.route.currentTab.label}${trimmedNote ? ` — Note: ${trimmedNote}` : ''}`
          : nextStatus === 'Rejected'
            ? `Intake decision: Rejected${trimmedNote ? ` — Note: ${trimmedNote}` : ''}`
            : `Intake status updated to ${nextStatus}${trimmedNote ? ` — Note: ${trimmedNote}` : ''}`;

      const updatedApp: Application = sanitizeForFirestore({
        ...baseApp,
        status: nextStatus,
        pipelineStage: targetStage,
        stageUpdatedAt: today,
        stageHistory: appendStageHistory(baseApp.stageHistory, targetStage, actor, historyNote, today),
        ...(trimmedNote ? { adminDecisionNote: trimmedNote } : {}),
      });

      await setDoc(doc(db, 'applications', id), updatedApp, { merge: true });
      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Application' && t.sourceId === id
      );
      const cascade = buildApplicationStageCascade(updatedApp, dbConstituencies, existingTracker, actor, today);
      await syncCascadeBatch(cascade);

      const toEmail = updatedApp.email?.trim();
      let emailStatus: Application['decisionEmailStatus'] = 'No Email';
      if (toEmail) {
        const sent = await sendDecisionEmail({
          toEmail,
          toName: updatedApp.applicantName,
          refId: id,
          itemLabel: updatedApp.purpose || updatedApp.category || 'Application',
          status: nextStatus,
          kind: 'application',
          category: updatedApp.category,
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          nextAdminTab: nextStatus === 'Rejected' ? null : notice.route.currentTab.label,
          isFundingLanded: false,
          adminNote: trimmedNote || updatedApp.adminDecisionNote,
          isIntakeDecision: true,
        });
        emailStatus = sent ? 'Sent' : 'Failed';
      }

      const emailSentAt = new Date().toISOString();
      const finalApp: Application = sanitizeForFirestore({
        ...updatedApp,
        decisionEmailStatus: emailStatus,
        decisionEmailSentAt: emailSentAt,
      });
      await setDoc(
        doc(db, 'applications', id),
        { decisionEmailStatus: emailStatus, decisionEmailSentAt: emailSentAt },
        { merge: true }
      );

      if (selectedApplication?.id === id) {
        setSelectedApplication(finalApp);
      }

      const toPhone = updatedApp.contact?.trim();
      if (toPhone) {
        sendDecisionSms({
          toPhone,
          toName: updatedApp.applicantName,
          refId: id,
          itemLabel: updatedApp.purpose || updatedApp.category || 'Application',
          status: nextStatus,
          kind: 'application',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          isFundingLanded: false,
        });
      }

      await logAdminAction(
        'update_application',
        id,
        updatedApp.applicantName,
        `Intake decision "${nextStatus}" emailed (${emailStatus})${nextStatus === 'Approved' ? ` and forwarded to ${notice.route.currentTab.label}` : ''}`,
        undefined,
        { constituency: updatedApp.constituency }
      );

      if (emailStatus === 'Sent') {
        showToast(
          nextStatus === 'Rejected'
            ? `Rejection email sent to ${toEmail}.`
            : `Approved & emailed ${toEmail} — forwarded to ${notice.route.currentTab.label} (${targetStage}).`,
          'success'
        );
      } else if (emailStatus === 'Failed') {
        showToast(
          `Saved ${nextStatus} & routed to ${notice.route.currentTab.label}, but EmailJS delivery to ${toEmail} failed.`,
          'error'
        );
      } else {
        showToast(
          `Saved ${nextStatus} (no email on file) — ${nextStatus === 'Rejected' ? 'closed at intake' : `forwarded to ${notice.route.currentTab.label}`}.`,
          'info'
        );
      }
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `applications/${id}`);
    } finally {
      setAppEmailBusyId(null);
    }
  };

  const handleResendApplicationEmail = async (app: Application, overrideNote?: string) => {
    const toEmail = app.email?.trim();
    if (!toEmail) {
      showToast('This applicant has no email address on file.', 'error');
      return;
    }
    setAppEmailBusyId(app.id);
    try {
      const stage = resolveApplicationStage(app);
      const route = getStageRouteDescriptor('application', stage, app.category);
      const note = overrideNote?.trim() || app.adminDecisionNote;
      const sent = await sendDecisionEmail({
        toEmail,
        toName: app.applicantName,
        refId: app.id,
        itemLabel: app.purpose || app.category || 'Application',
        status: app.status,
        kind: 'application',
        category: app.category,
        pipelineStage: route.stage,
        nextStage: route.nextStage,
        nextAdminTab: app.status === 'Rejected' ? null : route.currentTab.label,
        isFundingLanded: false,
        adminNote: note,
        isIntakeDecision: true,
      });
      const emailStatus: Application['decisionEmailStatus'] = sent ? 'Sent' : 'Failed';
      const emailSentAt = new Date().toISOString();
      await setDoc(
        doc(db, 'applications', app.id),
        sanitizeForFirestore({
          decisionEmailStatus: emailStatus,
          decisionEmailSentAt: emailSentAt,
          ...(note ? { adminDecisionNote: note } : {}),
        }),
        { merge: true }
      );
      if (selectedApplication?.id === app.id) {
        setSelectedApplication({
          ...selectedApplication,
          decisionEmailStatus: emailStatus,
          decisionEmailSentAt: emailSentAt,
          ...(note ? { adminDecisionNote: note } : {}),
        });
      }
      showToast(
        sent ? `Decision email re-sent to ${toEmail}.` : `Email delivery to ${toEmail} failed.`,
        sent ? 'success' : 'error'
      );
    } finally {
      setAppEmailBusyId(null);
    }
  };

  // AI assistant multi-turn grounded Chat trigger
  const handleSendChatMessage = async (overrideText?: string) => {
    const rawText = typeof overrideText === 'string' ? overrideText : chatInput;
    if (!rawText.trim()) return;
    const userMsg: ChatMessage = { role: 'user', text: rawText.trim() };
    const priorHistory = chatMessages.slice(-10);
    setChatMessages((prev) => [...prev, userMsg]);
    if (typeof overrideText !== 'string') setChatInput('');
    setChatTyping(true);
    setChatApiNotice(null);

    const activeScope = {
      projects,
      constituencies: scopedConstituencies,
      reports,
      requests,
      applications,
      summary: dashboardSummary,
      constScope,
    };

    try {
      if (!(await checkGeminiConfigured(API_BASE_URL))) {
        setChatApiNotice('Gemini API key not configured on server. Answered directly from verified live registry.');
        const verifiedReply = answerChatDeterministically(userMsg.text, activeScope);
        setChatMessages((prev) => [...prev, { role: 'assistant', text: verifiedReply }]);
        return;
      }
      const compactContext = buildCompactAiContext(activeScope);
      const analyticsSnapshot = buildGroundedAiAnalyticsPayload(activeScope);
      const response = await fetch(`${API_BASE_URL}/api/gemini/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.text,
          history: priorHistory,
          context: compactContext,
          analyticsSnapshot,
          uiContext: {
            activeTab,
            userRole: currentUser?.role || 'Citizen',
            constScope,
          },
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.text) {
        setChatApiNotice(
          data?.error ||
            `Live Gemini chat unavailable (HTTP ${response.status}). Using verified live registry lookup.`
        );
        const verifiedReply = answerChatDeterministically(userMsg.text, activeScope);
        setChatMessages((prev) => [...prev, { role: 'assistant', text: verifiedReply }]);
      } else {
        setChatMessages((prev) => [
          ...prev,
          { role: 'assistant', text: data.text, model: data.model || 'gemini-4-hydrogen' },
        ]);
      }
    } catch {
      setChatApiNotice('Could not reach Gemini chat API. Answered directly from verified live registry.');
      const verifiedReply = answerChatDeterministically(userMsg.text, activeScope);
      setChatMessages((prev) => [...prev, { role: 'assistant', text: verifiedReply }]);
    } finally {
      setChatTyping(false);
    }
  };

  // AI Support Application Analyser trigger
  const handleAnalyzeApplication = async (app: Application) => {
    setAiAppAnalysisLoading(true);
    setAiAppAnalysis('');
    setAiAppNotice(null);
    const nrcKey = (app.nrc || '').trim().toUpperCase();
    const duplicateNrcMatches = nrcKey
      ? applications.filter((a) => (a.nrc || '').trim().toUpperCase() === nrcKey && a.id !== app.id)
      : [];
    const constStats =
      dashboardSummary.constituencyMetrics.find(
        (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(app.constituency)
      ) || null;

    try {
      if (!(await checkGeminiConfigured(API_BASE_URL))) {
        setAiAppNotice('Gemini API key not configured on server; showing verified deterministic registry appraisal.');
        setAiAppAnalysis(evaluateApplicationDeterministic(app, applications, scopedConstituencies));
        return;
      }
      const response = await fetch(`${API_BASE_URL}/api/gemini/app-analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          application: app,
          duplicateNrcMatches: duplicateNrcMatches.map((m) => ({
            id: m.id,
            applicantName: m.applicantName,
            category: m.category,
            status: m.status,
            amount: m.amount,
          })),
          constituencyStats: constStats,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.text) {
        setAiAppNotice(
          data?.error ||
            `Gemini API unavailable (HTTP ${response.status}). Showing deterministic registry verification.`
        );
        setAiAppAnalysis(evaluateApplicationDeterministic(app, applications, scopedConstituencies));
      } else {
        setAiAppAnalysis(cleanAuditText(data.text));
      }
    } catch {
      setAiAppNotice('Could not reach Gemini API. Showing deterministic registry verification.');
      setAiAppAnalysis(evaluateApplicationDeterministic(app, applications, scopedConstituencies));
    } finally {
      setAiAppAnalysisLoading(false);
    }
  };

  // AI Request Analyser trigger
  const handleAnalyzeRequest = async (reqItem: ProjectRequest) => {
    setAiReqAnalysisLoading(true);
    setAiReqAnalysis('');
    setAiReqNotice(null);
    const matchedProjects = buildCompactAiContext({
      projects: projects.filter(
        (p) => normalizeConstituencyKey(p.constituency) === normalizeConstituencyKey(reqItem.constituency)
      ),
      constituencies: scopedConstituencies,
    }).projects;
    const constituencyStats =
      dashboardSummary.constituencyMetrics.find(
        (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(reqItem.constituency)
      ) || null;

    try {
      if (!(await checkGeminiConfigured(API_BASE_URL))) {
        setAiReqNotice('Gemini API key not configured on server; showing deterministic CDF Act appraisal.');
        setAiReqAnalysis(evaluateRequestDeterministic(reqItem, projects, scopedConstituencies));
        return;
      }
      const response = await fetch(`${API_BASE_URL}/api/gemini/request-analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestItem: reqItem,
          projectsContext: matchedProjects,
          constituencyStats,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.text) {
        setAiReqNotice(
          data?.error ||
            `Gemini API unavailable (HTTP ${response.status}). Showing deterministic CDF Act appraisal.`
        );
        setAiReqAnalysis(evaluateRequestDeterministic(reqItem, projects, scopedConstituencies));
      } else {
        setAiReqAnalysis(cleanAuditText(data.text));
      }
    } catch {
      setAiReqNotice('Could not reach Gemini API. Showing deterministic CDF Act appraisal.');
      setAiReqAnalysis(evaluateRequestDeterministic(reqItem, projects, scopedConstituencies));
    } finally {
      setAiReqAnalysisLoading(false);
    }
  };

  // AI Anomaly scanner trigger
  const handleScanAnomalies = async () => {
    setAiAnomaliesLoading(true);
    setAiAnomaliesNotice(null);
    const activeScope = {
      projects,
      constituencies: scopedConstituencies,
      reports,
      requests,
      applications,
      summary: dashboardSummary,
      constScope,
    };
    const deterministicFindings = runDeterministicAnomalyScan(activeScope);

    try {
      if (!(await checkGeminiConfigured(API_BASE_URL))) {
        setAiAnomaliesNotice('Gemini API key not configured on server; showing verified deterministic forensic scan results.');
        setAiAnomalyItems(deterministicFindings);
        setAiAnomalies(
          deterministicFindings.length > 0
            ? `Verified registry forensic scan detected ${deterministicFindings.length} priority flag(s) across ${dashboardSummary.projectsCount} projects, ${dashboardSummary.reportsCount} reports, and ${dashboardSummary.applicationsCount} applications.`
            : 'Verified registry forensic scan completed with 0 high-risk anomalies.'
        );
        return;
      }
      const compact = buildCompactAiContext(activeScope);
      const response = await fetch(`${API_BASE_URL}/api/gemini/anomaly-detection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projects: compact.projects,
          reports: compact.reports,
          applications: compact.applications,
          deterministicFindings,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || (!data?.executiveSummary && !data?.text)) {
        setAiAnomaliesNotice(
          data?.error ||
            `Gemini API unavailable (HTTP ${response.status}). Showing verified deterministic forensic scan results.`
        );
        setAiAnomalyItems(deterministicFindings);
        setAiAnomalies(
          deterministicFindings.length > 0
            ? `Verified registry forensic scan detected ${deterministicFindings.length} priority flag(s) across ${dashboardSummary.projectsCount} projects, ${dashboardSummary.reportsCount} reports, and ${dashboardSummary.applicationsCount} applications.`
            : 'Verified registry forensic scan completed with 0 high-risk anomalies.'
        );
      } else {
        setAiAnomalyItems(
          Array.isArray(data.findings) && data.findings.length > 0 ? data.findings : deterministicFindings
        );
        setAiAnomalies(cleanAuditText(data.executiveSummary || data.text || ''));
      }
    } catch {
      setAiAnomaliesNotice('Could not reach Gemini API. Showing verified deterministic forensic scan results.');
      setAiAnomalyItems(deterministicFindings);
      setAiAnomalies(
        deterministicFindings.length > 0
          ? `Verified registry forensic scan detected ${deterministicFindings.length} priority flag(s) across ${dashboardSummary.projectsCount} projects, ${dashboardSummary.reportsCount} reports, and ${dashboardSummary.applicationsCount} applications.`
          : 'Verified registry forensic scan completed with 0 high-risk anomalies.'
      );
    } finally {
      setAiAnomaliesLoading(false);
    }
  };

  // Admin: Update Project Status
  const handleUpdateProjectStatus = async (id: string, nextStatus: 'planned' | 'ongoing' | 'stalled' | 'complete', _nextPct: number) => {
    const proj = allProjects.find(p => p.id === id) || projects.find(p => p.id === id);
    if (!proj) return;
    const synced = sanitizeForFirestore(buildSyncedProjectPayload({ ...proj, status: nextStatus }));
    try {
      await setDoc(doc(db, 'projects', id), synced, { merge: true });
      delete dirtyProjIdsRef.current[id];
      await logAdminAction(
        'update_project',
        id,
        synced.name,
        `Updated status to "${nextStatus}" (${synced.pct}% utilized, ${synced.transparencyPct}% transparency, ${zmw(synced.spent)} used, ${zmw(synced.remaining ?? 0)} remaining)`,
        undefined,
        { constituency: synced.constituency, spentBefore: proj.spent, spentAfter: synced.spent }
      );
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
    }
  };

  // Admin: Bulk Update Status for Multiple Selected Projects
  const handleBulkUpdateProjectStatus = async () => {
    if (selectedAdminProjIds.length === 0 || bulkProjUpdating) return;
    const updates = prepareBulkProjectStatusUpdates(projects, selectedAdminProjIds, bulkProjStatus);
    if (updates.length === 0) {
      setSelectedAdminProjIds([]);
      return;
    }

    setBulkProjUpdating(true);
    try {
      const chunks = chunkArray(updates, 450);
      for (const chunk of chunks) {
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.update(doc(db, 'projects', item.id), {
            status: item.fields.status,
            pct: item.fields.pct,
            spent: item.fields.spent,
            remaining: item.fields.remaining,
            transparencyPct: item.fields.transparencyPct,
            lastUpdated: item.fields.lastUpdated,
          });
        }
        await batch.commit();
      }

      const updatedIds = new Set(updates.map((u) => u.id));
      for (const id of updatedIds) {
        delete dirtyProjIdsRef.current[id];
      }
      setProjEdits((prev) => {
        const next = { ...prev };
        for (const item of updates) {
          const existing = next[item.id];
          next[item.id] = existing
            ? { ...existing, status: item.fields.status }
            : {
                name: item.project.name,
                mp: getProjectMp(item.project),
                budget: String(item.project.budget),
                status: item.fields.status,
              };
        }
        return next;
      });

      const sampleNames = updates.slice(0, 3).map((u) => u.project.name).join(', ');
      const suffix = updates.length > 3 ? ` + ${updates.length - 3} more` : '';
      await logAdminAction(
        'update_project',
        updates.map((u) => u.id).slice(0, 5).join(','),
        `Bulk Status Update (${updates.length} projects)`,
        `Bulk updated ${updates.length} project(s) status to "${bulkProjStatus}" (${sampleNames}${suffix})`,
        undefined,
        {
          constituency:
            constScope || (updates.length === 1 ? updates[0].project.constituency : 'Multi-Constituency'),
        }
      );

      setSelectedAdminProjIds([]);
      showToast(
        `Updated ${updates.length} project${updates.length === 1 ? '' : 's'} to "${sLabel(bulkProjStatus)}".`,
        'success'
      );
    } catch (err) {
      console.error(err);
      showToast('Failed to bulk update project statuses. Check permissions.', 'error');
    } finally {
      setBulkProjUpdating(false);
    }
  };

  // Admin: Create Project
  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim() || !newProjBudget) {
      showToast('Provide project name and allocation budget.', 'error');
      return;
    }
    const projConst = constScope || newProjConst;
    const id = generateNextSequentialId('P', allProjects.map((p) => p.id));
    const budgetNum = Math.max(0, parseInt(newProjBudget, 10) || 0);
    const newProject = sanitizeForFirestore(buildSyncedProjectPayload({
      id,
      name: newProjName.trim(),
      constituency: projConst,
      province: dbConstituencies.find(c => c.name === projConst)?.province || 'Lusaka',
      sector: newProjSector,
      budget: budgetNum,
      spent: 0,
      baseSpent: 0,
      pct: 0,
      status: newProjStatus,
      mp: newProjMp.trim() || dbConstituencies.find(c => c.name === projConst)?.mp || 'Hon. MP',
      dailyLogs: [],
    }));

    try {
      await setDoc(doc(db, 'projects', id), newProject);
      await logAdminAction('create_project', id, newProject.name, `Published new project in ${newProject.constituency} with a budget of ${zmw(newProject.budget)}`, undefined, { constituency: newProject.constituency });
      setNewProjName('');
      setNewProjBudget('');
      setNewProjMp('');
      showToast(`Project ${id} (${newProject.name}) published live!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to publish project. Check permissions.', 'error');
    }
  };

  // Admin: Delete Project
  const handleDeleteProject = async (id: string) => {
    const proj = projects.find(p => p.id === id);
    const projName = proj ? proj.name : 'Unknown Project';
    try {
      await deleteDoc(doc(db, 'projects', id));
      await logAdminAction('delete_project', id, projName, `Deleted project "${projName}" from registry`, undefined, { constituency: proj?.constituency || '' });
      showToast(`Deleted project ${id}.`, 'info');
    } catch (err) {
      console.error(err);
      showToast(`Failed to delete project ${id}.`, 'error');
    }
  };

  // Admin: Update project fields (recalculates remaining fund, pct, and transparency % automatically)
  const handleUpdateProjectAll = async (id: string, fields: Partial<Project>) => {
    const proj = projects.find(p => p.id === id);
    if (!proj) return;
    const synced = sanitizeForFirestore(buildSyncedProjectPayload(proj, fields));
    try {
      await setDoc(doc(db, 'projects', id), synced);
      delete dirtyProjIdsRef.current[id];
      await logAdminAction(
        'update_project',
        id,
        synced.name,
        `Updated project (${zmw(synced.budget)} budget, ${zmw(synced.spent)} used, ${zmw(synced.remaining ?? 0)} remaining, ${synced.transparencyPct}% transparency)`,
        undefined,
        {
          constituency: synced.constituency,
          ...(synced.spent !== proj.spent ? { spentBefore: proj.spent, spentAfter: synced.spent } : {}),
        }
      );
      showToast(`Saved ${synced.name} (${synced.transparencyPct}% transparency).`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to save project updates.', 'error');
    }
  };

  // Admin: Save full project from clickable AdminProjectEditModal (budget, metadata, daily logs, receipts)
  const handleSaveFullProject = async (
    updatedProject: Project,
    auditDescription: string,
    spentBefore: number,
    spentAfter: number
  ) => {
    const cleanProject = sanitizeForFirestore(updatedProject);
    await setDoc(doc(db, 'projects', cleanProject.id), cleanProject);
    delete dirtyProjIdsRef.current[cleanProject.id];
    await logAdminAction('update_project', cleanProject.id, cleanProject.name, auditDescription, undefined, {
      constituency: cleanProject.constituency,
      ...(spentAfter !== spentBefore ? { spentBefore, spentAfter } : {}),
    });
  };

  // Admin: Create Constituency (transparency is NEVER manually set — always derived from Project Maintenance Registry)
  const handleAddConstituency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newConstName.trim()) {
      showToast('Provide a constituency name.', 'error');
      return;
    }
    const cleanName = newConstName.trim();
    const exists = dbConstituencies.some(c => c.name.toLowerCase() === cleanName.toLowerCase());
    if (exists) {
      showToast('A constituency with this name already exists.', 'error');
      return;
    }
    const baseConst: ConstituencyInfo = {
      name: cleanName,
      province: newConstProvince,
      mp: newConstMp.trim() || 'Hon. MP',
      party: 'TBC',
      score: 0,
      allocated: parseInt(newConstAllocated, 10) || CDF_PER_CONSTITUENCY,
    };
    const syncedMetrics = calculateConstituencyMetrics(baseConst, allProjects, allReports);
    const newConst: ConstituencyInfo = sanitizeForFirestore({
      ...baseConst,
      score: syncedMetrics.score,
    });
    try {
      await setDoc(doc(db, 'constituencies', cleanName), newConst);
      await logAdminAction('create_constituency', cleanName, cleanName, `Added new constituency "${cleanName}" represented by ${newConst.mp} (Transparency ${newConst.score}% synced to Project Registry)`, undefined, { constituency: cleanName });
      setNewConstName('');
      setNewConstMp('');
      setNewConstAllocated(String(CDF_PER_CONSTITUENCY));
      showToast(`Constituency "${cleanName}" created and synced!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to add constituency.', 'error');
    }
  };

  // Admin: Update Constituency (also recalculates transparency % from Project Registry + updated allocation and syncs MP across constituency projects)
  const handleUpdateConstituency = async (name: string, updatedFields: Partial<ConstituencyInfo>) => {
    const existing = dbConstituencies.find(c => c.name === name);
    const merged: ConstituencyInfo = {
      name,
      province: existing?.province || 'Lusaka',
      mp: existing?.mp || 'Hon. MP',
      party: existing?.party || 'TBC',
      allocated: existing?.allocated || CDF_PER_CONSTITUENCY,
      score: 0,
      ...updatedFields,
    };
    const recalculated = calculateConstituencyMetrics(merged, allProjects, allReports);
    try {
      await updateDoc(doc(db, 'constituencies', name), sanitizeForFirestore({
        ...updatedFields,
        score: recalculated.score,
      }));
      delete dirtyConstNamesRef.current[name];

      // Propagate canonical MP change to Firestore project docs for this constituency so stored docs match UI resolution
      if (updatedFields.mp && updatedFields.mp !== existing?.mp) {
        const targetKey = name.trim().toLowerCase();
        const matchingProjects = allProjects.filter(
          (p) => (p.constituency || '').trim().toLowerCase() === targetKey && p.mp !== updatedFields.mp
        );
        if (matchingProjects.length > 0) {
          const batch = writeBatch(db);
          matchingProjects.forEach((p) => {
            batch.update(doc(db, 'projects', p.id), { mp: updatedFields.mp });
            delete dirtyProjIdsRef.current[p.id];
          });
          await batch.commit();
        }
      }

      await logAdminAction(
        'update_constituency',
        name,
        name,
        `Updated constituency budget/MP (Allocated: ${zmw(recalculated.allocated)}, Remaining: ${zmw(recalculated.remaining)}, Auto Transparency: ${recalculated.score}%)`,
        undefined,
        { constituency: name }
      );
      showToast(`Updated ${name} (${recalculated.score}% transparency).`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to update constituency.', 'error');
    }
  };

  // Admin: Delete Constituency
  const handleDeleteConstituency = async (name: string) => {
    try {
      await deleteDoc(doc(db, 'constituencies', name));
      logAdminAction('delete_constituency', name, name, `Deleted constituency "${name}"`, undefined, { constituency: name });
      showToast(`Deleted constituency "${name}".`, 'info');
    } catch (err) {
      console.error(err);
      showToast('Failed to delete constituency.', 'error');
    }
  };

  // Admin: Create Payment Method
  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPayId.trim() || !newPayName.trim()) {
      showToast('Provide payment ID and Name.', 'error');
      return;
    }
    const cleanId = newPayId.trim();
    const exists = paymentMethods.some(pm => pm.id === cleanId);
    if (exists) {
      showToast('A payment gateway with this ID already exists.', 'error');
      return;
    }
    const newPm: PaymentMethod = sanitizeForFirestore({
      id: cleanId,
      name: newPayName.trim(),
      icon: newPayIcon,
      color: newPayColor,
      detailLabel: newPayLabel || 'Account Detail',
      detail: newPayDetail || 'None',
      note: newPayNote || '',
    });
    try {
      await setDoc(doc(db, 'paymentMethods', cleanId), newPm);
      await logAdminAction('create_payment', cleanId, newPm.name, `Registered new payment channel: "${newPm.name}"`, undefined, { constituency: '' });
      showToast(`Payment Gateway ${newPm.name} added live!`, 'success');
      setNewPayId('');
      setNewPayName('');
      setNewPayLabel('');
      setNewPayDetail('');
      setNewPayNote('');
    } catch (err) {
      console.error(err);
      showToast('Failed to add payment gateway.', 'error');
    }
  };

  // Admin: Update Payment Method
  const handleUpdatePaymentMethod = async (id: string, updatedFields: Partial<PaymentMethod>) => {
    const pay = paymentMethods.find(p => p.id === id);
    const payName = pay ? pay.name : 'Unknown gateway';
    try {
      await updateDoc(doc(db, 'paymentMethods', id), sanitizeForFirestore(updatedFields));
      await logAdminAction('update_payment', id, payName, `Updated configuration details for payment gateway`, undefined, { constituency: '' });
      showToast(`Payment method ${payName} updated!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to update payment method.', 'error');
    }
  };

  // Admin: Delete Payment Method
  const handleDeletePaymentMethod = async (id: string) => {
    const pay = paymentMethods.find(p => p.id === id);
    const payName = pay ? pay.name : 'Unknown gateway';
    try {
      await deleteDoc(doc(db, 'paymentMethods', id));
      await logAdminAction('delete_payment', id, payName, `Removed payment gateway "${payName}" from active channels`, undefined, { constituency: '' });
      showToast(`Payment gateway "${payName}" deleted.`, 'info');
    } catch (err) {
      console.error(err);
      showToast('Failed to delete payment gateway.', 'error');
    }
  };

  // Systematic stage progression for Community Project Requests (auto-lands in Projects & Constituencies at Stage 6)
  const handleTransitionRequestStage = async (
    id: string,
    targetStage: ProjectPipelineStage,
    note?: string,
    reviewEntry?: DepartmentalReviewEntry
  ) => {
    try {
      const snap = await getDoc(doc(db, 'requests', id));
      const baseReq = snap.exists()
        ? (snap.data() as ProjectRequest)
        : allRequests.find((r) => r.id === id) || null;
      if (!baseReq) return;

      const curStage = resolveRequestStage(baseReq);
      const seqCheck = canTransitionSequentially('request', curStage, targetStage);
      if (!seqCheck.allowed) {
        showToast(seqCheck.reason || 'Sequential departmental verification is required.', 'error');
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const actor = reviewEntry?.reviewedBy || currentUser?.name || currentUser?.username || 'CDF Admin';
      const nextStatus = mapRequestStageToStatus(targetStage);
      const nextHistory = appendStageHistory(
        baseReq.stageHistory,
        targetStage,
        actor,
        reviewEntry?.remarks || note || `Transitioned to ${targetStage}`,
        today
      );
      const nextReviews = reviewEntry
        ? appendDepartmentalReview(baseReq.departmentalReviews, reviewEntry)
        : baseReq.departmentalReviews;
      const linkedProjectId =
        targetStage === 'Live in Public Registry'
          ? baseReq.linkedProjectId || buildPromotedProjectId(baseReq.id)
          : baseReq.linkedProjectId;

      const updatedReq: ProjectRequest = sanitizeForFirestore({
        ...baseReq,
        status: nextStatus,
        pipelineStage: targetStage,
        stageUpdatedAt: today,
        stageHistory: nextHistory,
        ...(nextReviews ? { departmentalReviews: nextReviews } : {}),
        ...(linkedProjectId ? { linkedProjectId } : {}),
      });

      await setDoc(doc(db, 'requests', id), updatedReq, { merge: true });

      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Request' && t.sourceId === id
      );
      const existingProj = allProjectsRef.current.find(
        (p) => p.id === (linkedProjectId || buildPromotedProjectId(id)) || p.sourceRequestId === id
      );
      const cascade = buildRequestStageCascade(
        updatedReq,
        dbConstituencies,
        existingTracker,
        existingProj,
        actor,
        today
      );
      await syncCascadeBatch(cascade);

      if (selectedRequest?.id === id) {
        setSelectedRequest(updatedReq);
      }

      const notice = buildStageNotificationSummary({
        kind: 'request',
        refId: id,
        itemTitle: updatedReq.name,
        targetStage,
      });

      await logAdminAction(
        'update_request',
        id,
        updatedReq.name,
        notice.auditDescription,
        undefined,
        { constituency: updatedReq.constituency }
      );

      showToast(notice.toastMessage, 'success');

      const toEmail = updatedReq.submitterEmail?.trim();
      if (toEmail) {
        sendDecisionEmail({
          toEmail,
          toName: updatedReq.submitterName || 'Citizen',
          refId: id,
          itemLabel: updatedReq.name,
          status: nextStatus,
          kind: 'request',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          nextAdminTab: notice.route.nextTab?.label || null,
          isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
        }).catch((e) => console.warn('Request decision email error:', e));
      }
      const toPhone = updatedReq.submitterContact?.trim();
      if (toPhone && toPhone.toLowerCase() !== 'not provided') {
        sendDecisionSms({
          toPhone,
          toName: updatedReq.submitterName || 'Citizen',
          refId: id,
          itemLabel: updatedReq.name,
          status: nextStatus,
          kind: 'request',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          isFundingLanded: notice.route.isFundingReleasedExact || notice.route.isFundingLanded,
        });
      }
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `requests/${id}`);
    }
  };

  // Intake Email Decision for Citizen Project Requests:
  // Requests tab communicates Approved / Under Review / Rejected via email; approved requests start in WDC & Appraisals (Stage 2).
  const handleUpdateReqStatus = async (
    id: string,
    status: 'Approved' | 'Rejected' | 'Under Review',
    adminNote?: string
  ) => {
    setReqEmailBusyId(id);
    try {
      const snap = await getDoc(doc(db, 'requests', id));
      const baseReq = snap.exists()
        ? (snap.data() as ProjectRequest)
        : allRequests.find((r) => r.id === id) || null;
      if (!baseReq) return;

      const today = new Date().toISOString().split('T')[0];
      const actor = currentUser?.name || currentUser?.username || 'CDF Requests Desk';
      const trimmedNote = adminNote?.trim();
      const targetStage: ProjectPipelineStage =
        status === 'Rejected' ? 'Rejected / Deferred' : 'CDFC & Field Approval';

      const notice = buildStageNotificationSummary({
        kind: 'request',
        refId: id,
        itemTitle: baseReq.name,
        targetStage,
      });

      const historyNote =
        status === 'Approved'
          ? `Intake email decision: Approved — forwarded to ${notice.route.currentTab.label}${trimmedNote ? ` (${trimmedNote})` : ''}`
          : status === 'Rejected'
            ? `Intake email decision: Rejected${trimmedNote ? ` (${trimmedNote})` : ''}`
            : `Intake email decision: Under Review — queued in ${notice.route.currentTab.label}${trimmedNote ? ` (${trimmedNote})` : ''}`;

      const updatedReq: ProjectRequest = sanitizeForFirestore({
        ...baseReq,
        status,
        pipelineStage: targetStage,
        stageUpdatedAt: today,
        stageHistory: appendStageHistory(baseReq.stageHistory, targetStage, actor, historyNote, today),
        ...(trimmedNote ? { adminDecisionNote: trimmedNote } : {}),
      });

      await setDoc(doc(db, 'requests', id), updatedReq, { merge: true });

      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Request' && t.sourceId === id
      );
      const existingProj = allProjectsRef.current.find(
        (p) => p.id === buildPromotedProjectId(id) || p.sourceRequestId === id
      );
      const cascade = buildRequestStageCascade(
        updatedReq,
        dbConstituencies,
        existingTracker,
        existingProj,
        actor,
        today
      );
      await syncCascadeBatch(cascade);

      const toEmail = updatedReq.submitterEmail?.trim();
      let emailStatus: ProjectRequest['decisionEmailStatus'] = 'No Email';
      if (toEmail) {
        const sent = await sendDecisionEmail({
          toEmail,
          toName: updatedReq.submitterName || 'Citizen',
          refId: id,
          itemLabel: updatedReq.name,
          status,
          kind: 'request',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          nextAdminTab: status === 'Rejected' ? null : notice.route.currentTab.label,
          isFundingLanded: false,
          adminNote: trimmedNote || updatedReq.adminDecisionNote,
          isIntakeDecision: true,
        });
        emailStatus = sent ? 'Sent' : 'Failed';
      }

      const emailSentAt = new Date().toISOString();
      const finalReq: ProjectRequest = sanitizeForFirestore({
        ...updatedReq,
        decisionEmailStatus: emailStatus,
        decisionEmailSentAt: emailSentAt,
      });
      await setDoc(
        doc(db, 'requests', id),
        { decisionEmailStatus: emailStatus, decisionEmailSentAt: emailSentAt },
        { merge: true }
      );

      if (selectedRequest?.id === id) {
        setSelectedRequest(finalReq);
      }

      const toPhone = updatedReq.submitterContact?.trim();
      if (toPhone && toPhone.toLowerCase() !== 'not provided') {
        sendDecisionSms({
          toPhone,
          toName: updatedReq.submitterName || 'Citizen',
          refId: id,
          itemLabel: updatedReq.name,
          status,
          kind: 'request',
          pipelineStage: notice.route.stage,
          nextStage: notice.route.nextStage,
          isFundingLanded: false,
        });
      }

      await logAdminAction(
        'update_request',
        id,
        updatedReq.name,
        `Request decision "${status}" emailed (${emailStatus})${status === 'Rejected' ? '' : ` & handed off to ${notice.route.currentTab.label}`}`,
        undefined,
        { constituency: updatedReq.constituency }
      );

      if (emailStatus === 'Sent') {
        showToast(
          status === 'Rejected'
            ? `Rejection email sent to ${toEmail}.`
            : `${status} email sent to ${toEmail} — handed off to ${notice.route.currentTab.label}.`,
          'success'
        );
      } else if (emailStatus === 'Failed') {
        showToast(
          `Saved "${status}" & queued in ${notice.route.currentTab.label}, but EmailJS delivery to ${toEmail} failed.`,
          'error'
        );
      } else {
        showToast(
          `Saved "${status}" (no email on file) — ${status === 'Rejected' ? 'closed at intake' : `handed off to ${notice.route.currentTab.label}`}.`,
          'info'
        );
      }
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `requests/${id}`);
    } finally {
      setReqEmailBusyId(null);
    }
  };

  const handleResendRequestEmail = async (req: ProjectRequest, overrideNote?: string) => {
    const toEmail = req.submitterEmail?.trim();
    if (!toEmail) {
      showToast('This submitter did not provide an email address.', 'error');
      return;
    }
    setReqEmailBusyId(req.id);
    try {
      const stage = resolveRequestStage(req);
      const route = getStageRouteDescriptor('request', stage);
      const note = overrideNote?.trim() || req.adminDecisionNote;
      const sent = await sendDecisionEmail({
        toEmail,
        toName: req.submitterName || 'Citizen',
        refId: req.id,
        itemLabel: req.name,
        status: req.status,
        kind: 'request',
        pipelineStage: route.stage,
        nextStage: route.nextStage,
        nextAdminTab: req.status === 'Rejected' ? null : route.currentTab.label,
        isFundingLanded: false,
        adminNote: note,
        isIntakeDecision: true,
      });
      const emailStatus: ProjectRequest['decisionEmailStatus'] = sent ? 'Sent' : 'Failed';
      const emailSentAt = new Date().toISOString();
      await setDoc(
        doc(db, 'requests', req.id),
        sanitizeForFirestore({
          decisionEmailStatus: emailStatus,
          decisionEmailSentAt: emailSentAt,
          ...(note ? { adminDecisionNote: note } : {}),
        }),
        { merge: true }
      );
      if (selectedRequest?.id === req.id) {
        setSelectedRequest({
          ...selectedRequest,
          decisionEmailStatus: emailStatus,
          decisionEmailSentAt: emailSentAt,
          ...(note ? { adminDecisionNote: note } : {}),
        });
      }
      showToast(
        sent ? `Decision email re-sent to ${toEmail}.` : `Email delivery to ${toEmail} failed.`,
        sent ? 'success' : 'error'
      );
    } finally {
      setReqEmailBusyId(null);
    }
  };

  const handleUpdateReportStatus = async (id: string, status: Report['status']) => {
    try {
      // Fetch fresh from Firestore so we always have the latest email field
      const snap = await getDoc(doc(db, 'reports', id));
      const record = snap.exists() ? (snap.data() as Report) : null;

      await updateDoc(doc(db, 'reports', id), { status });
      logAdminAction('update_report', id, record?.proj || id, `Changed whistleblower report status to "${status}"`, undefined, { constituency: record?.constituency || '' });

      // Send decision email if reporter provided an email address
      const toEmail = record?.email?.trim();
      if (toEmail) {
        sendDecisionEmail({
          toEmail,
          toName: record?.contact || 'Reporter',
          refId: id,
          itemLabel: record?.type || 'Whistleblower Report',
          status,
          kind: 'report',
        }).catch(err => console.error('Report decision email failed:', err));
      }
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `reports/${id}`);
    }
  };

  const handleDeleteReport = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'reports', id));
      logAdminAction('delete_report', id, id, `Deleted whistleblower report ${id}`, undefined, { constituency: allReports.find(r => r.id === id)?.constituency || '' });
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.DELETE, `reports/${id}`);
    }
  };

  const handleDeleteRequest = async (id: string) => {
    try {
      const existingReq = allRequests.find((r) => r.id === id);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'requests', id));
      batch.delete(doc(db, 'icdfmis_appraisals', `APR-${id}`));
      batch.delete(doc(db, 'icdfmis_process_workflows', `WFL-${id}`));
      batch.delete(doc(db, 'icdfmis_support_trackers', `TRK-${id}`));
      batch.delete(doc(db, 'icdfmis_requisitions', `REQ-PRJ-${id}`));
      batch.delete(doc(db, 'icdfmis_vouchers', `PV-${id}`));
      await batch.commit();
      logAdminAction('delete_request', id, id, `Deleted community request ${id}`, undefined, { constituency: existingReq?.constituency || '' });
      if (selectedRequest?.id === id) { setSelectedRequest(null); setReqReviewOpen(false); }
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.DELETE, `requests/${id}`);
    }
  };

  const handleDeleteApplication = async (id: string) => {
    try {
      const existingApp = allApplications.find((a) => a.id === id);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'applications', id));
      batch.delete(doc(db, 'icdfmis_appraisals', `APR-${id}`));
      batch.delete(doc(db, 'icdfmis_process_workflows', `WFL-${id}`));
      batch.delete(doc(db, 'icdfmis_support_trackers', `TRK-${id}`));
      batch.delete(doc(db, 'icdfmis_requisitions', `REQ-SEP-${id}`));
      batch.delete(doc(db, 'icdfmis_bursary_schedules', `BUR-${id}`));
      batch.delete(doc(db, 'icdfmis_vouchers', `PV-${id}`));
      await batch.commit();
      logAdminAction('delete_application', id, id, `Deleted application ${id}`, undefined, { constituency: existingApp?.constituency || '' });
      if (selectedApplication?.id === id) setSelectedApplication(null);
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.DELETE, `applications/${id}`);
    }
  };

  // Deferred search queries keep typing instant (0ms) while heavy tables filter cleanly
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredConstSearch = useDeferredValue(constSearchQuery);
  const deferredAdminProjSearch = useDeferredValue(adminProjSearch);
  const deferredAdminConstSearch = useDeferredValue(adminConstSearch);

  // Filters calculation (memoized)
  const filteredProjects = useMemo(() => {
    const q = deferredSearchQuery.toLowerCase();
    return projects.filter((p) => {
      const projectMp = getProjectMp(p);
      const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.constituency.toLowerCase().includes(q) || projectMp.toLowerCase().includes(q);
      const matchesProvince = !filterProvince || p.province === filterProvince;
      const matchesStatus = !filterStatus || p.status === filterStatus;
      const matchesSector = !filterSector || p.sector === filterSector;
      return matchesSearch && matchesProvince && matchesStatus && matchesSector;
    });
  }, [projects, deferredSearchQuery, filterProvince, filterStatus, filterSector, getProjectMp]);

  const filteredAdminProjects = useMemo(() => {
    const q = deferredAdminProjSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => {
      const resolvedMpName = getProjectMp(p).toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.constituency.toLowerCase().includes(q) ||
        resolvedMpName.includes(q) ||
        p.mp.toLowerCase().includes(q) ||
        (p.contractor || '').toLowerCase().includes(q)
      );
    });
  }, [projects, deferredAdminProjSearch, getProjectMp]);

  const visibleAdminProjIds = useMemo(
    () => filteredAdminProjects.map((p) => p.id),
    [filteredAdminProjects]
  );

  const allVisibleAdminSelected = useMemo(
    () => areAllVisibleSelected(selectedAdminProjIds, visibleAdminProjIds),
    [selectedAdminProjIds, visibleAdminProjIds]
  );

  const someVisibleAdminSelected = useMemo(
    () => areSomeVisibleSelected(selectedAdminProjIds, visibleAdminProjIds),
    [selectedAdminProjIds, visibleAdminProjIds]
  );

  // Constituency-scope label & unified scoped constituencies list
  const constScope = currentUser?.constituency || null;
  const scopedConstituencies = useMemo(
    () => (
      constScope
        ? dbConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope))
        : dbConstituencies
    ),
    [dbConstituencies, constScope]
  );

  const isNationalAdmin = !currentUser?.constituency;
  const canDeleteAnnouncement = (a: Announcement): boolean => {
    if (isNationalAdmin) return true;
    return a.constituency === currentUser?.constituency;
  };
  const adminVisibleAnnouncements = useMemo(() => (
    isNationalAdmin
      ? announcements
      : announcements.filter((a) => a.postedByUsername && a.postedByUsername === currentUser?.username)
  ), [isNationalAdmin, announcements, currentUser?.username]);

  // Compiled flagged projects for the Admin Dashboard Audit Table (scoped automatically to Constituency Admins)
  const flaggedAuditRows = useMemo(
    () => compileFlaggedProjectsAudit(projects, flaggedProjectIds, dbConstituencies, reports),
    [projects, flaggedProjectIds, dbConstituencies, reports]
  );

  // Per-Admin-Tab incoming stage queues & stage handoff dispatcher
  const adminTabIncoming = useMemo(
    () =>
      computeAdminTabIncomingQueues({
        applications: allApplications,
        requests: allRequests,
        tenderBids: allTenderBids,
        constScope,
      }),
    [allApplications, allRequests, allTenderBids, constScope]
  );

  const openDepartmentReviewById = (
    targetId: string,
    preferredKind?: 'Application' | 'Request' | 'Tender'
  ) => {
    const cleanId = targetId.trim();
    const matchedApp = allApplications.find((a) => a.id === cleanId);
    const matchedReq = allRequests.find(
      (r) => r.id === cleanId || r.linkedProjectId === cleanId
    );
    const matchedBid = allTenderBids.find((b) => b.id === cleanId);

    if (preferredKind === 'Tender' && matchedBid) {
      setReviewModalRecord({ kind: 'tender', data: matchedBid });
      return;
    }
    if (preferredKind === 'Request' && matchedReq) {
      setReviewModalRecord({ kind: 'request', data: matchedReq });
      return;
    }
    if (preferredKind === 'Application' && matchedApp) {
      setReviewModalRecord({ kind: 'application', data: matchedApp });
      return;
    }

    if (matchedApp) {
      setReviewModalRecord({ kind: 'application', data: matchedApp });
    } else if (matchedReq) {
      setReviewModalRecord({ kind: 'request', data: matchedReq });
    } else if (matchedBid) {
      setReviewModalRecord({ kind: 'tender', data: matchedBid });
    } else {
      showToast(`Submission dossier "${cleanId}" was not found in active queue.`, 'info');
    }
  };

  const handleReviewIncomingItem = (item: AdminTabIncomingItem) => {
    if (!item.route.nextStage) {
      showToast(`${item.title} has already completed all sequential stages.`, 'info');
      return;
    }
    openDepartmentReviewById(
      item.id,
      item.kind === 'request'
        ? 'Request'
        : item.kind === 'application'
          ? 'Application'
          : 'Tender'
    );
  };

  const handleProcurementHandoffToTreasury = async (
    record: ReviewableWorkflowRecord,
    reviewEntry: DepartmentalReviewEntry
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = reviewEntry.reviewedBy || currentUser?.name || currentUser?.username || 'CDF Procurement Admin';
    const note = `${reviewEntry.meetingOrRefNo} — ${reviewEntry.remarks}`;

    if (record.kind === 'application') {
      const app = record.data;
      const updatedApp: Application = sanitizeForFirestore({
        ...app,
        departmentalReviews: appendDepartmentalReview(app.departmentalReviews, reviewEntry),
        stageUpdatedAt: today,
        stageHistory: appendStageHistory(
          app.stageHistory,
          resolveApplicationStage(app),
          actor,
          `Procurement dossier verified (${note}) — queued in Treasury 3-Gate Cashbook Release`,
          today
        ),
      });
      await setDoc(doc(db, 'applications', app.id), updatedApp, { merge: true });
      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Application' && t.sourceId === app.id
      );
      const cascade = buildApplicationStageCascade(updatedApp, dbConstituencies, existingTracker, actor, today);
      if (cascade.requisition) {
        cascade.requisition = {
          ...cascade.requisition,
          status: 'LA Payment',
          createdBy: actor,
        };
      }
      if (cascade.voucher && cascade.voucher.status === 'Paid') {
        cascade.voucher = { ...cascade.voucher, status: 'Pending CDFC' };
      }
      await syncCascadeBatch(cascade);
      const voucherId = cascade.voucher?.id || `PV-${app.id}`;
      setFocusedVoucherId(voucherId);
      setAdminSubTab('cashbook_vouchers');
      await logAdminAction(
        'update_application',
        app.id,
        app.applicantName,
        `Verified procurement (${reviewEntry.meetingOrRefNo}) & routed ${voucherId} to 3-Gate Treasury Cashbook Desk`,
        undefined,
        { constituency: app.constituency }
      );
      showToast(`Procurement verified for ${app.applicantName}. Complete Gates 1–3 & Cashbook Entry below to release funds.`, 'success');
      return;
    }

    if (record.kind === 'request') {
      const req = record.data;
      const updatedReq: ProjectRequest = sanitizeForFirestore({
        ...req,
        departmentalReviews: appendDepartmentalReview(req.departmentalReviews, reviewEntry),
        stageUpdatedAt: today,
        stageHistory: appendStageHistory(
          req.stageHistory,
          resolveRequestStage(req),
          actor,
          `PLGO & Procurement dossier verified (${note}) — queued in Treasury 3-Gate Cashbook Release`,
          today
        ),
      });
      await setDoc(doc(db, 'requests', req.id), updatedReq, { merge: true });
      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Request' && t.sourceId === req.id
      );
      const existingProj = allProjectsRef.current.find(
        (p) => p.id === (req.linkedProjectId || buildPromotedProjectId(req.id)) || p.sourceRequestId === req.id
      );
      const cascade = buildRequestStageCascade(updatedReq, dbConstituencies, existingTracker, existingProj, actor, today);
      if (cascade.requisition) {
        cascade.requisition = {
          ...cascade.requisition,
          status: 'LA Payment',
          createdBy: actor,
        };
      }
      if (cascade.voucher && cascade.voucher.status === 'Paid') {
        cascade.voucher = { ...cascade.voucher, status: 'Pending CDFC' };
      }
      await syncCascadeBatch(cascade);
      const voucherId = cascade.voucher?.id || `PV-${req.id}`;
      setFocusedVoucherId(voucherId);
      setAdminSubTab('cashbook_vouchers');
      await logAdminAction(
        'update_request',
        req.id,
        req.name,
        `Verified PLGO & Procurement (${reviewEntry.meetingOrRefNo}) & routed ${voucherId} to 3-Gate Treasury Cashbook Desk`,
        undefined,
        { constituency: req.constituency }
      );
      showToast(`PLGO & Procurement verified for ${req.name}. Complete Gates 1–3 & Cashbook Entry below to release funds.`, 'success');
      return;
    }

    const bid = record.data;
    const tenderAnn = announcements.find((a) => a.id === bid.tenderId);
    const updatedBid: ContractorTenderApplication = sanitizeForFirestore({
      ...bid,
      departmentalReviews: appendDepartmentalReview(bid.departmentalReviews, reviewEntry),
      stageUpdatedAt: today,
      stageHistory: appendStageHistory(
        bid.stageHistory,
        resolveTenderStage(bid),
        actor,
        `PLGO Award & Procurement verified (${note}) — queued 20% mobilization voucher in Treasury 3-Gate Cashbook`,
        today
      ),
    });
    await setDoc(doc(db, 'tender_applications', bid.id), updatedBid, { merge: true });
    const cascade = buildTenderStageCascade(
      updatedBid,
      tenderAnn,
      dbConstituencies,
      allProjectsRef.current,
      actor,
      today
    );
    if (cascade.requisition) {
      cascade.requisition = {
        ...cascade.requisition,
        status: 'LA Payment',
        createdBy: actor,
      };
    }
    if (cascade.voucher && cascade.voucher.status === 'Paid') {
      cascade.voucher = { ...cascade.voucher, status: 'Pending CDFC' };
    }
    await syncTenderCascadeBatch(cascade);
    const voucherId = cascade.voucher?.id || `PV-TND-${bid.id}`;
    setFocusedVoucherId(voucherId);
    setAdminSubTab('cashbook_vouchers');
    await logAdminAction(
      'update_tender_bid',
      bid.id,
      bid.companyName,
      `Verified PLGO contract award (${reviewEntry.meetingOrRefNo}) & routed ${voucherId} to 3-Gate Treasury Cashbook Desk`,
      undefined,
      { constituency: bid.constituency }
    );
    showToast(`Contract award verified for ${bid.companyName}. Complete Gates 1–3 & Cashbook Entry below to release mobilization funds.`, 'success');
  };

  // Flag system (persisted in localStorage AND synchronized with Firestore `projects/{id}.flagged`)
  const toggleFlag = async (id: string) => {
    const existing = allProjectsRef.current.find((p) => p.id === id);
    const isCurrentlyFlagged = flaggedProjectIdsRef.current.has(id) || existing?.flagged === true;
    const nextFlagged = !isCurrentlyFlagged;
    const nowIso = new Date().toISOString();

    const refNextFlags = new Set(flaggedProjectIdsRef.current);
    if (nextFlagged) {
      refNextFlags.add(id);
    } else {
      refNextFlags.delete(id);
    }
    flaggedProjectIdsRef.current = refNextFlags;
    allProjectsRef.current = allProjectsRef.current.map((item) =>
      item.id === id
        ? { ...item, flagged: nextFlagged, flaggedAt: nextFlagged ? nowIso : undefined }
        : item
    );

    setFlaggedProjectIds((prev) => {
      const next = new Set(prev);
      if (nextFlagged) {
        next.add(id);
      } else {
        next.delete(id);
      }
      try {
        localStorage.setItem('cdf_flagged_projects', JSON.stringify([...next]));
      } catch {}
      return next;
    });
    setAllProjects((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, flagged: nextFlagged, flaggedAt: nextFlagged ? nowIso : undefined }
          : item
      )
    );

    try {
      await setDoc(
        doc(db, 'projects', id),
        sanitizeForFirestore({
          ...(existing || {}),
          flagged: nextFlagged,
          flaggedAt: nextFlagged ? nowIso : undefined,
        }),
        { merge: true }
      );
      if (currentUser && existing) {
        await logAdminAction(
          'update_project',
          id,
          existing.name,
          nextFlagged ? `Flagged project "${existing.name}" for audit review` : `Cleared audit flag for "${existing.name}"`,
          undefined,
          { constituency: existing.constituency }
        );
      }
    } catch (err) {
      console.error('Failed to sync project flag status:', err);
    }
  };

  const handleClearProjectFlag = async (project: Project) => {
    const refNextFlags = new Set(flaggedProjectIdsRef.current);
    refNextFlags.delete(project.id);
    flaggedProjectIdsRef.current = refNextFlags;
    allProjectsRef.current = allProjectsRef.current.map((item) =>
      item.id === project.id ? { ...item, flagged: false, flaggedAt: undefined } : item
    );

    setFlaggedProjectIds((prev) => {
      const next = new Set(prev);
      next.delete(project.id);
      try {
        localStorage.setItem('cdf_flagged_projects', JSON.stringify([...next]));
      } catch {}
      return next;
    });
    setAllProjects((prev) =>
      prev.map((item) => (item.id === project.id ? { ...item, flagged: false, flaggedAt: undefined } : item))
    );

    try {
      await setDoc(
        doc(db, 'projects', project.id),
        sanitizeForFirestore({
          ...project,
          flagged: false,
          flaggedAt: undefined,
        }),
        { merge: true }
      );
      await logAdminAction(
        'update_project',
        project.id,
        project.name,
        `Cleared audit flag for "${project.name}"`,
        undefined,
        { constituency: project.constituency }
      );
      showToast(`Cleared audit flag for ${project.name}.`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Flag removed locally; Firestore sync failed.', 'error');
    }
  };

  const handleClearAllProjectFlags = async (projectsToClear: Project[]) => {
    if (projectsToClear.length === 0) return;
    const clearIds = new Set(projectsToClear.map((p) => p.id));
    flaggedProjectIdsRef.current = new Set([...flaggedProjectIdsRef.current].filter((id) => !clearIds.has(id)));
    allProjectsRef.current = allProjectsRef.current.map((item) =>
      clearIds.has(item.id) ? { ...item, flagged: false, flaggedAt: undefined } : item
    );

    setFlaggedProjectIds((prev) => {
      const next = new Set([...prev].filter((id) => !clearIds.has(id)));
      try {
        localStorage.setItem('cdf_flagged_projects', JSON.stringify([...next]));
      } catch {}
      return next;
    });
    setAllProjects((prev) =>
      prev.map((item) => (clearIds.has(item.id) ? { ...item, flagged: false, flaggedAt: undefined } : item))
    );

    try {
      const chunks = chunkArray(projectsToClear, 450);
      for (const chunk of chunks) {
        const batch = writeBatch(db);
        for (const p of chunk) {
          batch.update(doc(db, 'projects', p.id), { flagged: false, flaggedAt: null });
        }
        await batch.commit();
      }
      await logAdminAction(
        'update_project',
        projectsToClear.map((p) => p.id).slice(0, 5).join(','),
        `Cleared ${projectsToClear.length} Audit Flags`,
        `Cleared audit flags on ${projectsToClear.length} project(s) from Admin Dashboard`,
        undefined,
        { constituency: constScope || 'Multi-Constituency' }
      );
      showToast(`Cleared audit flags for ${projectsToClear.length} project(s).`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Flags cleared locally; Firestore batch update failed.', 'error');
    }
  };

  // Premium Guards
  const isPremiumUser = citizenAccount?.premium || currentUser;

  // ── SINGLE SOURCE OF TRUTH DASHBOARD SUMMARY (shared identically across Hero, Projects, Constituencies, Analytics & Admin) ──
  const dashboardSummary = useMemo(
    () => calculateDashboardSummary(scopedConstituencies, projects, reports, requests, applications),
    [scopedConstituencies, projects, reports, requests, applications]
  );

  const totalBudgetAllocated = dashboardSummary.totalProjectBudget;
  const totalFundsDisbursed = dashboardSummary.totalDisbursed;
  const disbursementRatio = dashboardSummary.disbursementRatioPct;
  const stalledCount = dashboardSummary.stalledCount;

  // ── CONSTITUENCY RANKING (derived directly from unified dashboardSummary) ──
  const constituencyRanking = dashboardSummary.constituencyMetrics;

  const sortedConstituencies = useMemo(() => {
    const q = deferredConstSearch.toLowerCase();
    const list = constituencyRanking.filter((c) => {
      const matchesSearch = !q || c.name.toLowerCase().includes(q) || c.mp.toLowerCase().includes(q);
      const matchesProv = !constProvince || c.province === constProvince;
      return matchesSearch && matchesProv;
    });
    if (constSortOrder === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (constSortOrder === 'spent') {
      return [...list].sort((a, b) => b.spent - a.spent);
    }
    return [...list].sort((a, b) => b.score - a.score);
  }, [constituencyRanking, deferredConstSearch, constProvince, constSortOrder]);

  const getLocalizedStatusLabel = useCallback((status: Project['status']) => {
    if (!isHomeTab || homeLang === 'en') return sLabel(status);
    if (status === 'planned') return th('filters.statusPlanned');
    if (status === 'ongoing') return th('filters.statusOngoing');
    if (status === 'stalled') return th('filters.statusStalled');
    return th('filters.statusComplete');
  }, [isHomeTab, homeLang, th]);

  const getLocalizedSectorLabel = useCallback((sector: string) => {
    if (!isHomeTab || homeLang === 'en') return sector;
    const map: Record<string, string> = {
      Education: th('filters.sectorEducation'),
      Health: th('filters.sectorHealth'),
      Roads: th('filters.sectorRoads'),
      Water: th('filters.sectorWater'),
      Agriculture: th('filters.sectorAgriculture'),
      Youth: th('filters.sectorYouth'),
    };
    return map[sector] || sector;
  }, [isHomeTab, homeLang, th]);

  const handleTranslateVisibleProjects = useCallback(async () => {
    if (homeLang === 'en' || translatingProjects) return;
    const existingMap = translatedProjectNames[homeLang] || {};
    const pendingItems = filteredProjects
      .filter((p) => !existingMap[p.id])
      .slice(0, 40)
      .map((p) => ({ id: p.id, text: p.name }));

    if (pendingItems.length === 0) {
      return;
    }

    const langMeta = ZAMBIAN_LANGUAGES.find((l) => l.code === homeLang);
    setTranslatingProjects(true);
    setTranslateError(null);
    try {
      if (!(await checkGeminiConfigured(API_BASE_URL))) {
        setTranslateError('Live language translation requires a server Gemini API key.');
        return;
      }
      const resp = await fetch(`${API_BASE_URL}/api/gemini/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: homeLang,
          languageName: langMeta?.label || homeLang,
          items: pendingItems,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok || !Array.isArray(data.translations)) {
        throw new Error(data?.error || 'Could not translate project titles right now.');
      }
      setTranslatedProjectNames((prev) => {
        const current = { ...(prev[homeLang] || {}) };
        for (const item of data.translations) {
          if (item && typeof item.id === 'string' && typeof item.text === 'string' && item.text.trim()) {
            current[item.id] = item.text.trim();
          }
        }
        return { ...prev, [homeLang]: current };
      });
    } catch (err: any) {
      setTranslateError(err?.message || 'Translation service unavailable.');
    } finally {
      setTranslatingProjects(false);
    }
  }, [homeLang, translatingProjects, translatedProjectNames, filteredProjects]);

  // Memoized map marker arrays so keystrokes never recreate Leaflet layers
  const projectMapMarkers = useMemo<MapMarkerItem[]>(() => filteredProjects.map((p) => {
    const coords = resolveProjectCoordinates(p);
    const m = calculateProjectMetrics(p);
    const displayName = isHomeTab && homeLang !== 'en'
      ? (translatedProjectNames[homeLang]?.[p.id] || p.name)
      : p.name;
    return {
      id: p.id,
      lat: coords.lat,
      lng: coords.lng,
      title: displayName,
      subtitle: `${p.constituency} • ${p.province}`,
      color: getProjectStatusColor(p.status),
      badge: getLocalizedStatusLabel(p.status),
      source: coords.source,
      details: [
        `${th('table.sector')}: ${getLocalizedSectorLabel(p.sector)} • MP: ${getProjectMp(p)}`,
        `${th('table.budgetLabel')}: ${zmw(m.budget)} • ${th('table.usedLabel')}: ${zmw(m.spent)} (${m.utilizationPct.toFixed(1)}%)`,
        `${th('summary.transparencyAvg')}: ${m.transparencyPct}%`,
      ],
      actionLabel: th('map.inspectAction'),
    };
  }), [filteredProjects, getProjectMp, isHomeTab, homeLang, translatedProjectNames, getLocalizedStatusLabel, getLocalizedSectorLabel, th]);

  const supportMarkers = useMemo<MapMarkerItem[]>(() => {
    const filteredMapApps = applications.filter(
      (a) => supportMapCategoryFilter === 'All' || a.category === supportMapCategoryFilter
    );
    return filteredMapApps.map((a) => {
      const coords = resolveApplicationCoordinates(a);
      const categoryDetail =
        a.category === 'Grant' && a.businessSector
          ? `Sector: ${a.businessSector}`
          : a.category === 'Bursary' && a.levelOfStudy
            ? `Study Level: ${a.levelOfStudy}`
            : a.category === 'Agricultural Support' && a.farmingType
              ? `Farming: ${a.farmingType}`
              : `Constituency: ${a.constituency}`;
      return {
        id: a.id,
        lat: coords.lat,
        lng: coords.lng,
        title: `${a.category} Application (${a.id})`,
        subtitle: `${a.constituency} Constituency • ${a.date}`,
        color: getApplicationCategoryColor(a.category),
        badge: a.status,
        source: coords.source,
        details: [
          categoryDetail,
          `Requested: ${a.amount ? zmw(Number(a.amount)) : 'Unspecified'}`,
        ],
      };
    });
  }, [applications, supportMapCategoryFilter]);

  const adminAppMarkers = useMemo<MapMarkerItem[]>(() => applications.map((app) => {
    const coords = resolveApplicationCoordinates(app);
    return {
      id: app.id,
      lat: coords.lat,
      lng: coords.lng,
      title: `${app.applicantName} (${app.id})`,
      subtitle: `${app.category} • ${app.constituency}`,
      color: getApplicationCategoryColor(app.category),
      badge: app.status,
      source: coords.source,
      details: [
        `NRC: ${app.nrc}`,
        `Requested: ${app.amount ? zmw(Number(app.amount)) : 'N/A'}`,
      ],
      actionLabel: 'Review Application',
    };
  }), [applications]);

  const selectedConstDetails = selectedConstName
    ? constituencyRanking.find(c => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(selectedConstName))
    : null;
  const selectedConstProjects = selectedConstName
    ? projects.filter(p => normalizeConstituencyKey(p.constituency) === normalizeConstituencyKey(selectedConstName))
    : [];

  const watchlistCount = watchlist.constituencies.length + watchlist.projectIds.length;

  const selectedConstStatutory = useMemo(() => {
    if (!selectedConstDetails) return null;
    return computeStatutoryCompliance(
      selectedConstDetails.name,
      selectedConstDetails.allocated,
      projects,
      applications
    );
  }, [selectedConstDetails, projects, applications]);

  const activeReportCardData = useMemo<ConstituencyReportCardInput | null>(() => {
    if (!reportCardTarget) return null;
    const today = new Date().toISOString().split('T')[0];

    if (reportCardTarget === 'NATIONAL') {
      const statutory = computeStatutoryCompliance(
        constScope,
        dashboardSummary.totalConstituencyAllocation,
        projects,
        applications
      );
      const topContractors = compileContractorScorecards(projects, announcements);
      return {
        scopeTitle: constScope ? `${constScope} Constituency` : 'Zambia National CDF Registry',
        subtitle: constScope
          ? `Constituency Accountability Snapshot (${dashboardSummary.constituenciesCount} constituency)`
          : `National Accountability Snapshot across ${dashboardSummary.constituenciesCount} Constituencies`,
        generatedDate: today,
        totalAllocation: dashboardSummary.totalConstituencyAllocation,
        totalProjectBudget: dashboardSummary.totalProjectBudget,
        totalDisbursed: dashboardSummary.totalDisbursed,
        remainingAllocation: dashboardSummary.totalAllocationRemaining,
        transparencyScorePct: dashboardSummary.avgConstituencyTransparencyPct,
        projects,
        reportsCount: dashboardSummary.reportsCount,
        requestsCount: dashboardSummary.requestsCount,
        statutory,
        topContractors,
      };
    }

    const constInfo = constituencyRanking.find(
      (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(reportCardTarget)
    );
    if (!constInfo) return null;

    const targetKey = normalizeConstituencyKey(constInfo.name);
    const scopedProjects = projects.filter((p) => normalizeConstituencyKey(p.constituency) === targetKey);
    const scopedReportsCount = reports.filter((r) => normalizeConstituencyKey(r.constituency) === targetKey).length;
    const scopedRequestsCount = requests.filter((r) => normalizeConstituencyKey(r.constituency) === targetKey).length;
    const statutory = computeStatutoryCompliance(constInfo.name, constInfo.allocated, projects, applications);
    const topContractors = compileContractorScorecards(scopedProjects, announcements);

    return {
      scopeTitle: `${constInfo.name} Constituency`,
      subtitle: `${constInfo.province} Province · MP: ${constInfo.mp}`,
      generatedDate: today,
      totalAllocation: constInfo.allocated,
      totalProjectBudget: constInfo.totalProjectBudget,
      totalDisbursed: constInfo.spent,
      remainingAllocation: constInfo.remaining,
      transparencyScorePct: constInfo.score,
      projects: scopedProjects,
      reportsCount: scopedReportsCount,
      requestsCount: scopedRequestsCount,
      statutory,
      topContractors,
    };
  }, [
    reportCardTarget,
    constScope,
    dashboardSummary,
    projects,
    applications,
    announcements,
    constituencyRanking,
    reports,
    requests,
  ]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex flex-col font-sans bg-bg text-ink selection:bg-pale">

      {/* TOPBAR */}
      <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 bg-forest rounded-lg flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4 text-emerald-200" />
            </div>
            <h1 className="font-serif font-bold text-base md:text-lg tracking-tight text-white whitespace-nowrap shrink-0">
              Zambia CDF Tracker
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {citizenAccount && (
              <button
                onClick={() => { setActiveTab('pricing'); setPricingStep(5); }}
                className="bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 text-emerald-400" />
                <span>{citizenAccount.name.split(' ')[0]}</span>
                {citizenAccount.premium && <Gem className="w-3 h-3 text-amber-400" />}
              </button>
            )}

            {currentUser ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 whitespace-nowrap">
                  <Shield className="w-3.5 h-3.5" />
                  <span>{currentUser.role}{currentUser.constituency ? ` · ${currentUser.constituency}` : ''}</span>
                </span>
                <button
                  onClick={handleSystemLogout}
                  className="text-slate-300 hover:text-white px-2.5 py-1.5 hover:bg-slate-800 rounded-lg transition-colors text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowLoginModal(true)}
                className="bg-forest hover:bg-leaf text-white font-semibold text-xs rounded-lg px-4 py-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowMobileNav(!showMobileNav)}
              aria-label={showMobileNav ? 'Hide navigation menu' : 'Show navigation menu'}
              aria-expanded={showMobileNav}
              className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {showMobileNav ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {appToast && (
          <motion.div
            key="app-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] max-w-md w-[92%] sm:w-auto px-4 py-2.5 rounded-lg shadow-lg border text-xs font-semibold flex items-center justify-between gap-3 ${
              appToast.type === 'success'
                ? 'bg-emerald-900 text-white border-emerald-700'
                : appToast.type === 'error'
                  ? 'bg-red-900 text-white border-red-700'
                  : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            <span>{appToast.message}</span>
            <button
              type="button"
              onClick={() => setAppToast(null)}
              className="text-white/75 hover:text-white cursor-pointer font-bold"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WORKSPACE TAB RAIL */}
      <nav
        aria-label="Primary portal sections"
        className={`bg-white border-b border-bo sticky top-16 z-40 transition-colors ${
          showMobileNav ? 'block' : 'hidden md:block'
        }`}
      >
        <div className="max-w-7xl mx-auto relative flex items-center">
          {canScrollTabsLeft && (
            <button
              type="button"
              onClick={() => scrollTabsBy(-220)}
              aria-label="Scroll navigation tabs left"
              className="shrink-0 px-2 py-3 bg-white border-r border-bo text-slate-600 hover:text-ink hover:bg-slate-50 transition-colors cursor-pointer z-10"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div
            ref={tabsScrollRef}
            onScroll={updateTabScrollButtons}
            className="flex-1 overflow-x-auto tab-scrollbar scroll-smooth"
          >
            <div className="px-3 md:px-6 flex flex-row items-center gap-1 min-w-max">
              <button
                data-tab-id="projects"
                onClick={() => setActiveTab('projects')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'projects'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Projects</span>
              </button>
              <button
                data-tab-id="constituencies"
                onClick={() => setActiveTab('constituencies')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'constituencies'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span>Constituencies</span>
              </button>
              <button
                data-tab-id="contractors"
                onClick={() => setActiveTab('contractors')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'contractors'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span>Contractors</span>
              </button>
              <button
                data-tab-id="analytics"
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'analytics'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Analytics</span>
              </button>
              <button
                data-tab-id="report"
                onClick={() => setActiveTab('report')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'report'
                    ? 'border-red-700 text-red-700 font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Report Misuse</span>
              </button>
              <button
                data-tab-id="requests"
                onClick={() => setActiveTab('requests')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'requests'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>Request Project</span>
              </button>
              <button
                data-tab-id="announcements"
                onClick={() => setActiveTab('announcements')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'announcements'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <Megaphone className="w-4 h-4 shrink-0" />
                <span>Announcements</span>
                {announcements.length > 0 && (
                  <span className="text-[11px] font-mono text-mu tabular-nums">({announcements.length})</span>
                )}
              </button>
              <button
                data-tab-id="support"
                onClick={() => setActiveTab('support')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'support'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <HandHeart className="w-4 h-4 shrink-0" />
                <span>Apply for Support</span>
              </button>
              <button
                data-tab-id="pricing"
                onClick={() => setActiveTab('pricing')}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'pricing'
                    ? 'border-forest text-forest font-semibold'
                    : 'border-transparent text-mu hover:text-ink font-medium'
                }`}
              >
                <Gem className="w-4 h-4 shrink-0" />
                <span>Pricing</span>
              </button>
              {currentUser && (
                <button
                  data-tab-id="admin"
                  onClick={() => setActiveTab('admin')}
                  className={`flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeTab === 'admin'
                      ? 'border-forest text-forest font-semibold'
                      : 'border-transparent text-mu hover:text-ink font-medium'
                  }`}
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Admin Dashboard</span>
                  {flaggedAuditRows.length > 0 && (
                    <span className="text-[11px] font-mono font-semibold text-red-700 tabular-nums">
                      ({flaggedAuditRows.length})
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
          {canScrollTabsRight && (
            <button
              type="button"
              onClick={() => scrollTabsBy(220)}
              aria-label="Scroll navigation tabs right"
              className="shrink-0 px-2 py-3 bg-white border-l border-bo text-slate-600 hover:text-ink hover:bg-slate-50 transition-colors cursor-pointer z-10"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </nav>

      {/* OFFLINE PWA, QUEUE SYNC, WATCHLIST & LOW-BANDWIDTH BAR */}
      <OfflineBandwidthToolbar
        isOnline={isOnline}
        lowBandwidth={lowBandwidthMode}
        onToggleLowBandwidth={handleToggleLowBandwidthMode}
        queuedCount={offlineQueue.length}
        syncingQueue={syncingOfflineQueue}
        onSyncQueue={() => void handleSyncOfflineQueue()}
        cachedAt={offlineCachedAt}
        watchlistCount={watchlistCount}
        onOpenWatchlist={() => setShowWatchlistModal(true)}
      />

      {/* HERO SECTION */}
      <section
        data-testid="hero-summary"
        className="bg-slate-900 text-white px-6 py-8 md:py-10 border-b border-slate-800"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-5"
          >
            <div className="shrink-0 w-40 sm:w-44 mx-auto sm:mx-0 bg-[#eeeeee] rounded-xl p-1.5 shadow-md ring-1 ring-white/15 transition-transform duration-200 hover:scale-[1.03]">
              <img
                src="/assets/aistudio/FB_IMG_1756303891967-300x231_f04c0d07.jpg"
                alt="Constituency Development Fund — Empowering People, Transforming Communities"
                width={300}
                height={231}
                className="w-full h-auto rounded-lg block object-contain"
              />
            </div>
            <div className="space-y-2.5 min-w-0 text-center sm:text-left">
              <p className="text-xs font-medium text-emerald-400 tracking-wide">
                {th('hero.kicker')}
              </p>
              <TypedHeroHeadline
                constScope={constScope}
                prefixText={th('hero.trackPrefix')}
                highlightText={th('hero.highlight')}
                connectorText={th('hero.connector')}
                liveSuffix={th('hero.liveSuffix')}
                possessiveSuffix={isHomeTab && homeLang !== 'en' ? '' : "'s"}
              />
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                {constScope
                  ? th('hero.scopedSubtitle', {
                      alloc: zmw(dashboardSummary.totalConstituencyAllocation),
                      constName: constScope,
                      count: dashboardSummary.constituenciesCount,
                      pct: dashboardSummary.avgConstituencyTransparencyPct,
                    })
                  : th('hero.nationalSubtitle', {
                      avg: zmw(dashboardSummary.avgConstituencyAllocation),
                      total: zmw(dashboardSummary.totalConstituencyAllocation),
                      count: dashboardSummary.constituenciesCount,
                      pct: dashboardSummary.avgConstituencyTransparencyPct,
                    })}
              </p>
            </div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 bg-slate-800/60 border border-slate-700/80 rounded-xl grid grid-cols-2 divide-x divide-y divide-slate-700/80 overflow-hidden"
          >
            <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-800/80">
              <span className="text-[11px] text-slate-400 block">{th('hero.totalDisbursed')}</span>
              <span className="font-mono font-semibold text-xl text-white tabular-nums block">{zmw(dashboardSummary.totalDisbursed)}</span>
              <span className="text-[11px] text-slate-400 block tabular-nums">
                {th('hero.ofBudgets', { amount: zmw(dashboardSummary.totalProjectBudget) })}
              </span>
            </div>
            <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-800/80">
              <span className="text-[11px] text-slate-400 block">{th('hero.totalProjects')}</span>
              <span className="font-mono font-semibold text-xl text-white tabular-nums block">{dashboardSummary.projectsCount}</span>
              <span className="text-[11px] text-slate-400 block tabular-nums">
                {th('hero.completeOngoing', { complete: dashboardSummary.completeCount, ongoing: dashboardSummary.ongoingCount })}
              </span>
            </div>
            <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-800/80">
              <span className="text-[11px] text-slate-400 block">{th('hero.disbursementRatio')}</span>
              <span className="font-mono font-semibold text-xl text-emerald-400 tabular-nums block">{dashboardSummary.disbursementRatioPct.toFixed(1)}%</span>
              <span className="text-[11px] text-slate-400 block tabular-nums">
                {th('hero.avgProjTransp', { pct: dashboardSummary.avgProjectTransparencyPct })}
              </span>
            </div>
            <div className="p-4 space-y-1 transition-colors duration-150 hover:bg-slate-800/80">
              <span className="text-[11px] text-slate-400 block">{th('hero.stalledProjects')}</span>
              <span className="font-mono font-semibold text-xl text-red-400 tabular-nums block">{dashboardSummary.stalledCount}</span>
              <span className="text-[11px] text-slate-400 block tabular-nums">
                {th('hero.reportsReqs', { reports: dashboardSummary.reportsCount, reqs: dashboardSummary.requestsCount })}
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* CORE CONTAINER */}
      <main className="max-w-6xl w-full mx-auto p-4 md:p-6 flex-grow">
        {/* TAB: PROJECTS */}
        {activeTab === 'projects' && (
          <div className="space-y-6 animate-tab-enter">
            {/* Home Tab Zambian Language Switcher */}
            <div
              data-testid="home-language-switcher"
              className="bg-white border border-bo rounded-xl px-4 py-3 flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink mr-1 whitespace-nowrap">
                    <Languages className="w-4 h-4 text-forest shrink-0" />
                    <span>{t('switcher.label')}:</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick Zambian language selection">
                    {ZAMBIAN_LANGUAGES.slice(0, 5).map((lang) => {
                      const active = homeLang === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => handleChangeHomeLanguage(lang.code)}
                          aria-pressed={active}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-forest text-white border-forest font-semibold'
                              : 'bg-slate-50 text-ink border-bo hover:bg-slate-100'
                          }`}
                        >
                          {lang.label}
                        </button>
                      );
                    })}
                  </div>
                  <select
                    aria-label="All Zambian languages"
                    value={homeLang}
                    onChange={(e) => handleChangeHomeLanguage(e.target.value as ZambianLanguageCode)}
                    className="px-2.5 py-1.5 rounded-lg border border-bo bg-white text-xs font-medium text-ink focus:outline-none focus:border-forest cursor-pointer"
                  >
                    {ZAMBIAN_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label} · {lang.region}
                      </option>
                    ))}
                  </select>
                </div>

                {homeLang !== 'en' && (() => {
                  const cachedMap = translatedProjectNames[homeLang] || {};
                  const allVisibleTranslated =
                    filteredProjects.length > 0 &&
                    filteredProjects.slice(0, 40).every((p) => Boolean(cachedMap[p.id]));
                  return (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleTranslateVisibleProjects}
                        disabled={translatingProjects || allVisibleTranslated || filteredProjects.length === 0}
                        className="px-3 py-1.5 rounded-lg border border-forest/30 bg-pale hover:bg-emerald-100/80 text-forest text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default whitespace-nowrap shrink-0"
                      >
                        {translatingProjects
                          ? t('switcher.translating')
                          : allVisibleTranslated
                            ? t('switcher.translated')
                            : t('switcher.translateProjects')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeHomeLanguage('en')}
                        className="px-2.5 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-mu hover:text-ink text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {t('switcher.resetEnglish')}
                      </button>
                    </div>
                  );
                })()}
              </div>
              {translateError && (
                <p className="text-xs text-red-700 font-medium">{translateError}</p>
              )}
            </div>

            <PortalGuideSection
              isAdminSignedIn={Boolean(currentUser)}
              constScope={constScope}
              openTendersCount={announcements.filter((a) => a.type === 'Tender' && a.tenderStatus !== 'Closed' && a.tenderStatus !== 'Awarded').length}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />

            <SynchronizedSummaryBar
              testId="projects-summary-bar"
              summary={dashboardSummary}
              constScope={constScope}
              filteredProjectsCount={filteredProjects.length}
              title={th('summary.title')}
              subtitle={th('summary.subtitle')}
              actionSlot={
                <button
                  type="button"
                  onClick={() => setReportCardTarget(constScope || 'NATIONAL')}
                  className="px-2.5 py-1 rounded-md border border-bo bg-slate-50 hover:bg-slate-100 text-ink font-semibold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 text-forest shrink-0" />
                  <span>{constScope ? 'Report Card' : 'National Report Card'}</span>
                </button>
              }
              labels={{
                showingFiltered: th('summary.showingFiltered', {
                  shown: filteredProjects.length,
                  total: dashboardSummary.projectsCount,
                }),
                scopeText: constScope
                  ? th('summary.scopedLabel', { name: constScope, count: dashboardSummary.constituenciesCount })
                  : th('summary.nationalLabel', { count: dashboardSummary.constituenciesCount }),
                cdfAllocation: th('summary.cdfAllocation'),
                constituencyUnit: `${dashboardSummary.constituenciesCount} ${
                  dashboardSummary.constituenciesCount === 1
                    ? th('summary.constituencyOne')
                    : th('summary.constituencyMany')
                }`,
                projectBudgets: th('summary.projectBudgets'),
                totalProjectsCount: th('summary.totalProjectsCount', { count: dashboardSummary.projectsCount }),
                totalDisbursed: th('summary.totalDisbursed'),
                pctOfBudgets: th('summary.pctOfBudgets', { pct: dashboardSummary.disbursementRatioPct.toFixed(1) }),
                allocationRemaining: th('summary.allocationRemaining'),
                pctAllocUsed: th('summary.pctAllocUsed', { pct: dashboardSummary.allocationUtilizationPct.toFixed(1) }),
                transparencyAvg: th('summary.transparencyAvg'),
                projConstAvg: th('summary.projConstAvg', {
                  proj: dashboardSummary.avgProjectTransparencyPct,
                  constPct: dashboardSummary.avgConstituencyTransparencyPct,
                }),
                completeOngoing: th('summary.completeOngoing', {
                  complete: dashboardSummary.completeCount,
                  ongoing: dashboardSummary.ongoingCount,
                }),
                stalledOversight: th('summary.stalledOversight'),
                stalledPlanned: th('summary.stalledPlanned', {
                  stalled: dashboardSummary.stalledCount,
                  planned: dashboardSummary.plannedCount,
                }),
                reportsReqs: th('summary.reportsReqs', {
                  reports: dashboardSummary.reportsCount,
                  acc: dashboardSummary.accReportsCount,
                  reqs: dashboardSummary.requestsCount,
                }),
              }}
            />

            {/* Filter controls */}
            <div className="bg-white border border-bo rounded-xl p-4 flex flex-wrap gap-3 items-center justify-between">
              <div className="flex flex-wrap gap-2.5 flex-grow">
                <div className="relative flex-grow max-w-sm">
                  <Search className="w-4 h-4 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={th('filters.searchPlaceholder')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 border border-bo rounded-lg text-sm focus:outline-none focus:border-forest"
                  />
                </div>
                <select
                  value={filterProvince}
                  onChange={(e) => setFilterProvince(e.target.value)}
                  className="px-3 py-2 border border-bo rounded-lg text-sm focus:outline-none focus:border-forest bg-white"
                >
                  <option value="">{th('filters.allProvinces')}</option>
                  {['Lusaka', 'Copperbelt', 'Eastern', 'Southern', 'Central', 'Northern', 'Western', 'North-Western', 'Luapula', 'Muchinga'].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 border border-bo rounded-lg text-sm focus:outline-none focus:border-forest bg-white"
                >
                  <option value="">{th('filters.allStatuses')}</option>
                  <option value="planned">{th('filters.statusPlanned')}</option>
                  <option value="ongoing">{th('filters.statusOngoing')}</option>
                  <option value="stalled">{th('filters.statusStalled')}</option>
                  <option value="complete">{th('filters.statusComplete')}</option>
                </select>
                <select
                  value={filterSector}
                  onChange={(e) => setFilterSector(e.target.value)}
                  className="px-3 py-2 border border-bo rounded-lg text-sm focus:outline-none focus:border-forest bg-white"
                >
                  <option value="">{th('filters.allSectors')}</option>
                  {['Education', 'Health', 'Roads', 'Water', 'Agriculture', 'Youth'].map((s) => (
                    <option key={s} value={s}>{getLocalizedSectorLabel(s)}</option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => expCSV(filteredProjects, getProjectMp)}
                className="bg-white border border-bo hover:bg-slate-50 text-ink px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-mu" />
                <span>{th('filters.exportCsv')}</span>
              </button>
            </div>

            {/* Interactive Geospatial Map of Filtered Projects */}
            {(() => {
              const exactGpsCount = projectMapMarkers.filter((m) => m.source === 'gps').length;

              return (
                <div className="bg-white border border-bo rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-bo flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="font-serif font-bold text-base flex items-center gap-2 text-ink">
                        <MapPin className="w-4 h-4 text-forest shrink-0" />
                        <span>{th('map.title')}</span>
                        <span className="text-xs font-sans font-normal text-mu tabular-nums">
                          · {th('map.pinned', { count: projectMapMarkers.length })}
                          {exactGpsCount > 0 ? th('map.gpsNote', { gps: exactGpsCount }) : ''}
                        </span>
                      </h3>
                      <p className="text-xs text-mu">
                        {th('map.subtitle')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" /> {th('filters.statusComplete')}</span>
                        <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-600 inline-block" /> {th('filters.statusOngoing')}</span>
                        <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-600 inline-block" /> {th('filters.statusStalled')}</span>
                        <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> {th('filters.statusPlanned')}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowProjectsMap((v) => !v)}
                        className="bg-white border border-bo hover:bg-slate-50 text-ink px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                      >
                        {showProjectsMap ? th('map.hideMap') : th('map.showMap')}
                      </button>
                    </div>
                  </div>
                  {showProjectsMap && (
                    <div className="p-3 bg-white">
                      <LocationMap
                        testId="projects-map"
                        heightClass="h-[360px]"
                        markers={projectMapMarkers}
                        onMarkerAction={(projId) => {
                          const found = filteredProjects.find((item) => item.id === projId);
                          if (found) setSelectedProject(found);
                        }}
                        emptyMessage={th('map.emptyMessage')}
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Main project register table */}
            <div className="bg-white border border-bo rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-bo flex justify-between items-center flex-wrap gap-3">
                <div>
                  <h3 className="font-serif font-bold text-base text-ink">
                    {th('table.title')}
                  </h3>
                  <p className="text-xs text-mu mt-0.5">
                    {th('table.subtitle')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {compareProjectIds.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCompareProjectIds([])}
                        className="px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-mu hover:text-ink text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                      >
                        {th('table.clear', { count: compareProjectIds.length })}
                      </button>
                      <button
                        type="button"
                        disabled={compareProjectIds.length !== 2}
                        onClick={() => setShowCompareModal(true)}
                        className="px-3.5 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        {compareProjectIds.length === 2 ? th('table.compareSelected') : th('table.pickMore')}
                      </button>
                    </div>
                  )}
                  <span className="text-xs text-mu font-mono tabular-nums">{th('table.projectsCount', { count: filteredProjects.length })}</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-bo text-mu text-[11px] font-semibold">
                      <th className="py-3 pl-4 pr-2 w-12 text-center">{th('table.compare')}</th>
                      <th className="py-3 px-4">{th('table.projectDetails')}</th>
                      <th className="py-3 px-4">{th('table.constituency')}</th>
                      <th className="py-3 px-4">{th('table.sector')}</th>
                      <th className="py-3 px-4">{th('table.budgetFunds')}</th>
                      <th className="py-3 px-4">{th('table.utilizationTransp')}</th>
                      <th className="py-3 px-4">{th('table.status')}</th>
                      <th className="py-3 px-4 text-center">{th('table.flag')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProjects.length > 0 ? (
                      filteredProjects.map((p) => {
                        const m = calculateProjectMetrics(p);
                        const isSelectedForCompare = compareProjectIds.includes(p.id);
                        const selectionFull = compareProjectIds.length >= 2 && !isSelectedForCompare;
                        const displayProjectName = homeLang !== 'en'
                          ? (translatedProjectNames[homeLang]?.[p.id] || p.name)
                          : p.name;
                        return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedProject(p)}
                          className={`border-b border-bo transition-colors cursor-pointer ${
                            isSelectedForCompare ? 'bg-pale/70 hover:bg-pale' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td
                            className="py-3.5 pl-4 pr-2 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <label
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg hover:bg-slate-100 cursor-pointer"
                              title={selectionFull ? 'Uncheck one project to select another (max 2)' : `Select ${p.name} for side-by-side comparison`}
                            >
                              <input
                                type="checkbox"
                                aria-label={`Compare ${p.name}`}
                                checked={isSelectedForCompare}
                                disabled={selectionFull}
                                onChange={() =>
                                  setCompareProjectIds((prev) => toggleProjectSelection(prev, p.id, 2))
                                }
                                className="w-4 h-4 rounded border-slate-300 accent-forest cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              />
                            </label>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-sm text-ink">{displayProjectName}</div>
                            <div className="text-xs text-mu mt-0.5">
                              {getProjectMp(p)}
                              {m.latestContractor ? ` · ${m.latestContractor}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-sm">
                            <div className="font-medium text-ink">{p.constituency}</div>
                            <div className="text-xs text-mu">{p.province}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-xs font-medium text-slate-700">
                              {getLocalizedSectorLabel(p.sector)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                            <div className="font-semibold text-ink">{th('table.budgetLabel')}: {zmw(m.budget)}</div>
                            <div className="text-emerald-700 mt-0.5">{th('table.usedLabel')}: {zmw(m.spent)}</div>
                            <div className={m.overBudget ? 'text-red-700 font-semibold' : 'text-mu'}>
                              {m.overBudget ? `${th('table.overByLabel')} ${zmw(m.overBudgetAmount)}` : `${th('table.remLabel')}: ${zmw(m.remaining)}`}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="w-24 bg-slate-100 rounded-full h-1.5 overflow-hidden mb-1.5">
                              <div
                                className="h-full rounded-full transition-[width] duration-500 ease-out"
                                style={{
                                  width: `${m.pct}%`,
                                  backgroundColor: p.status === 'stalled' || m.overBudget ? '#dc2626' : p.status === 'complete' ? '#059669' : '#0284c7',
                                }}
                              ></div>
                            </div>
                            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                              <span className={m.overBudget ? 'text-red-700 font-semibold' : 'text-mu'}>
                                {m.utilizationPct.toFixed(1)}%
                              </span>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className={`font-semibold ${
                                m.transparencyPct >= 75 ? 'text-emerald-700' :
                                m.transparencyPct >= 45 ? 'text-amber-700' : 'text-red-700'
                              }`}>{m.transparencyPct}{th('table.transpSuffix')}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`text-[11px] px-2 py-0.5 rounded-md whitespace-nowrap inline-block ${sClass(p.status)}`}>
                              {getLocalizedStatusLabel(p.status)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {(() => {
                              const isFlagged = flaggedProjectIds.has(p.id) || p.flagged === true;
                              return (
                                <button
                                  type="button"
                                  aria-label={`Flag ${p.name} for audit`}
                                  aria-pressed={isFlagged}
                                  title={isFlagged ? 'Flagged for Admin Audit — click to unflag' : 'Flag project for Admin Audit'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFlag(p.id);
                                  }}
                                  className={`p-2 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center ${
                                    isFlagged ? 'bg-red-50 text-red-700 ring-1 ring-red-200' : 'text-mu hover:bg-slate-100 hover:text-ink'
                                  }`}
                                >
                                  <Flag className="w-4 h-4" fill={isFlagged ? 'currentColor' : 'none'} />
                                </button>
                              );
                            })()}
                          </td>
                        </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={8} className="text-center py-10 text-mu text-sm">
                          {th('table.emptyTitle')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {compareProjectIds.length > 0 && (() => {
              const selectedItems = compareProjectIds
                .map((id) => allProjects.find((item) => item.id === id))
                .filter((item): item is Project => Boolean(item));
              if (selectedItems.length === 0) return null;
              return (
                <div
                  data-testid="project-compare-bar"
                  className="sticky bottom-3 z-40 max-w-3xl mx-auto bg-slate-900 text-white border border-slate-700 rounded-xl shadow-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 animate-modal-panel"
                >
                  <div className="text-xs flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-indigo-300 shrink-0 tabular-nums">
                      {selectedItems.length}/2 Selected
                    </span>
                    <span className="text-slate-300 truncate">
                      {selectedItems.map((p) => p.name).join(' vs ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 ml-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => setCompareProjectIds([])}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={selectedItems.length !== 2}
                      onClick={() => setShowCompareModal(true)}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      Compare Side-by-Side
                    </button>
                  </div>
                </div>
              );
            })()}

            {renderLiveTransparencyFeed(true)}
          </div>
        )}

        {/* TAB: CONSTITUENCIES */}
        {activeTab === 'constituencies' && (
          <div className="space-y-6 animate-tab-enter">
            <SynchronizedSummaryBar
              testId="constituencies-summary-bar"
              summary={dashboardSummary}
              constScope={constScope}
              title="Constituencies Allocation & Accountability Summary"
              subtitle="All constituency totals reconcile 1:1 with Projects, Analytics Insights, and Admin System Data."
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Ranking List */}
              <div className="lg:col-span-6 space-y-4">
                <div className="bg-white border border-bo rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    placeholder="Search constituency or MP..."
                    value={constSearchQuery}
                    onChange={(e) => setConstSearchQuery(e.target.value)}
                    className="px-3.5 py-1.5 border border-bo rounded-xl text-sm focus:outline-none focus:border-leaf flex-grow"
                  />
                  <select
                    value={constProvince}
                    onChange={(e) => setConstProvince(e.target.value)}
                    className="px-3 py-1.5 border border-bo rounded-xl text-sm focus:outline-none focus:border-leaf"
                  >
                    <option value="">All Provinces</option>
                    {['Central', 'Copperbelt', 'Eastern', 'Luapula', 'Lusaka', 'Muchinga', 'Northern', 'North-Western', 'Southern', 'Western'].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <select
                    value={constSortOrder}
                    onChange={(e) => setConstSortOrder(e.target.value as any)}
                    className="px-3 py-1.5 border border-bo rounded-xl text-sm focus:outline-none focus:border-leaf"
                  >
                    <option value="score">Sort: Transparency</option>
                    <option value="name">Sort: Name</option>
                    <option value="spent">Sort: Spending</option>
                  </select>
                </div>

                <div className="bg-white border border-bo rounded-2xl overflow-hidden shadow-sm max-h-[600px] overflow-y-auto">
                  <div className="px-4 py-3 bg-bg/40 border-b border-bo font-serif font-bold text-sm flex items-center justify-between">
                    <span>Constituencies Transparency Index</span>
                    <span className="text-xs font-sans font-semibold text-mu tabular-nums">{sortedConstituencies.length} shown</span>
                  </div>
                  <div className="divide-y divide-bo/60">
                    {sortedConstituencies.map((c) => {
                      const scoreColor = c.score >= 80 ? 'text-green-600' : c.score >= 60 ? 'text-amber-500' : 'text-red-600';
                      const isSelected = selectedConstName === c.name;
                      return (
                        <div
                          key={`${c.name}-${c.province}`}
                          onClick={() => setSelectedConstName(c.name)}
                          className={`p-4 flex justify-between items-center transition-colors cursor-pointer ${
                            isSelected ? 'bg-pale/70 ring-1 ring-inset ring-emerald-200' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="space-y-1 min-w-0 pr-3">
                            <h4 className="font-semibold text-sm text-ink">{c.name}</h4>
                            <p className="text-xs text-mu">
                              {c.province} · MP: {c.mp}
                            </p>
                            <p className="text-xs font-mono text-forest tabular-nums">
                              {c.projectsCount} Projects ({zmw(c.totalProjectBudget)}) · {zmw(c.spent)} disbursed ({c.disbursementRatioPct.toFixed(1)}%) · {zmw(c.remaining)} left
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`font-mono font-bold text-lg block tabular-nums ${scoreColor}`}>
                              {c.score}%
                            </span>
                            <span className="text-[11px] text-mu block">transparency</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Constituency Detail Panel */}
              <div className="lg:col-span-6 bg-white border border-bo rounded-xl p-6 space-y-6 min-h-[300px]">
                {selectedConstDetails ? (
                  <>
                    <div className="border-b border-bo pb-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-medium text-forest block">Constituency Profile</span>
                        <h3 className="font-serif font-bold text-xl text-ink mt-0.5">{selectedConstDetails.name}</h3>
                        <p className="text-xs text-mu mt-0.5">{selectedConstDetails.province} Province · MP: {selectedConstDetails.mp}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {(() => {
                          const isFollowing = watchlist.constituencies.some(
                            (c) => normalizeConstituencyKey(c) === normalizeConstituencyKey(selectedConstDetails.name)
                          );
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                setWatchlist((prev) =>
                                  toggleWatchedConstituency(prev, selectedConstDetails.name)
                                )
                              }
                              aria-pressed={isFollowing}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                isFollowing
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'bg-slate-50 border-bo text-ink hover:bg-slate-100'
                              }`}
                            >
                              <Bell className="w-3.5 h-3.5 shrink-0" />
                              <span>{isFollowing ? 'Following' : 'Follow'}</span>
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => setReportCardTarget(selectedConstDetails.name)}
                          className="px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-50 text-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                        >
                          <FileText className="w-3.5 h-3.5 text-forest shrink-0" />
                          <span>Report Card</span>
                        </button>
                      </div>
                    </div>

                    <div className="border border-bo rounded-xl divide-y divide-bo overflow-hidden bg-slate-50/40">
                      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-bo">
                        <div className="p-3 space-y-0.5">
                          <span className="text-[11px] text-mu block">CDF Allocation</span>
                          <span className="font-mono font-semibold text-sm text-ink tabular-nums block">{zmw(selectedConstDetails.allocated)}</span>
                          <span className="text-[11px] text-mu block tabular-nums">Budgets: {zmw(selectedConstDetails.totalProjectBudget)}</span>
                        </div>
                        <div className="p-3 space-y-0.5">
                          <span className="text-[11px] text-mu block">Total Disbursed</span>
                          <span className="font-mono font-semibold text-sm text-emerald-700 tabular-nums block">{zmw(selectedConstDetails.spent)}</span>
                          <span className="text-[11px] text-mu block tabular-nums">{selectedConstDetails.disbursementRatioPct.toFixed(1)}% used</span>
                        </div>
                        <div className="p-3 space-y-0.5">
                          <span className="text-[11px] text-mu block">Alloc Remaining</span>
                          <span className="font-mono font-semibold text-sm text-amber-700 tabular-nums block">{zmw(selectedConstDetails.remaining)}</span>
                          <span className="text-[11px] text-mu block tabular-nums">{selectedConstDetails.allocationUtilizationPct.toFixed(1)}% alloc used</span>
                        </div>
                        <div className="p-3 space-y-0.5">
                          <span className="text-[11px] text-mu block">Projects Total</span>
                          <span className="font-mono font-semibold text-sm text-ink tabular-nums block">{selectedConstDetails.projectsCount}</span>
                          <span className="text-[11px] text-mu block">in registry</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-4 divide-x divide-bo bg-white text-center">
                        <div className="p-2.5">
                          <span className="text-[11px] text-mu block">Complete</span>
                          <span className="font-mono font-semibold text-sm text-emerald-700 tabular-nums">{selectedConstDetails.completeCount ?? 0}</span>
                        </div>
                        <div className="p-2.5">
                          <span className="text-[11px] text-mu block">Ongoing</span>
                          <span className="font-mono font-semibold text-sm text-sky-700 tabular-nums">{selectedConstDetails.ongoingCount ?? 0}</span>
                        </div>
                        <div className="p-2.5">
                          <span className="text-[11px] text-mu block">Planned</span>
                          <span className="font-mono font-semibold text-sm text-slate-700 tabular-nums">{selectedConstDetails.plannedCount ?? 0}</span>
                        </div>
                        <div className="p-2.5">
                          <span className="text-[11px] text-mu block">Stalled</span>
                          <span className="font-mono font-semibold text-sm text-red-700 tabular-nums">{selectedConstDetails.stalledCount ?? 0}</span>
                        </div>
                      </div>
                    </div>

                    {/* Transparency score bar */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-medium text-ink">Auto-Calculated Transparency Score</span>
                        <span className={`text-sm font-mono font-bold tabular-nums ${selectedConstDetails.score >= 80 ? 'text-emerald-700' : selectedConstDetails.score >= 60 ? 'text-amber-600' : 'text-red-700'}`}>{selectedConstDetails.score}%</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-2 rounded-full transition-[width] duration-500 ease-out ${selectedConstDetails.score >= 80 ? 'bg-emerald-600' : selectedConstDetails.score >= 60 ? 'bg-amber-500' : 'bg-red-600'}`}
                          style={{ width: `${selectedConstDetails.score}%` }}
                        />
                      </div>
                      <p className="text-xs text-mu">Synchronized directly with Project Maintenance Registry entries (funds used vs budget, daily material/contractor/receipt logs, stalled/over-budget adjustments, and whistleblower reports).</p>
                    </div>

                    {/* Reports summary */}
                    {(selectedConstDetails.reportCount ?? 0) > 0 && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-xs text-red-900 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                        <span><strong>{selectedConstDetails.reportCount} whistleblower report(s)</strong> have been filed for this constituency and factored into the transparency score.</span>
                      </div>
                    )}

                    {/* CDF Act 60 / 20 / 20 Statutory Split & Sector Equity Monitor */}
                    {selectedConstStatutory && (
                      <div
                        data-testid="constituency-statutory-panel"
                        className="border-t border-bo pt-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="font-serif font-bold text-sm text-ink flex items-center gap-1.5">
                              <Scale className="w-4 h-4 text-forest shrink-0" />
                              <span>CDF Act 60 / 20 / 20 Statutory Split &amp; Sector Equity</span>
                            </h4>
                            <p className="text-[11px] text-mu mt-0.5">{selectedConstStatutory.complianceNote}</p>
                          </div>
                          <span
                            className={`text-xs font-mono font-semibold whitespace-nowrap ${
                              selectedConstStatutory.complianceStatus === 'Balanced'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {selectedConstStatutory.complianceStatus}
                          </span>
                        </div>

                        <div className="space-y-3">
                          {selectedConstStatutory.pillars.map((pillar) => (
                            <div key={pillar.key} className="space-y-1">
                              <div className="flex flex-wrap justify-between items-baseline gap-2 text-xs">
                                <span className="font-medium text-ink">{pillar.label}</span>
                                <span className="font-mono text-[11px] text-mu tabular-nums">
                                  {pillar.actualSharePct}% ({zmw(pillar.committedAmount)}) · Target {pillar.targetPct}% ({zmw(pillar.targetAmount)})
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-[width] duration-300 ${
                                    pillar.key === 'communityProjects'
                                      ? 'bg-emerald-600'
                                      : pillar.key === 'empowerment'
                                        ? 'bg-sky-600'
                                        : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${Math.min(100, pillar.actualSharePct)}%` }}
                                />
                              </div>
                              {pillar.key === 'communityProjects' && (
                                <p className="text-[10px] text-mu font-mono tabular-nums">
                                  Includes 5% ring-fenced Disaster Contingency reserve: {zmw(selectedConstStatutory.disasterReserveTargetAmount)}
                                </p>
                              )}
                              {pillar.key === 'empowerment' && (
                                <p className="text-[10px] text-mu font-mono tabular-nums">
                                  MLGRD Sub-Split: 40% Non-Repayable Grants ({zmw(selectedConstStatutory.empowermentSubSplit.grantsTargetAmount)}) · 60% Soft Loans ({zmw(selectedConstStatutory.empowermentSubSplit.loansTargetAmount)} @ 5% p.a.)
                                </p>
                              )}
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-ink">6-Sector Coverage Check</span>
                            <span className="text-mu tabular-nums">
                              {selectedConstStatutory.missingSectors.length === 0
                                ? 'All 6 core sectors covered'
                                : `Gaps: ${selectedConstStatutory.missingSectors.join(', ')}`}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                            {selectedConstStatutory.sectorDistribution.map((sec) => (
                              <div
                                key={sec.sector}
                                className={`px-2 py-1.5 rounded-md border text-center tabular-nums ${
                                  sec.projectsCount === 0
                                    ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                                    : 'bg-slate-50 border-bo text-ink'
                                }`}
                              >
                                <span className="block font-medium truncate">{sec.sector}</span>
                                <span className="font-mono font-semibold">{sec.projectsCount}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <h4 className="font-serif font-bold text-sm mb-3 text-ink">Linked CDF Projects</h4>
                      {selectedConstProjects.length > 0 ? (
                        <div className="divide-y divide-bo border border-bo rounded-lg max-h-[260px] overflow-y-auto">
                          {selectedConstProjects.map((p) => {
                            const pm = calculateProjectMetrics(p);
                            return (
                            <div
                              key={p.id}
                              onClick={() => setSelectedProject(p)}
                              className="p-3.5 hover:bg-slate-50 flex justify-between items-center gap-3 transition-colors cursor-pointer"
                            >
                              <div className="min-w-0 flex-grow">
                                <h5 className="font-semibold text-xs text-ink truncate">{p.name}</h5>
                                <div className="text-xs text-mu mt-0.5 tabular-nums">
                                  <span>{p.sector}</span>
                                  <span aria-hidden="true"> · </span>
                                  <span className="font-mono">Budget {zmw(pm.budget)} · Used {zmw(pm.spent)} ({pm.utilizationPct.toFixed(1)}%)</span>
                                </div>
                              </div>
                              <div className="text-right shrink-0 space-y-1">
                                <span className="font-mono text-xs block font-semibold text-ink tabular-nums">{pm.transparencyPct}% transp</span>
                                <span className={`text-[11px] px-2 py-0.5 rounded-md inline-block ${sClass(p.status)}`}>
                                  {sLabel(p.status)}
                                </span>
                              </div>
                            </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-mu italic">No projects recorded in our firestore registries.</p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center py-16 text-mu">
                    <MapPin className="w-10 h-10 text-bo mb-2" />
                    <p className="text-sm font-medium">Select a constituency on the left to inspect allocations, MP credentials, and real-time ledger audits.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: CONTRACTORS SCORECARD */}
        {activeTab === 'contractors' && (
          <div className="space-y-6 animate-tab-enter">
            <ContractorScorecardPanel
              projects={projects}
              announcements={announcements}
              tenderBids={tenderBids}
              initialSearch={contractorFilterSearch}
              onSelectProject={(proj) => setSelectedProject(proj)}
              onPreviewAttachment={(att) => setPreviewAttachment(att)}
            />
          </div>
        )}

        {/* TAB: ANALYTICS */}
        {activeTab === 'analytics' && (
          <div className="space-y-6 animate-tab-enter">
            {!isPremiumUser ? (
              <div className="bg-white border border-bo rounded-xl p-10 text-center flex flex-col items-center justify-center max-w-lg mx-auto space-y-4">
                <Lock className="w-10 h-10 text-amber-600" />
                <h3 className="font-serif font-bold text-xl text-ink">AI Analytics Studio</h3>
                <p className="text-sm text-mu leading-relaxed">
                  Ask questions in natural language, generate verified custom tables, ranked scorecards, executive briefings, and forensic audit ledgers grounded on live CDF data.
                </p>
                <button
                  onClick={() => setActiveTab('pricing')}
                  className="bg-forest hover:bg-leaf text-white font-semibold text-xs rounded-lg px-5 py-2.5 transition-colors cursor-pointer"
                >
                  View Membership Plans
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <SynchronizedSummaryBar
                  testId="analytics-summary-bar"
                  summary={dashboardSummary}
                  constScope={constScope}
                  title="Live Analytics & Insights Benchmarks"
                  subtitle="Synchronized national and constituency totals powering every AI analysis and representation below."
                />

                <AnalyticsAiStudio
                  scope={{
                    projects,
                    constituencies: scopedConstituencies,
                    reports,
                    requests,
                    applications,
                    summary: dashboardSummary,
                    constScope,
                  }}
                  apiBaseUrl={API_BASE_URL}
                  onSelectProject={(projectId) => {
                    const match =
                      projects.find((p) => p.id.toUpperCase() === projectId.toUpperCase()) ||
                      allProjects.find((p) => p.id.toUpperCase() === projectId.toUpperCase());
                    if (match) setSelectedProject(match);
                  }}
                  onSelectConstituency={(name) => {
                    setConstSearchQuery(name);
                    setActiveTab('constituencies');
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB: REPORT MISUSE */}
        {activeTab === 'report' && (
          <div className="space-y-6 animate-tab-enter">
            {!isPremiumUser ? (
              <div className="bg-white border border-bo rounded-xl p-10 text-center flex flex-col items-center justify-center max-w-lg mx-auto space-y-4">
                <Shield className="w-10 h-10 text-red-700" />
                <h3 className="font-serif font-bold text-xl text-ink">Anonymous Whistleblowing</h3>
                <p className="text-sm text-mu leading-relaxed">Filing reports and dispatching tender irregularities directly to the Anti-Corruption Commission (ACC) requires Premium access to ensure verification and prevent spam.</p>
                <button
                  onClick={() => setActiveTab('pricing')}
                  className="bg-red-700 hover:bg-red-800 text-white font-semibold text-xs rounded-lg px-5 py-2.5 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock Secure Tools</span>
                </button>
              </div>
            ) : (
              <ReportMisuseSection
                constituencies={dbConstituencies}
                onSubmitReport={handleSubmitReportPayload}
                onPreviewPhoto={(dataUrl) =>
                  setPreviewAttachment({
                    id: 'DRAFT-PHOTO',
                    name: 'Evidence Photo Preview',
                    type: 'image/jpeg',
                    dataUrl,
                    uploadedAt: new Date().toISOString(),
                  })
                }
              />
            )}
          </div>
        )}

        {/* TAB: REQUEST PROJECT */}
        {activeTab === 'requests' && (
          <div className="space-y-6 animate-tab-enter">
            {!isPremiumUser ? (
              <div className="bg-white border border-bo rounded-xl p-10 text-center flex flex-col items-center justify-center max-w-lg mx-auto space-y-4">
                <Lightbulb className="w-10 h-10 text-forest" />
                <h3 className="font-serif font-bold text-xl text-ink">Community Requests Vault</h3>
                <p className="text-sm text-mu leading-relaxed">Filing community suggestions, estimated costs, and tracking approval milestones through the active registry is restricted to Premium citizens and administrative staff.</p>
                <button
                  onClick={() => setActiveTab('pricing')}
                  className="bg-forest hover:bg-leaf text-white font-semibold text-xs rounded-lg px-5 py-2.5 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock Secure Tools</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-8 bg-white border border-bo rounded-xl p-6 space-y-4">
                  <div className="border-b border-bo pb-3.5 space-y-2">
                    <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
                      <Lightbulb className="w-5 h-5 text-forest" />
                      <span>Request Community Project</span>
                    </h3>
                    <p className="text-xs text-mu">
                      Submit public infrastructure proposals (school blocks, boreholes, clinics, bridges, markets). The Intake Desk notifies you by email whether your request is Approved or Rejected; approved projects then move through WDC &amp; Appraisals, Requisitions, Cashbook Release, and Contracts before appearing live in Projects &amp; Constituency pages.
                    </p>
                    <p className="text-[11px] text-slate-600 bg-slate-50 border border-bo/70 rounded-lg px-3 py-1.5">
                      Looking for personal financial aid (Grants, Loans, Bursaries, or Farm Inputs)? Use the <strong>Support</strong> tab. Contractors bid on published tenders inside <strong>Announcements</strong>.
                    </p>
                  </div>

                  <form onSubmit={handleSubmitRequest} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs text-mu font-semibold block">Proposed Project Name *</label>
                        <input
                          type="text"
                          placeholder="e.g. Ward 4 Bridge Reconstruction"
                          value={reqName}
                          onChange={(e) => setReqName(e.target.value)}
                          className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-mu font-semibold block">Target Constituency *</label>
                        <select
                          value={reqConst}
                          onChange={(e) => setReqConst(e.target.value)}
                          className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                        >
                          {dbConstituencies.map((c) => (
                            <option key={`${c.name}-${c.province}`} value={c.name}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs text-mu font-semibold block">Estimated Allocation Budget (ZMW)</label>
                        <input
                          type="number"
                          placeholder="e.g. 1200000"
                          value={reqCost}
                          onChange={(e) => setReqCost(e.target.value)}
                          className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-mu font-semibold block">Estimated Community Beneficiaries</label>
                        <input
                          type="number"
                          placeholder="e.g. 5000"
                          value={reqBeneficiaries}
                          onChange={(e) => setReqBeneficiaries(e.target.value)}
                          className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs text-mu font-semibold block">Primary Sector *</label>
                        <select
                          value={reqSector}
                          onChange={(e) => setReqSector(e.target.value)}
                          className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                        >
                          <option>Education (school, classroom)</option>
                          <option>Health (clinic, health post)</option>
                          <option>Roads (grading, tarring, bridge)</option>
                          <option>Water (borehole, water kiosk)</option>
                          <option>Agriculture (irrigation, storage)</option>
                          <option>Youth (sports, training, hall)</option>
                          <option>Other</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-mu font-semibold block">Your Name / Group Name *</label>
                        <input
                          type="text"
                          placeholder="e.g. Mary Mwansa"
                          value={reqSubName}
                          onChange={(e) => setReqSubName(e.target.value)}
                          className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-mu font-semibold block">Detailed Reasons & Priority Status *</label>
                      <textarea
                        rows={4}
                        placeholder="Explain why this project is critical for your ward, current conditions, lack of resources..."
                        value={reqDesc}
                        onChange={(e) => setReqDesc(e.target.value)}
                        className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500 resize-none"
                      ></textarea>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-mu font-semibold block">Your Phone Number (optional)</label>
                      <input
                        type="tel"
                        placeholder="e.g. 096xxxxxxx"
                        value={reqSubContact}
                        onChange={(e) => setReqSubContact(e.target.value)}
                        className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-mu font-semibold block">
                        Email Address <span className="text-yellow-600 font-bold">(recommended — admin decision sent here)</span>
                      </label>
                      <input
                        type="email"
                        placeholder="e.g. yourname@gmail.com"
                        value={reqSubEmail}
                        onChange={(e) => setReqSubEmail(e.target.value)}
                        className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-yellow-500"
                      />
                      <p className="text-[10px] text-mu">When the admin approves, rejects or reviews your request, you will receive an email notification at this address.</p>
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-yellow-600 hover:bg-yellow-500 text-white font-medium text-sm rounded-xl py-3 shadow transition-colors cursor-pointer"
                    >
                      File Community Project Suggestion 💡
                    </button>

                    {reqFeedback && (
                      <div className={`p-4 rounded-xl text-xs font-medium ${reqFeedback.startsWith('✅') ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
                        {reqFeedback}
                      </div>
                    )}
                    {lastSubmittedRequest && (
                      <CitizenSubmissionNextStageCard
                        kind="request"
                        refId={lastSubmittedRequest.id}
                        title={lastSubmittedRequest.name}
                        constituency={lastSubmittedRequest.constituency}
                        stage={lastSubmittedRequest.stage}
                      />
                    )}
                  </form>
                </div>

                <div className="md:col-span-4 bg-white border border-bo rounded-xl p-5 space-y-4 max-h-[720px] overflow-y-auto">
                  <div className="flex items-center justify-between gap-2 border-b border-bo pb-3">
                    <h4 className="font-serif font-bold text-sm text-ink">Active Suggestion Registry</h4>
                    <span className="text-xs font-mono text-mu tabular-nums">{allRequests.length} filed</span>
                  </div>
                  <p className="text-xs text-mu leading-relaxed">
                    Submissions sync immediately to the live registry. Support proposals or leave a comment for local administrators.
                  </p>

                  <div className="space-y-1">
                    <label className="text-xs text-mu font-medium block">Your name (shown on comments, optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Mary Mwansa"
                      value={commenterName}
                      onChange={(e) => setCommenterName(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest"
                    />
                  </div>

                  <div className="space-y-3 divide-y divide-bo">
                    {[...allRequests].sort((a, b) => (b.votes || 0) - (a.votes || 0)).map((r) => {
                      const myVote = getMyVoteForRequest(r);
                      const reqStage = resolveRequestStage(r);
                      return (
                      <div key={r.id} className="pt-3 first:pt-0 space-y-2.5">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <h5 className="font-semibold text-xs text-ink">{r.name}</h5>
                            <p className="text-[11px] text-mu">{r.constituency}</p>
                          </div>
                          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 border ${
                            r.status === 'Approved' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                            r.status === 'Rejected' ? 'bg-red-50 text-red-800 border-red-200' :
                            r.status === 'Under Review' ? 'bg-sky-50 text-sky-800 border-sky-200' :
                            'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>{r.status}</span>
                        </div>

                        <PipelineStageStepper
                          kind="request"
                          currentStage={reqStage}
                          compact
                          linkedProjectId={r.linkedProjectId || (reqStage === 'Live in Public Registry' ? buildPromotedProjectId(r.id) : undefined)}
                          constituency={r.constituency}
                          onViewInProjects={() => setActiveTab('projects')}
                          onViewInConstituency={(c) => {
                            setSelectedConstName(c);
                            setActiveTab('constituencies');
                          }}
                        />

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleUpvoteRequest(r.id)}
                            disabled={!!myVote}
                            className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg transition-colors ${
                              myVote === 'yes'
                                ? 'bg-pale text-forest cursor-default border border-emerald-200'
                                : myVote === 'no'
                                ? 'bg-bg text-mu/50 cursor-default border border-bo opacity-60'
                                : 'bg-white hover:bg-pale text-ink hover:text-forest cursor-pointer border border-bo'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span className="font-mono tabular-nums">{r.votes || 0}</span>
                            <span>{myVote === 'yes' ? 'Supported' : 'Support'}</span>
                          </button>
                          <button
                            onClick={() => handleDownvoteRequest(r.id)}
                            disabled={!!myVote}
                            className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg transition-colors ${
                              myVote === 'no'
                                ? 'bg-red-50 text-red-700 cursor-default border border-red-200'
                                : myVote === 'yes'
                                ? 'bg-bg text-mu/50 cursor-default border border-bo opacity-60'
                                : 'bg-white hover:bg-red-50 text-ink hover:text-red-700 cursor-pointer border border-bo'
                            }`}
                          >
                            <ThumbsDown className="w-3 h-3" />
                            <span className="font-mono tabular-nums">{r.rejects || 0}</span>
                            <span>{myVote === 'no' ? 'Rejected' : 'Reject'}</span>
                          </button>
                          {r.comments && r.comments.length > 0 && (
                            <span className="text-[11px] text-mu inline-flex items-center gap-1 font-mono tabular-nums">
                              <MessageSquare className="w-3 h-3" /> {r.comments.length}
                            </span>
                          )}
                          {!myVote && !getVoterIdentity() && (
                            <span className="text-[11px] text-mu italic">log in to vote</span>
                          )}
                        </div>

                        {r.comments && r.comments.length > 0 && (
                          <div className="space-y-1 bg-slate-50 border border-bo rounded-lg p-2.5">
                            {r.comments.slice(-3).map((c) => (
                              <p key={c.id} className="text-[11px] text-mu">
                                <span className="font-semibold text-ink">{c.author}:</span> {c.text}
                              </p>
                            ))}
                          </div>
                        )}

                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            placeholder="Add a comment..."
                            value={commentDrafts[r.id] || ''}
                            onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddComment(r.id); } }}
                            className="flex-1 px-2.5 py-1.5 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest"
                          />
                          <button
                            onClick={() => handleAddComment(r.id)}
                            className="bg-forest hover:bg-leaf text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
                          >
                            Post
                          </button>
                        </div>
                      </div>
                      );
                    })}
                    {allRequests.length === 0 && (
                      <p className="text-xs text-mu italic pt-2">No community requests filed yet — be the first!</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: ANNOUNCEMENTS BOARD */}
        {activeTab === 'announcements' && (
          <div className="max-w-3xl mx-auto space-y-6 animate-tab-enter">
            <div className="text-center space-y-2">
              <span className="text-xs font-semibold text-forest tracking-wide">Public Notice Board</span>
              <h2 className="font-serif font-bold text-2xl md:text-3xl text-ink text-balance">Announcements</h2>
              <p className="text-sm text-mu max-w-lg mx-auto">Tenders, public meetings, and budget releases posted directly by CDF administrators.</p>
            </div>

            {announcements.length > 0 ? (
              <div className="space-y-4">
                {announcements.map((a) => {
                  const isTender = a.type === 'Tender';
                  const tenderReplies = isTender
                    ? allTenderBids.filter((b) => b.tenderId === a.id)
                    : [];
                  const bidCount = tenderReplies.length;
                  const tenderState = a.tenderStatus || 'Open';
                  const canBid = isTender && tenderState === 'Open';
                  return (
                  <article key={a.id} className="bg-white border border-bo rounded-xl p-5 space-y-3 transition-all duration-200 hover:shadow-md hover:border-slate-300">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-mu">
                          <span className={`font-semibold ${
                            a.type === 'Tender' ? 'text-indigo-700' :
                            a.type === 'Meeting' ? 'text-sky-700' :
                            a.type === 'Budget Release' ? 'text-emerald-700' :
                            'text-slate-700'
                          }`}>{a.type}</span>
                          {isTender && a.tenderCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-ink">{a.tenderCode}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{a.date}</span>
                          {isTender && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={`font-semibold ${
                                tenderState === 'Awarded'
                                  ? 'text-emerald-700'
                                  : tenderState === 'Closed'
                                    ? 'text-slate-600'
                                    : 'text-forest'
                              }`}>
                                {tenderState === 'Open' ? 'Open for Contractor Applications' : tenderState}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-serif font-bold text-base text-ink">{a.title}</h3>
                      </div>
                      {isTender && !canBid && (
                        <span className="px-3 py-1.5 rounded-lg border border-bo bg-slate-50 text-xs font-semibold text-mu inline-block whitespace-nowrap shrink-0">
                          {tenderState === 'Awarded' ? 'Contract Awarded' : 'Applications Closed'}
                        </span>
                      )}
                    </div>

                    {isTender && (a.tenderBudget || a.tenderSector || a.tenderClosingDate || a.tenderRequirements || bidCount > 0) && (
                      <div className="bg-slate-50/80 border border-bo rounded-xl p-3 space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
                          {a.tenderSector && (
                            <span>Sector: <strong className="text-ink">{a.tenderSector}</strong></span>
                          )}
                          {a.tenderBudget && a.tenderBudget > 0 && (
                            <span>Est. Budget: <strong className="font-mono text-ink tabular-nums">{zmw(a.tenderBudget)}</strong></span>
                          )}
                          {a.tenderClosingDate && (
                            <span>Closes: <strong className="font-mono text-ink tabular-nums">{a.tenderClosingDate}</strong></span>
                          )}
                          <span>Replies: <strong className="font-mono text-indigo-700 tabular-nums">{bidCount}</strong></span>
                        </div>
                        {a.tenderRequirements && (
                          <p className="text-[11px] text-mu">
                            <strong className="text-ink">Requirements:</strong> {a.tenderRequirements}
                          </p>
                        )}
                      </div>
                    )}

                    <p className="text-sm text-ink leading-relaxed">{a.body}</p>
                    {a.attachments && a.attachments.length > 0 && (
                      <div className="pt-2 space-y-2">
                        <span className="text-[11px] font-semibold text-mu uppercase tracking-wider block">
                          Attachments ({a.attachments.length})
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {a.attachments.map((att) => {
                            const kind = getAttachmentKind(att.name, att.type, att.url);
                            const sizeLabel = formatFileSize(att.size);
                            return (
                              <div
                                key={att.id}
                                className="border border-bo rounded-xl p-2 bg-slate-50/70 flex items-center justify-between gap-2.5 hover:border-forest/60 transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewAttachment({
                                      id: att.id,
                                      name: att.name,
                                      type: att.type,
                                      size: att.size,
                                      dataUrl: att.url,
                                      uploadedAt: att.uploadedAt,
                                    })
                                  }
                                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                                >
                                  {kind === 'image' ? (
                                    <img
                                      src={att.url}
                                      alt={att.name}
                                      className="w-12 h-12 rounded-lg object-cover border border-bo shrink-0"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded-lg bg-white border border-bo flex items-center justify-center shrink-0">
                                      {kind === 'video' ? (
                                        <Film className="w-5 h-5 text-purple-600" />
                                      ) : kind === 'excel' ? (
                                        <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                                      ) : kind === 'audio' ? (
                                        <Music className="w-5 h-5 text-amber-600" />
                                      ) : (
                                        <FileText className="w-5 h-5 text-indigo-600" />
                                      )}
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <span className="text-xs font-semibold text-ink group-hover:text-forest block truncate">
                                      {att.name}
                                    </span>
                                    <span className="text-[10px] text-mu block">
                                      {kind === 'video'
                                        ? 'Video · Click to play'
                                        : kind === 'image'
                                          ? 'Image · Click to open'
                                          : kind === 'pdf'
                                            ? 'PDF · Click to view'
                                            : kind === 'excel'
                                              ? 'Spreadsheet · Click to open'
                                              : 'File · Click to open'}
                                      {sizeLabel ? ` · ${sizeLabel}` : ''}
                                    </span>
                                  </div>
                                </button>
                                <a
                                  href={att.url}
                                  download={att.name}
                                  className="p-2 text-mu hover:text-forest rounded-lg hover:bg-white transition-colors shrink-0"
                                  title={`Download ${att.name}`}
                                  aria-label={`Download ${att.name}`}
                                >
                                  <Download className="w-4 h-4" />
                                </a>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-bo text-xs text-mu">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">{a.postedBy}</span>
                        <span aria-hidden="true">·</span>
                        <span>{a.constituency || 'National — all constituencies'}</span>
                      </div>
                      {isTender && canBid && (
                        <button
                          type="button"
                          onClick={() => setActiveBidTender(a)}
                          className="px-3.5 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Reply to Tender &amp; Apply</span>
                        </button>
                      )}
                    </div>

                    {isTender && tenderReplies.length > 0 && (
                      <div className="pt-2.5 border-t border-bo/70 space-y-2" data-testid={`tender-replies-${a.id}`}>
                        <div className="text-[11px] font-semibold text-ink uppercase tracking-wider flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                          <span>Contractor Application Replies ({tenderReplies.length})</span>
                        </div>
                        <div className="border-l-2 border-indigo-200 pl-3.5 space-y-2">
                          {tenderReplies.map((reply) => {
                            const replyStage = resolveTenderStage(reply);
                            const stageIdx = getTenderStageIndex(replyStage);
                            const stepLabel =
                              replyStage === 'Rejected / Disqualified'
                                ? 'Disqualified'
                                : `Stage ${stageIdx + 1}/${TENDER_PIPELINE_STAGES.length} · ${replyStage}`;
                            return (
                              <div
                                key={reply.id}
                                className="bg-slate-50/80 border border-bo rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono font-semibold text-indigo-700">{reply.id}</span>
                                    <span aria-hidden="true">·</span>
                                    <strong className="text-ink">{reply.companyName}</strong>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-mu">{reply.nccGrade}</span>
                                  </div>
                                  <div className="text-[11px] text-mu font-mono tabular-nums">
                                    Applied {reply.submittedDate} · {reply.durationWeeks} weeks proposed
                                  </div>
                                </div>
                                <span
                                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                                    replyStage === 'Active Contract Delivery'
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : replyStage === 'Rejected / Disqualified'
                                        ? 'bg-red-50 border-red-200 text-red-700'
                                        : 'bg-white border-bo text-ink'
                                  }`}
                                >
                                  {stepLabel}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white border border-bo rounded-xl p-10 text-center">
                <p className="text-sm text-mu">No announcements have been posted yet. Check back soon.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB: PRICING */}
        {activeTab === 'pricing' && (
          <div className="max-w-4xl mx-auto space-y-6 animate-tab-enter">
            <div className="text-center space-y-2">
              <span className="text-xs font-semibold text-forest tracking-wide">Membership Plans</span>
              <h2 className="font-serif font-bold text-2xl md:text-3xl text-ink text-balance">Citizen &amp; Oversight Membership</h2>
              <p className="text-sm text-mu max-w-lg mx-auto">Support the active transparency portal, file encrypted whistleblower reports, submit project proposals, and access AI analytics.</p>
              {!citizenAccount && (
                <button
                  onClick={() => setShowCitizenLoginModal(true)}
                  className="text-xs font-semibold text-forest hover:text-leaf underline underline-offset-2 cursor-pointer"
                >
                  Already registered? Log in
                </button>
              )}
            </div>

            {pricingStep === 1 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                {/* Free tier */}
                <div className="bg-white border border-bo rounded-xl p-6 flex flex-col justify-between space-y-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div className="space-y-3">
                    <span className="text-xs font-semibold text-mu">Free Citizen Tier</span>
                    <h3 className="font-serif font-bold text-3xl text-ink">K0 <span className="text-xs font-sans font-normal text-mu">/ forever</span></h3>
                    <ul className="text-xs text-mu space-y-2.5 pt-3 border-t border-bo">
                      <li className="flex items-center gap-2 text-ink"><Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> View all 156 constituencies</li>
                      <li className="flex items-center gap-2 text-ink"><Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> Track ongoing project progress</li>
                      <li className="flex items-center gap-2 text-ink"><Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> View general budget allocations</li>
                      <li className="flex items-center gap-2 text-slate-400"><X className="w-3.5 h-3.5 shrink-0" /> Access reports &amp; ACC flags</li>
                      <li className="flex items-center gap-2 text-slate-400"><X className="w-3.5 h-3.5 shrink-0" /> File community project requests</li>
                      <li className="flex items-center gap-2 text-slate-400"><X className="w-3.5 h-3.5 shrink-0" /> AI Analytics Studio</li>
                    </ul>
                  </div>
                  <button
                    onClick={() => setActiveTab('projects')}
                    className="w-full bg-white border border-bo hover:bg-slate-50 text-ink py-2.5 px-4 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Continue Free Tier
                  </button>
                </div>

                {/* Premium tier */}
                <div className="bg-white border-2 border-forest rounded-xl p-6 flex flex-col justify-between space-y-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-forest">Premium Activist Tier</span>
                      <span className="text-[11px] font-semibold text-forest">Recommended</span>
                    </div>
                    <div className="flex gap-2 p-1 bg-slate-100 rounded-lg w-fit">
                      <button
                        onClick={() => setSelectedPlan('monthly')}
                        className={`px-3 py-1.5 text-xs rounded-md font-semibold cursor-pointer transition-colors ${selectedPlan === 'monthly' ? 'bg-white text-ink shadow-sm' : 'text-mu hover:text-ink'}`}
                      >
                        Monthly K50
                      </button>
                      <button
                        onClick={() => setSelectedPlan('yearly')}
                        className={`px-3 py-1.5 text-xs rounded-md font-semibold cursor-pointer transition-colors ${selectedPlan === 'yearly' ? 'bg-white text-ink shadow-sm' : 'text-mu hover:text-ink'}`}
                      >
                        Yearly K500
                      </button>
                    </div>
                    <ul className="text-xs text-ink space-y-2.5 pt-3 border-t border-bo">
                      <li className="flex items-center gap-2 font-medium text-forest"><Check className="w-3.5 h-3.5 shrink-0" /> Everything in Free tier</li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> File anonymous whistleblowing reports</li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> Submit community project requests</li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> Full AI Analytics &amp; Custom Studio</li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> Flag project anomalies &amp; track milestones</li>
                    </ul>
                  </div>
                  <button
                    onClick={() => setPricingStep(2)}
                    className="w-full bg-forest hover:bg-leaf text-white py-2.5 px-4 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Unlock Premium Activist
                  </button>
                </div>
              </div>
            )}

            {pricingStep === 2 && (
              <div className="space-y-4">
                <FreePaymentCheckoutCard
                  plan={selectedPlan}
                  defaultEmail={signupEmail}
                  defaultName={signupName}
                  onBack={() => setPricingStep(1)}
                  onManualFallback={() => {
                    setVerifiedPaymentReceipt(null);
                    setPricingStep(3);
                  }}
                  onPaymentVerified={(receipt) => {
                    setVerifiedPaymentReceipt(receipt);
                    setSignupWallet(`${receipt.channel}: ${receipt.walletOrPhone} (${receipt.reference})`);
                    setPricingStep(3);
                  }}
                />

                {paymentMethods.length > 0 && (
                  <details className="max-w-lg mx-auto bg-white border border-bo rounded-xl p-4 text-xs">
                    <summary className="font-semibold text-mu cursor-pointer select-none">
                      Or view manual transfer accounts ({paymentMethods.length} ZMW channels)
                    </summary>
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {paymentMethods.map((pm) => (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setSelectedPaymentMethodId(pm.id)}
                            className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                              selectedPaymentMethodId === pm.id ? 'border-amber-500 bg-amber-50/20' : 'border-bo hover:bg-bg/30'
                            }`}
                          >
                            <span className="text-base">{pm.icon}</span>
                            <span className="text-xs font-semibold truncate">{pm.name}</span>
                          </button>
                        ))}
                      </div>
                      <div className="bg-bg/50 rounded-xl p-3 border border-bo space-y-1">
                        <span className="text-[10px] text-mu uppercase font-bold">
                          {paymentMethods.find((pm) => pm.id === selectedPaymentMethodId)?.detailLabel}
                        </span>
                        <div className="font-mono text-sm font-bold text-forest">
                          {paymentMethods.find((pm) => pm.id === selectedPaymentMethodId)?.detail}
                        </div>
                        <p className="text-[10px] text-mu leading-relaxed">
                          {paymentMethods.find((pm) => pm.id === selectedPaymentMethodId)?.note} Use your name as reference.
                        </p>
                      </div>
                    </div>
                  </details>
                )}
              </div>
            )}

            {pricingStep === 3 && (
              <div className="bg-white border border-bo rounded-2xl p-6 shadow-sm space-y-4 max-w-md mx-auto">
                <div className="border-b border-bo pb-3">
                  <h3 className="font-serif font-bold text-lg">👤 Create Premium Account</h3>
                  <p className="text-xs text-mu mt-0.5">Define your account credentials. All session data utilizes encrypted tokens.</p>
                </div>

                {verifiedPaymentReceipt && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-950 space-y-0.5">
                    <div className="font-bold text-emerald-900">
                      ✅ Payment Verified: {verifiedPaymentReceipt.currency} {verifiedPaymentReceipt.amount} via {verifiedPaymentReceipt.providerLabel}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-800">
                      Ref: {verifiedPaymentReceipt.reference} · Auto-activates after email OTP
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Full Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Mary Mwansa"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Email Address</label>
                    <input
                      type="email"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="e.g. mary@example.com"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Username (for quick login later — optional, defaults to your email prefix)</label>
                    <input
                      type="text"
                      placeholder="e.g. mary_mwansa"
                      value={signupUsername}
                      onChange={(e) => setSignupUsername(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Password (min 8 chars)</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Paying Wallet / Account Number (for audit match)</label>
                    <input
                      type="text"
                      placeholder="e.g. MoMo Number 096xxxxxxx"
                      value={signupWallet}
                      onChange={(e) => setSignupWallet(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {signupError && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{signupError}</div>}

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setPricingStep(2)}
                    className="flex-1 bg-white border border-bo text-ink rounded-xl py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleSendSignupOtp}
                    className="flex-1 bg-amber-600 hover:bg-amber-500 text-white rounded-xl py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    Sign Up
                  </button>
                </div>
              </div>
            )}

            {pricingStep === 4 && (
              <div className="bg-white border border-bo rounded-2xl p-6 shadow-sm space-y-4 max-w-md mx-auto text-center">
                <h3 className="font-serif font-bold text-lg">📧 Verify Email OTP</h3>
                <p className="text-xs text-mu">A verification code was issued for <strong className="text-ink">{signupEmail}</strong>.</p>
                {signupOtpNotice && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3 py-2 text-xs font-medium">
                    {signupOtpNotice}
                  </div>
                )}

                <input
                  type="text"
                  placeholder="000000"
                  maxLength={6}
                  value={signupOtpInput}
                  onChange={(e) => setSignupOtpInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleVerifySignupOtp(); }}
                  className="px-4 py-3 border border-bo rounded-xl text-2xl font-bold tracking-widest text-center w-full focus:outline-none focus:border-amber-500"
                />

                {signupError && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{signupError}</div>}

                <button
                  onClick={handleVerifySignupOtp}
                  className="w-full bg-amber-600 hover:bg-amber-500 text-white py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Verify Code & Create Profile
                </button>
              </div>
            )}

            {pricingStep === 5 && citizenAccount && (
              <div className="bg-white border border-bo rounded-xl p-6 shadow-sm space-y-6 max-w-md mx-auto">
                <div className="border-b border-bo pb-3 text-center">
                  <h3 className="font-serif font-bold text-lg flex items-center justify-center gap-1.5 text-ink">
                    Premium Dashboard {citizenAccount.premium && <Gem className="w-4 h-4 text-amber-600" />}
                  </h3>
                  <p className="text-xs text-mu mt-0.5">{citizenAccount.email}</p>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-bo/60">
                    <span className="text-mu">Full Name</span>
                    <strong className="text-ink">{citizenAccount.name}</strong>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-bo/60">
                    <span className="text-mu">Selected Membership</span>
                    <strong className="text-ink uppercase tracking-wider">{citizenAccount.plan} Plan</strong>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-bo/60">
                    <span className="text-mu">Paying Wallet</span>
                    <strong className="text-ink">{citizenAccount.wallet || 'None'}</strong>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-bo/60">
                    <span className="text-mu">Ledger Activation Status</span>
                    <strong className={citizenAccount.premium ? 'text-emerald-700' : 'text-amber-700'}>
                      {citizenAccount.premium ? 'Approved (Active)' : 'Pending Admin Code'}
                    </strong>
                  </div>
                </div>

                {citizenAccount.paymentReference && (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-950 space-y-1">
                    <div className="font-bold text-emerald-900">Gateway Settlement Receipt</div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-emerald-700">Provider</span>
                      <strong>{citizenAccount.paymentProvider || 'Gateway'} ({citizenAccount.paymentMode || 'sandbox'})</strong>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-emerald-700">Reference</span>
                      <strong className="font-mono">{citizenAccount.paymentReference}</strong>
                    </div>
                  </div>
                )}

                {!citizenAccount.premium && (
                  <div className="space-y-4">
                    <FreePaymentCheckoutCard
                      plan={citizenAccount.plan}
                      defaultEmail={citizenAccount.email}
                      defaultName={citizenAccount.name}
                      onPaymentVerified={handleGatewayUpgradeExistingCitizen}
                    />
                    <div className="bg-amber-50/40 border border-amber-200 rounded-xl p-4 space-y-3">
                      <h4 className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5" /> Or Enter Activated Access Code
                      </h4>
                      <p className="text-[10px] text-mu leading-relaxed">Admin will verify your matching wallet transfer and dispatch your token key. For tests, enter: <strong className="font-mono">CDF-PREMIUM-2026</strong></p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="CDF-XXXX-XXXX"
                          value={accessCodeInput}
                          onChange={(e) => setAccessCodeInput(e.target.value)}
                          className="flex-grow px-3 py-1.5 border border-bo rounded-xl text-xs focus:outline-none focus:border-amber-500"
                        />
                        <button
                          onClick={handleActivatePremium}
                          className="bg-amber-600 hover:bg-amber-500 text-white rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          Submit
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {signupError && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{signupError}</div>}

                <button
                  onClick={handleCitizenLogout}
                  className="w-full bg-red-50 hover:bg-red-100 text-red-700 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                >
                  Logout from Dashboard
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB: SUPPORT APPLICATIONS */}
        {activeTab === 'support' && (
          <div className="max-w-4xl mx-auto space-y-6 animate-tab-enter">
            {/* Support Applications Distribution Map */}
            {(() => {
              const gpsCount = supportMarkers.filter((m) => m.source === 'gps').length;

              return (
                <div className="bg-white border border-bo rounded-2xl overflow-hidden shadow-sm">
                  <div className="px-5 py-4 border-b border-bo bg-bg/50 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-emerald-600" />
                        <span>Support &amp; Empowerment Applications Map</span>
                        <span className="text-[11px] font-sans font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full">
                          {supportMarkers.length} mapped{gpsCount > 0 ? ` (${gpsCount} exact GPS)` : ''}
                        </span>
                      </h3>
                      <p className="text-[11px] text-mu">
                        Geographic spread of CDF Grants, Bursaries, and Farm Input applications (applicant identities masked publicly).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Filter support map by category"
                        value={supportMapCategoryFilter}
                        onChange={(e) => setSupportMapCategoryFilter(e.target.value as any)}
                        className="px-2.5 py-1.5 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="All">All Categories</option>
                        <option value="Grant">Grants</option>
                        <option value="Empowerment Loan">Empowerment Loans</option>
                        <option value="Bursary">Bursaries</option>
                        <option value="Agricultural Support">Agricultural Support</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setShowSupportMap((v) => !v)}
                        className="bg-white border border-bo hover:bg-bg text-ink px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {showSupportMap ? 'Hide Map' : 'Show Map'}
                      </button>
                    </div>
                  </div>
                  {showSupportMap && (
                    <div className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-600">
                        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block" /> Youth &amp; Women Grant</span>
                        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-violet-600 inline-block" /> Empowerment Loan</span>
                        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> Education Bursary</span>
                        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Agricultural Support</span>
                      </div>
                      <LocationMap
                        testId="support-applications-map"
                        heightClass="h-[300px]"
                        markers={supportMarkers}
                        emptyMessage="No support applications submitted yet. Submit an application below with your GPS pin to see it mapped live."
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            <CaseStatusTrackerCard
              applications={applications}
              requests={requests}
              reports={reports}
              tenderBids={allTenderBids}
              recentRefs={recentSubmissionRefs}
            />

            <div className="bg-white border border-bo rounded-2xl p-6 shadow-sm">
              <div className="border-b border-bo pb-4 mb-6 space-y-2">
                <h3 className="font-serif font-extrabold text-xl text-ink">🤝 Apply for CDF Support & Empowerment</h3>
                <p className="text-xs text-mu">
                  For personal, cooperative, or student financing: Empowerment Grants, Empowerment Loans (with 3-month statutory grace period), Education Bursaries, and Farm Inputs Support. Intake administration notifies you by email (Approved or Rejected); approved applications advance through Bursary Schedules or WDC &amp; Appraisals, Requisitions, and Treasury Cashbook Release.
                </p>
                <p className="text-[11px] text-slate-600 bg-slate-50 border border-bo/70 rounded-lg px-3 py-1.5">
                  Proposing a public facility (clinic, borehole, classroom)? Use <strong>Citizen Requests</strong>. Contractors replying to published Tenders should apply inside <strong>Announcements</strong>.
                </p>
              </div>

              {/* Category Selector Tabs */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-1 bg-slate-50 border border-bo rounded-xl mb-6">
                {(['Grant', 'Empowerment Loan', 'Bursary', 'Agricultural Support'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAppCategory(cat)}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      appCategory === cat
                        ? 'bg-white text-emerald-800 shadow-sm border border-emerald-100'
                        : 'text-mu hover:text-ink'
                    }`}
                  >
                    {cat === 'Grant' && '💼 Empowerment Grant'}
                    {cat === 'Empowerment Loan' && '🏦 Empowerment Loan'}
                    {cat === 'Bursary' && '🎓 Education Bursary'}
                    {cat === 'Agricultural Support' && '🚜 Farm Inputs Support'}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmitApplication} className="space-y-6">
                {/* Section: Basic Applicant Info */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">1. Personal & Contact Information</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1.5">Applicant Full Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Mwansa Chola"
                        value={appApplicantName}
                        onChange={(e) => setAppApplicantName(e.target.value)}
                        className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1.5">National Registration Card (NRC) *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 123456/11/1"
                        value={appNrc}
                        onChange={(e) => setAppNrc(e.target.value)}
                        className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1.5">Mobile Contact Number *</label>
                      <input
                        type="tel"
                        required
                        placeholder="e.g. 0977123456"
                        value={appContact}
                        onChange={(e) => setAppContact(e.target.value)}
                        className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1.5">Email Address <span className="text-emerald-700 font-bold">(recommended — admin decision sent here)</span></label>
                      <input
                        type="email"
                        placeholder="e.g. mwansa@gmail.com"
                        value={appEmail}
                        onChange={(e) => setAppEmail(e.target.value)}
                        className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1.5">Constituency *</label>
                      <select
                        value={appConst}
                        onChange={(e) => setAppConst(e.target.value)}
                        className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      >
                        {dbConstituencies.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name} Constituency
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1.5">Requested Amount (ZMW) (Optional)</label>
                      <input
                        type="number"
                        placeholder="e.g. 15000"
                        value={appAmount}
                        onChange={(e) => setAppAmount(e.target.value)}
                        className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1.5">
                        Constituency Residency (Months · {MLGRD_MIN_RESIDENCY_MONTHS}+ mos required)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="e.g. 12"
                        value={appResidencyMonths}
                        onChange={(e) => setAppResidencyMonths(e.target.value)}
                        className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs font-mono focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Section: Category Specifics */}
                <div className="border-t border-bo pt-5">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                    2. Specific Category Requirements ({appCategory})
                  </h4>

                  {(appCategory === 'Grant' || appCategory === 'Empowerment Loan') && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-ink mb-1.5">Cooperative / Business Name *</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Chola Poultry Cooperative"
                            value={appBusinessName}
                            onChange={(e) => setAppBusinessName(e.target.value)}
                            className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-ink mb-1.5">Business Sector *</label>
                          <select
                            value={appBusinessSector}
                            onChange={(e) => setAppBusinessSector(e.target.value)}
                            className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          >
                            <option value="Trading / Retail">Trading / Retail</option>
                            <option value="Agriculture & Poultry">Agriculture & Poultry</option>
                            <option value="Manufacturing / Tailoring">Manufacturing / Tailoring</option>
                            <option value="Services / Transport">Services / Transport</option>
                            <option value="Information Tech & Creative">Information Tech & Creative</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-ink mb-1.5">
                            PACRA / Registrar of Societies Cert No. (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. SOC/2025/04192"
                            value={appRegistrationCertNo}
                            onChange={(e) => setAppRegistrationCertNo(e.target.value)}
                            className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs font-mono focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                        {appCategory === 'Grant' && (
                          <div>
                            <label className="block text-xs font-semibold text-ink mb-1.5">
                              Group / Club Member Count (Min {MLGRD_MIN_GROUP_MEMBERS} recommended)
                            </label>
                            <input
                              type="number"
                              min={1}
                              placeholder="e.g. 12"
                              value={appGroupMemberCount}
                              onChange={(e) => setAppGroupMemberCount(e.target.value)}
                              className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs font-mono focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>
                        )}
                        {appCategory === 'Empowerment Loan' && (
                          <>
                            <div>
                              <label className="block text-xs font-semibold text-ink mb-1.5">Revolving Loan Repayment Period *</label>
                              <select
                                value={appLoanRepaymentMonths}
                                onChange={(e) => setAppLoanRepaymentMonths(e.target.value)}
                                className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              >
                                <option value="12 Months">12 Months</option>
                                <option value="24 Months">24 Months</option>
                                <option value="36 Months">36 Months</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-ink mb-1.5">Security / Group Guarantee (Required for MFI Appraisal)</label>
                              <input
                                type="text"
                                placeholder="e.g. Registered Cooperative Guarantee"
                                value={appLoanCollateral}
                                onChange={(e) => setAppLoanCollateral(e.target.value)}
                                className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                          </>
                        )}
                      </div>

                      {appCategory === 'Grant' && (
                        <p className="text-[11px] text-slate-600 bg-slate-50 border border-bo rounded-xl px-3.5 py-2">
                          <strong>MLGRD Non-Repayable Grant Guideline (40% of 20%):</strong> Standard cycle ceiling ~K{MLGRD_GRANT_CEILING_GUIDELINE_ZMW.toLocaleString()} for registered clubs/cooperatives of {MLGRD_MIN_GROUP_MEMBERS}+ members; paid strictly to group corporate bank/MoMo wallet.
                        </p>
                      )}

                      {appCategory === 'Empowerment Loan' && (() => {
                        const principal = Number(appAmount) || 50000;
                        const term = parseInt(appLoanRepaymentMonths, 10) || 24;
                        const est = computeSubsidizedLoanEstimate(principal, term);
                        return (
                          <div className="bg-slate-50 border border-bo rounded-xl px-3.5 py-2.5 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                            <span>
                              <strong>Subsidized Revolving Soft Loan (60% of 20%):</strong> {est.annualInterestPct}% p.a. · {est.gracePeriodMonths}-month statutory grace period · appraised with Partnered Bank/MFI.
                            </span>
                            <span className="font-mono font-bold text-forest">
                              Est. Repayment ({est.termMonths} mos): {zmw(est.monthlyInstallmentAfterGrace)}/mo (Total {zmw(est.totalPayable)})
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {appCategory === 'Bursary' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="md:col-span-1">
                          <label className="block text-xs font-semibold text-ink mb-1.5">Institution Name *</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Evelyn Hone College"
                            value={appInstitution}
                            onChange={(e) => setAppInstitution(e.target.value)}
                            className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-ink mb-1.5">Level of Study *</label>
                          <select
                            value={appLevelOfStudy}
                            onChange={(e) => setAppLevelOfStudy(e.target.value)}
                            className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          >
                            <option value="Primary Boarding / Vulnerable Learner">Primary Boarding / Vulnerable Learner</option>
                            <option value="Secondary School">Secondary School</option>
                            <option value="Skills Training / Trade">Skills Training / Trade</option>
                            <option value="College Diploma">College Diploma</option>
                            <option value="University Degree">University Degree</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-ink mb-1.5">Parent / Guardian Name</label>
                          <input
                            type="text"
                            placeholder="e.g. John Chola"
                            value={appGuardianName}
                            onChange={(e) => setAppGuardianName(e.target.value)}
                            className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-ink mb-1.5">Acceptance Letter Ref (School / TEVETA / ZNS)</label>
                          <input
                            type="text"
                            placeholder="e.g. TEVETA/2026/ADM-88"
                            value={appAcceptanceLetterRef}
                            onChange={(e) => setAppAcceptanceLetterRef(e.target.value)}
                            className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs font-mono focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
                        <strong>Zero-Cash Policy (20% Bursary Allocation):</strong> No cash is paid to students or parents. Approved tuition, boarding &amp; user fees are transferred by Bank EFT directly to the public boarding school, TEVETA institution, or ZNS training account.
                      </p>
                    </div>
                  )}

                  {appCategory === 'Agricultural Support' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-ink mb-1.5">Approximate Farm Size (Hectares) *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 2.5 Hectares"
                          value={appFarmSize}
                          onChange={(e) => setAppFarmSize(e.target.value)}
                          className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-ink mb-1.5">Farming Type *</label>
                        <select
                          value={appFarmingType}
                          onChange={(e) => setAppFarmingType(e.target.value)}
                          className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        >
                          <option value="Crop farming">Crop farming (Maize, Soya, etc.)</option>
                          <option value="Livestock">Livestock (Poultry, Piggery, Goats)</option>
                          <option value="Aquaculture">Aquaculture (Fish farming)</option>
                          <option value="Mixed farming">Mixed farming</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* Section: GPS Coordinates picking */}
                <div className="border-t border-bo pt-5">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      3. GPS Location &amp; Map Coordinates *
                    </h4>
                    <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-medium">Click Map or Capture GPS</span>
                  </div>

                  <div className="bg-slate-50 border border-bo rounded-xl p-4 space-y-4">
                    <p className="text-xs text-mu leading-relaxed">
                      Click directly on the interactive map below (centered on <strong>{appConst || 'Lusaka'}</strong>) to drop your pin, or use device GPS to record exact physical coordinates.
                    </p>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handlePickGps}
                        disabled={appLocating}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg px-4 py-2 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {appLocating ? (
                          <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full mr-1"></span>
                        ) : '📍'}
                        Capture GPS Location
                      </button>
                      <button
                        type="button"
                        onClick={handlePickMockMap}
                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium text-xs rounded-lg px-4 py-2 border border-indigo-100 transition-all cursor-pointer"
                      >
                        🎯 Pin Constituency Area ({appConst || 'Center'})
                      </button>
                      {appLat != null && appLng != null && (
                        <button
                          type="button"
                          onClick={() => { setAppLat(null); setAppLng(null); setAppLocError(''); }}
                          className="bg-white hover:bg-slate-100 text-mu hover:text-ink font-medium text-xs rounded-lg px-3 py-2 border border-bo transition-all cursor-pointer"
                        >
                          Clear Pin
                        </button>
                      )}
                    </div>

                    {(() => {
                      const pickerCenter = resolveConstituencyCenter(appConst);
                      const picked = isValidCoordinatePair(appLat, appLng)
                        ? { lat: appLat!, lng: appLng! }
                        : null;
                      return (
                        <LocationMap
                          testId="support-picker-map"
                          heightClass="h-[250px]"
                          pickerMode={true}
                          center={[pickerCenter.lat, pickerCenter.lng]}
                          zoom={pickerCenter.source === 'constituency' ? 11 : 7}
                          pickedCoords={picked}
                          onPickLocation={(lat, lng) => {
                            setAppLat(lat);
                            setAppLng(lng);
                            setAppLocError('');
                          }}
                          markers={[]}
                        />
                      );
                    })()}

                    {appLocError && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg p-2 font-medium">
                        {appLocError}
                      </p>
                    )}

                    {appLat != null && appLng != null ? (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center justify-between">
                        <div className="space-y-0.5">
                          <span className="text-[10px] text-green-700 font-bold uppercase tracking-wider">Geo-Location Captured</span>
                          <div className="font-mono text-xs text-green-800">
                            Lat: <span className="font-semibold">{appLat}</span>, Lng: <span className="font-semibold">{appLng}</span>
                          </div>
                        </div>
                        <span className="text-lg">✅</span>
                      </div>
                    ) : (
                      <div className="text-xs text-red-700 font-medium p-1 flex items-center gap-1">
                        ⚠️ No coordinates pinned yet. Click anywhere on the map or use GPS above.
                      </div>
                    )}
                  </div>
                </div>

                {/* Section: Purpose Detail */}
                <div className="border-t border-bo pt-5">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">4. Application Purpose</h4>
                  <label className="block text-xs font-semibold text-ink mb-1.5">
                    What will this support do and why is it needed? (Min 20 characters) *
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Provide a thorough explanation of what you intend to do, how it benefits you, your business or your community."
                    value={appPurpose}
                    onChange={(e) => setAppPurpose(e.target.value)}
                    className="w-full bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  ></textarea>
                </div>

                <div className="space-y-4 pt-4 border-t border-bo">
                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-3 rounded-xl transition-all shadow cursor-pointer uppercase tracking-wider"
                  >
                    Submit CDF Application 🤝
                  </button>

                  {appFeedback && (
                    <div className={`p-4 rounded-xl text-xs font-medium ${appFeedback.startsWith('✅') ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
                      {appFeedback}
                    </div>
                  )}
                  {lastSubmittedApp && (
                    <CitizenSubmissionNextStageCard
                      kind="application"
                      refId={lastSubmittedApp.id}
                      title={`${lastSubmittedApp.applicantName} (${lastSubmittedApp.category})`}
                      constituency={lastSubmittedApp.constituency}
                      stage={lastSubmittedApp.stage}
                      appCategory={lastSubmittedApp.category}
                    />
                  )}
                </div>
              </form>
            </div>

            {/* Check Application Status Section */}
            <div className="bg-white border border-bo rounded-2xl p-6 shadow-sm">
              <h3 className="font-serif font-bold text-base text-ink mb-3 flex items-center gap-1.5">
                🔎 Look Up Application Status
              </h3>
              <p className="text-xs text-mu leading-relaxed mb-4">
                Enter your National Registration Card (NRC) number below to check the real-time status and evaluation report of your empowerment application.
              </p>

              <div className="max-w-md space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    id="search-nrc-input"
                    value={nrcLookupQuery}
                    onChange={(e) => setNrcLookupQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setNrcLookupMessage('');
                        const val = nrcLookupQuery.trim();
                        if (!val) {
                          setNrcLookupMessage('Please enter an NRC number to check status.');
                          return;
                        }
                        const match = applications.find(a => a.nrc.toLowerCase() === val.toLowerCase());
                        if (match) {
                          setSelectedApplication(match);
                          handleAnalyzeApplication(match);
                        } else {
                          setSelectedApplication(null);
                          setNrcLookupMessage(`No application found matching NRC "${val}".`);
                        }
                      }
                    }}
                    placeholder="e.g. 123456/11/1"
                    className="flex-1 bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setNrcLookupMessage('');
                      const val = nrcLookupQuery.trim();
                      if (!val) {
                        setNrcLookupMessage('Please enter an NRC number to check status.');
                        return;
                      }
                      const match = applications.find(a => a.nrc.toLowerCase() === val.toLowerCase());
                      if (match) {
                        setSelectedApplication(match);
                        handleAnalyzeApplication(match);
                      } else {
                        setSelectedApplication(null);
                        setNrcLookupMessage(`No application found matching NRC "${val}".`);
                      }
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl px-4 py-2 transition-colors cursor-pointer"
                  >
                    Check Status
                  </button>
                </div>
                {nrcLookupMessage && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2 font-medium">
                    {nrcLookupMessage}
                  </p>
                )}

                {selectedApplication && (
                  <div className="bg-slate-50 border border-bo rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-ink">Application ID: {selectedApplication.id}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        selectedApplication.status === 'Approved' ? 'bg-green-100 text-green-800' :
                        selectedApplication.status === 'Rejected' ? 'bg-red-100 text-red-800' :
                        'bg-yellow-100 text-yellow-800'
                      }`}>
                        {selectedApplication.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs border-t border-bo pt-2.5">
                      <div><span className="text-mu">Applicant:</span> <strong className="text-ink">{selectedApplication.applicantName}</strong></div>
                      <div><span className="text-mu">Category:</span> <strong className="text-ink">{selectedApplication.category}</strong></div>
                      <div><span className="text-mu">Constituency:</span> <strong className="text-ink">{selectedApplication.constituency}</strong></div>
                      <div><span className="text-mu">Amount requested:</span> <strong className="text-ink">{selectedApplication.amount ? zmw(Number(selectedApplication.amount)) : 'N/A'}</strong></div>
                    </div>

                    <PipelineStageStepper
                      kind="application"
                      currentStage={resolveApplicationStage(selectedApplication)}
                      appCategory={selectedApplication.category}
                      compact
                    />

                    {(() => {
                      const lookupCoords = resolveApplicationCoordinates(selectedApplication);
                      return (
                        <div className="border-t border-bo pt-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-mu">Recorded Location Pin:</span>
                            <span className="font-mono text-ink">
                              {lookupCoords.lat.toFixed(4)}, {lookupCoords.lng.toFixed(4)} ({lookupCoords.source === 'gps' ? 'Exact GPS' : 'Constituency Area'})
                            </span>
                          </div>
                          <LocationMap
                            testId="support-status-map"
                            heightClass="h-[190px]"
                            markers={[
                              {
                                id: selectedApplication.id,
                                lat: lookupCoords.lat,
                                lng: lookupCoords.lng,
                                title: `${selectedApplication.category} (${selectedApplication.id})`,
                                subtitle: `${selectedApplication.constituency} Constituency`,
                                color: getApplicationCategoryColor(selectedApplication.category),
                                badge: selectedApplication.status,
                                source: lookupCoords.source,
                                details: [
                                  `Applicant: ${selectedApplication.applicantName}`,
                                ],
                              },
                            ]}
                          />
                        </div>
                      );
                    })()}

                    {/* AI Evaluation result */}
                    <div className="border-t border-bo pt-3 mt-1.5 space-y-2">
                      <h5 className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1">
                        🤖 AI Support Evaluation Report
                      </h5>
                      {aiAppAnalysisLoading ? (
                        <div className="flex items-center gap-1.5 py-1 text-xs text-mu">
                          <span className="animate-spin inline-block w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full"></span>
                          Evaluating application against CDF empowerment rules...
                        </div>
                      ) : aiAppAnalysis ? (
                        <div className="space-y-2">
                          {aiAppNotice && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-900">
                              {aiAppNotice}
                            </div>
                          )}
                          <div className="bg-white border border-indigo-50 rounded-xl p-3 text-xs text-slate-700 leading-relaxed whitespace-pre-line prose max-w-none">
                            {aiAppAnalysis}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-mu">Review details pending.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: ADMIN SECTION */}
        {activeTab === 'admin' && currentUser && (
          <div className="space-y-6 animate-tab-enter">
            {/* Admin Header Panel */}
            <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-forest">
                  <Shield className="w-5 h-5 text-emerald-600" />
                  {currentUser.constituency
                    ? `${currentUser.constituency} Constituency Admin Console`
                    : 'Active System Admin & Maintenance Console'}
                </span>
                <p className="text-xs text-mu">
                  {currentUser.constituency
                    ? `You are managing data for ${currentUser.constituency} constituency only. Other constituencies are not visible to your account.`
                    : 'Configure and update live data models in real-time across the platform.'}
                </p>
              </div>
              <div className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${
                currentUser.constituency
                  ? 'bg-yellow-50 border-yellow-200 text-yellow-800'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}>
                {currentUser.constituency && <span className="block text-[10px] text-yellow-600 font-bold uppercase tracking-wider mb-0.5">📍 Scoped to constituency</span>}
                <strong className="text-forest">{currentUser.name}</strong> ({currentUser.role})
                {currentUser.constituency && <span className="block font-bold text-yellow-700 mt-0.5">{currentUser.constituency}</span>}
              </div>
            </div>

            {/* Unified Live Insights Bar inside Admin Console */}
            <SynchronizedSummaryBar
              testId="admin-insights-summary"
              summary={dashboardSummary}
              constScope={constScope}
              title="Admin Financial, Project & Constituency Insights"
              subtitle="Real-time figures synchronized identically with the Hero Banner, Projects, Constituencies, and Analytics sections."
            />

            {/* 6 GRZ / MLGRD Institutional Actor Role Bar */}
            <InstitutionalRoleLensBar
              activeTab={adminSubTab as AdminWorkflowTabId}
              tabCounts={adminTabIncoming.counts}
              onNavigateTab={(t) => setAdminSubTab(t)}
            />

            {/* Nested Sub-Tab Row */}
            <div className="flex overflow-x-auto md:flex-wrap custom-scrollbar border-b border-bo gap-1 pb-0.5">
              <button
                onClick={() => setAdminSubTab('projects')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  adminSubTab === 'projects'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                📂 Projects &amp; Registry
              </button>
              <button
                onClick={() => setAdminSubTab('requests')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'requests'
                    ? 'border-amber-600 text-amber-800 bg-amber-50/60'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🗣️ Citizen Requests</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    adminTabIncoming.counts.requests > 0
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 text-mu'
                  }`}
                >
                  {adminTabIncoming.counts.requests > 0 ? adminTabIncoming.counts.requests : requests.length}
                </span>
              </button>
              <button
                onClick={() => setAdminSubTab('reports')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'reports'
                    ? 'border-red-600 text-red-700 bg-red-50/50'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🛡️ Misuse Reports (ACC)</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    reports.some((r) => r.status !== 'Closed')
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-100 text-mu'
                  }`}
                >
                  {reports.length}
                </span>
              </button>
              <button
                onClick={() => setAdminSubTab('flagged')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'flagged'
                    ? 'border-red-600 text-red-700 bg-red-50/40'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🚩 Flagged Audit</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    flaggedAuditRows.length > 0 ? 'bg-red-600 text-white' : 'bg-slate-100 text-mu'
                  }`}
                >
                  {flaggedAuditRows.length}
                </span>
              </button>
              <button
                onClick={() => setAdminSubTab('support')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'support'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🤝 Support Apps</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    adminTabIncoming.counts.support > 0
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-mu'
                  }`}
                >
                  {adminTabIncoming.counts.support > 0 ? adminTabIncoming.counts.support : applications.length}
                </span>
              </button>
              <button
                onClick={() => setAdminSubTab('fund_loan_tracker')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'fund_loan_tracker'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>💰 Fund &amp; Loan Tracking</span>
                {adminTabIncoming.counts.fund_loan_tracker > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums bg-emerald-600 text-white">
                    {adminTabIncoming.counts.fund_loan_tracker}
                  </span>
                )}
              </button>
              <button
                onClick={() => setAdminSubTab('wdc_appraisals')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'wdc_appraisals'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🏛️ WDC &amp; Appraisals</span>
                {adminTabIncoming.counts.wdc_appraisals > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums bg-indigo-600 text-white">
                    {adminTabIncoming.counts.wdc_appraisals}
                  </span>
                )}
              </button>
              <button
                onClick={() => setAdminSubTab('contracts_ipc')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'contracts_ipc'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>📑 Contracts &amp; IPCs</span>
                {adminTabIncoming.counts.contracts_ipc > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums bg-indigo-600 text-white">
                    {adminTabIncoming.counts.contracts_ipc}
                  </span>
                )}
              </button>
              <button
                onClick={() => setAdminSubTab('tender_bids')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'tender_bids'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🔨 Tender Bids ({tenderBids.length})</span>
                {adminTabIncoming.counts.tender_bids > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums bg-indigo-600 text-white">
                    {adminTabIncoming.counts.tender_bids}
                  </span>
                )}
              </button>
              <button
                onClick={() => setAdminSubTab('cashbook_vouchers')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'cashbook_vouchers'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>📒 CDF Cashbook &amp; Vouchers</span>
                {adminTabIncoming.counts.cashbook_vouchers > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums bg-emerald-700 text-white">
                    {adminTabIncoming.counts.cashbook_vouchers}
                  </span>
                )}
              </button>
              <button
                onClick={() => setAdminSubTab('sep_queries')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  adminSubTab === 'sep_queries'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                📊 SEP &amp; Data Queries
              </button>
              <button
                onClick={() => setAdminSubTab('requisitions_suppliers')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'requisitions_suppliers'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🧾 Requisitions &amp; Suppliers</span>
                {adminTabIncoming.counts.requisitions_suppliers > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums bg-indigo-600 text-white">
                    {adminTabIncoming.counts.requisitions_suppliers}
                  </span>
                )}
              </button>
              <button
                onClick={() => setAdminSubTab('bursary_schedules')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  adminSubTab === 'bursary_schedules'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                <span>🎓 Bursary Schedules</span>
                {adminTabIncoming.counts.bursary_schedules > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums bg-indigo-600 text-white">
                    {adminTabIncoming.counts.bursary_schedules}
                  </span>
                )}
              </button>
              <button
                onClick={() => setAdminSubTab('announcements')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  adminSubTab === 'announcements'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                📣 Announcements ({announcements.length})
              </button>
              <button
                onClick={() => setAdminSubTab('constituencies')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  adminSubTab === 'constituencies'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                🗺️ Constituencies
              </button>
              <button
                onClick={() => setAdminSubTab('payments')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  adminSubTab === 'payments'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                📱 Payment Gateways
              </button>
              <button
                onClick={() => setAdminSubTab('logs')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  adminSubTab === 'logs'
                    ? 'border-forest text-forest bg-forest/5'
                    : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                }`}
              >
                📢 Live Feed
              </button>
            </div>

            {/* TAB CONTENT: GRZ iCDFMIS SUPPORT FUND UTILIZATION & LOAN RECOVERY */}
            {adminSubTab === 'fund_loan_tracker' && (
              <div className="space-y-5">
                <AdminTabHandoffBanner
                  tabId="fund_loan_tracker"
                  items={adminTabIncoming.byTab.fund_loan_tracker}
                  onReviewItem={handleReviewIncomingItem}
                  onNavigateTab={(t) => setAdminSubTab(t)}
                />
                <SupportFundTrackerPanel
                  mode="admin"
                  constScope={constScope}
                  records={filterIcdfmisByScope(
                    buildMergedSupportTrackers(applications, requests, dbIcdfmisSupportTrackers, true),
                    constScope
                  )}
                  focusedTrackerId={focusedTrackerId}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onSaveTracker={handleSaveSupportTracker}
                  onRecordLoanRepayment={handleRecordLoanRepayment}
                  onOpenReviewModal={(tracker) =>
                    openDepartmentReviewById(
                      tracker.sourceId,
                      tracker.sourceKind === 'Request' ? 'Request' : 'Application'
                    )
                  }
                  onViewInProjects={() => setActiveTab('projects')}
                  onViewInConstituency={(c) => {
                    setSelectedConstName(c);
                    setActiveTab('constituencies');
                  }}
                />
              </div>
            )}

            {/* TAB CONTENT: CONTRACTOR TENDER BIDS & PROCUREMENT DESK */}
            {adminSubTab === 'tender_bids' && (
              <div className="space-y-5">
                <AdminTabHandoffBanner
                  tabId="tender_bids"
                  items={adminTabIncoming.byTab.tender_bids}
                  onReviewItem={handleReviewIncomingItem}
                  onNavigateTab={(t) => setAdminSubTab(t)}
                />
                <AdminTenderBidsPanel
                  bids={tenderBids}
                  announcements={announcements}
                  constScope={constScope}
                  onOpenReviewModal={(bid) => setReviewModalRecord({ kind: 'tender', data: bid })}
                  onDeleteBid={handleDeleteTenderBid}
                  onNavigateAdminTab={(t) => setAdminSubTab(t)}
                  onViewInProjects={() => setActiveTab('projects')}
                  onViewInConstituency={(c) => {
                    setSelectedConstName(c);
                    setActiveTab('constituencies');
                  }}
                  onJumpToContracts={() => setAdminSubTab('contracts_ipc')}
                  onJumpToSuppliers={() => setAdminSubTab('requisitions_suppliers')}
                  onOpenAnnouncementsTab={() => {
                    setNewAnnType('Tender');
                    setAdminSubTab('announcements');
                  }}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS REQUISITIONS & SUPPLIERS */}
            {adminSubTab === 'requisitions_suppliers' && (
              <div className="space-y-5">
                <AdminTabHandoffBanner
                  tabId="requisitions_suppliers"
                  items={adminTabIncoming.byTab.requisitions_suppliers}
                  onReviewItem={handleReviewIncomingItem}
                  onNavigateTab={(t) => setAdminSubTab(t)}
                />
                <IcdfmisRequisitionsSuppliersPanel
                  constScope={constScope}
                  constituencies={constScope ? dbConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : dbConstituencies}
                  requisitions={filterIcdfmisByScope(
                    mergeTenderRequisitions(
                      mergeSystematicRequisitions(
                        dbIcdfmisRequisitions,
                        buildDefaultRequisitions(projects, applications),
                        applications,
                        requests,
                        dbConstituencies
                      ),
                      tenderBids,
                      announcements,
                      dbConstituencies
                    ),
                    constScope
                  )}
                  suppliers={filterIcdfmisByScope(
                    mergeTenderSuppliers(
                      dbIcdfmisSuppliers.length > 0 ? dbIcdfmisSuppliers : buildDefaultSuppliers(projects),
                      tenderBids,
                      announcements,
                      dbConstituencies
                    ),
                    constScope
                  )}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onSaveRequisition={handleSaveIcdfmisRequisition}
                  onDeleteRequisition={handleDeleteIcdfmisRequisition}
                  onSaveSupplier={handleSaveIcdfmisSupplier}
                  onDeleteSupplier={handleDeleteIcdfmisSupplier}
                  onOpenCashbook={(targetVoucherId) => {
                    if (targetVoucherId) setFocusedVoucherId(targetVoucherId);
                    setAdminSubTab('cashbook_vouchers');
                  }}
                  onReviewLinkedItem={openDepartmentReviewById}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS PRIMARY, SECONDARY & SKILLS BURSARY SCHEDULES */}
            {adminSubTab === 'bursary_schedules' && (
              <div className="space-y-5">
                <AdminTabHandoffBanner
                  tabId="bursary_schedules"
                  items={adminTabIncoming.byTab.bursary_schedules}
                  onReviewItem={handleReviewIncomingItem}
                  onNavigateTab={(t) => setAdminSubTab(t)}
                />
                <IcdfmisBursarySchedulesPanel
                  constScope={constScope}
                  constituencies={constScope ? dbConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : dbConstituencies}
                  schedules={filterIcdfmisByScope(
                    mergeSystematicBursaries(
                      dbIcdfmisBursaries,
                      buildDefaultBursarySchedules(applications),
                      applications,
                      dbConstituencies
                    ),
                    constScope
                  )}
                  zmw={zmw}
                  onSaveSchedule={handleSaveIcdfmisBursary}
                  onDeleteSchedule={handleDeleteIcdfmisBursary}
                  onReviewLinkedItem={openDepartmentReviewById}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS WDC & APPRAISALS */}
            {adminSubTab === 'wdc_appraisals' && (
              <div className="space-y-5">
                <AdminTabHandoffBanner
                  tabId="wdc_appraisals"
                  items={adminTabIncoming.byTab.wdc_appraisals}
                  onReviewItem={handleReviewIncomingItem}
                  onNavigateTab={(t) => setAdminSubTab(t)}
                />
                <IcdfmisWdcAppraisalsPanel
                  constScope={constScope}
                  constituencies={constScope ? dbConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : dbConstituencies}
                  projects={projects}
                  applications={applications}
                  requests={requests}
                  tenderBids={tenderBids}
                  appraisals={filterIcdfmisByScope(
                    mergeTenderAppraisals(
                      mergeSystematicAppraisals(
                        dbIcdfmisAppraisals,
                        buildDefaultAppraisals(projects, applications, requests),
                        applications,
                        requests,
                        dbConstituencies
                      ),
                      tenderBids,
                      announcements,
                      dbConstituencies
                    ),
                    constScope
                  )}
                  committees={filterIcdfmisByScope(
                    dbIcdfmisCommittees.length > 0 ? dbIcdfmisCommittees : buildDefaultWdcCommittees(dbConstituencies),
                    constScope
                  )}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onSaveAppraisal={handleSaveIcdfmisAppraisal}
                  onDeleteAppraisal={handleDeleteIcdfmisAppraisal}
                  onSaveCommittee={handleSaveIcdfmisCommittee}
                  onDeleteCommittee={handleDeleteIcdfmisCommittee}
                  onReviewLinkedItem={openDepartmentReviewById}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS CONTRACTS & IPC TRACKING */}
            {adminSubTab === 'contracts_ipc' && (
              <div className="space-y-5">
                <AdminTabHandoffBanner
                  tabId="contracts_ipc"
                  items={adminTabIncoming.byTab.contracts_ipc}
                  onReviewItem={handleReviewIncomingItem}
                  onNavigateTab={(t) => setAdminSubTab(t)}
                />
                <IcdfmisContractsIpcPanel
                  constScope={constScope}
                  projects={projects}
                  requests={requests}
                  tenderBids={tenderBids}
                  contracts={filterIcdfmisByScope(
                    mergeTenderContracts(
                      mergeSystematicContracts(
                        dbIcdfmisContracts,
                        buildDefaultContractsFromProjects(projects),
                        requests,
                        dbConstituencies
                      ),
                      tenderBids,
                      announcements,
                      dbConstituencies,
                      projects
                    ),
                    constScope
                  )}
                  zmw={zmw}
                  onSaveContract={handleSaveIcdfmisContract}
                  onDeleteContract={handleDeleteIcdfmisContract}
                  onReviewLinkedItem={openDepartmentReviewById}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS CDF CASHBOOK & PAYMENT VOUCHERS */}
            {adminSubTab === 'cashbook_vouchers' && (
              <div className="space-y-5">
                <MacroTreasurySplitPanel
                  constituencies={constScope ? dbConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : dbConstituencies}
                  vouchers={filterIcdfmisByScope(dbIcdfmisVouchers, constScope)}
                  constScope={constScope}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onPostQuarterlyTranche={handlePostQuarterlyTranche}
                />
                <AdminTabHandoffBanner
                  tabId="cashbook_vouchers"
                  items={adminTabIncoming.byTab.cashbook_vouchers}
                  onReviewItem={handleReviewIncomingItem}
                  onNavigateTab={(t) => setAdminSubTab(t)}
                />
                <IcdfmisCashbookVouchersPanel
                  constScope={constScope}
                  constituencies={constScope ? dbConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : dbConstituencies}
                  projects={projects}
                  applications={applications}
                  requests={requests}
                  tenderBids={tenderBids}
                  focusedVoucherId={focusedVoucherId}
                  onClearFocusedVoucher={() => setFocusedVoucherId(null)}
                  vouchers={filterIcdfmisByScope(
                    mergeTenderVouchers(
                      mergeSystematicVouchers(
                        dbIcdfmisVouchers,
                        applications,
                        requests,
                        dbConstituencies
                      ),
                      tenderBids,
                      announcements,
                      dbConstituencies
                    ),
                    constScope
                  )}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onSaveVoucher={handleSaveIcdfmisVoucher}
                  onExecuteTreasuryGate={handleExecuteTreasuryGate}
                  onDeleteVoucher={handleDeleteIcdfmisVoucher}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS MONITORING SEP & DATA QUERIES */}
            {adminSubTab === 'sep_queries' && (
              <IcdfmisSepDataQueriesPanel
                constScope={constScope}
                constituencies={constScope ? dbConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : dbConstituencies}
                projects={projects}
                applications={applications}
                requests={requests}
                tenderBids={tenderBids}
                committees={filterIcdfmisByScope(
                  dbIcdfmisCommittees.length > 0 ? dbIcdfmisCommittees : buildDefaultWdcCommittees(dbConstituencies),
                  constScope
                )}
                vouchers={filterIcdfmisByScope(
                  mergeTenderVouchers(
                    mergeSystematicVouchers(
                      dbIcdfmisVouchers,
                      applications,
                      requests,
                      dbConstituencies
                    ),
                    tenderBids,
                    announcements,
                    dbConstituencies
                  ),
                  constScope
                )}
                zmw={zmw}
              />
            )}

            {/* TAB CONTENT: FLAGGED AUDIT DASHBOARD */}
            {adminSubTab === 'flagged' && (
              <AdminFlaggedAuditDashboard
                rows={flaggedAuditRows}
                constScope={constScope}
                totalRawFlaggedIds={flaggedProjectIds.size}
                onInspectEdit={(project) => setEditingAdminProject(project)}
                onViewLedger={(project) => setSelectedProject(project)}
                onUpdateStatus={handleUpdateProjectStatus}
                onClearFlag={handleClearProjectFlag}
                onClearAllFlags={handleClearAllProjectFlags}
                onGoToProjects={() => setActiveTab('projects')}
              />
            )}

            {/* TAB CONTENT: PROJECTS */}
            {adminSubTab === 'projects' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Projects Table */}
                <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="border-b border-bo pb-2 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h3 className="font-serif font-bold text-base">📂 Direct Projects Registry Maintenance</h3>
                      <p className="text-[11px] text-mu">Click any project row to open the daily fund usage, materials, contractor &amp; receipt editor, or select rows to bulk update status.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {flaggedAuditRows.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAdminSubTab('flagged')}
                          className="text-[10px] uppercase font-bold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1 rounded-md cursor-pointer transition-colors"
                        >
                          🚩 Review {flaggedAuditRows.length} Flagged →
                        </button>
                      )}
                      <span className="text-[10px] uppercase font-bold bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-md">
                        {filteredAdminProjects.length === projects.length
                          ? `${projects.length} Total Projects`
                          : `${filteredAdminProjects.length} of ${projects.length} Projects`}
                      </span>
                    </div>
                  </div>
                  <div className="bg-bg/50 p-2.5 rounded-xl border border-bo/60">
                    <input
                      type="text"
                      aria-label="Search admin projects"
                      placeholder="Search project, ID, constituency, MP, or contractor..."
                      value={adminProjSearch}
                      onChange={(e) => setAdminProjSearch(e.target.value)}
                      className="w-full px-3 py-1.5 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
                    />
                  </div>
                  {selectedAdminProjIds.length > 0 && (() => {
                    const visibleSelectedCount = visibleAdminProjIds.filter((id) =>
                      selectedAdminProjIds.includes(id)
                    ).length;
                    return (
                    <div
                      data-testid="admin-bulk-action-bar"
                      className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-forest text-white font-bold text-[11px] tabular-nums">
                          {selectedAdminProjIds.length}
                        </span>
                        <span className="font-semibold text-ink">
                          project{selectedAdminProjIds.length === 1 ? '' : 's'} selected
                        </span>
                        {visibleSelectedCount < selectedAdminProjIds.length && (
                          <span className="text-[11px] text-mu">
                            ({visibleSelectedCount} shown in filter)
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor="bulk-project-status-select" className="text-[11px] font-semibold text-mu">
                          Set status:
                        </label>
                        <select
                          id="bulk-project-status-select"
                          aria-label="Bulk target status"
                          value={bulkProjStatus}
                          disabled={bulkProjUpdating}
                          onChange={(e) => setBulkProjStatus(e.target.value as Project['status'])}
                          className="px-2.5 py-1.5 border border-bo rounded-lg text-xs font-semibold bg-white focus:outline-none focus:border-forest"
                        >
                          <option value="planned">Planned</option>
                          <option value="ongoing">Ongoing</option>
                          <option value="stalled">Stalled</option>
                          <option value="complete">Complete</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleBulkUpdateProjectStatus}
                          disabled={bulkProjUpdating}
                          className="bg-forest hover:bg-leaf disabled:opacity-60 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {bulkProjUpdating ? 'Applying...' : `Apply Status (${selectedAdminProjIds.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedAdminProjIds([])}
                          disabled={bulkProjUpdating}
                          className="bg-white hover:bg-bg border border-bo text-ink px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    );
                  })()}
                  <div className="overflow-x-auto max-h-[600px] overflow-y-auto pr-1">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-bg/40 border-b border-bo font-semibold text-mu uppercase tracking-wider sticky top-0 bg-white z-10 text-[10px]">
                          <th className="py-2.5 px-1.5 w-8 text-center">
                            <input
                              type="checkbox"
                              aria-label="Select all visible projects"
                              checked={allVisibleAdminSelected}
                              disabled={filteredAdminProjects.length === 0}
                              ref={(el) => {
                                if (el) el.indeterminate = someVisibleAdminSelected;
                              }}
                              onChange={() =>
                                setSelectedAdminProjIds((prev) => toggleSelectAllVisible(prev, visibleAdminProjIds))
                              }
                              className="w-4 h-4 rounded border-bo accent-forest cursor-pointer align-middle"
                            />
                          </th>
                          <th className="py-2.5 px-1.5 min-w-[165px]">Project Name</th>
                          <th className="py-2.5 px-1.5">Assigned MP</th>
                          <th className="py-2.5 px-1.5">Budget / Funds</th>
                          <th className="py-2.5 px-1.5">Status</th>
                          <th className="py-2.5 px-1.5">Auto %</th>
                          <th className="py-2.5 px-1.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAdminProjects.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-xs text-mu">
                              No projects match &ldquo;{adminProjSearch.trim()}&rdquo;.
                            </td>
                          </tr>
                        ) : (
                        filteredAdminProjects.map((p) => {
                          const edit = projEdits[p.id] || { name: p.name, mp: getProjectMp(p), budget: String(p.budget), status: p.status };
                          const setEdit = (fields: Partial<typeof edit>) => {
                            dirtyProjIdsRef.current[p.id] = true;
                            setProjEdits(prev => ({ ...prev, [p.id]: { ...edit, ...fields } }));
                          };
                          const isSelected = selectedAdminProjIds.includes(p.id);
                          const previewBudget = Math.max(0, parseInt(edit.budget, 10) || 0);
                          const liveMetrics = calculateProjectMetrics({
                            ...p,
                            budget: previewBudget,
                            status: edit.status as Project['status'],
                          });

                          return (
                          <tr
                            key={p.id}
                            onClick={() => setEditingAdminProject(p)}
                            className={`border-b border-bo/60 cursor-pointer transition-colors ${
                              isSelected ? 'bg-emerald-50/70 hover:bg-emerald-50' : 'hover:bg-indigo-50/30'
                            }`}
                          >
                            <td className="py-2 px-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                aria-label={`Select project ${p.name}`}
                                checked={isSelected}
                                onChange={() =>
                                  setSelectedAdminProjIds((prev) => toggleAdminSelection(prev, p.id))
                                }
                                className="w-4 h-4 rounded border-bo accent-forest cursor-pointer align-middle"
                              />
                            </td>
                            <td className="py-2 px-1.5 min-w-[165px]">
                              <div className="space-y-0.5">
                                <input
                                  type="text"
                                  value={edit.name}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={e => setEdit({ name: e.target.value })}
                                  className="w-full px-2 py-1 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest bg-white"
                                />
                                <p className="text-[9px] text-mu px-1 flex flex-wrap items-center gap-1">
                                  <span>
                                    {p.id} · {p.constituency} · {p.sector}
                                    {liveMetrics.latestContractor ? ` · ${liveMetrics.latestContractor}` : ''}
                                  </span>
                                  {(flaggedProjectIds.has(p.id) || p.flagged === true) && (
                                    <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-red-50 text-red-700 border border-red-200 font-bold">
                                      🚩 Flagged
                                    </span>
                                  )}
                                </p>
                              </div>
                            </td>
                            <td className="py-2 px-1.5">
                              <input
                                type="text"
                                value={edit.mp}
                                onClick={(e) => e.stopPropagation()}
                                onChange={e => setEdit({ mp: e.target.value })}
                                className="w-20 px-1.5 py-1 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest bg-white"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <div className="space-y-0.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={edit.budget}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={e => setEdit({ budget: e.target.value })}
                                  className="w-24 px-1.5 py-1 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest bg-white font-semibold"
                                />
                                <p className="text-[9px] text-emerald-700 px-0.5">Used: {zmw(liveMetrics.spent)}</p>
                                <p className={`text-[9px] px-0.5 ${liveMetrics.overBudget ? 'text-red-600 font-bold' : 'text-amber-700'}`}>
                                  {liveMetrics.overBudget ? `Over by ${zmw(liveMetrics.overBudgetAmount)}` : `Remaining: ${zmw(liveMetrics.remaining)}`}
                                </p>
                              </div>
                            </td>
                            <td className="py-2 px-1.5">
                              <select
                                value={edit.status}
                                onClick={(e) => e.stopPropagation()}
                                onChange={e => setEdit({ status: e.target.value })}
                                className="px-1.5 py-1 border border-bo rounded-lg text-xs focus:outline-none bg-white"
                              >
                                <option value="planned">Planned</option>
                                <option value="ongoing">Ongoing</option>
                                <option value="stalled">Stalled</option>
                                <option value="complete">Complete</option>
                              </select>
                            </td>
                            <td className="py-2 px-1.5 whitespace-nowrap">
                              <div className="space-y-0.5 text-[10px] font-mono tabular-nums">
                                <div className={`font-semibold ${liveMetrics.overBudget ? 'text-red-600' : 'text-ink'}`}>
                                  {liveMetrics.utilizationPct.toFixed(1)}% used
                                </div>
                                <div className={`font-bold ${
                                  liveMetrics.transparencyPct >= 75 ? 'text-emerald-700' :
                                  liveMetrics.transparencyPct >= 45 ? 'text-amber-600' : 'text-red-600'
                                }`}>
                                  {liveMetrics.transparencyPct}% transp.
                                </div>
                                <div className="text-[9px] text-mu">{liveMetrics.dailyLogsCount} daily log(s)</div>
                              </div>
                            </td>
                            <td className="py-2 px-1.5 text-right whitespace-nowrap">
                              <div className="inline-flex flex-col items-end gap-1">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingAdminProject(p);
                                  }}
                                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white px-2 py-1 rounded-lg font-semibold text-[10px] cursor-pointer"
                                >
                                  Edit / Daily Log
                                </button>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      const budgetVal = Math.max(0, parseInt(edit.budget, 10) || 0);
                                      await handleUpdateProjectAll(p.id, {
                                        name: edit.name.trim() || p.name,
                                        mp: edit.mp.trim() || p.mp,
                                        budget: budgetVal,
                                        status: edit.status as Project['status'],
                                      });
                                    }}
                                    className="bg-forest hover:bg-leaf text-white px-2 py-1 rounded-lg font-semibold text-[10px] cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete project ${p.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteProject(p.id);
                                    }}
                                    className="bg-red-50 hover:bg-red-100 text-red-600 px-2 py-1 rounded-lg font-semibold text-[10px] cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                          );
                        })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Spawn new Project & Requests/Reports */}
                <div className="lg:col-span-4 space-y-6">
                  {/* Spawn New Project */}
                  <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                    <h3 className="font-serif font-bold text-sm border-b border-bo pb-2 flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-emerald-600" /> Spawn New Project
                    </h3>
                    <form onSubmit={handleAddProject} className="space-y-3.5 text-xs">
                      <div className="space-y-1">
                        <label className="text-mu font-semibold block">Project Name *</label>
                        <input
                          type="text"
                          placeholder="e.g. Ndola Secondary Library"
                          value={newProjName}
                          onChange={(e) => setNewProjName(e.target.value)}
                          className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-mu font-semibold block">Target Constituency *</label>
                        {constScope ? (
                          <div className="w-full px-3 py-2 border border-yellow-200 bg-yellow-50 rounded-xl text-xs font-bold text-yellow-800">
                            📍 {constScope} (locked to your constituency)
                          </div>
                        ) : (
                        <select
                          value={newProjConst}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewProjConst(val);
                            const found = dbConstituencies.find((c) => c.name === val);
                            if (found) {
                              setNewProjMp(found.mp);
                            }
                          }}
                          className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none bg-white"
                        >
                          {dbConstituencies.map((c) => (
                            <option key={c.name} value={c.name}>{c.name}</option>
                          ))}
                        </select>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-mu font-semibold block">Primary Sector *</label>
                          <select
                            value={newProjSector}
                            onChange={(e) => setNewProjSector(e.target.value)}
                            className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none bg-white"
                          >
                            {['Education', 'Health', 'Roads', 'Water', 'Agriculture', 'Youth'].map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-mu font-semibold block">Allocation (ZMW) *</label>
                          <input
                            type="number"
                            placeholder="Budget amount"
                            value={newProjBudget}
                            onChange={(e) => setNewProjBudget(e.target.value)}
                            className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-mu font-semibold block">Hon. Member of Parliament</label>
                        <input
                          type="text"
                          placeholder="e.g. Hon. Mpundu"
                          value={newProjMp}
                          onChange={(e) => setNewProjMp(e.target.value)}
                          className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-forest hover:bg-leaf text-white py-2.5 rounded-xl font-semibold transition-colors cursor-pointer"
                      >
                        Publish Project Live ➕
                      </button>
                    </form>
                  </div>

                  {/* Citizen Submissions Quick-Jump Inbox */}
                  <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3.5">
                    <div className="border-b border-bo pb-2">
                      <h3 className="font-serif font-bold text-sm text-ink flex items-center justify-between gap-2">
                        <span>📥 Incoming Citizen Inbox</span>
                        {constScope && (
                          <span className="text-[10px] font-normal text-yellow-700 bg-yellow-50 px-2 py-0.5 rounded-full">
                            📍 {constScope}
                          </span>
                        )}
                      </h3>
                      <p className="text-[11px] text-mu mt-0.5">
                        Review community project proposals and whistleblower alerts in their dedicated desks.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setAdminSubTab('requests')}
                        className="w-full text-left p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif font-bold text-xs text-amber-900">
                            🗣️ Citizen Project Requests
                          </span>
                          <span className="text-[10px] font-bold bg-amber-600 text-white px-2 py-0.5 rounded-full tabular-nums">
                            {requests.length} total
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-800/90 mt-1">
                          {requests.filter((r) => r.status === 'Pending').length} pending review ·{' '}
                          {requests.filter((r) => r.status === 'Approved').length} approved
                        </p>
                        <span className="inline-block text-[11px] font-semibold text-amber-900 group-hover:underline mt-1.5">
                          Open Requests Desk →
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminSubTab('reports')}
                        className="w-full text-left p-3.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-50 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif font-bold text-xs text-red-900 flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                            <span>Misuse Reports (ACC)</span>
                          </span>
                          <span className="text-[10px] font-bold bg-red-600 text-white px-2 py-0.5 rounded-full tabular-nums">
                            {reports.length} total
                          </span>
                        </div>
                        <p className="text-[11px] text-red-800/90 mt-1">
                          {reports.filter((r) => r.status !== 'Closed').length} active case(s) ·{' '}
                          {reports.filter((r) => r.acc).length} ACC flagged
                        </p>
                        <span className="inline-block text-[11px] font-semibold text-red-900 group-hover:underline mt-1.5">
                          Open Reports Desk →
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: DEDICATED CITIZEN REQUESTS DESK */}
            {adminSubTab === 'requests' && (() => {
              const q = adminReqSearch.trim().toLowerCase();
              const filteredAdminRequests = [...requests]
                .filter((r) => {
                  const matchesStatus = adminReqStatusFilter === 'ALL' || r.status === adminReqStatusFilter;
                  const matchesQuery =
                    !q ||
                    r.name.toLowerCase().includes(q) ||
                    r.id.toLowerCase().includes(q) ||
                    r.constituency.toLowerCase().includes(q) ||
                    (r.submitterName || '').toLowerCase().includes(q) ||
                    (r.desc || '').toLowerCase().includes(q);
                  return matchesStatus && matchesQuery;
                })
                .sort((a, b) =>
                  requestSortMode === 'votes'
                    ? (b.votes || 0) - (a.votes || 0)
                    : (b.date || '').localeCompare(a.date || '')
                );

              return (
                <div className="space-y-5">
                  <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                        <span>✉️ Intake &amp; Email Decision Desk (No Stage Processing Here)</span>
                        <span className="bg-white border border-amber-200 text-amber-900 text-[10px] font-mono px-2 py-0.5 rounded-full tabular-nums">
                          {adminTabIncoming.counts.requests} awaiting screening
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        Use this tab only to review citizen infrastructure proposals and email an <strong>Approved</strong>, <strong>Under Review</strong>, or <strong>Rejected</strong> decision to the applicant. Approved requests automatically enter <strong>WDC &amp; Appraisals</strong> and proceed through <strong>Requisitions → Cashbook Release → Contracts &amp; IPCs → Live Projects</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdminSubTab('wdc_appraisals')}
                      className="bg-amber-900 hover:bg-amber-800 text-white text-[11px] font-bold px-3.5 py-2 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Open WDC &amp; Appraisals →
                    </button>
                  </div>

                  <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
                      <div>
                        <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
                          <span>🗣️ Citizen Project Requests Desk</span>
                          {constScope && (
                            <span className="text-[10px] font-semibold text-yellow-700 bg-yellow-50 border border-yellow-200 px-2.5 py-0.5 rounded-full">
                              📍 {constScope} only
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-mu mt-0.5">
                          Communicate Approved or Rejected intake decisions via Email with an optional note; departmental tabs execute appraisal, procurement, and Treasury payment.
                        </p>
                      </div>
                      <div className="inline-flex bg-bg border border-bo rounded-xl p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setRequestSortMode('votes')}
                          className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            requestSortMode === 'votes' ? 'bg-white shadow-sm text-ink' : 'text-mu'
                          }`}
                        >
                          👍 Most Supported
                        </button>
                        <button
                          type="button"
                          onClick={() => setRequestSortMode('date')}
                          className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            requestSortMode === 'date' ? 'bg-white shadow-sm text-ink' : 'text-mu'
                          }`}
                        >
                          🕒 Newest
                        </button>
                      </div>
                    </div>

                    {/* KPI Summary Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                      {([
                        { key: 'ALL', label: 'All Requests', count: requests.length, color: 'text-ink border-bo bg-slate-50/70' },
                        { key: 'Pending', label: 'Pending', count: requests.filter((r) => r.status === 'Pending').length, color: 'text-amber-800 border-amber-200 bg-amber-50/60' },
                        { key: 'Under Review', label: 'Under Review', count: requests.filter((r) => r.status === 'Under Review').length, color: 'text-sky-800 border-sky-200 bg-sky-50/60' },
                        { key: 'Approved', label: 'Approved', count: requests.filter((r) => r.status === 'Approved').length, color: 'text-emerald-800 border-emerald-200 bg-emerald-50/60' },
                        { key: 'Rejected', label: 'Rejected', count: requests.filter((r) => r.status === 'Rejected').length, color: 'text-red-800 border-red-200 bg-red-50/60' },
                      ] as const).map((kpi) => (
                        <button
                          key={kpi.key}
                          type="button"
                          onClick={() => setAdminReqStatusFilter(kpi.key)}
                          className={`rounded-xl border p-2.5 cursor-pointer transition-all ${kpi.color} ${
                            adminReqStatusFilter === kpi.key ? 'ring-2 ring-forest/40 shadow-sm' : 'opacity-85 hover:opacity-100'
                          }`}
                        >
                          <span className="text-[10px] font-bold uppercase block">{kpi.label}</span>
                          <strong className="font-serif text-lg tabular-nums">{kpi.count}</strong>
                        </button>
                      ))}
                    </div>

                    {/* Search Bar */}
                    <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                      <input
                        type="text"
                        placeholder="Search by project name, request ID, constituency, submitter, or description..."
                        value={adminReqSearch}
                        onChange={(e) => setAdminReqSearch(e.target.value)}
                        className="flex-1 px-3.5 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
                      />
                      {(adminReqSearch || adminReqStatusFilter !== 'ALL') && (
                        <button
                          type="button"
                          onClick={() => { setAdminReqSearch(''); setAdminReqStatusFilter('ALL'); }}
                          className="px-3 py-2 border border-bo rounded-xl text-xs font-semibold text-mu hover:text-ink bg-slate-50 cursor-pointer shrink-0"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredAdminRequests.length > 0 ? (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {filteredAdminRequests.map((r) => {
                        const reqStage = resolveRequestStage(r);
                        const reqRoute = getStageRouteDescriptor('request', reqStage);
                        const isBusy = reqEmailBusyId === r.id;
                        const noteValue = reqEmailNotes[r.id] ?? '';
                        return (
                        <div key={r.id} className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3 flex flex-col justify-between">
                          <div className="space-y-3">
                            <div className="flex justify-between items-start gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mu mb-1">
                                  <span className="font-mono font-bold text-ink">{r.id}</span>
                                  <span>·</span>
                                  <span className="font-semibold text-forest">{r.constituency}</span>
                                  {r.sector && (
                                    <>
                                      <span>·</span>
                                      <span>{r.sector}</span>
                                    </>
                                  )}
                                  <span>·</span>
                                  <span>{r.date}</span>
                                </div>
                                <h4 className="font-serif font-bold text-base text-ink leading-snug">{r.name}</h4>
                                {(r.submitterName || r.cost) && (
                                  <p className="text-[11px] text-mu mt-1">
                                    {r.submitterName ? `Submitted by ${r.submitterName}` : ''}
                                    {r.submitterName && r.cost ? ' · ' : ''}
                                    {r.cost ? `Est. Budget: ${zmw(Number(r.cost))}` : ''}
                                    {r.beneficiaries ? ` · ${Number(r.beneficiaries).toLocaleString()} beneficiaries` : ''}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                                  <span className="text-mu">
                                    ✉️ <strong className="text-ink">{r.submitterEmail?.trim() || 'No email on file'}</strong>
                                  </span>
                                  {r.decisionEmailStatus && (
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                      r.decisionEmailStatus === 'Sent'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : r.decisionEmailStatus === 'Failed'
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                          : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}>
                                      Email: {r.decisionEmailStatus}
                                      {r.decisionEmailSentAt ? ` (${r.decisionEmailSentAt.slice(0, 10)})` : ''}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full ${
                                  r.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' :
                                  r.status === 'Rejected' ? 'bg-red-100 text-red-800' :
                                  r.status === 'Under Review' ? 'bg-blue-100 text-blue-800' :
                                  'bg-amber-100 text-amber-800'
                                }`}>{r.status}</span>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full tabular-nums">👍 {r.votes || 0}</span>
                                  <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full tabular-nums">👎 {r.rejects || 0}</span>
                                </div>
                              </div>
                            </div>

                            <p className="text-xs text-ink leading-relaxed bg-slate-50/70 border border-bo/60 rounded-xl p-3">
                              {r.desc}
                            </p>

                            {r.adminDecisionNote && (
                              <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl px-3 py-2 text-[11px] text-indigo-950">
                                <strong className="font-semibold">Last Emailed Note:</strong> {r.adminDecisionNote}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-bo rounded-xl px-3 py-2 text-[11px]">
                              <span className="text-mu">
                                {r.status === 'Rejected' ? (
                                  <>
                                    Intake Outcome: <strong className="text-red-700">Rejected (Applicant Notified)</strong>
                                  </>
                                ) : reqRoute.currentTab.tabId === 'requests' ? (
                                  <>
                                    Intake Status: <strong className="text-amber-800">Awaiting Intake Email Decision</strong>
                                  </>
                                ) : (
                                  <>
                                    Notified Department: <strong className="text-forest">{reqRoute.currentTab.label}</strong>
                                  </>
                                )}
                              </span>
                              {r.decisionEmailSentAt && (
                                <span className="text-[10px] font-mono text-mu">
                                  Email {r.decisionEmailStatus || 'Logged'} · {r.decisionEmailSentAt.slice(0, 10)}
                                </span>
                              )}
                            </div>

                            {r.comments && r.comments.length > 0 && (
                              <div className="bg-bg/60 border border-bo/60 rounded-xl p-3 space-y-1">
                                <p className="text-[10px] font-bold text-mu uppercase">
                                  💬 {r.comments.length} citizen comment{r.comments.length > 1 ? 's' : ''}
                                </p>
                                {r.comments.slice(-3).map((c) => (
                                  <p key={c.id} className="text-[11px] text-ink leading-snug">
                                    <span className="font-semibold">{c.author}</span> <span className="text-mu">({c.date}):</span> {c.text}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="space-y-2.5 pt-2 border-t border-bo/60">
                            <input
                              type="text"
                              value={noteValue}
                              onChange={(e) => setReqEmailNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                              placeholder="Optional email note to citizen (e.g. reason for approval/rejection or missing BOQ details)..."
                              className="w-full px-3 py-1.5 border border-bo rounded-lg text-[11px] bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
                            />
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => { setSelectedRequest(r); setReqReviewOpen(true); }}
                                className="flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                              >
                                <Eye className="w-3.5 h-3.5" /> Full Review
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateReqStatus(r.id, 'Approved', noteValue)}
                                className="bg-emerald-100 hover:bg-emerald-200 disabled:opacity-50 text-emerald-800 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                              >
                                {isBusy ? 'Sending...' : '✉️ Approve & Email'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateReqStatus(r.id, 'Under Review', noteValue)}
                                className="bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-700 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                              >
                                🔍 Under Review &amp; Email
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateReqStatus(r.id, 'Rejected', noteValue)}
                                className="bg-red-100 hover:bg-red-200 disabled:opacity-50 text-red-800 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                              >
                                ❌ Reject &amp; Email
                              </button>
                              {r.submitterEmail?.trim() && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleResendRequestEmail(r, noteValue)}
                                  className="bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                >
                                  ↻ Resend Email
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => { setSelectedRequest(r); handleAnalyzeRequest(r); }}
                                className="bg-purple-50 hover:bg-purple-100 text-purple-700 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                              >
                                🤖 AI Evaluate
                              </button>
                              {r.status === 'Approved' && reqRoute.currentTab.tabId !== 'requests' && (
                                <button
                                  type="button"
                                  onClick={() => setAdminSubTab(reqRoute.currentTab.tabId)}
                                  className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                >
                                  Open {reqRoute.currentTab.label} →
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteRequest(r.id)}
                                className="flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors ml-auto whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            </div>

                            {selectedRequest?.id === r.id && !reqReviewOpen && (
                              <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-3 text-xs text-slate-700 leading-relaxed space-y-2">
                                <div className="flex justify-between items-center">
                                  <h5 className="font-bold text-indigo-700 flex items-center gap-1 uppercase tracking-wider text-[10px]">
                                    🤖 AI Viability Assessment
                                  </h5>
                                  <button type="button" onClick={() => setSelectedRequest(null)} className="text-mu hover:text-ink font-bold cursor-pointer">✕</button>
                                </div>
                                {aiReqAnalysisLoading ? (
                                  <div className="flex items-center gap-1.5 text-xs text-mu">
                                    <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full"></span>
                                    Evaluating viability and sector duplication risk...
                                  </div>
                                ) : aiReqAnalysis ? (
                                  <div className="space-y-1.5">
                                    {aiReqNotice && (
                                      <div className="bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 text-[11px] text-amber-900">
                                        {aiReqNotice}
                                      </div>
                                    )}
                                    <div className="bg-white p-3 rounded-lg border border-indigo-100 whitespace-pre-line leading-relaxed text-xs">{aiReqAnalysis}</div>
                                  </div>
                                ) : (
                                  <p className="text-xs text-mu italic">Analysis not available.</p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-white border border-bo rounded-2xl p-10 text-center text-xs text-mu">
                      {requests.length === 0
                        ? 'No community project requests have been submitted yet.'
                        : 'No citizen requests match the current search or status filter.'}
                    </div>
                  )}

                  <StageMovementTable
                    requests={requests}
                    applications={applications}
                    vouchers={filterIcdfmisByScope(
                      mergeTenderVouchers(
                        mergeSystematicVouchers(
                          dbIcdfmisVouchers,
                          applications,
                          requests,
                          dbConstituencies
                        ),
                        tenderBids,
                        announcements,
                        dbConstituencies
                      ),
                      constScope
                    )}
                    zmw={zmw}
                    onNavigateDepartment={(t) => setAdminSubTab(t)}
                  />
                </div>
              );
            })()}

            {/* TAB CONTENT: DEDICATED MISUSE REPORTS (ACC) DESK */}
            {adminSubTab === 'reports' && (() => {
              const q = adminRepSearch.trim().toLowerCase();
              const filteredAdminReports = [...reports]
                .filter((r) => {
                  const matchesStatus = adminRepStatusFilter === 'ALL' || r.status === adminRepStatusFilter;
                  const matchesAcc = !adminRepAccOnly || Boolean(r.acc);
                  const matchesQuery =
                    !q ||
                    r.id.toLowerCase().includes(q) ||
                    r.type.toLowerCase().includes(q) ||
                    r.constituency.toLowerCase().includes(q) ||
                    (r.proj || '').toLowerCase().includes(q) ||
                    (r.desc || '').toLowerCase().includes(q);
                  return matchesStatus && matchesAcc && matchesQuery;
                })
                .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

              return (
                <div className="space-y-5">
                  <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
                      <div>
                        <h3 className="font-serif font-bold text-lg text-red-800 flex items-center gap-2">
                          <ShieldAlert className="w-5 h-5 text-red-600" />
                          <span>Whistleblower &amp; ACC Misuse Reports Desk</span>
                          {constScope && (
                            <span className="text-[10px] font-semibold text-yellow-700 bg-yellow-50 border border-yellow-200 px-2.5 py-0.5 rounded-full">
                              📍 {constScope} only
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-mu mt-0.5">
                          Inspect incoming misuse reports, open attached photo evidence, escalate cases to the Anti-Corruption Commission (ACC), or close resolved files.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink bg-red-50/70 border border-red-200 px-3 py-1.5 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={adminRepAccOnly}
                          onChange={(e) => setAdminRepAccOnly(e.target.checked)}
                          className="w-4 h-4 accent-red-700 rounded cursor-pointer"
                        />
                        <span>ACC-Flagged Only ({reports.filter((r) => r.acc).length})</span>
                      </label>
                    </div>

                    {/* KPI Summary Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                      {([
                        { key: 'ALL', label: 'All Reports', count: reports.length, color: 'text-ink border-bo bg-slate-50/70' },
                        { key: 'Received', label: 'Received', count: reports.filter((r) => r.status === 'Received').length, color: 'text-red-800 border-red-200 bg-red-50/60' },
                        { key: 'Under review', label: 'Under Review', count: reports.filter((r) => r.status === 'Under review').length, color: 'text-sky-800 border-sky-200 bg-sky-50/60' },
                        { key: 'Escalated to ACC', label: 'Escalated to ACC', count: reports.filter((r) => r.status === 'Escalated to ACC').length, color: 'text-amber-800 border-amber-200 bg-amber-50/60' },
                        { key: 'Closed', label: 'Closed', count: reports.filter((r) => r.status === 'Closed').length, color: 'text-slate-700 border-slate-200 bg-slate-100/70' },
                      ] as const).map((kpi) => (
                        <button
                          key={kpi.key}
                          type="button"
                          onClick={() => setAdminRepStatusFilter(kpi.key)}
                          className={`rounded-xl border p-2.5 cursor-pointer transition-all ${kpi.color} ${
                            adminRepStatusFilter === kpi.key ? 'ring-2 ring-red-500/40 shadow-sm' : 'opacity-85 hover:opacity-100'
                          }`}
                        >
                          <span className="text-[10px] font-bold uppercase block">{kpi.label}</span>
                          <strong className="font-serif text-lg tabular-nums">{kpi.count}</strong>
                        </button>
                      ))}
                    </div>

                    {/* Search Bar */}
                    <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                      <input
                        type="text"
                        placeholder="Search by report ID, issue type, constituency, project name, or description..."
                        value={adminRepSearch}
                        onChange={(e) => setAdminRepSearch(e.target.value)}
                        className="flex-1 px-3.5 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-red-600"
                      />
                      {(adminRepSearch || adminRepStatusFilter !== 'ALL' || adminRepAccOnly) && (
                        <button
                          type="button"
                          onClick={() => { setAdminRepSearch(''); setAdminRepStatusFilter('ALL'); setAdminRepAccOnly(false); }}
                          className="px-3 py-2 border border-bo rounded-xl text-xs font-semibold text-mu hover:text-ink bg-slate-50 cursor-pointer shrink-0"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredAdminReports.length > 0 ? (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {filteredAdminReports.map((r) => (
                        <div key={r.id} className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3 flex flex-col justify-between">
                          <div className="space-y-2.5">
                            <div className="flex justify-between items-start gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mu mb-1">
                                  <span className="font-mono font-bold text-ink">{r.id}</span>
                                  <span>·</span>
                                  <span className="font-semibold text-red-700">{r.constituency}</span>
                                  <span>·</span>
                                  <span>{r.date}</span>
                                </div>
                                <h4 className="font-serif font-bold text-base text-ink">{r.type}</h4>
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full ${
                                  r.status === 'Escalated to ACC' ? 'bg-amber-100 text-amber-800' :
                                  r.status === 'Under review' ? 'bg-blue-100 text-blue-800' :
                                  r.status === 'Closed' ? 'bg-slate-200 text-slate-700' :
                                  'bg-red-100 text-red-800'
                                }`}>{r.status}</span>
                                {r.acc && (
                                  <span className="text-[9px] uppercase font-bold bg-red-700 text-white px-2 py-0.5 rounded-full">
                                    ACC Priority
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-bo/60">
                              <div>
                                <span className="text-mu block text-[10px]">Project</span>
                                <strong className="text-ink font-medium">{r.proj || 'General'}</strong>
                              </div>
                              <div>
                                <span className="text-mu block text-[10px]">Estimated Amount</span>
                                <strong className="text-ink font-medium">{r.amount || 'Unknown'}</strong>
                              </div>
                              <div>
                                <span className="text-mu block text-[10px]">Contact</span>
                                <strong className="text-ink font-medium">{r.contact || 'Anonymous'}</strong>
                              </div>
                            </div>

                            <p className="text-xs text-ink leading-relaxed bg-bg/50 p-3 rounded-xl border border-bo/50">
                              {r.desc}
                            </p>

                            {r.photoUrl && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => setPreviewAttachment({
                                    id: r.id,
                                    name: `Evidence — ${r.id}`,
                                    type: 'image/jpeg',
                                    dataUrl: r.photoUrl!,
                                    uploadedAt: r.date,
                                  })}
                                  className="group relative inline-block rounded-xl overflow-hidden border border-bo hover:border-forest cursor-pointer transition-colors"
                                  title="Click to open full evidence photo"
                                >
                                  <img
                                    src={r.photoUrl}
                                    alt={`Evidence for ${r.id}`}
                                    className="h-28 w-auto max-w-[240px] object-cover"
                                  />
                                  <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-white text-[10px] font-semibold px-2 py-0.5 rounded inline-flex items-center gap-1">
                                    <Eye className="w-3 h-3" /> Open Evidence
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-bo/60">
                            <button
                              type="button"
                              onClick={() => handleUpdateReportStatus(r.id, 'Under review')}
                              className="bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
                            >
                              🔍 Under Review
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateReportStatus(r.id, 'Escalated to ACC')}
                              className="bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
                            >
                              🚨 Escalate to ACC
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateReportStatus(r.id, 'Closed')}
                              className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
                            >
                              ✓ Close File
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteReport(r.id)}
                              className="flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors ml-auto"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-white border border-bo rounded-2xl p-10 text-center text-xs text-mu">
                      {reports.length === 0
                        ? 'No active whistleblower misuse reports have been filed yet.'
                        : 'No misuse reports match the current search or status filter.'}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* TAB CONTENT: CONSTITUENCIES */}
            {adminSubTab === 'constituencies' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Constituencies Table & Search */}
                <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="border-b border-bo pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif font-bold text-base">🗺️ Constituencies System Records</h3>
                      <p className="text-[11px] text-mu">Remaining fund and transparency % automatically sync with Project Maintenance Registry entries and match Citizen displays.</p>
                    </div>
                    <span className="text-[10px] uppercase font-bold bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-md">
                      {constScope ? `1 Scoped Record (${constScope})` : `${scopedConstituencies.length} Active Records`}
                    </span>
                  </div>

                  {/* Search Bar */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-bg/50 p-3 rounded-xl border border-bo/60">
                    <input
                      type="text"
                      placeholder="Search name or MP..."
                      value={adminConstSearch}
                      onChange={(e) => setAdminConstSearch(e.target.value)}
                      className="px-3 py-1.5 border border-bo rounded-xl text-xs bg-white focus:outline-none"
                    />
                    <select
                      value={adminConstProv}
                      onChange={(e) => setAdminConstProv(e.target.value)}
                      className="px-3 py-1.5 border border-bo rounded-xl text-xs bg-white focus:outline-none"
                    >
                      <option value="">All Provinces</option>
                      {['Central','Copperbelt','Eastern','Luapula','Lusaka','Muchinga','Northern','North-Western','Southern','Western'].map((prov) => (
                        <option key={prov} value={prov}>{prov}</option>
                      ))}
                    </select>
                  </div>

                  {/* List */}
                  <div className="overflow-x-auto max-h-[500px] overflow-y-auto pr-1">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-bg/40 border-b border-bo font-semibold text-mu uppercase tracking-wider sticky top-0 bg-white z-10">
                          <th className="py-2.5 px-2">Constituency</th>
                          <th className="py-2.5 px-2">Province</th>
                          <th className="py-2.5 px-2">MP Name</th>
                          <th className="py-2.5 px-2">Allocation (ZMW)</th>
                          <th className="py-2.5 px-2">Auto Transp.</th>
                          <th className="py-2.5 px-2 text-right">Commit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scopedConstituencies
                          .filter((c) => {
                            const q = deferredAdminConstSearch.trim().toLowerCase();
                            const matchesSearch = !q || c.name.toLowerCase().includes(q) || c.mp.toLowerCase().includes(q);
                            const matchesProv = !adminConstProv || c.province === adminConstProv;
                            return matchesSearch && matchesProv;
                          })
                          .map((c) => {
                            const edit = constEdits[c.name] || { mp: c.mp, allocated: String(c.allocated || CDF_PER_CONSTITUENCY) };
                            const setEdit = (fields: Partial<typeof edit>) => {
                              dirtyConstNamesRef.current[c.name] = true;
                              setConstEdits(prev => ({ ...prev, [c.name]: { ...edit, ...fields } }));
                            };
                            const parsedAllocRaw = Number(edit.allocated);
                            const previewAlloc = Number.isFinite(parsedAllocRaw) && parsedAllocRaw > 0
                              ? Math.round(parsedAllocRaw)
                              : CDF_PER_CONSTITUENCY;
                            const committedCm = constituencyRanking.find((item) => item.name === c.name);
                            const cm =
                              !dirtyConstNamesRef.current[c.name] && committedCm
                                ? committedCm
                                : calculateConstituencyMetrics(
                                    { ...c, allocated: previewAlloc },
                                    projects,
                                    reports
                                  );

                            return (
                            <tr key={c.name} className="border-b border-bo/60 hover:bg-slate-50/50">
                              <td className="py-2 px-2">
                                <p className="font-semibold text-ink">{c.name}</p>
                                <p className="text-[9px] text-mu tabular-nums">
                                  {cm.projectsCount} project(s) ({cm.completeCount} complete · {cm.ongoingCount} ongoing · {cm.stalledCount} stalled · {cm.plannedCount} planned) · Proj budget {zmw(cm.totalProjectBudget)} · {zmw(cm.spent)} used ({cm.disbursementRatioPct.toFixed(1)}%) · <span className="text-amber-700 font-semibold">{zmw(cm.remaining)} alloc remaining</span> · {cm.reportCount} report(s)
                                </p>
                              </td>
                              <td className="py-2 px-2 text-mu font-medium">{c.province}</td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={edit.mp}
                                  onChange={e => setEdit({ mp: e.target.value })}
                                  className="w-full px-2 py-1 border border-bo rounded-lg text-xs focus:outline-none focus:border-forest bg-white"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  value={edit.allocated}
                                  onChange={e => setEdit({ allocated: e.target.value })}
                                  className="w-28 px-2 py-1 border border-bo rounded-lg text-xs focus:outline-none bg-white"
                                />
                              </td>
                              <td className="py-2 px-2 whitespace-nowrap">
                                <span className={`font-serif font-extrabold text-sm ${
                                  cm.score >= 80 ? 'text-emerald-600' : cm.score >= 60 ? 'text-amber-500' : 'text-red-600'
                                }`}>
                                  {cm.score}%
                                </span>
                              </td>
                              <td className="py-2 px-2 text-right space-x-1 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateConstituency(c.name, {
                                    mp: edit.mp.trim() || c.mp,
                                    allocated: previewAlloc,
                                  })}
                                  className="bg-forest hover:bg-leaf text-white px-2 py-1 rounded-lg font-semibold text-[10px] cursor-pointer"
                                >
                                  Save
                                </button>
                                {!constScope && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteConstituency(c.name)}
                                    className="bg-red-50 hover:bg-red-100 text-red-600 px-2 py-1 rounded-lg font-semibold text-[10px] cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </td>
                            </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Add Constituency Form */}
                <div className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <h3 className="font-serif font-bold text-sm border-b border-bo pb-2 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-emerald-600" /> Spawn New Constituency
                  </h3>
                  <form onSubmit={handleAddConstituency} className="space-y-3.5 text-xs">
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Constituency Name *</label>
                      <input
                        type="text"
                        placeholder="e.g. Chipata Central"
                        value={newConstName}
                        onChange={(e) => setNewConstName(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Province *</label>
                      <select
                        value={newConstProvince}
                        onChange={(e) => setNewConstProvince(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none bg-white"
                      >
                        {['Lusaka', 'Copperbelt', 'Eastern', 'Southern', 'Central', 'Northern', 'Western', 'North-Western', 'Luapula', 'Muchinga'].map((prov) => (
                          <option key={prov} value={prov}>{prov}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Member of Parliament (MP) *</label>
                      <input
                        type="text"
                        placeholder="Hon. Name"
                        value={newConstMp}
                        onChange={(e) => setNewConstMp(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Budget Allocation (ZMW)</label>
                      <input
                        type="number"
                        placeholder="e.g. 30400000"
                        value={newConstAllocated}
                        onChange={(e) => setNewConstAllocated(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>
                    <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3 space-y-1">
                      <span className="text-[10px] font-bold text-indigo-800 uppercase block">Auto-Calculated Transparency</span>
                      <p className="text-[11px] text-slate-700 leading-relaxed">
                        Transparency % cannot be set manually. It starts at <strong>0%</strong> and updates automatically to match entries in the <strong>Project Maintenance Registry</strong>.
                      </p>
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-forest hover:bg-leaf text-white py-2.5 rounded-xl font-semibold transition-colors cursor-pointer"
                    >
                      Publish Constituency Live 🗺️
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* TAB CONTENT: PAYMENTS */}
            {adminSubTab === 'payments' && (
              <div className="space-y-6">
                <AdminPaymentGatewaysPanel />
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Active Gateways Table */}
                <div className="lg:col-span-8 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="border-b border-bo pb-2 flex justify-between items-center">
                    <h3 className="font-serif font-bold text-base">📱 Active Payment Gateways Configuration</h3>
                    <span className="text-[10px] uppercase font-bold bg-amber-50 text-amber-800 px-2.5 py-1 rounded-md">
                      {paymentMethods.length} Registered Channels
                    </span>
                  </div>

                  <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                    {paymentMethods.map((pm) => (
                      <div key={pm.id} className="border border-bo rounded-2xl p-4 bg-slate-50/40 space-y-3">
                        <div className="flex justify-between items-center border-b border-bo pb-2">
                          <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                            <input
                              type="text"
                              defaultValue={pm.icon}
                              id={`admin-p-icon-${pm.id}`}
                              className="w-8 text-center py-0.5 border border-bo rounded text-sm bg-white focus:outline-none"
                            />
                            <input
                              type="text"
                              defaultValue={pm.name}
                              id={`admin-p-name-${pm.id}`}
                              className="px-2 py-0.5 border border-bo rounded text-xs bg-white font-bold focus:outline-none text-ink"
                            />
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="text-[10px] text-mu font-semibold">ID: {pm.id}</span>
                            <input
                              type="color"
                              defaultValue={pm.color}
                              id={`admin-p-color-${pm.id}`}
                              className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                            />
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="space-y-1">
                            <label className="text-mu font-semibold block text-[10px]">Account Field Label</label>
                            <input
                              type="text"
                              defaultValue={pm.detailLabel}
                              id={`admin-p-label-${pm.id}`}
                              className="w-full px-2 py-1 border border-bo rounded-lg text-xs focus:outline-none bg-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-mu font-semibold block text-[10px]">Account Details / Phone Number</label>
                            <input
                              type="text"
                              defaultValue={pm.detail}
                              id={`admin-p-detail-${pm.id}`}
                              className="w-full px-2 py-1 border border-bo rounded-lg text-xs focus:outline-none bg-white"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-mu font-semibold block text-[10px]">Subscriber Instructions / Note</label>
                            <input
                              type="text"
                              defaultValue={pm.note}
                              id={`admin-p-note-${pm.id}`}
                              className="w-full px-2 py-1 border border-bo rounded-lg text-xs focus:outline-none bg-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t border-bo/50">
                          <button
                            onClick={() => {
                              const icon = (document.getElementById(`admin-p-icon-${pm.id}`) as HTMLInputElement).value;
                              const name = (document.getElementById(`admin-p-name-${pm.id}`) as HTMLInputElement).value;
                              const color = (document.getElementById(`admin-p-color-${pm.id}`) as HTMLInputElement).value;
                              const detailLabel = (document.getElementById(`admin-p-label-${pm.id}`) as HTMLInputElement).value;
                              const detail = (document.getElementById(`admin-p-detail-${pm.id}`) as HTMLInputElement).value;
                              const note = (document.getElementById(`admin-p-note-${pm.id}`) as HTMLInputElement).value;
                              handleUpdatePaymentMethod(pm.id, { icon, name, color, detailLabel, detail, note });
                            }}
                            className="bg-forest hover:bg-leaf text-white px-3 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            Save Settings
                          </button>
                          <button
                            onClick={() => handleDeletePaymentMethod(pm.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            Delete Gateway
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Create Payment Gateway */}
                <div className="lg:col-span-4 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <h3 className="font-serif font-bold text-sm border-b border-bo pb-2 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-emerald-600" /> Create Payment Gateway
                  </h3>
                  <form onSubmit={handleAddPaymentMethod} className="space-y-3.5 text-xs">
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Gateway Unique ID *</label>
                      <input
                        type="text"
                        placeholder="e.g. mtn, airtel, zamtel, zanaco"
                        value={newPayId}
                        onChange={(e) => setNewPayId(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Gateway Display Name *</label>
                      <input
                        type="text"
                        placeholder="e.g. MTN Mobile Money"
                        value={newPayName}
                        onChange={(e) => setNewPayName(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-mu font-semibold block">Emoji Icon</label>
                        <input
                          type="text"
                          placeholder="📱"
                          value={newPayIcon}
                          onChange={(e) => setNewPayIcon(e.target.value)}
                          className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-mu font-semibold block">Theme Color (Hex)</label>
                        <input
                          type="color"
                          value={newPayColor}
                          onChange={(e) => setNewPayColor(e.target.value)}
                          className="w-full h-9 rounded-xl border border-bo cursor-pointer p-0 bg-transparent"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Account Identifier Label</label>
                      <input
                        type="text"
                        placeholder="e.g. Pay Merchant Code or Number"
                        value={newPayLabel}
                        onChange={(e) => setNewPayLabel(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Account Number / Detail</label>
                      <input
                        type="text"
                        placeholder="e.g. *303# code, account number"
                        value={newPayDetail}
                        onChange={(e) => setNewPayDetail(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-mu font-semibold block">Subscriber Instructions / Notes</label>
                      <input
                        type="text"
                        placeholder="e.g. Send exact fees and enter proof code."
                        value={newPayNote}
                        onChange={(e) => setNewPayNote(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-forest hover:bg-leaf text-white py-2.5 rounded-xl font-semibold transition-colors cursor-pointer"
                    >
                      Publish Gateway Live 📱
                    </button>
                  </form>
                </div>
              </div>
              </div>
            )}

            {/* TAB CONTENT: SUPPORT APPLICATIONS & ANOMALY DETECTION */}
            {adminSubTab === 'support' && (
              <div className="space-y-6">
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                        <span>✉️ Application Intake &amp; Email Decision Desk</span>
                        <span className="bg-white border border-emerald-200 text-emerald-900 text-[10px] font-mono px-2 py-0.5 rounded-full tabular-nums">
                          {adminTabIncoming.counts.support} awaiting intake screening
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-900 leading-relaxed">
                        Send <strong>Approved</strong> or <strong>Rejected</strong> intake decisions via Email here. Departmental approvals, requisitions, and fund releases happen in downstream departments—not here.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setAdminSubTab('bursary_schedules')}
                        className="bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Bursary Schedules →
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminSubTab('wdc_appraisals')}
                        className="bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        WDC &amp; Appraisals →
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="bg-white/90 border border-emerald-200/80 rounded-xl p-2.5">
                      <strong className="text-emerald-950 block">🎓 Bursary Applications</strong>
                      <span className="text-mu">Approved here → <strong>Bursary Schedules</strong> → Requisitions → Cashbook Release</span>
                    </div>
                    <div className="bg-white/90 border border-emerald-200/80 rounded-xl p-2.5">
                      <strong className="text-emerald-950 block">💼 Grants, Loans &amp; Farm Support</strong>
                      <span className="text-mu">Approved here → <strong>WDC &amp; Appraisals</strong> → Requisitions → Cashbook Release → Fund Tracking</span>
                    </div>
                    <div className="bg-white/90 border border-emerald-200/80 rounded-xl p-2.5">
                      <strong className="text-emerald-950 block">🏗️ Community Requests &amp; Tenders</strong>
                      <span className="text-mu">Handled separately under <strong>Citizen Requests</strong> and <strong>Tender Bids</strong>.</span>
                    </div>
                  </div>
                </div>
                {/* AI Anomaly Detection Controller */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="flex items-center gap-2 text-sm font-semibold text-yellow-400">
                      <ShieldAlert className="w-4 h-4" />
                      <span>AI Anomaly Detection &amp; Anti-Fraud Scan</span>
                    </span>
                    <p className="text-xs text-slate-300">
                      Cross-checks empowerment applications, projects, daily expenditure logs, and ACC whistleblower reports for duplicate NRCs, over-budget spend, and stalled disbursements.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="admin-anomaly-scan-btn"
                    onClick={handleScanAnomalies}
                    disabled={aiAnomaliesLoading}
                    className="bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-bold text-xs rounded-xl px-5 py-2.5 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                  >
                    {aiAnomaliesLoading ? (
                      <span className="animate-spin inline-block w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full"></span>
                    ) : (
                      <Shield className="w-3.5 h-3.5" />
                    )}
                    Run AI Anti-Fraud Scan
                  </button>
                </div>

                {/* Anomaly Report Panel */}
                {(aiAnomaliesLoading || aiAnomalies || aiAnomalyItems.length > 0) && (
                  <div
                    data-testid="admin-anomaly-report"
                    className="bg-white border border-amber-200 rounded-2xl p-5 space-y-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-3">
                      <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>Forensic Risk &amp; Anti-Fraud Audit Report</span>
                      </h4>
                      {aiAnomalyItems.length > 0 && (
                        <span className="text-xs font-mono font-semibold text-ink">
                          {aiAnomalyItems.length} alert(s) flagged
                        </span>
                      )}
                    </div>

                    {aiAnomaliesLoading ? (
                      <div className="flex items-center gap-2 text-xs text-mu py-2">
                        <span className="animate-spin inline-block w-4 h-4 border-2 border-amber-700 border-t-transparent rounded-full"></span>
                        Running forensic correlation across NRCs, project budgets, expenditure logs, and ACC escalations...
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {aiAnomaliesNotice && (
                          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900">
                            {aiAnomaliesNotice}
                          </div>
                        )}
                        {aiAnomalies && (
                          <p className="text-xs text-ink bg-slate-50 border border-bo rounded-xl p-3.5 leading-relaxed">
                            {aiAnomalies}
                          </p>
                        )}
                        {aiAnomalyItems.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {aiAnomalyItems.map((item, idx) => {
                              const sevStyle =
                                item.severity === 'critical'
                                  ? 'bg-red-100 text-red-800 border-red-200'
                                  : item.severity === 'high'
                                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200';
                              return (
                                <div key={`${item.category}-${idx}`} className="border border-bo rounded-xl p-3.5 space-y-1.5 bg-slate-50/40">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-ink">{item.category}</span>
                                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${sevStyle}`}>
                                      {item.severity}
                                    </span>
                                  </div>
                                  <div className="text-xs font-semibold text-forest">
                                    {item.itemLabel} · {item.constituency}
                                  </div>
                                  <p className="text-xs text-slate-700 leading-relaxed">{item.flag}</p>
                                  <p className="text-[11px] text-mu">
                                    <span className="font-semibold text-ink">Recommended Action:</span> {item.action}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Admin Support Applications GPS Map */}
                {applications.length > 0 && (() => {
                  const exactPins = adminAppMarkers.filter((m) => m.source === 'gps').length;

                  return (
                    <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-serif font-bold text-base text-ink flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-emerald-600" />
                            <span>Applicant Locations Map</span>
                            <span className="text-[11px] font-sans font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full">
                              {adminAppMarkers.length} applications ({exactPins} exact GPS)
                            </span>
                          </h3>
                          <p className="text-[11px] text-mu">
                            Click any pin to inspect applicant coordinates or launch the AI review panel.
                          </p>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
                          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block" /> Grant</span>
                          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> Bursary</span>
                          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Agric</span>
                        </div>
                      </div>
                      <LocationMap
                        testId="admin-support-map"
                        heightClass="h-[300px]"
                        markers={adminAppMarkers}
                        onMarkerAction={(appId) => {
                          const target = applications.find((a) => a.id === appId);
                          if (target) {
                            setSelectedApplication(target);
                            handleAnalyzeApplication(target);
                          }
                        }}
                      />
                    </div>
                  );
                })()}

                {/* Submissions List */}
                <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="border-b border-bo pb-3 flex justify-between items-center">
                    <h3 className="font-serif font-bold text-base text-ink">
                      🤝 Citizen Empowerment Submissions
                      {constScope && <span className="ml-2 text-[11px] font-normal text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded-full">📍 {constScope} only</span>}
                    </h3>
                    <span className="text-xs bg-slate-100 border border-bo text-ink px-3 py-1 rounded-full font-bold">
                      {applications.length} Submissions Live
                    </span>
                  </div>

                  {applications.length > 0 ? (
                    <div className="space-y-4">
                      {applications.map((app) => {
                        const appStage = resolveApplicationStage(app);
                        const appRoute = getStageRouteDescriptor('application', appStage, app.category);
                        const isAppBusy = appEmailBusyId === app.id;
                        const appNoteVal = appEmailNotes[app.id] ?? '';
                        return (
                          <article
                            key={app.id}
                            className="border border-bo rounded-2xl p-4 sm:p-5 bg-white space-y-3 hover:border-forest/40 transition-colors"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mu">
                                  <span className="font-mono font-bold text-ink">{app.id}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-forest">{app.constituency}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-slate-700">{app.category}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono">{app.date}</span>
                                </div>
                                <h4 className="font-serif font-bold text-base text-ink">
                                  {app.applicantName}
                                </h4>
                                <div className="text-[11px] text-mu font-mono flex flex-wrap items-center gap-2">
                                  <span>NRC: {app.nrc}</span>
                                  {app.contact && <span>· {app.contact}</span>}
                                  <span className="font-sans">· ✉️ <strong className="text-ink">{app.email?.trim() || 'No email on file'}</strong></span>
                                  {app.decisionEmailStatus && (
                                    <span className={`font-sans text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                      app.decisionEmailStatus === 'Sent'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : app.decisionEmailStatus === 'Failed'
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                          : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}>
                                      Email: {app.decisionEmailStatus}
                                    </span>
                                  )}
                                  {app.lat != null && app.lng != null ? (
                                    <span className="bg-green-50 text-green-700 border border-green-100 px-2 py-0.5 rounded">
                                      📍 {app.lat.toFixed(4)}, {app.lng.toFixed(4)}
                                    </span>
                                  ) : (
                                    <span className="text-amber-700 font-sans font-medium">No Coordinates</span>
                                  )}
                                </div>
                              </div>

                              <div className="text-right space-y-1 shrink-0">
                                <div className="font-mono font-bold text-base text-ink tabular-nums">
                                  {app.amount ? zmw(Number(app.amount)) : 'N/A'}
                                </div>
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    app.status === 'Approved'
                                      ? 'bg-green-100 text-green-800'
                                      : app.status === 'Rejected'
                                        ? 'bg-red-100 text-red-800'
                                        : app.status === 'Under Review'
                                          ? 'bg-sky-100 text-sky-800'
                                          : 'bg-yellow-100 text-yellow-800'
                                  }`}
                                >
                                  {app.status}
                                </span>
                              </div>
                            </div>

                            {app.purpose && (
                              <p className="text-xs text-slate-700 bg-slate-50/70 border border-bo/60 rounded-xl px-3 py-2 leading-relaxed">
                                {app.purpose}
                              </p>
                            )}

                            {app.adminDecisionNote && (
                              <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl px-3 py-2 text-[11px] text-indigo-950">
                                <strong className="font-semibold">Last Emailed Note:</strong> {app.adminDecisionNote}
                              </div>
                            )}

                            <PipelineStageStepper
                              kind="application"
                              currentStage={appStage}
                              appCategory={app.category}
                              compact
                              onNavigateAdminTab={(t) => setAdminSubTab(t)}
                            />

                            <div className="space-y-2 pt-2 border-t border-bo/60">
                              <input
                                type="text"
                                value={appNoteVal}
                                onChange={(e) => setAppEmailNotes((prev) => ({ ...prev, [app.id]: e.target.value }))}
                                placeholder="Optional email note to applicant (e.g. WDC/Bursary next step or reason for rejection)..."
                                className="w-full px-3 py-1.5 border border-bo rounded-lg text-[11px] bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
                              />
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isAppBusy}
                                  onClick={() => handleUpdateApplicationStatus(app.id, 'Approved', appNoteVal)}
                                  className="bg-green-50 hover:bg-green-100 disabled:opacity-50 text-green-800 border border-green-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  {isAppBusy ? 'Sending...' : '✉️ Approve & Email'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isAppBusy}
                                  onClick={() => handleUpdateApplicationStatus(app.id, 'Rejected', appNoteVal)}
                                  className="bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 border border-red-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  ❌ Reject &amp; Email
                                </button>
                                {app.email?.trim() && (
                                  <button
                                    type="button"
                                    disabled={isAppBusy}
                                    onClick={() => handleResendApplicationEmail(app, appNoteVal)}
                                    className="bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    ↻ Resend Email
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedApplication(app);
                                    handleAnalyzeApplication(app);
                                  }}
                                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                >
                                  🤖 AI Review
                                </button>
                                {appRoute.isFundingLanded ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFocusedTrackerId(app.id);
                                      setAdminSubTab('fund_loan_tracker');
                                    }}
                                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                  >
                                    💰 Track Funds
                                  </button>
                                ) : (
                                  app.status === 'Approved' &&
                                  appRoute.currentTab.tabId !== 'support' && (
                                    <button
                                      type="button"
                                      onClick={() => setAdminSubTab(appRoute.currentTab.tabId)}
                                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                    >
                                      Open {appRoute.currentTab.label} →
                                    </button>
                                  )
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteApplication(app.id)}
                                  className="bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors inline-flex items-center gap-1 ml-auto whitespace-nowrap shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" /> Delete
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-mu italic py-4 text-center">No applications logged in the system yet.</p>
                  )}
                </div>

                {/* Expanded Detailed Application Review Panel */}
                {selectedApplication && (
                  <div className="bg-slate-50 border border-bo rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-bo pb-3">
                      <div>
                        <span className="text-[10px] text-indigo-700 font-bold uppercase tracking-wider">Reviewing Application Panel</span>
                        <h4 className="font-serif font-bold text-base text-ink">Applicant ID: {selectedApplication.id}</h4>
                      </div>
                      <button
                        onClick={() => setSelectedApplication(null)}
                        className="bg-white hover:bg-slate-100 border border-bo text-mu hover:text-ink text-xs font-semibold px-3 py-1.5 rounded-xl cursor-pointer"
                      >
                        Close Panel
                      </button>
                    </div>

                    <PipelineStageStepper
                      kind="application"
                      currentStage={resolveApplicationStage(selectedApplication)}
                      appCategory={selectedApplication.category}
                      onNavigateAdminTab={(t) => setAdminSubTab(t)}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                      <div className="space-y-2">
                        <h5 className="font-bold text-ink uppercase tracking-wider text-[10px]">1. Applicant Profile</h5>
                        <div className="bg-white p-3.5 border border-bo rounded-xl space-y-2.5">
                          <div><span className="text-mu block text-[10px]">Name:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.applicantName}</strong></div>
                          <div><span className="text-mu block text-[10px]">NRC:</span> <strong className="text-slate-800 text-[11px] font-mono">{selectedApplication.nrc}</strong></div>
                          <div><span className="text-mu block text-[10px]">Contact:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.contact}</strong></div>
                          {selectedApplication.email && (
                            <div><span className="text-mu block text-[10px]">Email:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.email}</strong></div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h5 className="font-bold text-ink uppercase tracking-wider text-[10px]">2. Request & Category Specifications</h5>
                        <div className="bg-white p-3.5 border border-bo rounded-xl space-y-2.5">
                          <div><span className="text-mu block text-[10px]">Category:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.category}</strong></div>
                          <div><span className="text-mu block text-[10px]">Constituency:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.constituency}</strong></div>
                          <div><span className="text-mu block text-[10px]">Requested Amount:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.amount ? zmw(Number(selectedApplication.amount)) : 'N/A'}</strong></div>
                          
                          {(selectedApplication.category === 'Grant' || selectedApplication.category === 'Empowerment Loan') && (
                            <>
                              <div><span className="text-mu block text-[10px]">Business / Coop Name:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.businessName}</strong></div>
                              <div><span className="text-mu block text-[10px]">Sector:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.businessSector}</strong></div>
                              {selectedApplication.loanRepaymentMonths && (
                                <div><span className="text-mu block text-[10px]">Repayment Term:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.loanRepaymentMonths}</strong></div>
                              )}
                              {selectedApplication.loanCollateral && (
                                <div><span className="text-mu block text-[10px]">Security / Guarantee:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.loanCollateral}</strong></div>
                              )}
                            </>
                          )}
                          {selectedApplication.category === 'Bursary' && (
                            <>
                              <div><span className="text-mu block text-[10px]">School / College:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.institution}</strong></div>
                              <div><span className="text-mu block text-[10px]">Level of Study:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.levelOfStudy}</strong></div>
                              {selectedApplication.guardianName && (
                                <div><span className="text-mu block text-[10px]">Guardian Name:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.guardianName}</strong></div>
                              )}
                            </>
                          )}
                          {selectedApplication.category === 'Agricultural Support' && (
                            <>
                              <div><span className="text-mu block text-[10px]">Farm Size:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.farmSize}</strong></div>
                              <div><span className="text-mu block text-[10px]">Farming Type:</span> <strong className="text-slate-800 text-[11px]">{selectedApplication.farmingType}</strong></div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h5 className="font-bold text-ink uppercase tracking-wider text-[10px]">3. Location & Purpose Details</h5>
                        <div className="bg-white p-3.5 border border-bo rounded-xl space-y-2.5">
                          {selectedApplication.lat != null && selectedApplication.lng != null ? (
                            <div>
                              <span className="text-mu block text-[10px]">Geo-location:</span>
                              <strong className="text-emerald-700 text-[11px] font-mono flex items-center gap-1">
                                📍 Lat: {selectedApplication.lat.toFixed(6)}, Lng: {selectedApplication.lng.toFixed(6)}
                              </strong>
                            </div>
                          ) : (
                            <div><span className="text-mu block text-[10px]">Geo-location:</span> <strong className="text-amber-700 text-[11px]">Unspecified</strong></div>
                          )}
                          <div>
                            <span className="text-mu block text-[10px]">Purpose Detail:</span>
                            <p className="text-slate-700 text-[11px] leading-relaxed italic whitespace-pre-wrap">
                              "{selectedApplication.purpose}"
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* AI evaluation report inside selected view */}
                    <div className="bg-white border border-bo rounded-xl p-5 space-y-3 shadow-inner">
                      <h5 className="text-xs font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
                        🤖 Live AI Evaluation report
                      </h5>
                      {aiAppAnalysisLoading ? (
                        <div className="flex items-center gap-2 text-xs text-mu py-2">
                          <span className="animate-spin inline-block w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full"></span>
                          Evaluating application alignment, duplicate NRC records, and risk index...
                        </div>
                      ) : aiAppAnalysis ? (
                        <div className="space-y-2">
                          {aiAppNotice && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-900">
                              {aiAppNotice}
                            </div>
                          )}
                          <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line prose max-w-none">
                            {aiAppAnalysis}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-mu italic">Report generation not started yet.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB CONTENT: ANNOUNCEMENTS BOARD */}
            {adminSubTab === 'announcements' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Composer */}
                <div className="lg:col-span-5 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="border-b border-bo pb-3">
                    <h3 className="font-serif font-bold text-lg text-sky-700 flex items-center gap-2">
                      📣 Post a Public Announcement
                    </h3>
                    <p className="text-xs text-mu mt-1">Tenders, meeting notices, and budget releases posted here appear instantly on the public Announcements board.</p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Publishing as</label>
                    <div className="bg-bg/60 border border-bo rounded-xl px-3.5 py-2 text-sm text-ink">
                      <strong>{currentUser?.name || 'CDF Administration'}</strong>
                      <span className="text-mu"> — {currentUser?.constituency || 'National (all constituencies)'}</span>
                    </div>
                  </div>

                  {!currentUser?.constituency && (
                    <div className="space-y-1">
                      <label className="text-xs text-mu font-semibold block">Constituency (optional — leave blank for a national announcement)</label>
                      <select
                        value={newAnnConst}
                        onChange={(e) => setNewAnnConst(e.target.value)}
                        className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-sky-500"
                      >
                        <option value="">🇿🇲 National (all constituencies)</option>
                        {dbConstituencies.map((c) => (
                          <option key={`${c.name}-${c.province}`} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Type *</label>
                    <select
                      aria-label="Announcement Type"
                      value={newAnnType}
                      onChange={(e) => setNewAnnType(e.target.value as typeof newAnnType)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-sky-500"
                    >
                      <option value="General">📌 General</option>
                      <option value="Tender">📄 Tender (Contractor Replies Enabled)</option>
                      <option value="Meeting">🗓️ Meeting</option>
                      <option value="Budget Release">💰 Budget Release</option>
                    </select>
                  </div>

                  {newAnnType === 'Tender' && (
                    <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3.5 space-y-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                        Structured Procurement Tender Specifications
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] text-mu font-semibold block">Tender Code (auto if blank)</label>
                          <input
                            type="text"
                            placeholder="e.g. CDF/KAB/2026/T001"
                            value={newAnnTenderCode}
                            onChange={(e) => setNewAnnTenderCode(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-bo rounded-lg text-xs font-mono focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-mu font-semibold block">Sector</label>
                          <select
                            aria-label="Tender Sector"
                            value={newAnnTenderSector}
                            onChange={(e) => setNewAnnTenderSector(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-bo rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                          >
                            {['Education', 'Health', 'Water & Sanitation', 'Roads & Bridges', 'Agriculture', 'Energy', 'Security', 'Community'].map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-mu font-semibold block">Est. Budget (ZMW)</label>
                          <input
                            type="number"
                            min={0}
                            placeholder="e.g. 500000"
                            value={newAnnTenderBudget}
                            onChange={(e) => setNewAnnTenderBudget(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-bo rounded-lg text-xs font-mono focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-mu font-semibold block">Closing Date</label>
                          <input
                            type="date"
                            aria-label="Tender Closing Date"
                            value={newAnnTenderClosing}
                            onChange={(e) => setNewAnnTenderClosing(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-bo rounded-lg text-xs font-mono focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-mu font-semibold block">Eligibility &amp; NCC/ZPPA Requirements</label>
                        <input
                          type="text"
                          value={newAnnTenderReqs}
                          onChange={(e) => setNewAnnTenderReqs(e.target.value)}
                          placeholder="e.g. NCC Grade 4+, valid ZRA TPIN & ZPPA Certificate"
                          className="w-full px-3 py-1.5 bg-white border border-bo rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] text-mu font-semibold block">Link to Existing Project (optional)</label>
                          <select
                            aria-label="Link to Existing Project"
                            value={newAnnLinkedProjectId}
                            onChange={(e) => setNewAnnLinkedProjectId(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-bo rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                          >
                            <option value="">Auto-create live project on Contract Activation</option>
                            {projects.slice(0, 60).map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.id} · {p.name} ({p.constituency})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-mu font-semibold block">Link to Community Request (optional)</label>
                          <select
                            aria-label="Link to Community Request"
                            value={newAnnLinkedRequestId}
                            onChange={(e) => setNewAnnLinkedRequestId(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-bo rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                          >
                            <option value="">Standalone tender (no citizen request linked)</option>
                            {requests
                              .filter((r) => resolveRequestStage(r) !== 'Rejected / Deferred')
                              .slice(0, 40)
                              .map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.id} · {r.name} ({r.constituency})
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Title *</label>
                    <input
                      type="text"
                      placeholder={newAnnType === 'Tender' ? 'e.g. Construction of Kabwata Skill Annex' : 'e.g. Q3 CDF Budget Release Notice'}
                      value={newAnnTitle}
                      onChange={(e) => setNewAnnTitle(e.target.value)}
                      className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-mu font-semibold block">Message *</label>
                    <textarea
                      rows={4}
                      placeholder={newAnnType === 'Tender' ? 'Scope of works, site inspection date, and submission instructions...' : 'Details for citizens...'}
                      value={newAnnBody}
                      onChange={(e) => setNewAnnBody(e.target.value)}
                      className="w-full px-3.5 py-2 border border-bo rounded-xl text-sm focus:outline-none focus:border-sky-500 resize-none"
                    ></textarea>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs text-mu font-semibold block">
                      Attach Files, Videos, PDFs, Excel, or Images (optional)
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label
                        htmlFor="ann-file-upload"
                        aria-disabled={uploadingAnnFile}
                        className={`inline-flex items-center gap-2 bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-800 font-semibold text-xs px-3.5 py-2 rounded-xl cursor-pointer transition-colors ${
                          uploadingAnnFile ? 'opacity-60 pointer-events-none' : ''
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingAnnFile ? 'Uploading file...' : 'Upload Files / Video / Media'}</span>
                      </label>
                      <span className="text-[11px] text-mu">
                        Videos, PDF, Excel, Word, images &amp; more (up to 50MB each)
                      </span>
                    </div>
                    <input
                      id="ann-file-upload"
                      type="file"
                      multiple
                      accept="*/*"
                      disabled={uploadingAnnFile}
                      onChange={handleAnnouncementFileUpload}
                      className="sr-only"
                      aria-label="Upload announcement attachments"
                    />
                    {annUploadError && (
                      <p className="text-xs text-red-700 font-medium">{annUploadError}</p>
                    )}
                    {newAnnAttachments.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {newAnnAttachments.map((att) => {
                          const kind = getAttachmentKind(att.name, att.type, att.url);
                          const sizeLabel = formatFileSize(att.size);
                          return (
                            <div
                              key={att.id}
                              className="flex items-center justify-between gap-2 bg-slate-50 border border-bo rounded-xl p-2"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewAttachment({
                                    id: att.id,
                                    name: att.name,
                                    type: att.type,
                                    size: att.size,
                                    dataUrl: att.url,
                                    uploadedAt: att.uploadedAt,
                                  })
                                }
                                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                              >
                                {kind === 'image' ? (
                                  <img
                                    src={att.url}
                                    alt={att.name}
                                    className="w-10 h-10 rounded-lg object-cover border border-bo shrink-0"
                                  />
                                ) : kind === 'video' ? (
                                  <Film className="w-4 h-4 text-purple-600 shrink-0" />
                                ) : kind === 'excel' ? (
                                  <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                                ) : kind === 'audio' ? (
                                  <Music className="w-4 h-4 text-amber-600 shrink-0" />
                                ) : (
                                  <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                                )}
                                <span className="text-xs font-medium text-ink group-hover:text-sky-700 truncate">
                                  {att.name}
                                </span>
                                {sizeLabel && (
                                  <span className="text-[10px] text-mu font-mono shrink-0">{sizeLabel}</span>
                                )}
                                <Eye className="w-3.5 h-3.5 text-mu group-hover:text-sky-700 shrink-0" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setNewAnnAttachments((prev) => prev.filter((item) => item.id !== att.id))}
                                aria-label={`Remove ${att.name}`}
                                className="text-red-500 hover:text-red-700 p-1 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={uploadingAnnFile}
                    onClick={handleAddAnnouncement}
                    className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white font-medium text-sm rounded-xl py-3 shadow transition-colors cursor-pointer"
                  >
                    {uploadingAnnFile ? 'Uploading attachments...' : 'Publish Announcement 📢'}
                  </button>
                </div>

                {/* Live list */}
                <div className="lg:col-span-7 bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4 max-h-[600px] overflow-y-auto">
                  <h3 className="font-serif font-bold text-sm border-b border-bo pb-2 sticky top-0 bg-white z-10 flex items-center justify-between">
                    <span>🗂️ {isNationalAdmin ? 'Published Announcements' : 'Your Published Announcements'} ({adminVisibleAnnouncements.length})</span>
                    {!isNationalAdmin && (
                      <span className="text-[9px] font-normal text-sky-600 bg-sky-50 px-2 py-0.5 rounded-full">📍 Only your own posts shown here</span>
                    )}
                  </h3>
                  {adminVisibleAnnouncements.length > 0 ? (
                    <div className="space-y-3 divide-y divide-bo/50">
                      {adminVisibleAnnouncements.map((a) => {
                        const bidCount = a.type === 'Tender' ? tenderBids.filter((b) => b.tenderId === a.id).length : 0;
                        return (
                        <div key={a.id} className="pt-3 first:pt-0 space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <h4 className="font-bold text-xs text-ink">{a.title}</h4>
                              <p className="text-[10px] text-mu">
                                <span className={`font-bold uppercase px-1.5 py-0.5 rounded mr-1 ${
                                  a.type === 'Tender' ? 'bg-purple-50 text-purple-700' :
                                  a.type === 'Meeting' ? 'bg-blue-50 text-blue-700' :
                                  a.type === 'Budget Release' ? 'bg-emerald-50 text-emerald-700' :
                                  'bg-slate-100 text-slate-700'
                                }`}>{a.type}</span>
                                {a.tenderCode && <span className="font-mono font-semibold text-indigo-700 mr-1">{a.tenderCode} ·</span>}
                                {a.date} · by {a.postedBy} · {a.constituency || 'National'}
                                {a.tenderBudget ? ` · Est. ${zmw(a.tenderBudget)}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {a.type === 'Tender' && (
                                <button
                                  type="button"
                                  onClick={() => setAdminSubTab('tender_bids')}
                                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[9px] font-bold px-2 py-1 rounded cursor-pointer transition-colors"
                                >
                                  Review Bids ({bidCount}) →
                                </button>
                              )}
                              {canDeleteAnnouncement(a) ? (
                                <button
                                  onClick={() => handleDeleteAnnouncement(a)}
                                  className="bg-red-50 hover:bg-red-100 text-red-600 text-[9px] font-bold px-2 py-1 rounded cursor-pointer transition-colors"
                                >
                                  Delete
                                </button>
                              ) : (
                                <span className="text-[9px] text-mu italic" title="Only a national admin can delete announcements outside your constituency">🔒 Locked</span>
                              )}
                            </div>
                          </div>
                          <p className="text-[10px] text-mu leading-relaxed">{a.body}</p>
                          {a.attachments && a.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {a.attachments.map((att) => {
                                const kind = getAttachmentKind(att.name, att.type, att.url);
                                return (
                                  <button
                                    key={att.id}
                                    type="button"
                                    onClick={() =>
                                      setPreviewAttachment({
                                        id: att.id,
                                        name: att.name,
                                        type: att.type,
                                        size: att.size,
                                        dataUrl: att.url,
                                        uploadedAt: att.uploadedAt,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-bo bg-slate-50 hover:border-sky-400 text-[10px] font-medium text-ink cursor-pointer transition-colors"
                                  >
                                    {kind === 'image' ? (
                                      <img src={att.url} alt={att.name} className="w-5 h-5 rounded object-cover" />
                                    ) : kind === 'video' ? (
                                      <Film className="w-3.5 h-3.5 text-purple-600" />
                                    ) : kind === 'excel' ? (
                                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                                    ) : kind === 'audio' ? (
                                      <Music className="w-3.5 h-3.5 text-amber-600" />
                                    ) : (
                                      <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                                    )}
                                    <span className="max-w-[140px] truncate">{att.name}</span>
                                    <Eye className="w-3 h-3 text-mu" />
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-mu italic">
                      {isNationalAdmin ? 'No announcements published yet.' : "You haven't published any announcements yet."}
                    </p>
                  )}
                </div>
              </div>
            )}

            {adminSubTab === 'logs' && (
              <div className="space-y-4">
                {renderLiveTransparencyFeed()}
              </div>
            )}
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="bg-slate-900 text-slate-400 text-xs py-8 px-6 border-t border-slate-800">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="space-y-1 text-center md:text-left">
            <h4 className="font-serif font-bold text-sm text-white">Zambia CDF Tracker</h4>
            <p className="text-xs text-slate-400">Community Development Fund Transparency, Analytics &amp; Whistleblowing Portal · © 2026</p>
            <p className="text-xs text-emerald-400 font-medium">Designed and developed by Lloyd Kabanda</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => { setActiveTab('constituencies'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Constituency Index
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('report'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              ACC Whistleblowing Protocol
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('projects'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Projects Registry
            </button>
          </div>
        </div>
      </footer>

      {/* SECURE SIGN IN MODAL (isolated component for instant keystroke response) */}
      {showLoginModal && (
        <AdminLoginModal
          constituencies={dbConstituencies}
          onClose={() => setShowLoginModal(false)}
          onLoginSuccess={(systemUser, auditDescription, actorOverride, targetConst) => {
            setCurrentUser(systemUser);
            localStorage.setItem('system_user', JSON.stringify(systemUser));
            logAdminAction('login', systemUser.username, systemUser.name, auditDescription, actorOverride, { constituency: targetConst });
            setShowLoginModal(false);
          }}
          onLogFailedLogin={(targetId, targetName, description, targetConst) => {
            logAdminAction('failed_login', targetId, targetName, description, 'Unknown (failed login)', { constituency: targetConst });
          }}
        />
      )}

      {/* DYNAMIC PROJECT LEDGER MODAL (CITIZEN + ADMIN VIEW) */}
      {selectedProject && (() => {
        const liveProject = allProjects.find((item) => item.id === selectedProject.id) || selectedProject;
        return (
          <ProjectLedgerModal
            project={liveProject}
            mpName={getProjectMp(liveProject)}
            canAdminEdit={Boolean(currentUser && (!currentUser.constituency || currentUser.constituency === liveProject.constituency))}
            lowBandwidthMode={lowBandwidthMode}
            isWatched={watchlist.projectIds.includes(liveProject.id)}
            onToggleWatch={() =>
              setWatchlist((prev) => toggleWatchedProject(prev, liveProject.id))
            }
            siteVerification={siteVerifications[liveProject.id]}
            onSiteVerify={(vote) =>
              setSiteVerifications((prev) =>
                recordProjectSiteVerification(prev, liveProject.id, vote)
              )
            }
            onClose={() => setSelectedProject(null)}
            onOpenAdminEdit={() => {
              setSelectedProject(null);
              setEditingAdminProject(liveProject);
            }}
            onInspectContractor={(contractorName) => {
              setSelectedProject(null);
              setContractorFilterSearch(contractorName);
              setActiveTab('contractors');
            }}
            onPreviewAttachment={(att) => setPreviewAttachment(att)}
          />
        );
      })()}

      {/* COMMUNITY WATCHLIST & FOLLOWED ALERTS MODAL */}
      {showWatchlistModal && (
        <WatchlistModal
          watchlist={watchlist}
          projects={projects}
          updates={liveUpdates}
          announcements={announcements}
          onRemoveConstituency={(name) =>
            setWatchlist((prev) => toggleWatchedConstituency(prev, name))
          }
          onRemoveProject={(projectId) =>
            setWatchlist((prev) => toggleWatchedProject(prev, projectId))
          }
          onInspectProject={(proj) => setSelectedProject(proj)}
          onInspectConstituency={(name) => {
            setSelectedConstName(name);
            setActiveTab('constituencies');
          }}
          onClose={() => setShowWatchlistModal(false)}
        />
      )}

      {/* PRINTABLE / DOWNLOADABLE ACCOUNTABILITY REPORT CARD MODAL */}
      {activeReportCardData && (
        <ConstituencyReportCardModal
          report={activeReportCardData}
          onClose={() => setReportCardTarget(null)}
        />
      )}

      {/* SIDE-BY-SIDE 2-PROJECT COMPARISON MODAL */}
      {showCompareModal && compareProjectIds.length === 2 && (() => {
        const projA = allProjects.find((p) => p.id === compareProjectIds[0]);
        const projB = allProjects.find((p) => p.id === compareProjectIds[1]);
        if (!projA || !projB) return null;
        return (
          <ProjectCompareModal
            projectA={projA}
            projectB={projB}
            mpA={getProjectMp(projA)}
            mpB={getProjectMp(projB)}
            onSwap={() => setCompareProjectIds(([first, second]) => [second, first])}
            onClearSelection={() => setCompareProjectIds([])}
            onInspectProject={(proj) => setSelectedProject(proj)}
            onClose={() => setShowCompareModal(false)}
          />
        );
      })()}

      {/* ADMIN CLICK-TO-EDIT PROJECT & DAILY EXPENDITURE MODAL */}
      {editingAdminProject && currentUser && (
        <AdminProjectEditModal
          project={editingAdminProject}
          resolvedMp={getProjectMp(editingAdminProject)}
          constituencies={dbConstituencies}
          constScope={constScope}
          adminActorLabel={`${currentUser.name} (${currentUser.role})`}
          onClose={() => setEditingAdminProject(null)}
          onSaveProject={handleSaveFullProject}
          onPreviewAttachment={(att) => setPreviewAttachment(att)}
        />
      )}

      {/* IN-APP ATTACHMENT / RECEIPT / EVIDENCE / MEDIA PREVIEW MODAL */}
      {previewAttachment && (() => {
        const kind = getAttachmentKind(previewAttachment.name, previewAttachment.type, previewAttachment.dataUrl);
        const previewUrl = resolvedPreview?.url || previewAttachment.dataUrl;
        const sizeLabel = formatFileSize(previewAttachment.size);
        return (
          <div
            className="fixed inset-0 bg-black/85 z-[60] flex items-center justify-center p-4 backdrop-blur-sm animate-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${previewAttachment.name}`}
            onClick={() => setPreviewAttachment(null)}
          >
            <div
              className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl animate-modal-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-bo flex items-center justify-between gap-3 bg-slate-900 text-white">
                <div className="min-w-0">
                  <span className="text-xs font-semibold block truncate">{previewAttachment.name}</span>
                  {sizeLabel && (
                    <span className="text-[10px] text-slate-300 font-mono">{sizeLabel}</span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg font-medium inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Full Size</span>
                  </a>
                  <a
                    href={previewAttachment.dataUrl}
                    download={previewAttachment.name}
                    className="text-[11px] bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 rounded-lg font-medium inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewAttachment(null)}
                    className="text-white/80 hover:text-white cursor-pointer p-1"
                    aria-label="Close preview"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[80vh] overflow-auto">
                {kind === 'image' ? (
                  <img
                    src={previewUrl}
                    alt={previewAttachment.name}
                    className="max-w-full max-h-[72vh] rounded-lg object-contain shadow"
                  />
                ) : kind === 'video' ? (
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={previewUrl}
                    className="w-full max-h-[72vh] rounded-lg bg-black shadow"
                  />
                ) : kind === 'audio' ? (
                  <div className="bg-white border border-bo rounded-xl p-6 w-full max-w-md text-center space-y-4">
                    <Music className="w-10 h-10 text-amber-600 mx-auto" />
                    <p className="text-sm font-semibold text-ink truncate">{previewAttachment.name}</p>
                    <audio controls src={previewUrl} className="w-full" />
                  </div>
                ) : kind === 'pdf' ? (
                  <iframe
                    src={previewUrl}
                    title={previewAttachment.name}
                    className="w-full h-[72vh] rounded-lg border border-bo bg-white"
                  />
                ) : (
                  <div className="bg-white border border-bo rounded-xl p-6 text-center space-y-3 max-w-md w-full">
                    {kind === 'excel' ? (
                      <FileSpreadsheet className="w-10 h-10 text-emerald-700 mx-auto" />
                    ) : (
                      <FileText className="w-10 h-10 text-indigo-600 mx-auto" />
                    )}
                    <p className="text-sm font-semibold text-ink break-words">{previewAttachment.name}</p>
                    <p className="text-xs text-mu">
                      Type: {previewAttachment.type || 'Document'}{sizeLabel ? ` · ${sizeLabel}` : ''}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <a
                        href={previewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold px-4 py-2 rounded-xl"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open File</span>
                      </a>
                      <a
                        href={previewAttachment.dataUrl}
                        download={previewAttachment.name}
                        className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 rounded-xl"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Document</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      <AiChatbotWidget
        open={chatOpen}
        onToggleOpen={setChatOpen}
        messages={chatMessages}
        input={chatInput}
        onInputChange={setChatInput}
        typing={chatTyping}
        onSend={handleSendChatMessage}
        onClearChat={() => {
          setChatApiNotice(null);
          setChatMessages([
            {
              role: 'assistant',
              text: 'Conversation reset. Ask about any project, constituency, province, or live CDF totals.',
            },
          ]);
        }}
        activeTab={activeTab}
        constScope={constScope}
        apiNotice={chatApiNotice}
        offsetAboveCompareBar={compareProjectIds.length > 0 && activeTab === 'projects'}
      />

      {/* ── RETURNING CITIZEN LOGIN MODAL (isolated component for instant keystroke response) ── */}
      {showCitizenLoginModal && (
        <CitizenLoginModal
          onClose={() => setShowCitizenLoginModal(false)}
          onLoginSuccess={(account, methodDescription) => {
            logAdminAction('login', account.email, account.name, methodDescription, `${account.name} (Citizen)`, { constituency: '' });
            setCitizenAccount(account);
            localStorage.setItem('citizen_account', JSON.stringify(account));
            setShowCitizenLoginModal(false);
            setPricingStep(5);
          }}
          onLogFailedLogin={(email, name) => {
            logAdminAction('failed_login', email, name, 'Failed citizen sign-in attempt (wrong username or password)', `${name} (Citizen)`, { constituency: '' });
          }}
        />
      )}

      {/* ── CITIZEN REQUEST FULL REVIEW MODAL ── */}
      {reqReviewOpen && selectedRequest && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-modal-backdrop">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-modal-panel">

            {/* Header */}
            <div className="bg-gradient-to-r from-yellow-700 to-yellow-500 px-5 py-4 text-white flex justify-between items-start shrink-0">
              <div>
                <span className="text-[9px] uppercase tracking-widest font-bold text-yellow-200">Community Request File</span>
                <h3 className="font-serif font-extrabold text-base leading-tight mt-0.5">{selectedRequest.name}</h3>
                <p className="text-[10px] opacity-80 mt-0.5">{selectedRequest.id} · {selectedRequest.constituency} · {selectedRequest.date}</p>
              </div>
              <button onClick={() => { setReqReviewOpen(false); setSelectedRequest(null); }} className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body — scrollable */}
            <div className="overflow-y-auto flex-1 p-5 space-y-5">

              {/* Status & email delivery badge */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-mu uppercase tracking-wider">Intake decision &amp; email status</span>
                <div className="flex items-center gap-1.5">
                  {selectedRequest.decisionEmailStatus && (
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                      selectedRequest.decisionEmailStatus === 'Sent'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : selectedRequest.decisionEmailStatus === 'Failed'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}>
                      Email: {selectedRequest.decisionEmailStatus}
                    </span>
                  )}
                  <span className={`text-[10px] uppercase font-bold px-3 py-1 rounded-full ${
                    selectedRequest.status === 'Approved' ? 'bg-emerald-100 text-emerald-700' :
                    selectedRequest.status === 'Rejected' ? 'bg-red-100 text-red-700' :
                    selectedRequest.status === 'Under Review' ? 'bg-blue-100 text-blue-700' :
                    'bg-amber-100 text-amber-700'
                  }`}>{selectedRequest.status}</span>
                </div>
              </div>

              <div className="bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {selectedRequest.status === 'Rejected'
                    ? 'Closed at intake — applicant notified.'
                    : selectedRequest.status === 'Approved'
                      ? 'Approved proposals route to WDC & Appraisals; monitor sequential stages in the Stage Movement Table.'
                      : 'Requests tab performs intake communication only; email Approved or Rejected to proceed.'}
                </span>
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-bo rounded-xl p-3">
                  <span className="text-[9px] text-mu uppercase block mb-0.5">Submitted by</span>
                  <strong className="text-xs text-ink">{selectedRequest.submitterName}</strong>
                </div>
                <div className="bg-slate-50 border border-bo rounded-xl p-3">
                  <span className="text-[9px] text-mu uppercase block mb-0.5">Phone</span>
                  <strong className="text-xs text-ink">{selectedRequest.submitterContact || 'Not provided'}</strong>
                </div>
                <div className="bg-slate-50 border border-bo rounded-xl p-3">
                  <span className="text-[9px] text-mu uppercase block mb-0.5">Email</span>
                  <strong className="text-xs text-ink break-words">{selectedRequest.submitterEmail || 'Not provided'}</strong>
                </div>
                <div className="bg-slate-50 border border-bo rounded-xl p-3">
                  <span className="text-[9px] text-mu uppercase block mb-0.5">Sector</span>
                  <strong className="text-xs text-ink">{selectedRequest.sector}</strong>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
                  <span className="text-[9px] text-mu uppercase block mb-0.5">Estimated cost</span>
                  <strong className="text-xs text-emerald-800">{selectedRequest.cost || 'Not specified'}</strong>
                </div>
                <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
                  <span className="text-[9px] text-mu uppercase block mb-0.5">Beneficiaries</span>
                  <strong className="text-xs text-blue-800">{selectedRequest.beneficiaries || 'Not specified'}</strong>
                </div>
              </div>

              {/* Full description — no truncation */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-mu uppercase tracking-wider">Full description &amp; reasons</span>
                <div className="bg-slate-50 border border-bo rounded-xl p-4 text-xs text-ink leading-relaxed whitespace-pre-wrap">
                  {selectedRequest.desc}
                </div>
              </div>

              {selectedRequest.adminDecisionNote && (
                <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-950">
                  <strong className="font-semibold block text-[10px] uppercase tracking-wider text-indigo-700 mb-0.5">Last Emailed Note</strong>
                  {selectedRequest.adminDecisionNote}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-mu uppercase tracking-wider block">
                  Email Decision Note to Applicant (Optional)
                </label>
                <input
                  type="text"
                  value={reqEmailNotes[selectedRequest.id] ?? ''}
                  onChange={(e) => setReqEmailNotes((prev) => ({ ...prev, [selectedRequest.id]: e.target.value }))}
                  placeholder="Include next steps or reason for approval/rejection in the email..."
                  className="w-full px-3 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
                />
              </div>

              {/* Community support: votes + comments */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-mu uppercase tracking-wider">👍 {selectedRequest.votes || 0} support · 👎 {selectedRequest.rejects || 0} object</span>
                {selectedRequest.comments && selectedRequest.comments.length > 0 ? (
                  <div className="bg-slate-50 border border-bo rounded-xl p-3 space-y-1.5 max-h-40 overflow-y-auto">
                    {selectedRequest.comments.map((c) => (
                      <p key={c.id} className="text-xs text-ink leading-snug">
                        <span className="font-semibold">{c.author}</span> <span className="text-mu text-[10px]">({c.date}):</span> {c.text}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-mu italic">No citizen comments on this request yet.</p>
                )}
              </div>

              {/* AI analysis if available */}
              {(aiReqAnalysis || aiReqAnalysisLoading) && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold text-purple-700 uppercase tracking-wider">AI Viability Assessment</span>
                  {aiReqAnalysisLoading ? (
                    <div className="flex items-center gap-2 text-xs text-mu bg-purple-50 rounded-xl p-3">
                      <span className="animate-spin inline-block w-3 h-3 border border-purple-500 border-t-transparent rounded-full"></span>
                      Evaluating request...
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {aiReqNotice && (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900">
                          {aiReqNotice}
                        </div>
                      )}
                      <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                        {aiReqAnalysis}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="shrink-0 bg-slate-50 border-t border-bo px-5 py-3 flex flex-wrap gap-2 justify-end">
              <button
                disabled={reqEmailBusyId === selectedRequest.id}
                onClick={() => {
                  const note = reqEmailNotes[selectedRequest.id];
                  handleUpdateReqStatus(selectedRequest.id, 'Approved', note);
                  setReqReviewOpen(false);
                  setSelectedRequest(null);
                }}
                className="bg-emerald-100 hover:bg-emerald-200 disabled:opacity-50 text-emerald-800 font-semibold text-xs px-3 py-2 rounded-xl cursor-pointer transition-colors"
              >
                ✉️ Approve &amp; Email
              </button>
              <button
                disabled={reqEmailBusyId === selectedRequest.id}
                onClick={() => {
                  const note = reqEmailNotes[selectedRequest.id];
                  handleUpdateReqStatus(selectedRequest.id, 'Under Review', note);
                  setReqReviewOpen(false);
                  setSelectedRequest(null);
                }}
                className="bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-700 font-semibold text-xs px-3 py-2 rounded-xl cursor-pointer transition-colors"
              >
                🔍 Under Review &amp; Email
              </button>
              <button
                disabled={reqEmailBusyId === selectedRequest.id}
                onClick={() => {
                  const note = reqEmailNotes[selectedRequest.id];
                  handleUpdateReqStatus(selectedRequest.id, 'Rejected', note);
                  setReqReviewOpen(false);
                  setSelectedRequest(null);
                }}
                className="bg-red-100 hover:bg-red-200 disabled:opacity-50 text-red-800 font-semibold text-xs px-3 py-2 rounded-xl cursor-pointer transition-colors"
              >
                ❌ Reject &amp; Email
              </button>
              <button
                onClick={() => { handleAnalyzeRequest(selectedRequest); }}
                className="bg-purple-50 hover:bg-purple-100 text-purple-700 font-semibold text-xs px-3 py-2 rounded-xl cursor-pointer transition-colors"
              >
                🤖 AI Evaluate
              </button>
              <button
                onClick={() => handleDeleteRequest(selectedRequest.id)}
                className="flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-600 font-semibold text-xs px-3 py-2 rounded-xl cursor-pointer transition-colors"
              >
                <Trash2 className="w-3 h-3" /> Delete
              </button>
              <button
                onClick={() => { setReqReviewOpen(false); setSelectedRequest(null); }}
                className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold text-xs px-4 py-2 rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {activeBidTender && (
        <ContractorTenderModal
          tender={activeBidTender}
          constituencyOptions={dbConstituencies.map((c) => c.name)}
          onClose={() => setActiveBidTender(null)}
          onSubmitBid={handleSubmitTenderBid}
        />
      )}

      {reviewModalRecord && currentUser && (
        <DepartmentReviewModal
          record={reviewModalRecord}
          currentUserName={currentUser.name || currentUser.username}
          zmw={zmw}
          onApproveAndAdvance={async (nextStage, reviewEntry) => {
            if (reviewModalRecord.kind === 'application') {
              await handleTransitionApplicationStage(
                reviewModalRecord.data.id,
                nextStage as SupportPipelineStage,
                reviewEntry.remarks,
                reviewEntry
              );
            } else if (reviewModalRecord.kind === 'request') {
              await handleTransitionRequestStage(
                reviewModalRecord.data.id,
                nextStage as ProjectPipelineStage,
                reviewEntry.remarks,
                reviewEntry
              );
            } else {
              await handleTransitionTenderStage(
                reviewModalRecord.data.id,
                nextStage as TenderPipelineStage,
                reviewEntry.remarks,
                reviewEntry
              );
            }
          }}
          onProcurementHandoffToTreasury={async (reviewEntry) => {
            await handleProcurementHandoffToTreasury(reviewModalRecord, reviewEntry);
          }}
          onDeferReject={async (rejectedStage, reviewEntry) => {
            if (reviewModalRecord.kind === 'application') {
              await handleTransitionApplicationStage(
                reviewModalRecord.data.id,
                rejectedStage as SupportPipelineStage,
                reviewEntry.remarks,
                reviewEntry
              );
            } else if (reviewModalRecord.kind === 'request') {
              await handleTransitionRequestStage(
                reviewModalRecord.data.id,
                rejectedStage as ProjectPipelineStage,
                reviewEntry.remarks,
                reviewEntry
              );
            } else {
              await handleTransitionTenderStage(
                reviewModalRecord.data.id,
                rejectedStage as TenderPipelineStage,
                reviewEntry.remarks,
                reviewEntry
              );
            }
          }}
          onOpenTreasuryReleaseDesk={() => {
            const targetVoucherId =
              reviewModalRecord.kind === 'tender'
                ? `PV-TND-${reviewModalRecord.data.id}`
                : `PV-${reviewModalRecord.data.id}`;
            setFocusedVoucherId(targetVoucherId);
            setAdminSubTab('cashbook_vouchers');
          }}
          onClose={() => setReviewModalRecord(null)}
        />
      )}
    </div>
    </MotionConfig>
  );
}
