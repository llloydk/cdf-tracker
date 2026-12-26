import React, { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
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
  RotateCcw,
  Calendar,
  Inbox,
  Award,
  LayoutDashboard,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { onAuthStateChanged } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  loadCitizenProfileFromFirestore,
  registerCitizenWithFirebase,
  saveCitizenPremiumInFirestore,
  saveCitizenWatchlistInFirestore,
  signOutCitizenFromFirebase,
  translateFirebaseCitizenError,
} from './lib/citizenFirebaseAuth';
import { seedDatabase, DEF_PROJECTS, enrichSeededProjectsWithContractors } from './lib/dbSeeder';
import { ALL_CONSTITUENCIES, ALL_CONSTITUENCIES_ENRICHED, ConstituencyInfo } from './constituencies';
import { Project, ProjectPipelineStage, Report, ProjectRequest, DeletedProjectRequest, PaymentMethod, CitizenAccount, SystemUser, Application, LiveUpdate, Announcement, AnnouncementAttachment, RequestComment, ExpenditureAttachment, WdcCommittee, AppraisalRecord, IcdfmisAppraisalStage, ContractIpcRecord, CashbookVoucherRecord, SupportFundTrackerRecord, SupportPipelineStage, LoanRepaymentInstallment, IcdfmisSupplierAccount, IcdfmisRequisitionRecord, IcdfmisBursaryScheduleRecord, IcdfmisProcessWorkflowRecord, ContractorTenderApplication, TenderPipelineStage, DepartmentalReviewEntry, WardMeeting } from './types';
import { zmw, sClass, sLabel, expCSV } from './utils';
import { sendDecisionEmailDetailed, sendReportNotificationDetailed } from './lib/emailService';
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
  resolveCanonicalConstituencyName,
  mergeCanonicalAndDbConstituencies,
  CDF_PER_CONSTITUENCY,
} from './lib/cdfCalculations';
import { AdminProjectEditModal } from './components/AdminProjectEditModal';
import { ProjectLedgerModal } from './components/ProjectLedgerModal';
import { ProjectCompareModal } from './components/ProjectCompareModal';
import { AdminLoginModal, SessionRevocationNotice } from './components/AdminLoginModal';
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
import { CitizenDashboardPanel } from './components/CitizenDashboardPanel';
import { QrTrackingModalTrigger } from './components/QrTrackingModalTrigger';
import { SmartDocumentScanner, SmartScanResult } from './components/SmartDocumentScanner';
import { ConstituencyReportCardModal } from './components/ConstituencyReportCardModal';
import { WatchlistModal } from './components/WatchlistModal';
import { LegalInfoModal, LegalModalSection } from './components/LegalInfoModal';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { loadCookieConsent } from './lib/cookieConsent';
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
import { AdminProgressDispatchBanner } from './components/AdminProgressDispatchBanner';
import { CitizenSubmissionNextStageCard } from './components/CitizenSubmissionNextStageCard';
import { DepartmentReviewModal, ReviewableWorkflowRecord } from './components/DepartmentReviewModal';
import {
  IcdfmisRecordReviewModal,
  IcdfmisRecordReviewSubmitPayload,
  ReviewableIcdfmisModuleRecord,
} from './components/IcdfmisRecordReviewModal';
import { StageMovementTable } from './components/StageMovementTable';
import { InstitutionalRoleLensBar, MacroTreasurySplitPanel } from './components/MacroTreasurySplitPanel';
import {
  AdminProgressDispatch,
  AdminProgressTabId,
  BuildAdminProgressInput,
  buildAdminProgressDispatch,
  formatAdminProgressToast,
} from './lib/adminProgressNotifications';
import {
  DeletedRecordScope,
  DeletedRecordsMap,
  filterOutDeleted,
  loadDeletedRecordsMap,
  markRecordsDeleted,
  toDeletedIdSet,
  unmarkRecordDeleted,
} from './lib/deletedRecords';
import {
  buildDeletedRequestRecord,
  hasRequestDownstreamRecords,
  partitionAdminRequests,
  restoreRequestFromDeleted,
} from './lib/requestArchive';
import {
  computeSubsidizedLoanEstimate,
  MLGRD_GRANT_CEILING_GUIDELINE_ZMW,
  MLGRD_MIN_GROUP_MEMBERS,
  MLGRD_MIN_RESIDENCY_MONTHS,
} from './lib/mlgrdWorkflowRules';
import { FreePaymentCheckoutCard } from './components/FreePaymentCheckoutCard';
import { AdminPaymentGatewaysPanel } from './components/AdminPaymentGatewaysPanel';
import { AdminAccessControlPanel } from './components/AdminAccessControlPanel';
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
import {
  computeConstituencyTransparencyRankings,
  computeNationalSectorBenchmarks,
  computeStatutoryCompliance,
  evaluateStatutoryComplianceAlerts,
} from './lib/statutoryCompliance';
import { ConstituencyReportCardInput } from './lib/reportCardGenerator';
import {
  generateTrackingCode,
  getRecordTrackingCode,
  isDashboardRouteInUrl,
  loadRecentSubmissionRefs,
  parseTrackingRefFromUrl,
  RecentSubmissionRef,
  saveRecentSubmissionRef,
} from './lib/statusTracker';
import { matchesRecordSearch, normalizeAlnum } from './lib/trackingCode';
import { ActionInboxItem, buildUnifiedActionInbox } from './lib/actionInbox';
import { mergeWardMeetings } from './lib/wardMeetings';
import { UnifiedActionInbox } from './components/UnifiedActionInbox';
import { WardMeetingsPanel } from './components/WardMeetingsPanel';
import { TransparencyRankingsPanel } from './components/TransparencyRankingsPanel';
import { StatutoryAlertsBanner } from './components/StatutoryAlertsBanner';
import {
  CommunityWatchlist,
  loadProjectVerifications,
  loadWatchlist,
  ProjectVerificationsMap,
  recordProjectSiteVerification,
  saveWatchlist,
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
  const [externalTrackRef, setExternalTrackRef] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseTrackingRefFromUrl(window.location.search, window.location.pathname);
  });

  // Navigation & Tabs (persisted in sessionStorage + synced with URL ?tab= / /dashboard?track= for all devices)
  const [activeTab, setActiveTab] = useState<'projects' | 'constituencies' | 'ward_meetings' | 'contractors' | 'analytics' | 'report' | 'requests' | 'announcements' | 'support' | 'dashboard' | 'pricing' | 'admin'>(() => {
    try {
      if (typeof window !== 'undefined') {
        if (isDashboardRouteInUrl(window.location.search, window.location.pathname)) {
          return 'dashboard';
        }
        const urlTab = new URLSearchParams(window.location.search).get('tab');
        if (
          urlTab &&
          ['projects', 'constituencies', 'ward_meetings', 'contractors', 'analytics', 'report', 'requests', 'announcements', 'support', 'dashboard', 'pricing'].includes(urlTab)
        ) {
          return urlTab as any;
        }
      }
      const saved = sessionStorage.getItem('cdf_active_tab');
      if (
        saved &&
        ['projects', 'constituencies', 'ward_meetings', 'contractors', 'analytics', 'report', 'requests', 'announcements', 'support', 'dashboard', 'pricing', 'admin'].includes(saved)
      ) {
        if (saved === 'dashboard' || saved === 'admin') {
          return 'projects';
        }
        return saved as any;
      }
    } catch {}
    return 'projects';
  });
  const [showMobileNav, setShowMobileNav] = useState(false);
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

  const handleTabRailKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    const container = e.currentTarget;
    const buttons: HTMLButtonElement[] = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    );
    if (buttons.length === 0) return;
    const currentIndex = buttons.findIndex((btn) => btn === document.activeElement);
    let nextIndex = currentIndex;
    if (e.key === 'ArrowRight') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % buttons.length;
    else if (e.key === 'ArrowLeft') nextIndex = currentIndex < 0 ? buttons.length - 1 : (currentIndex - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = buttons.length - 1;
    e.preventDefault();
    const targetBtn = buttons[nextIndex];
    if (!targetBtn) return;
    targetBtn.focus();
    targetBtn.click();
    if (typeof targetBtn.scrollIntoView === 'function') {
      targetBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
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
  const [deletedRequests, setDeletedRequests] = useState<DeletedProjectRequest[]>([]);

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
  const [allDeletedRequests, setAllDeletedRequests] = useState<DeletedProjectRequest[]>(
    () => initialOfflineSnapshot?.deletedRequests || []
  );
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
  const [applications, setApplications] = useState<Application[]>([]);
  const [allApplications, setAllApplications] = useState<Application[]>([]);
  const [activeBidTender, setActiveBidTender] = useState<Announcement | null>(null);
  const [reviewModalRecord, setReviewModalRecord] = useState<ReviewableWorkflowRecord | null>(null);
  const [reviewingModuleRecord, setReviewingModuleRecord] = useState<ReviewableIcdfmisModuleRecord | null>(null);
  const [focusedVoucherId, setFocusedVoucherId] = useState<string | null>(null);
  const [inspectedAdminConstName, setInspectedAdminConstName] = useState<string | null>(null);
  const [dbWardMeetings, setDbWardMeetings] = useState<WardMeeting[]>([]);
  const [deletedRecordsMap, setDeletedRecordsMap] = useState<DeletedRecordsMap>(() => loadDeletedRecordsMap());
  const [adminProgressDispatch, setAdminProgressDispatch] = useState<AdminProgressDispatch | null>(null);

  const openLiveStatusDashboard = useCallback((refId: string) => {
    const clean = refId.trim();
    if (!clean) return;
    setExternalTrackRef(clean);
    setActiveTab('dashboard');
    try {
      const url = new URL(window.location.href);
      url.pathname = '/dashboard';
      url.searchParams.set('track', clean);
      window.history.replaceState({}, '', url.toString());
    } catch {}
    window.setTimeout(() => {
      const el = document.getElementById('citizen-case-status-tracker-section');
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  }, []);

  const notifyAdminProgress = useCallback((input: BuildAdminProgressInput) => {
    const dispatch = buildAdminProgressDispatch(input);
    setAdminProgressDispatch(dispatch);
    const toastType = dispatch.severity === 'warning' ? 'error' : dispatch.severity;
    showToast(formatAdminProgressToast(dispatch), toastType);
    return dispatch;
  }, []);

  const markDeletedScopes = useCallback((entries: Array<{ scope: DeletedRecordScope; id: string }>) => {
    setDeletedRecordsMap((prev) => markRecordsDeleted(prev, entries));
  }, []);

  const unmarkDeletedScope = useCallback((scope: DeletedRecordScope, id: string) => {
    setDeletedRecordsMap((prev) => unmarkRecordDeleted(prev, scope, id));
  }, []);

  const baseActiveConstituencies = useMemo(
    () =>
      mergeCanonicalAndDbConstituencies(
        ALL_CONSTITUENCIES_ENRICHED,
        dbConstituencies,
        [],
        deletedRecordsMap.constituencies
      ),
    [dbConstituencies, deletedRecordsMap.constituencies]
  );

  const activeReports = useMemo(
    () => filterOutDeleted(allReports, deletedRecordsMap.reports),
    [allReports, deletedRecordsMap.reports]
  );
  const activeRequests = useMemo(
    () => filterOutDeleted(allRequests, deletedRecordsMap.requests),
    [allRequests, deletedRecordsMap.requests]
  );
  const activeApplications = useMemo(
    () => filterOutDeleted(allApplications, deletedRecordsMap.applications),
    [allApplications, deletedRecordsMap.applications]
  );
  const activeTenderBids = useMemo(
    () => filterOutDeleted(allTenderBids, deletedRecordsMap.tender_bids),
    [allTenderBids, deletedRecordsMap.tender_bids]
  );
  const activeAnnouncements = useMemo(
    () => filterOutDeleted(announcements, deletedRecordsMap.announcements),
    [announcements, deletedRecordsMap.announcements]
  );
  const activePaymentMethods = useMemo(
    () => filterOutDeleted(paymentMethods, deletedRecordsMap.paymentMethods),
    [paymentMethods, deletedRecordsMap.paymentMethods]
  );

  const mergedAllProjects = useMemo(() => {
    const activeBase = filterOutDeleted<Project>(allProjects, deletedRecordsMap.projects);
    const withPromotedRequests = mergePromotedRequestProjects(activeBase, activeRequests, baseActiveConstituencies);
    const withTender = mergeTenderProjects(withPromotedRequests, activeTenderBids, activeAnnouncements, baseActiveConstituencies);
    return filterOutDeleted(withTender, deletedRecordsMap.projects);
  }, [allProjects, activeRequests, activeTenderBids, activeAnnouncements, baseActiveConstituencies, deletedRecordsMap.projects]);

  const activeConstituencies = useMemo(
    () =>
      mergeCanonicalAndDbConstituencies(
        ALL_CONSTITUENCIES_ENRICHED,
        dbConstituencies,
        mergedAllProjects,
        deletedRecordsMap.constituencies
      ),
    [dbConstituencies, mergedAllProjects, deletedRecordsMap.constituencies]
  );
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

  // Authentication State (held strictly in JS memory — never written to localStorage)
  const [currentUser, setCurrentUser] = useState<SystemUser | null>(null);
  const [citizenAccount, setCitizenAccount] = useState<CitizenAccount | null>(null);
  const [adminAuthToken, setAdminAuthToken] = useState<string | null>(null);
  const [authRevocationNotice, setAuthRevocationNotice] = useState<SessionRevocationNotice | null>(null);
  const [citizenAuthToken, setCitizenAuthToken] = useState<string | null>(null);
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
    () => buildConstituencyMpMap(activeConstituencies),
    [activeConstituencies]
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
              {activeConstituencies.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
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
  const [signupAutofillLocked, setSignupAutofillLocked] = useState(true);
  const [signupOtpInput, setSignupOtpInput] = useState('');
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const [signupError, setSignupError] = useState('');
  const [signupOtpNotice, setSignupOtpNotice] = useState('');
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [verifiedPaymentReceipt, setVerifiedPaymentReceipt] = useState<VerifiedGatewayReceipt | null>(null);

  // Returning Citizen Login modal open state & active Firebase citizen UID
  const [showCitizenLoginModal, setShowCitizenLoginModal] = useState(false);
  const [citizenUid, setCitizenUid] = useState<string | null>(null);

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
    trackingCode?: string;
    name: string;
    constituency: string;
    stage: ProjectPipelineStage;
  } | null>(null);
  const [requestSortMode, setRequestSortMode] = useState<'votes' | 'date'>('votes');
  const [publicReqViewTab, setPublicReqViewTab] = useState<'active' | 'approved' | 'deleted'>('active');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commenterName, setCommenterName] = useState('');

  // Support Applications form state variables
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
    trackingCode?: string;
    applicantName: string;
    category: Application['category'];
    constituency: string;
    stage: SupportPipelineStage;
  } | null>(null);
  const [selectedApplication, setSelectedApplication] = useState<Application | null>(null);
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

  // Admin Sub-Tab (defaults to Unified Action Inbox)
  const [adminSubTab, setAdminSubTab] = useState<'inbox' | 'projects' | 'requests' | 'reports' | 'flagged' | 'constituencies' | 'payments' | 'support' | 'logs' | 'access' | 'announcements' | 'tender_bids' | 'wdc_appraisals' | 'contracts_ipc' | 'cashbook_vouchers' | 'sep_queries' | 'fund_loan_tracker' | 'requisitions_suppliers' | 'bursary_schedules'>(() => {
    try {
      const saved = sessionStorage.getItem('cdf_admin_subtab');
      if (saved === 'process_workflow') return 'requests';
      if (saved && ['inbox', 'projects', 'requests', 'reports', 'flagged', 'constituencies', 'payments', 'support', 'logs', 'announcements', 'tender_bids', 'wdc_appraisals', 'contracts_ipc', 'cashbook_vouchers', 'sep_queries', 'fund_loan_tracker', 'requisitions_suppliers', 'bursary_schedules'].includes(saved)) {
        return saved as any;
      }
    } catch {}
    return 'inbox';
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
  const [adminAppSearch, setAdminAppSearch] = useState('');
  const [legalModalSection, setLegalModalSection] = useState<LegalModalSection | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = new URLSearchParams(window.location.search).get('page')?.toLowerCase();
    if (p === 'about' || p === 'developer' || p === 'terms' || p === 'cookies') return p;
    return null;
  });
  const [showCookieBanner, setShowCookieBanner] = useState<boolean>(() => !loadCookieConsent());
  const [adminReqSearch, setAdminReqSearch] = useState('');
  const [adminReqFolder, setAdminReqFolder] = useState<'active' | 'approved' | 'deleted'>('active');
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

  // Load real-time Firestore collections with staggered secondary listeners and lazy seeding
  useEffect(() => {
    let seedTriggered = false;
    const maybeSeedFromServerSnapshot = (
      fromCache: boolean,
      isMissingData: boolean
    ) => {
      if (fromCache || seedTriggered || !isMissingData) return;
      seedTriggered = true;
      void seedDatabase(true);
    };

    // Core public dashboard listeners attach immediately so initial load finishes fast
    const unsubscribeProjects = onSnapshot(collection(db, 'projects'), (snapshot) => {
      const items: Project[] = [];
      snapshot.forEach((doc) => { items.push(doc.data() as Project); });
      const hydrated = enrichSeededProjectsWithContractors(items);
      // Always update — including when a project is deleted (length may become 0)
      setAllProjects(hydrated);
      if (saveOfflineSnapshotCache({ projects: hydrated })) {
        setOfflineCachedAt(new Date().toISOString());
      }
      maybeSeedFromServerSnapshot(snapshot.metadata.fromCache, items.length === 0);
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
      maybeSeedFromServerSnapshot(snapshot.metadata.fromCache, items.length === 0);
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
      maybeSeedFromServerSnapshot(
        snapshot.metadata.fromCache,
        items.length < ALL_CONSTITUENCIES_ENRICHED.length
      );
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

    // Attach secondary listeners after a brief yield so the core Firestore watch
    // handshake completes quickly instead of contending across 20 simultaneous streams.
    const secondaryUnsubs: Array<() => void> = [];
    const secondaryTimer = window.setTimeout(() => {
      // Listen to real-time updates for deleted_requests archive
      secondaryUnsubs.push(
        onSnapshot(collection(db, 'deleted_requests'), (snapshot) => {
          const items: DeletedProjectRequest[] = [];
          snapshot.forEach((doc) => { items.push(doc.data() as DeletedProjectRequest); });
          items.sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
          setAllDeletedRequests(items);
          saveOfflineSnapshotCache({ deletedRequests: items });
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'deleted_requests');
        })
      );

      // Listen to latest 150 platform activity logs (bounded to avoid unbounded growth)
      const updatesQuery = query(collection(db, 'updates'), orderBy('timestamp', 'desc'), limit(150));
      secondaryUnsubs.push(
        onSnapshot(updatesQuery, (snapshot) => {
          const items: LiveUpdate[] = [];
          snapshot.forEach((doc) => {
            items.push(doc.data() as LiveUpdate);
          });
          items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          setLiveUpdates(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'updates');
        })
      );

      // Listen to GRZ iCDFMIS collections (WDC Committees, Appraisals, Contracts/IPCs, Cashbook Vouchers)
      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_committees'), (snapshot) => {
          const items: WdcCommittee[] = [];
          snapshot.forEach((d) => { items.push(d.data() as WdcCommittee); });
          setDbIcdfmisCommittees(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_committees');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_appraisals'), (snapshot) => {
          const items: AppraisalRecord[] = [];
          snapshot.forEach((d) => { items.push(d.data() as AppraisalRecord); });
          setDbIcdfmisAppraisals(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_appraisals');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_contracts'), (snapshot) => {
          const items: ContractIpcRecord[] = [];
          snapshot.forEach((d) => { items.push(d.data() as ContractIpcRecord); });
          setDbIcdfmisContracts(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_contracts');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_vouchers'), (snapshot) => {
          const items: CashbookVoucherRecord[] = [];
          snapshot.forEach((d) => { items.push(d.data() as CashbookVoucherRecord); });
          items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          setDbIcdfmisVouchers(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_vouchers');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_support_trackers'), (snapshot) => {
          const items: SupportFundTrackerRecord[] = [];
          snapshot.forEach((d) => { items.push(d.data() as SupportFundTrackerRecord); });
          setDbIcdfmisSupportTrackers(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_support_trackers');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_suppliers'), (snapshot) => {
          const items: IcdfmisSupplierAccount[] = [];
          snapshot.forEach((d) => { items.push(d.data() as IcdfmisSupplierAccount); });
          setDbIcdfmisSuppliers(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_suppliers');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_requisitions'), (snapshot) => {
          const items: IcdfmisRequisitionRecord[] = [];
          snapshot.forEach((d) => { items.push(d.data() as IcdfmisRequisitionRecord); });
          items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          setDbIcdfmisRequisitions(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_requisitions');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_bursary_schedules'), (snapshot) => {
          const items: IcdfmisBursaryScheduleRecord[] = [];
          snapshot.forEach((d) => { items.push(d.data() as IcdfmisBursaryScheduleRecord); });
          setDbIcdfmisBursaries(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_bursary_schedules');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'icdfmis_process_workflows'), (snapshot) => {
          const items: IcdfmisProcessWorkflowRecord[] = [];
          snapshot.forEach((d) => { items.push(d.data() as IcdfmisProcessWorkflowRecord); });
          setDbIcdfmisWorkflows(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'icdfmis_process_workflows');
        })
      );

      secondaryUnsubs.push(
        onSnapshot(collection(db, 'ward_meetings'), (snapshot) => {
          const items: WardMeeting[] = [];
          snapshot.forEach((d) => { items.push(d.data() as WardMeeting); });
          setDbWardMeetings(items);
        }, (error) => {
          if (!isNetworkOfflineError(error)) handleFirestoreError(error, OperationType.GET, 'ward_meetings');
        })
      );
    }, 180);

    // Purge any legacy client-stored session objects so credentials/roles cannot be spoofed in localStorage
    try {
      localStorage.removeItem('citizen_account');
      localStorage.removeItem('system_user');
    } catch {}

    return () => {
      window.clearTimeout(secondaryTimer);
      unsubscribeProjects();
      unsubscribeReports();
      unsubscribeRequests();
      unsubscribePayment();
      unsubscribeConstituencies();
      unsubscribeApplications();
      unsubscribeAnnouncements();
      unsubscribeTenderBids();
      secondaryUnsubs.forEach((unsub) => unsub());
    };
  }, []);

  // Restore & keep authenticated citizen profile synced with Firebase Auth + Cloud Firestore
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setCitizenUid(null);
        setCitizenAuthToken(null);
        setCitizenAccount(null);
        return;
      }
      setCitizenUid(fbUser.uid);
      try {
        const idToken = await fbUser.getIdToken();
        if (active) setCitizenAuthToken(idToken);
      } catch (err) {
        console.warn('Could not refresh citizen ID token:', err);
      }
      const remote = await loadCitizenProfileFromFirestore(fbUser.uid);
      if (!active || !remote) return;
      setCitizenAccount(remote);
      if (
        Array.isArray(remote.watchlistConstituencies) ||
        Array.isArray(remote.watchlistProjectIds)
      ) {
        setWatchlist((prev) => {
          const nextConst = Array.isArray(remote.watchlistConstituencies)
            ? remote.watchlistConstituencies
            : prev.constituencies;
          const nextProjs = Array.isArray(remote.watchlistProjectIds)
            ? remote.watchlistProjectIds
            : prev.projectIds;
          const next = { constituencies: nextConst, projectIds: nextProjs };
          saveWatchlist(next);
          return next;
        });
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const syncWatchlistToCitizenAccount = useCallback(
    async (next: CommunityWatchlist) => {
      if (!citizenAccount || !citizenUid) return;
      const updatedAccount: CitizenAccount = {
        ...citizenAccount,
        watchlistConstituencies: next.constituencies,
        watchlistProjectIds: next.projectIds,
      };
      setCitizenAccount(updatedAccount);
      try {
        await saveCitizenWatchlistInFirestore(citizenUid, next.constituencies, next.projectIds);
      } catch (err) {
        console.warn('Failed to sync citizen watchlist to Firestore:', err);
      }
    },
    [citizenAccount, citizenUid]
  );

  const handleToggleWatchProject = useCallback(
    (projectId: string) => {
      setWatchlist((prev) => {
        const next = toggleWatchedProject(prev, projectId);
        void syncWatchlistToCitizenAccount(next);
        return next;
      });
    },
    [syncWatchlistToCitizenAccount]
  );

  const handleToggleWatchConstituency = useCallback(
    (constituencyName: string) => {
      setWatchlist((prev) => {
        const next = toggleWatchedConstituency(prev, constituencyName);
        void syncWatchlistToCitizenAccount(next);
        return next;
      });
    },
    [syncWatchlistToCitizenAccount]
  );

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

  // Persist tab state & sync shareable URL query parameter so tabs/QR links work across devices
  useEffect(() => {
    try { sessionStorage.setItem('cdf_active_tab', activeTab); } catch {}
    setShowMobileNav(false);
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (activeTab === 'dashboard') {
        url.pathname = '/dashboard';
        url.searchParams.delete('tab');
        if (externalTrackRef) url.searchParams.set('track', externalTrackRef);
      } else if (activeTab === 'admin') {
        // Keep admin route out of shareable public URLs
        return;
      } else {
        if (url.pathname.replace(/\/+$/, '').toLowerCase().startsWith('/dashboard')) {
          url.pathname = '/';
        }
        url.searchParams.delete('track');
        if (activeTab === 'projects') {
          url.searchParams.delete('tab');
        } else {
          url.searchParams.set('tab', activeTab);
        }
      }
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      const curUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl !== curUrl) {
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {}
  }, [activeTab, externalTrackRef]);

  // Support browser back/forward navigation & dynamic QR route changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const trackRef = parseTrackingRefFromUrl(window.location.search, window.location.pathname);
      if (trackRef || isDashboardRouteInUrl(window.location.search, window.location.pathname)) {
        setExternalTrackRef(trackRef);
        setActiveTab('dashboard');
        return;
      }
      const urlTab = new URLSearchParams(window.location.search).get('tab');
      if (
        urlTab &&
        ['projects', 'constituencies', 'ward_meetings', 'contractors', 'analytics', 'report', 'requests', 'announcements', 'support', 'pricing'].includes(urlTab)
      ) {
        setActiveTab(urlTab as any);
      } else {
        setActiveTab('projects');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
  }, [currentUser, citizenAccount, activeAnnouncements.length, showMobileNav, activeTab, updateTabScrollButtons]);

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
  }, [activeTab, currentUser, citizenAccount, updateTabScrollButtons]);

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
      activeConstituencies.forEach(c => {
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
  }, [activeConstituencies]);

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
      setReports(activeReports.filter(r => normalizeConstituencyKey(r.constituency) === targetKey));
      setRequests(activeRequests.filter(r => normalizeConstituencyKey(r.constituency) === targetKey));
      setDeletedRequests(allDeletedRequests.filter(r => normalizeConstituencyKey(r.constituency) === targetKey));
      setApplications(activeApplications.filter(a => normalizeConstituencyKey(a.constituency) === targetKey));
      setTenderBids(activeTenderBids.filter(b => normalizeConstituencyKey(b.constituency) === targetKey));
    } else {
      setProjects(mergedAllProjects);
      setReports(activeReports);
      setRequests(activeRequests);
      setDeletedRequests(allDeletedRequests);
      setApplications(activeApplications);
      setTenderBids(activeTenderBids);
    }
  }, [mergedAllProjects, activeReports, activeRequests, allDeletedRequests, activeApplications, activeTenderBids, currentUser]);

  // Set default selects when activeConstituencies updates
  useEffect(() => {
    if (activeConstituencies.length > 0) {
      setReqConst((prev) => prev || activeConstituencies[0].name);
      setAppConst((prev) => prev || activeConstituencies[0].name);
      setNewProjConst((prev) => {
        // Constituency Admins are locked to their own constituency
        const next = currentUser?.constituency || prev || activeConstituencies[0].name;
        const found = activeConstituencies.find((c) => c.name === next);
        if (found) setNewProjMp(found.mp);
        return next;
      });
    }
  }, [activeConstituencies, currentUser?.constituency]);

  // NOTE: the old background simulation that randomly bumped project 'spent'
  // every 45s was removed. Fund totals and ratios now change ONLY when an
  // admin edits a project's disbursed amount.

  // Keep jwtToken synced to the real server-signed HMAC-SHA256 Bearer token held strictly in memory
  useEffect(() => {
    setJwtToken(adminAuthToken || citizenAuthToken || null);
  }, [adminAuthToken, citizenAuthToken]);

  // Citizen Premium / Account registration flow (strictly server-verified OTP + scrypt hashing)
  const handleSendSignupOtp = async () => {
    setSignupError('');
    setSignupOtpNotice('');
    const cleanEmail = signupEmail.trim().toLowerCase();
    const cleanName = signupName.trim();
    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || signupPassword.length < 8) {
      setSignupError('All fields required (valid email and password of at least 8 chars).');
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/citizen/register/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          name: cleanName,
          password: signupPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setSignupError(data?.error || 'Could not send verification code right now.');
        return;
      }
      setSignupOtpSent(true);
      setSignupOtpNotice(data.message || 'A registration verification code was sent to your email inbox.');
      setPricingStep(4);
    } catch {
      setSignupError('Could not reach the authentication server. Please try again.');
    }
  };

  const handleVerifySignupOtp = async () => {
    setSignupError('');
    const cleanEmail = signupEmail.trim().toLowerCase();
    const cleanName = signupName.trim();
    const finalUsername = (signupUsername || cleanEmail.split('@')[0]).trim().toLowerCase();
    const cleanCode = signupOtpInput.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setSignupError('Enter the 6-digit verification code from your email.');
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/citizen/register/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          name: cleanName,
          code: cleanCode,
          receipt: verifiedPaymentReceipt || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.emailVerified) {
        setSignupError(data?.error || 'Incorrect or expired verification code.');
        return;
      }

      const gatewayPremiumGranted = Boolean(data.premiumGranted);
      const paymentMeta =
        data?.paymentMeta && typeof data.paymentMeta === 'object'
          ? (data.paymentMeta as Record<string, string>)
          : undefined;

      const created = await registerCitizenWithFirebase({
        email: cleanEmail,
        name: cleanName,
        username: finalUsername,
        password: signupPassword,
        wallet: verifiedPaymentReceipt?.walletOrPhone || signupWallet,
        plan: selectedPlan,
        premium: gatewayPremiumGranted,
        paymentMeta,
        watchlistConstituencies: watchlist.constituencies,
        watchlistProjectIds: watchlist.projectIds,
      });

      const newAccount = created.account;
      setCitizenUid(created.uid);
      setCitizenAuthToken(created.idToken);
      setCitizenAccount(newAccount);
      logAdminAction(
        'create_citizen',
        newAccount.email,
        newAccount.name,
        gatewayPremiumGranted
          ? `Created & auto-activated Premium citizen account via ${verifiedPaymentReceipt?.providerLabel || 'Payment Gateway'}`
          : `Created a new citizen account`,
        `${newAccount.name} (Citizen)`,
        { constituency: '' }
      );
      if (gatewayPremiumGranted) {
        showToast('Payment verified via gateway & Premium activated automatically!', 'success');
      }
      setSignupPassword('');
      setSignupOtpNotice('');
      setPricingStep(5);
    } catch (err) {
      setSignupError(translateFirebaseCitizenError(err));
    }
  };

  const handleGatewayUpgradeExistingCitizen = async (receipt: VerifiedGatewayReceipt) => {
    setVerifiedPaymentReceipt(receipt);
    const activeUid = auth.currentUser?.uid || citizenUid;
    if (!citizenAccount || !activeUid) return;
    try {
      const idToken = (await auth.currentUser?.getIdToken()) || citizenAuthToken;
      if (!idToken) {
        setSignupError('Please sign in again to verify your payment receipt.');
        return;
      }
      const res = await fetch(`${API_BASE_URL}/api/auth/citizen/upgrade-premium`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ receipt }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setSignupError(data?.error || 'Could not verify cryptographic payment receipt on server.');
        return;
      }
      const paymentMeta =
        data?.paymentMeta && typeof data.paymentMeta === 'object'
          ? (data.paymentMeta as Record<string, string>)
          : undefined;
      const updated = await saveCitizenPremiumInFirestore(activeUid, paymentMeta);
      setCitizenAuthToken(idToken);
      setCitizenAccount(
        updated || {
          ...citizenAccount,
          premium: true,
          paymentProvider: paymentMeta?.paymentProvider || citizenAccount.paymentProvider,
          paymentChannel: paymentMeta?.paymentChannel || citizenAccount.paymentChannel,
          paymentMode:
            paymentMeta?.paymentMode === 'live'
              ? 'live'
              : paymentMeta?.paymentMode === 'sandbox'
                ? 'sandbox'
                : citizenAccount.paymentMode,
          paymentVerifiedAt: paymentMeta?.paymentVerifiedAt || citizenAccount.paymentVerifiedAt,
        }
      );
      logAdminAction(
        'update_citizen',
        citizenAccount.email,
        citizenAccount.name,
        `Upgraded citizen to Premium via ${receipt.providerLabel} (${receipt.reference})`,
        `${citizenAccount.name} (Citizen)`,
        { constituency: '' }
      );
      showToast('Gateway payment confirmed! Premium access activated immediately.', 'success');
    } catch (err) {
      setSignupError(translateFirebaseCitizenError(err));
    }
  };

  const handleActivatePremium = async () => {
    setSignupError('');
    const activeUid = auth.currentUser?.uid || citizenUid;
    if (!citizenAccount || !activeUid) {
      setSignupError('Please sign in first to activate an access code.');
      return;
    }
    const cleanCode = accessCodeInput.trim();
    if (!cleanCode) {
      setSignupError('Please enter your issued access code.');
      return;
    }
    try {
      const idToken = (await auth.currentUser?.getIdToken()) || citizenAuthToken;
      if (!idToken) {
        setSignupError('Please sign in first to activate an access code.');
        return;
      }
      const res = await fetch(`${API_BASE_URL}/api/auth/citizen/upgrade-premium`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ accessCode: cleanCode }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setSignupError(data?.error || 'Invalid access code.');
        return;
      }
      const updated = await saveCitizenPremiumInFirestore(activeUid);
      setCitizenAuthToken(idToken);
      setCitizenAccount(updated || { ...citizenAccount, premium: true });
      setAccessCodeInput('');
      logAdminAction('update_citizen', citizenAccount.email, citizenAccount.name, `Activated premium on citizen account`, `${citizenAccount.name} (Citizen)`, { constituency: '' });
      showToast('Premium activated successfully! Accessing full analytics & reports.', 'success');
    } catch (err) {
      setSignupError(translateFirebaseCitizenError(err));
    }
  };

  const handleCitizenLogout = () => {
    if (citizenAccount) logAdminAction('logout', citizenAccount.email, citizenAccount.name, `Citizen signed out`, `${citizenAccount.name} (Citizen)`, { constituency: '' });
    void signOutCitizenFromFirebase();
    setCitizenUid(null);
    setCitizenAuthToken(null);
    setCitizenAccount(null);
    setPricingStep(1);
    setSignupName('');
    setSignupEmail('');
    setSignupUsername('');
    setSignupPassword('');
    setSignupWallet('');
    setVerifiedPaymentReceipt(null);
    setActiveTab((prev) => (prev === 'dashboard' && !currentUser ? 'projects' : prev));
  };

  const handleSystemLogout = () => {
    if (adminAuthToken) {
      void fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminAuthToken}` },
      }).catch(() => {});
    }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('cdf-admin-auth');
        ch.postMessage({ type: 'logout' });
        ch.close();
      }
    } catch {}
    if (currentUser) logAdminAction('logout', currentUser.username, currentUser.name, `Signed out of the admin portal`, undefined, { constituency: currentUser.constituency || '' });
    setAuthRevocationNotice(null);
    setAdminAuthToken(null);
    setCurrentUser(null);
    setAdminSubTab((prev) => (prev === 'access' ? 'inbox' : prev));
    setActiveTab((prev) => (prev === 'admin' || (prev === 'dashboard' && !citizenAccount) ? 'projects' : prev));
  };

  // Real-time cross-device session guard: verifies active admin sessions on focus,
  // tab visibility return, and every 25s so disabled/deleted/updated accounts sign out immediately.
  useEffect(() => {
    if (!adminAuthToken) return;
    let cancelled = false;
    let checking = false;

    const forceRevokedSignOut = (notice: SessionRevocationNotice, broadcast = false) => {
      if (cancelled) return;
      if (broadcast) {
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            const ch = new BroadcastChannel('cdf-admin-auth');
            ch.postMessage({ type: 'revoked', notice });
            ch.close();
          }
        } catch {}
      }
      setAdminAuthToken(null);
      setCurrentUser(null);
      setAdminSubTab((prev) => (prev === 'access' ? 'inbox' : prev));
      setActiveTab((prev) => (prev === 'admin' || (prev === 'dashboard' && !citizenAccount) ? 'projects' : prev));
      setAuthRevocationNotice(notice);
      setShowLoginModal(true);
    };

    const verifyActiveSession = async () => {
      if (cancelled || checking) return;
      checking = true;
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${adminAuthToken}`,
          },
          cache: 'no-store',
        });
        if (cancelled || res.ok) return;
        if (res.status === 401) {
          const data = await res.json().catch(() => ({}));
          forceRevokedSignOut(
            {
              code: String(data?.code || 'SESSION_EXPIRED'),
              message: String(data?.error || 'Your session is no longer active. Please sign in again.'),
            },
            true
          );
        }
      } catch {
        // Ignore transient offline/network blips — never kick an officer offline erroneously
      } finally {
        checking = false;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void verifyActiveSession();
    };
    const onFocus = () => {
      void verifyActiveSession();
    };

    void verifyActiveSession();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') void verifyActiveSession();
    }, 25_000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('cdf-admin-auth');
        channel.onmessage = (event) => {
          if (event?.data?.type === 'revoked' && event.data.notice) {
            forceRevokedSignOut(event.data.notice as SessionRevocationNotice, false);
          } else if (event?.data?.type === 'logout') {
            setAdminAuthToken(null);
            setCurrentUser(null);
            setAdminSubTab((prev) => (prev === 'access' ? 'inbox' : prev));
            setActiveTab((prev) => (prev === 'admin' || (prev === 'dashboard' && !citizenAccount) ? 'projects' : prev));
          }
        };
      }
    } catch {}

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      channel?.close();
    };
  }, [adminAuthToken, citizenAccount]);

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
      unmarkDeletedScope('announcements', id);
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
      notifyAdminProgress({
        actionLabel: isTender ? 'Tender Notice Published' : 'Announcement Published',
        itemLabel: newAnn.title,
        fromTabId: 'announcements',
        destinationTabId: isTender ? 'tender_bids' : 'announcements',
        statusChange: isTender ? `Tender ${resolvedTenderCode || 'Open'}` : 'Published Live',
        whatIsNext: isTender
          ? 'Contractors can now submit ZPPA bids — incoming bids appear in Tender Bids.'
          : 'Notice is live on the public Announcements board.',
      });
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
    markDeletedScopes([{ scope: 'announcements', id: a.id }]);
    setAnnouncements((prev) => prev.filter((item) => item.id !== a.id));
    try {
      await deleteDoc(doc(db, 'announcements', a.id));
    } catch (err) {
      console.warn('Firestore delete announcement skipped/offline:', err);
    }
    logAdminAction('delete_announcement', a.id, a.title, `Deleted announcement "${a.title}"`, undefined, { constituency: a.constituency || '' });
    notifyAdminProgress({
      actionLabel: 'Announcement Deleted',
      itemLabel: a.title,
      fromTabId: 'announcements',
      destinationTabId: 'announcements',
      statusChange: 'Removed',
      whatIsNext: 'Notice permanently removed from public board and Admin list.',
      severity: 'info',
    });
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
  ): Promise<{ ok: boolean; message: string; reportId?: string }> => {
    const targetConst = payload.constituency || dbConstituencies[0]?.name || 'Lusaka Central';
    const id = generateNextSequentialId('RPT-', allReports.map((r) => r.id));
    const trackingCode = generateTrackingCode(id);
    const newReport: Report = sanitizeForFirestore({
      id,
      trackingCode,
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
          trackingCode,
          kind: 'report',
          label: payload.proj || payload.type,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      return {
        ok: true,
        reportId: newReport.id,
        message: '✅ Saved offline — your report is queued locally and will sync automatically when connection returns.',
      };
    }

    try {
      await setDoc(doc(db, 'reports', id), newReport);
      setRecentSubmissionRefs(
        saveRecentSubmissionRef({
          id: newReport.id,
          trackingCode,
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
      void sendReportNotificationDetailed({
        reportId: id,
        constituency: targetConst,
        type: payload.type,
        project: payload.proj || 'General report',
        amount: payload.amount || 'Unspecified',
        contact: payload.contact || 'Anonymous',
        desc: payload.desc,
      }).then((res) => {
        if (!res.ok) {
          console.warn('Admin report alert email failed:', res.error);
        }
      });
      return {
        ok: true,
        reportId: id,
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
          reportId: newReport.id,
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
      ...allDeletedRequests.map((r) => r.id),
      ...allProjects.flatMap((p) => [p.sourceRequestId || '', p.id.replace(/^PRJ-/, '')]),
      ...dbIcdfmisAppraisals.map((a) => a.targetId),
      ...dbIcdfmisWorkflows.map((w) => w.referenceId),
      ...dbIcdfmisContracts.map((c) => c.projectId.replace(/^PRJ-/, '')),
    ]);
    const today = new Date().toISOString().split('T')[0];
    const trackingCode = generateTrackingCode(id);
    const initialStage = PROJECT_PIPELINE_STAGES[0];
    const reqRoute = getStageRouteDescriptor('request', initialStage);
    const newReq: ProjectRequest = sanitizeForFirestore({
      id,
      trackingCode,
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
          trackingCode,
          kind: 'request',
          label: newReq.name,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      setLastSubmittedRequest({
        id: newReq.id,
        trackingCode,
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
          trackingCode,
          kind: 'request',
          label: newReq.name,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      setLastSubmittedRequest({
        id: newReq.id,
        trackingCode,
        name: newReq.name,
        constituency: targetConst,
        stage: initialStage,
      });
      logAdminAction('create_request', id, reqName, `Filed community project request "${reqName}" in ${targetConst} (Stage 1: ${initialStage})`, `${reqSubName || 'Citizen'} (Citizen)`, { constituency: targetConst });
      setReqFeedback(
        `✅ Community request (${id} · Code ${trackingCode}) landed in ${reqRoute.currentTab.label} at Stage 1 (${initialStage}). Next stage following: ${reqRoute.nextStage} — Admins of ${reqRoute.nextTab?.label || 'WDC & Appraisals'} have been notified until Funding & Treasury Release lands.`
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
            trackingCode,
            kind: 'request',
            label: newReq.name,
            constituency: targetConst,
            savedAt: new Date().toISOString(),
          })
        );
        setLastSubmittedRequest({
          id: newReq.id,
          trackingCode,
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
    const trackingCode = generateTrackingCode(id);
    const initialStage = SUPPORT_PIPELINE_STAGES[0];
    const appRoute = getStageRouteDescriptor('application', initialStage, appCategory);
    const newApp: Application = sanitizeForFirestore({
      id,
      trackingCode,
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
          trackingCode,
          kind: 'application',
          label: `${appCategory} (${newApp.applicantName})`,
          constituency: targetConst,
          savedAt: new Date().toISOString(),
        })
      );
      setLastSubmittedApp({
        id: newApp.id,
        trackingCode,
        applicantName: newApp.applicantName,
        category: newApp.category,
        constituency: targetConst,
        stage: initialStage,
      });
      logAdminAction('create_application', id, appApplicantName.trim(), `Submitted ${appCategory} application in ${targetConst} (Stage 1: ${initialStage})`, `${appApplicantName.trim() || 'Applicant'} (Applicant)`, { constituency: targetConst });
      setAppFeedback(
        `✅ Application ${id} (Tracking Code ${trackingCode}) landed in ${appRoute.currentTab.label} at Stage 1 (${initialStage}). Next stage following: ${appRoute.nextStage} — Admins of ${appRoute.nextTab?.label || 'WDC & Appraisals'} have been notified until Funding Released lands.`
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
        ? activeApplications.find((a) => a.id === cleanId)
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
        setAllApplications((prev) => [updatedApp, ...prev.filter((a) => a.id !== matchedApp.id)]);
        try {
          await setDoc(doc(db, 'applications', matchedApp.id), updatedApp, { merge: true });
        } catch (err) {
          console.warn('Firestore sync application fallback:', err);
        }
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Application' && t.sourceId === matchedApp.id
        );
        const cascade = buildApplicationStageCascade(updatedApp, activeConstituencies, existingTracker, actor, today);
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
        try {
          await syncCascadeBatch(cascade);
        } catch (err) {
          console.warn('Firestore cascade batch sync fallback:', err);
        }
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
          void sendDecisionEmailDetailed({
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
          }).then((res) => {
            if (!res.ok) {
              console.warn('Synced decision email error:', res.error);
              showToast(`Stage saved, but email to ${toEmail} failed: ${res.error || 'relay unavailable'}`, 'error');
            }
          });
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
        ? activeRequests.find((r) => r.id === cleanId || r.linkedProjectId === cleanId)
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
        setAllRequests((prev) => [updatedReq, ...prev.filter((r) => r.id !== matchedReq.id)]);
        try {
          await setDoc(doc(db, 'requests', matchedReq.id), updatedReq, { merge: true });
        } catch (err) {
          console.warn('Firestore sync request fallback:', err);
        }
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Request' && t.sourceId === matchedReq.id
        );
        const existingProj = allProjectsRef.current.find(
          (p) => p.id === (linkedProjectId || buildPromotedProjectId(matchedReq.id)) || p.sourceRequestId === matchedReq.id
        );
        const cascade = buildRequestStageCascade(updatedReq, activeConstituencies, existingTracker, existingProj, actor, today);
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
        try {
          await syncCascadeBatch(cascade);
        } catch (err) {
          console.warn('Firestore request cascade sync fallback:', err);
        }
        const notice = buildStageNotificationSummary({
          kind: 'request',
          refId: matchedReq.id,
          itemTitle: matchedReq.name,
          targetStage: mappedRequestStage,
        });
        showToast(notice.toastMessage, 'success');
        const reqEmail = matchedReq.submitterEmail?.trim();
        if (reqEmail) {
          void sendDecisionEmailDetailed({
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
          }).then((res) => {
            if (!res.ok) {
              console.warn('Synced request email error:', res.error);
              showToast(`Stage saved, but email to ${reqEmail} failed: ${res.error || 'relay unavailable'}`, 'error');
            }
          });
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
        ? activeTenderBids.find((b) => b.id === cleanId)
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
        const tenderAnn = activeAnnouncements.find((a) => a.id === matchedBid.tenderId);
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
          activeConstituencies,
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
        setAllTenderBids((prev) => [updatedBid, ...prev.filter((b) => b.id !== matchedBid.id)]);
        try {
          await setDoc(doc(db, 'tender_applications', matchedBid.id), updatedBid, { merge: true });
          await syncTenderCascadeBatch(cascade);
        } catch (err) {
          console.warn('Firestore tender cascade sync fallback:', err);
        }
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
          void sendDecisionEmailDetailed({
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
          }).then((res) => {
            if (!res.ok) {
              console.warn('Synced tender email error:', res.error);
              showToast(`Stage saved, but email to ${updatedBid.email} failed: ${res.error || 'relay unavailable'}`, 'error');
            }
          });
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
    unmarkDeletedScope('appraisals', record.id);
    setDbIcdfmisAppraisals((prev) => [...prev.filter((a) => a.id !== record.id), record]);
    try {
      await setDoc(doc(db, 'icdfmis_appraisals', record.id), sanitizeForFirestore(record));
    } catch (err) {
      console.warn('Firestore save appraisal fallback:', err);
    }
    const linkedId = (record.targetId || '').trim() || record.id.replace(/^APR-/, '');
    const hint: 'Application' | 'Request' | 'Tender' | 'Auto' =
      record.id.startsWith('APR-TND-') || activeTenderBids.some((b) => b.id === linkedId)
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
    notifyAdminProgress({
      actionLabel: record.stage === 'Deferred / Rejected' ? 'Appraisal Deferred / Held' : 'WDC / Appraisal Saved',
      itemLabel: record.targetTitle,
      fromTabId: 'wdc_appraisals',
      destinationTabId: record.stage === 'PLGO Ratified' ? 'requisitions_suppliers' : 'wdc_appraisals',
      statusChange: record.stage,
      whatIsNext:
        record.stage === 'Deferred / Rejected'
          ? 'File deferred — Re-Open from WDC & Appraisals when missing documents are provided.'
          : record.stage === 'PLGO Ratified'
            ? 'Prepare Requisition & Voucher in Requisitions & Suppliers before Cashbook 3-Gate.'
            : record.stage === 'Disbursed'
              ? 'Appraisal cycle completed — verify receipts in Fund & Loan Tracking.'
              : 'Continue sequential WDC / Technical / CDFC appraisal review.',
      severity: record.stage === 'Deferred / Rejected' ? 'warning' : 'success',
    });
  };

  const handleDeleteIcdfmisAppraisal = async (id: string) => {
    const existing = dbIcdfmisAppraisals.find((a) => a.id === id);
    markDeletedScopes([{ scope: 'appraisals', id }]);
    setDbIcdfmisAppraisals((prev) => prev.filter((a) => a.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_appraisals', id));
    } catch (err) {
      console.warn('Firestore delete appraisal skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_appraisal',
      id,
      existing?.targetTitle || id,
      `Removed appraisal record "${existing?.targetTitle || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Appraisal Deleted',
      itemLabel: existing?.targetTitle || id,
      fromTabId: 'wdc_appraisals',
      destinationTabId: 'wdc_appraisals',
      statusChange: 'Removed',
      whatIsNext: 'Appraisal record permanently removed from WDC & Appraisals.',
      severity: 'info',
    });
  };

  const handleSaveIcdfmisCommittee = async (committee: WdcCommittee) => {
    unmarkDeletedScope('committees', committee.id);
    setDbIcdfmisCommittees((prev) => [...prev.filter((c) => c.id !== committee.id), committee]);
    try {
      await setDoc(doc(db, 'icdfmis_committees', committee.id), sanitizeForFirestore(committee));
    } catch (err) {
      console.warn('Firestore save committee fallback:', err);
    }
    await logAdminAction(
      'icdfmis_committee',
      committee.id,
      committee.wardName,
      `Updated WDC Committee "${committee.wardName}" (${committee.constituency})`,
      undefined,
      { constituency: committee.constituency }
    );
    notifyAdminProgress({
      actionLabel: 'WDC Committee Saved',
      itemLabel: `${committee.wardName} (${committee.constituency})`,
      fromTabId: 'wdc_appraisals',
      destinationTabId: 'wdc_appraisals',
      statusChange: committee.status,
      whatIsNext: 'Ward Development Committee is active for grassroots screening and verification.',
    });
  };

  const handleDeleteIcdfmisCommittee = async (id: string) => {
    const existing = dbIcdfmisCommittees.find((c) => c.id === id);
    markDeletedScopes([{ scope: 'committees', id }]);
    setDbIcdfmisCommittees((prev) => prev.filter((c) => c.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_committees', id));
    } catch (err) {
      console.warn('Firestore delete committee skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_committee',
      id,
      existing?.wardName || id,
      `Removed WDC Committee "${existing?.wardName || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'WDC Committee Removed',
      itemLabel: existing?.wardName || id,
      fromTabId: 'wdc_appraisals',
      destinationTabId: 'wdc_appraisals',
      statusChange: 'Removed',
      whatIsNext: 'Committee entry permanently removed from WDC directory.',
      severity: 'info',
    });
  };

  const handleSaveIcdfmisContract = async (record: ContractIpcRecord) => {
    unmarkDeletedScope('contracts', record.id);
    setDbIcdfmisContracts((prev) => [...prev.filter((c) => c.id !== record.id), record]);
    try {
      await setDoc(doc(db, 'icdfmis_contracts', record.id), sanitizeForFirestore(record));
    } catch (err) {
      console.warn('Firestore save contract fallback:', err);
    }
    const today = new Date().toISOString().split('T')[0];
    const actor = currentUser?.name || currentUser?.username || 'CDF Finance & Engineering';
    const existingProject = allProjectsRef.current.find((p) => p.id === record.projectId);
    const linkedBid = activeTenderBids.find(
      (b) => b.linkedContractId === record.id || (b.linkedProjectId && b.linkedProjectId === record.projectId)
    );
    const ipcCascade = buildContractIpcCascade(
      record,
      existingProject,
      linkedBid,
      activeConstituencies,
      actor,
      today
    );

    if (ipcCascade.voucher) {
      unmarkDeletedScope('vouchers', ipcCascade.voucher.id);
      setDbIcdfmisVouchers((prev) => [...prev.filter((v) => v.id !== ipcCascade.voucher!.id), ipcCascade.voucher!]);
      try {
        await setDoc(
          doc(db, 'icdfmis_vouchers', ipcCascade.voucher.id),
          sanitizeForFirestore(ipcCascade.voucher),
          { merge: true }
        );
      } catch (err) {
        console.warn('Firestore save IPC voucher fallback:', err);
      }
    }
    const linkedReq = activeRequests.find(
      (r) =>
        (existingProject?.sourceRequestId && r.id === existingProject.sourceRequestId) ||
        buildPromotedProjectId(r.id) === record.projectId ||
        r.linkedProjectId === record.projectId
    );
    const shouldPromoteLinkedRequest =
      Boolean(linkedReq) &&
      (record.ipcStatus === 'LA Verified' || record.ipcStatus === 'Paid') &&
      resolveRequestStage(linkedReq!) !== 'Live in Public Registry';

    if (ipcCascade.updatedProject) {
      unmarkDeletedScope('projects', ipcCascade.updatedProject.id);
      setAllProjects((prev) => [
        ipcCascade.updatedProject!,
        ...prev.filter((p) => p.id !== ipcCascade.updatedProject!.id),
      ]);
      try {
        await setDoc(
          doc(db, 'projects', ipcCascade.updatedProject.id),
          sanitizeForFirestore(ipcCascade.updatedProject),
          { merge: true }
        );
      } catch (err) {
        console.warn('Firestore sync project from IPC fallback:', err);
      }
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
      const promotedProjId =
        ipcCascade.updatedProject?.id ||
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
          `Contract ${record.ipcNumber} verified (${record.ipcStatus}) — published live in Projects & Constituencies`,
          today
        ),
      });
      setAllRequests((prev) => [updatedReq, ...prev.filter((r) => r.id !== linkedReq.id)]);
      try {
        await setDoc(doc(db, 'requests', linkedReq.id), updatedReq, { merge: true });
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Request' && t.sourceId === linkedReq.id
        );
        const reqCascade = buildRequestStageCascade(
          updatedReq,
          activeConstituencies,
          existingTracker,
          ipcCascade.updatedProject || existingProject,
          actor,
          today
        );
        await syncCascadeBatch(reqCascade);
      } catch (err) {
        console.warn('Firestore promote linked request from IPC fallback:', err);
      }
    }

    await logAdminAction(
      'icdfmis_ipc',
      record.id,
      record.projectName,
      `Updated contract ${record.ipcNumber} (${record.ipcStatus}) for ${record.projectName}`,
      undefined,
      { constituency: record.constituency }
    );
    notifyAdminProgress({
      actionLabel: 'Contract / IPC Verified',
      itemLabel: `${record.projectName} (${record.ipcNumber})`,
      fromTabId: 'contracts_ipc',
      destinationTabId:
        record.ipcStatus === 'LA Verified'
          ? 'cashbook_vouchers'
          : record.ipcStatus === 'Paid'
            ? 'projects'
            : 'contracts_ipc',
      focusTargetId: ipcCascade.voucher?.id,
      statusChange: record.ipcStatus,
      whatIsNext:
        record.ipcStatus === 'Draft'
          ? 'Review & Engineer Certify physical works measurement against BOQ.'
          : record.ipcStatus === 'Engineer Certified'
            ? 'Review & LA Verify retention net payable to generate Cashbook Payment Voucher.'
            : record.ipcStatus === 'LA Verified'
              ? `Payment Voucher ${ipcCascade.voucher?.voucherNo || ''} queued — complete Cashbook 3-Gate Audit & EFT release.`
              : 'IPC Paid & synced — monitor site completion in Projects & Registry.',
    });
  };

  const handleDeleteIcdfmisContract = async (id: string) => {
    const existing = dbIcdfmisContracts.find((c) => c.id === id);
    markDeletedScopes([{ scope: 'contracts', id }]);
    setDbIcdfmisContracts((prev) => prev.filter((c) => c.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_contracts', id));
    } catch (err) {
      console.warn('Firestore delete contract skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_ipc',
      id,
      existing?.projectName || id,
      `Removed contract/IPC record "${existing?.projectName || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Contract / IPC Deleted',
      itemLabel: existing?.projectName || id,
      fromTabId: 'contracts_ipc',
      destinationTabId: 'contracts_ipc',
      statusChange: 'Removed',
      whatIsNext: 'Contract IPC entry permanently removed and will not respawn.',
      severity: 'info',
    });
  };

  const handleSaveIcdfmisVoucher = async (record: CashbookVoucherRecord) => {
    unmarkDeletedScope('vouchers', record.id);
    setDbIcdfmisVouchers((prev) => [record, ...prev.filter((v) => v.id !== record.id)]);
    try {
      await setDoc(doc(db, 'icdfmis_vouchers', record.id), sanitizeForFirestore(record));
    } catch (err) {
      console.warn('Firestore save voucher fallback:', err);
    }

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
    notifyAdminProgress({
      actionLabel: `${record.entryKind} Posted`,
      itemLabel: `${record.voucherNo} (${record.payeeOrSource})`,
      fromTabId: 'cashbook_vouchers',
      destinationTabId: 'cashbook_vouchers',
      focusTargetId: record.entryKind === 'Payment Voucher' && record.status !== 'Paid' ? record.id : undefined,
      statusChange: record.status,
      whatIsNext:
        record.entryKind === 'Payment Voucher' && record.status !== 'Paid'
          ? 'Open 3-Gate Treasury Release to complete Pre-Audit, Internal Audit & Cashbook Folio.'
          : 'Cashbook ledger balance updated in statutory sub-account.',
    });
  };

  const handlePostQuarterlyTranche = async (receipts: CashbookVoucherRecord[]) => {
    if (receipts.length === 0) return;
    receipts.forEach((rec) => unmarkDeletedScope('vouchers', rec.id));
    setDbIcdfmisVouchers((prev) => {
      const ids = new Set(receipts.map((r) => r.id));
      return [...receipts, ...prev.filter((v) => !ids.has(v.id))];
    });
    try {
      const batch = writeBatch(db);
      for (const rec of receipts) {
        batch.set(doc(db, 'icdfmis_vouchers', rec.id), sanitizeForFirestore(rec), { merge: true });
      }
      await batch.commit();
    } catch (err) {
      console.warn('Firestore post tranche fallback:', err);
    }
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
    notifyAdminProgress({
      actionLabel: 'MLGRD Quarterly Tranche Credited',
      itemLabel: `${first.constituency} (${zmw(total)})`,
      fromTabId: 'cashbook_vouchers',
      destinationTabId: 'cashbook_vouchers',
      statusChange: `${receipts.length} Sub-Accounts Funded`,
      whatIsNext: 'Sub-account ceilings credited — Payment Vouchers can now clear Gates 2 & 3.',
    });
  };

  const handleExecuteTreasuryGate = async (
    updatedVoucher: CashbookVoucherRecord,
    cashbookDebitEntry?: CashbookVoucherRecord
  ) => {
    unmarkDeletedScope('vouchers', updatedVoucher.id);
    if (cashbookDebitEntry) unmarkDeletedScope('vouchers', cashbookDebitEntry.id);
    setDbIcdfmisVouchers((prev) => {
      const ids = new Set([updatedVoucher.id, ...(cashbookDebitEntry ? [cashbookDebitEntry.id] : [])]);
      const next = [updatedVoucher, ...(cashbookDebitEntry ? [cashbookDebitEntry] : []), ...prev.filter((v) => !ids.has(v.id))];
      return next;
    });
    try {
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
    } catch (err) {
      console.warn('Firestore execute treasury gate fallback:', err);
    }

    let settledDestTab: AdminWorkflowTabId = 'cashbook_vouchers';
    let settledNext = 'Proceed to next Treasury Gate verification.';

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
        settledDestTab = 'contracts_ipc';
        settledNext = 'Mobilization EFT released — inspect IPC & site milestones in Contracts & IPCs.';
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
        settledDestTab = 'contracts_ipc';
        settledNext = 'Contract IPC settled & Project Registry spent updated.';
      } else if (updatedVoucher.id.startsWith('PV-') && updatedVoucher.entryKind !== 'Cashbook Receipt') {
        const linkedTargetId = updatedVoucher.id.replace(/^PV-/, '');
        const linkedBursary = dbIcdfmisBursaries.find((b) => b.id === linkedTargetId);
        const linkedApp = activeApplications.find((a) => a.id === linkedTargetId);
        if (linkedBursary) {
          await handleSaveIcdfmisBursary({ ...linkedBursary, status: 'School Paid' });
        }
        await syncLinkedPipelineFromModule(
          linkedTargetId,
          'Auto',
          mapVoucherStatusToApplicationStage('Paid'),
          mapVoucherStatusToRequestStage('Paid'),
          null,
          `Treasury 3-Gate Cashbook Folio ${updatedVoucher.cashbookFolio || ''} (${updatedVoucher.treasuryRefNo || ''}) released funds`,
          { voucher: updatedVoucher }
        );
        if (linkedBursary || linkedApp?.category === 'Bursary') {
          settledDestTab = 'bursary_schedules';
          settledNext = 'Direct School EFT paid — verify school fee receipt in Bursary Schedules.';
        } else {
          settledDestTab = 'fund_loan_tracker';
          settledNext = 'Funds released — track receipts & loan recovery in Fund & Loan Tracking.';
        }
      }
      notifyAdminProgress({
        actionLabel: 'Gate 3 Cashbook Debit & Funds Released',
        itemLabel: `${updatedVoucher.voucherNo} (${updatedVoucher.payeeOrSource})`,
        fromTabId: 'cashbook_vouchers',
        destinationTabId: settledDestTab,
        statusChange: `Paid · Folio ${updatedVoucher.cashbookFolio || ''}`,
        whatIsNext: settledNext,
      });
    } else {
      notifyAdminProgress({
        actionLabel: updatedVoucher.status === 'Audit Verified' ? 'Treasury Gate 1 Cleared' : 'Treasury Gate 2 Cleared',
        itemLabel: `${updatedVoucher.voucherNo} (${updatedVoucher.payeeOrSource})`,
        fromTabId: 'cashbook_vouchers',
        destinationTabId: 'cashbook_vouchers',
        focusTargetId: updatedVoucher.id,
        statusChange: updatedVoucher.status,
        whatIsNext:
          updatedVoucher.status === 'Audit Verified'
            ? 'Clear Gate 2 (Internal Audit & Sub-Account Ceiling) in Cashbook.'
            : 'Clear Gate 3 (Bank EFT / Cashbook Folio & Dual Sign-Off) to release funds.',
      });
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
    markDeletedScopes([{ scope: 'vouchers', id }]);
    setDbIcdfmisVouchers((prev) => prev.filter((v) => v.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_vouchers', id));
    } catch (err) {
      console.warn('Firestore delete voucher skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_cashbook',
      id,
      existing?.voucherNo || id,
      `Deleted cashbook/voucher entry "${existing?.voucherNo || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Voucher / Cashbook Entry Deleted',
      itemLabel: existing?.voucherNo || id,
      fromTabId: 'cashbook_vouchers',
      destinationTabId: 'cashbook_vouchers',
      statusChange: 'Removed',
      whatIsNext: 'Ledger entry permanently removed and will not reappear.',
      severity: 'info',
    });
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
    notifyAdminProgress({
      actionLabel: 'Fund Utilization Tracker Updated',
      itemLabel: record.title,
      fromTabId: 'fund_loan_tracker',
      destinationTabId: 'fund_loan_tracker',
      statusChange: `${metrics.utilizationPct}% Utilized`,
      whatIsNext:
        metrics.utilizationPct >= 100
          ? 'All utilization receipts accounted — monitor revolving repayments or project completion.'
          : 'Continue recording verified supplier invoices, site photos, or loan repayments.',
    });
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
    const foundConst = activeConstituencies.find((c) => c.name === tracker.constituency);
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
    unmarkDeletedScope('vouchers', voucherId);
    setDbIcdfmisVouchers((prev) => [voucherRec, ...prev.filter((v) => v.id !== voucherId)]);
    try {
      await setDoc(doc(db, 'icdfmis_vouchers', voucherId), sanitizeForFirestore(voucherRec));
    } catch (err) {
      console.warn('Firestore save loan receipt fallback:', err);
    }

    await logAdminAction(
      'icdfmis_loan_repayment',
      updatedTracker.id,
      updatedTracker.title,
      `Recorded loan repayment of ${zmw(installment.amount)} via ${installment.channel} (${installment.receiptNo})`,
      undefined,
      { constituency: tracker.constituency }
    );
    notifyAdminProgress({
      actionLabel: 'Loan Repayment Credited',
      itemLabel: `${tracker.title} (${zmw(installment.amount)})`,
      fromTabId: 'fund_loan_tracker',
      destinationTabId: 'cashbook_vouchers',
      statusChange: `Receipt ${installment.receiptNo}`,
      whatIsNext: 'Revolving fund receipt mirrored in CDF Cashbook & Vouchers ledger.',
    });
  };

  // Extended GRZ iCDFMIS Handlers: Requisitions, Suppliers, Bursary Schedules, Governance Workflow
  const handleSaveIcdfmisRequisition = async (record: IcdfmisRequisitionRecord) => {
    unmarkDeletedScope('requisitions', record.id);
    setDbIcdfmisRequisitions((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
    try {
      await setDoc(doc(db, 'icdfmis_requisitions', record.id), sanitizeForFirestore(record));
    } catch (err) {
      console.warn('Firestore save requisition fallback:', err);
    }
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
    notifyAdminProgress({
      actionLabel: 'Requisition Updated',
      itemLabel: `${record.reqNo} — ${record.title}`,
      fromTabId: 'requisitions_suppliers',
      destinationTabId: record.status === 'LA Payment' ? 'cashbook_vouchers' : 'requisitions_suppliers',
      statusChange: record.status,
      whatIsNext:
        record.status === 'LA Payment'
          ? 'Complete Treasury 3-Gate Audit & Cashbook Debit Entry in CDF Cashbook & Vouchers.'
          : record.status === 'Paid'
            ? 'Payment settled — verify utilization in Fund & Loan Tracking.'
            : 'Complete next WDC / CDFC requisition verification.',
    });
  };

  const handleDeleteIcdfmisRequisition = async (id: string) => {
    const existing = dbIcdfmisRequisitions.find((r) => r.id === id);
    markDeletedScopes([{ scope: 'requisitions', id }]);
    setDbIcdfmisRequisitions((prev) => prev.filter((r) => r.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_requisitions', id));
    } catch (err) {
      console.warn('Firestore delete requisition skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_requisition',
      id,
      existing?.reqNo || id,
      `Deleted requisition "${existing?.reqNo || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Requisition Deleted',
      itemLabel: existing?.reqNo || id,
      fromTabId: 'requisitions_suppliers',
      destinationTabId: 'requisitions_suppliers',
      statusChange: 'Removed',
      whatIsNext: 'Requisition permanently removed from queue.',
      severity: 'info',
    });
  };

  const handleSaveIcdfmisSupplier = async (supplier: IcdfmisSupplierAccount) => {
    unmarkDeletedScope('suppliers', supplier.id);
    setDbIcdfmisSuppliers((prev) => [...prev.filter((s) => s.id !== supplier.id), supplier]);
    try {
      await setDoc(doc(db, 'icdfmis_suppliers', supplier.id), sanitizeForFirestore(supplier));
    } catch (err) {
      console.warn('Firestore save supplier fallback:', err);
    }
    await logAdminAction(
      'icdfmis_requisition',
      supplier.id,
      supplier.name,
      `Registered supplier "${supplier.name}" (TPIN ${supplier.tpin})`,
      undefined,
      { constituency: supplier.constituency }
    );
    notifyAdminProgress({
      actionLabel: 'Supplier Registered',
      itemLabel: `${supplier.name} (TPIN ${supplier.tpin})`,
      fromTabId: 'requisitions_suppliers',
      destinationTabId: 'requisitions_suppliers',
      statusChange: supplier.status,
      whatIsNext: 'Supplier account ready for ZPPA requisitions & Cashbook EFT settlement.',
    });
  };

  const handleDeleteIcdfmisSupplier = async (id: string) => {
    const existing = dbIcdfmisSuppliers.find((s) => s.id === id);
    markDeletedScopes([{ scope: 'suppliers', id }]);
    setDbIcdfmisSuppliers((prev) => prev.filter((s) => s.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_suppliers', id));
    } catch (err) {
      console.warn('Firestore delete supplier skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_requisition',
      id,
      existing?.name || id,
      `Removed supplier "${existing?.name || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Supplier Removed',
      itemLabel: existing?.name || id,
      fromTabId: 'requisitions_suppliers',
      destinationTabId: 'requisitions_suppliers',
      statusChange: 'Removed',
      whatIsNext: 'Supplier account permanently removed and will not reappear.',
      severity: 'info',
    });
  };

  const handleSaveIcdfmisBursary = async (record: IcdfmisBursaryScheduleRecord) => {
    unmarkDeletedScope('bursaries', record.id);
    setDbIcdfmisBursaries((prev) => [...prev.filter((b) => b.id !== record.id), record]);
    try {
      await setDoc(doc(db, 'icdfmis_bursary_schedules', record.id), sanitizeForFirestore(record));
    } catch (err) {
      console.warn('Firestore save bursary fallback:', err);
    }
    const linkedAppId = record.id.replace(/^BUR-/, '');
    if (record.id.startsWith('BUR-APP-')) {
      await syncLinkedPipelineFromModule(
        linkedAppId,
        'Application',
        mapBursaryStatusToApplicationStage(record.status),
        null,
        null,
        `Bursary schedule updated to ${record.status} (${record.academicTerm})`,
        { bursary: record }
      );
    }
    await logAdminAction(
      'icdfmis_bursary',
      record.id,
      record.learnerName,
      `Updated ${record.stream} schedule for ${record.learnerName} (${record.status})`,
      undefined,
      { constituency: record.constituency }
    );
    const destTab: AdminWorkflowTabId =
      record.status === 'Voucher Queued' ? 'cashbook_vouchers' : 'bursary_schedules';
    notifyAdminProgress({
      actionLabel:
        record.status === 'Deferred / Rejected'
          ? 'Bursary Schedule Deferred'
          : 'Bursary Schedule Confirmed',
      itemLabel: `${record.learnerName} — ${record.institution}`,
      fromTabId: 'bursary_schedules',
      destinationTabId: destTab,
      focusTargetId: record.status === 'Voucher Queued' ? `PV-${linkedAppId}` : undefined,
      statusChange: record.status,
      whatIsNext:
        record.status === 'Deferred / Rejected'
          ? 'Bursary held — Re-Open Review when school acceptance or NRC docs are complete.'
          : record.status === 'WDC Shortlisted'
            ? 'Review & approve selection in CDFC & PLGO Approval.'
            : record.status === 'CDFC Approved'
              ? 'Verify school bank invoice & queue Zero-Cash Voucher to CDF Cashbook.'
              : record.status === 'Voucher Queued'
                ? 'Clear Cashbook 3-Gate Pre-Audit, Internal Audit & EFT Entry to pay school.'
                : record.status === 'School Paid'
                  ? 'Confirm school term fee receipt to mark bursary Completed.'
                  : 'Bursary schedule completed and archived.',
      severity: record.status === 'Deferred / Rejected' ? 'warning' : 'success',
    });
  };

  const handleDeleteIcdfmisBursary = async (id: string) => {
    const existing = dbIcdfmisBursaries.find((b) => b.id === id);
    markDeletedScopes([{ scope: 'bursaries', id }]);
    setDbIcdfmisBursaries((prev) => prev.filter((b) => b.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_bursary_schedules', id));
    } catch (err) {
      console.warn('Firestore delete bursary skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_bursary',
      id,
      existing?.learnerName || id,
      `Removed bursary schedule "${existing?.learnerName || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Bursary Schedule Deleted',
      itemLabel: existing?.learnerName || id,
      fromTabId: 'bursary_schedules',
      destinationTabId: 'bursary_schedules',
      statusChange: 'Removed',
      whatIsNext: 'Bursary schedule permanently removed and will not reappear on reload.',
      severity: 'info',
    });
  };

  const handleSaveIcdfmisWorkflow = async (record: IcdfmisProcessWorkflowRecord) => {
    unmarkDeletedScope('workflows', record.id);
    setDbIcdfmisWorkflows((prev) => [...prev.filter((w) => w.id !== record.id), record]);
    try {
      await setDoc(doc(db, 'icdfmis_process_workflows', record.id), sanitizeForFirestore(record));
    } catch (err) {
      console.warn('Firestore save workflow fallback:', err);
    }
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
    notifyAdminProgress({
      actionLabel: 'Governance Workflow Updated',
      itemLabel: record.title,
      fromTabId: 'wdc_appraisals',
      destinationTabId: record.currentTier === 'Finance Menu' ? 'cashbook_vouchers' : 'wdc_appraisals',
      statusChange: `${record.currentTier} (${record.progressPct}%)`,
      whatIsNext:
        record.currentTier === 'Finance Menu'
          ? 'Complete 3-Gate voucher verification in CDF Cashbook & Vouchers.'
          : 'Continue committee sign-off at current governance tier.',
    });
  };

  const handleDeleteIcdfmisWorkflow = async (id: string) => {
    const existing = dbIcdfmisWorkflows.find((w) => w.id === id);
    markDeletedScopes([{ scope: 'workflows', id }]);
    setDbIcdfmisWorkflows((prev) => prev.filter((w) => w.id !== id));
    try {
      await deleteDoc(doc(db, 'icdfmis_process_workflows', id));
    } catch (err) {
      console.warn('Firestore delete workflow skipped/offline:', err);
    }
    await logAdminAction(
      'icdfmis_workflow',
      id,
      existing?.title || id,
      `Deleted workflow track "${existing?.title || id}"`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Workflow Track Deleted',
      itemLabel: existing?.title || id,
      fromTabId: 'wdc_appraisals',
      destinationTabId: 'wdc_appraisals',
      statusChange: 'Removed',
      whatIsNext: 'Workflow entry permanently removed.',
      severity: 'info',
    });
  };

  const handleSubmitModuleRecordReview = async (
    record: ReviewableIcdfmisModuleRecord,
    payload: IcdfmisRecordReviewSubmitPayload
  ) => {
    const today = new Date().toISOString().split('T')[0];

    if (record.kind === 'contract') {
      const nextStatus = payload.nextStatusOrStage as ContractIpcRecord['ipcStatus'];
      const updated: ContractIpcRecord = {
        ...record.data,
        ipcStatus: nextStatus,
        updatedAt: today,
      };
      await handleSaveIcdfmisContract(updated);
      if (payload.openCashbookAfter && nextStatus === 'LA Verified') {
        const cleanIpc = (updated.ipcNumber || 'IPC-01').replace(/[^a-zA-Z0-9_-]/g, '');
        setFocusedVoucherId(`PV-IPC-${updated.id}-${cleanIpc}`);
        setAdminSubTab('cashbook_vouchers');
      }
      return;
    }

    if (record.kind === 'bursary') {
      const nextStatus = payload.nextStatusOrStage as IcdfmisBursaryScheduleRecord['status'];
      const updated: IcdfmisBursaryScheduleRecord = {
        ...record.data,
        status: nextStatus,
      };
      if (nextStatus === 'Voucher Queued') {
        const pvId = `PV-${updated.id}`;
        const existingPv = dbIcdfmisVouchers.find(
          (v) => v.id === pvId || v.linkedSourceId === updated.id
        );
        if (!existingPv) {
          const foundConst = activeConstituencies.find((c) => c.name === updated.constituency);
          const district = inferDistrictForConstituency(
            updated.constituency,
            foundConst?.province || 'Lusaka'
          );
          const totalFee =
            (Number(updated.tuitionFee) || 0) + (Number(updated.boardingOrToolsFee) || 0);
          const bursaryPv: CashbookVoucherRecord = {
            id: pvId,
            entryKind: 'Payment Voucher',
            voucherNo: pvId,
            accountType: 'Bursary Account',
            constituency: updated.constituency,
            district,
            payeeOrSource: `${updated.institution} (Zero-Cash EFT · ${updated.learnerName})`,
            particulars: `${updated.stream} — ${updated.academicTerm} [${payload.referenceNo}]`,
            amount: totalFee,
            repaymentReturned: 0,
            status: 'Pending CDFC',
            date: today,
            recordedBy: payload.officerName,
            linkedSourceId: updated.id,
          };
          unmarkDeletedScope('vouchers', bursaryPv.id);
          setDbIcdfmisVouchers((prev) => [
            bursaryPv,
            ...prev.filter((v) => v.id !== bursaryPv.id),
          ]);
          try {
            await setDoc(
              doc(db, 'icdfmis_vouchers', bursaryPv.id),
              sanitizeForFirestore(bursaryPv),
              { merge: true }
            );
          } catch (err) {
            console.warn('Firestore bursary voucher creation fallback:', err);
          }
        }
      }
      await handleSaveIcdfmisBursary(updated);
      if (payload.openCashbookAfter) {
        setFocusedVoucherId(`PV-${updated.id}`);
        setAdminSubTab('cashbook_vouchers');
      }
      return;
    }

    if (record.kind === 'appraisal') {
      const nextStage = payload.nextStatusOrStage as IcdfmisAppraisalStage;
      const updated: AppraisalRecord = {
        ...record.data,
        stage: nextStage,
        docsVerified: payload.outcome === 'advance' ? true : record.data.docsVerified,
        siteVerified:
          payload.outcome === 'advance' &&
          (nextStage === 'Field Appraisal' ||
            nextStage === 'CDFC Approved' ||
            nextStage === 'PLGO Ratified' ||
            nextStage === 'Disbursed')
            ? true
            : record.data.siteVerified,
        remarks: `[${payload.referenceNo} · ${payload.officerName}] ${payload.remarks}`,
      };
      await handleSaveIcdfmisAppraisal(updated);
      return;
    }

    if (record.kind === 'requisition') {
      const nextStatus = payload.nextStatusOrStage as IcdfmisRequisitionRecord['status'];
      const updated: IcdfmisRequisitionRecord = {
        ...record.data,
        status: nextStatus,
        createdBy: payload.officerName,
      };
      await handleSaveIcdfmisRequisition(updated);
      if (payload.openCashbookAfter) {
        setAdminSubTab('cashbook_vouchers');
      }
      return;
    }

    const nextTier = payload.nextStatusOrStage as IcdfmisProcessWorkflowRecord['currentTier'];
    const tierPctMap: Record<IcdfmisProcessWorkflowRecord['currentTier'], number> = {
      'WDC Menu': 20,
      'CDFC Menu': 40,
      'LA Admin Menu': 60,
      'PLGO Menu': 80,
      'Finance Menu': 100,
    };
    const updated: IcdfmisProcessWorkflowRecord = {
      ...record.data,
      currentTier: nextTier,
      progressPct: tierPctMap[nextTier] ?? 100,
      dataEntryOfficer: payload.officerName,
      remarks: `[${payload.referenceNo}] ${payload.remarks}`,
      lastActionDate: today,
    };
    await handleSaveIcdfmisWorkflow(updated);
  };

  // Systematic batch persistence across iCDFMIS & Public Registry modules
  const syncCascadeBatch = async (cascade: StageCascadeArtifacts) => {
    if (cascade.promotedProject) {
      unmarkDeletedScope('projects', cascade.promotedProject.id);
      setAllProjects((prev) => [
        cascade.promotedProject!,
        ...prev.filter((p) => p.id !== cascade.promotedProject!.id),
      ]);
    }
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
    if (cascade.updatedProject) {
      unmarkDeletedScope('projects', cascade.updatedProject.id);
      setAllProjects((prev) => [
        cascade.updatedProject!,
        ...prev.filter((p) => p.id !== cascade.updatedProject!.id),
      ]);
    }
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
    const trackingCode = generateTrackingCode(id);
    const initialStage = TENDER_PIPELINE_STAGES[0];
    const tenderAnn = announcements.find((a) => a.id === draft.tenderId);
    const newBid: ContractorTenderApplication = sanitizeForFirestore({
      ...draft,
      ...(tenderAnn?.linkedProjectId && !draft.linkedProjectId ? { linkedProjectId: tenderAnn.linkedProjectId } : {}),
      ...(tenderAnn?.linkedRequestId && !draft.linkedRequestId ? { linkedRequestId: tenderAnn.linkedRequestId } : {}),
      id,
      trackingCode,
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
          trackingCode,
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
      let baseBid = activeTenderBids.find((b) => b.id === id) || null;
      try {
        const snap = await getDoc(doc(db, 'tender_applications', id));
        if (snap.exists()) baseBid = snap.data() as ContractorTenderApplication;
      } catch {}
      if (!baseBid) return;

      const curStage = resolveTenderStage(baseBid);
      const seqCheck = canTransitionSequentially('tender', curStage, targetStage);
      if (!seqCheck.allowed) {
        showToast(seqCheck.reason || 'Sequential procurement evaluation is required.', 'error');
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const actor = reviewEntry?.reviewedBy || currentUser?.name || currentUser?.username || 'CDF Procurement Admin';
      const tenderAnn = activeAnnouncements.find((a) => a.id === baseBid.tenderId);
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
        activeConstituencies,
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

      setAllTenderBids((prev) => [updatedBid, ...prev.filter((b) => b.id !== id)]);
      try {
        await setDoc(doc(db, 'tender_applications', id), updatedBid, { merge: true });
        await syncTenderCascadeBatch(cascade);
      } catch (err) {
        console.warn('Firestore transition tender fallback:', err);
      }

      // If tender was linked to a citizen Community Request and reaches Award / Mobilization / Delivery, auto-promote that request to Live in Public Registry
      const linkedReqId = updatedBid.linkedRequestId || tenderAnn?.linkedRequestId;
      if (
        linkedReqId &&
        (targetStage === 'PLGO Approval & Contract Award' ||
          targetStage === 'Mobilization & IPC Tracking' ||
          targetStage === 'Active Contract Delivery')
      ) {
        const linkedReq = activeRequests.find((r) => r.id === linkedReqId);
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
          setAllRequests((prev) => [updatedReq, ...prev.filter((r) => r.id !== linkedReq.id)]);
          try {
            await setDoc(doc(db, 'requests', linkedReq.id), updatedReq, { merge: true });
            const reqCascade = buildRequestStageCascade(
              updatedReq,
              activeConstituencies,
              undefined,
              cascade.updatedProject || allProjectsRef.current.find((p) => p.id === promotedProjId),
              actor,
              today
            );
            await syncCascadeBatch(reqCascade);
          } catch (err) {
            console.warn('Firestore promote linked request fallback:', err);
          }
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
      notifyAdminProgress({
        actionLabel: notice.route.isRejected ? 'Tender Bid Disqualified / Deferred' : 'Tender Evaluation Advanced',
        itemLabel: `${updatedBid.companyName} (${updatedBid.tenderCode || id})`,
        fromTabId: 'tender_bids',
        destinationTabId: notice.route.isRejected ? 'tender_bids' : (notice.route.nextTab?.tabId || notice.route.currentTab.tabId),
        focusTargetId: notice.route.nextTab?.tabId === 'cashbook_vouchers' ? `PV-TND-${id}` : undefined,
        statusChange: targetStage,
        whatIsNext: notice.route.isRejected
          ? 'Tender disqualified — Re-Open Review from Tender Bids if compliance documents are rectified.'
          : notice.route.nextStage
            ? `Next: ${notice.route.nextStage} in ${notice.route.nextTab?.label || notice.route.currentTab.label}.`
            : 'Contract awarded & live in Projects & Contracts.',
        severity: notice.route.isRejected ? 'warning' : 'success',
      });

      const decisionStatus: 'Approved' | 'Rejected' | 'Under Review' =
        nextStatus === 'Awarded'
          ? 'Approved'
          : nextStatus === 'Rejected'
            ? 'Rejected'
            : 'Under Review';

      if (updatedBid.email?.trim()) {
        void sendDecisionEmailDetailed({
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
        }).then((res) => {
          if (!res.ok) {
            console.warn('Tender email notice error:', res.error);
            showToast(`Tender stage saved, but email to ${updatedBid.email} failed: ${res.error || 'relay unavailable'}`, 'error');
          }
        });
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
    const existing = activeTenderBids.find((b) => b.id === id) || allTenderBids.find((b) => b.id === id);
    markDeletedScopes([
      { scope: 'tender_bids', id },
      { scope: 'appraisals', id: `APR-${id}` },
      { scope: 'workflows', id: `WFL-${id}` },
      { scope: 'requisitions', id: `REQ-TND-${id}` },
      { scope: 'vouchers', id: `PV-TND-${id}` },
      { scope: 'vouchers', id: `CB-PAY-PV-TND-${id}` },
      { scope: 'contracts', id: `CTR-TND-${id}` },
      { scope: 'suppliers', id: `SUP-TND-${id}` },
      { scope: 'projects', id: `PRJ-TND-${id}` },
    ]);
    setAllTenderBids((prev) => prev.filter((b) => b.id !== id));
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'tender_applications', id));
      batch.delete(doc(db, 'icdfmis_appraisals', `APR-${id}`));
      batch.delete(doc(db, 'icdfmis_process_workflows', `WFL-${id}`));
      batch.delete(doc(db, 'icdfmis_requisitions', `REQ-TND-${id}`));
      batch.delete(doc(db, 'icdfmis_vouchers', `PV-TND-${id}`));
      batch.delete(doc(db, 'icdfmis_contracts', `CTR-TND-${id}`));
      batch.delete(doc(db, 'icdfmis_suppliers', `SUP-TND-${id}`));
      await batch.commit();
    } catch (err) {
      console.warn('Firestore delete tender bid skipped/offline:', err);
    }
    await logAdminAction(
      'delete_tender_bid',
      id,
      existing?.companyName || id,
      `Removed contractor tender application ${id}`,
      undefined,
      { constituency: existing?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Contractor Bid Deleted',
      itemLabel: existing?.companyName || id,
      fromTabId: 'tender_bids',
      destinationTabId: 'tender_bids',
      statusChange: 'Removed',
      whatIsNext: 'Contractor bid and linked appraisal/voucher records permanently removed.',
      severity: 'info',
    });
  };

  // Systematic stage progression for Empowerment / Bursary / Agricultural Support Applications
  const handleTransitionApplicationStage = async (
    id: string,
    targetStage: SupportPipelineStage,
    note?: string,
    reviewEntry?: DepartmentalReviewEntry
  ) => {
    try {
      let baseApp = activeApplications.find((a) => a.id === id) || null;
      try {
        const snap = await getDoc(doc(db, 'applications', id));
        if (snap.exists()) baseApp = snap.data() as Application;
      } catch {}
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

      setAllApplications((prev) => [updatedApp, ...prev.filter((a) => a.id !== id)]);
      try {
        await setDoc(doc(db, 'applications', id), updatedApp, { merge: true });
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Application' && t.sourceId === id
        );
        const cascade = buildApplicationStageCascade(updatedApp, activeConstituencies, existingTracker, actor, today);
        await syncCascadeBatch(cascade);
      } catch (err) {
        console.warn('Firestore transition application fallback:', err);
      }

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
      const destTab: AdminWorkflowTabId = notice.route.isRejected
        ? 'support'
        : notice.route.nextTab?.tabId || notice.route.currentTab.tabId;
      notifyAdminProgress({
        actionLabel: notice.route.isRejected ? 'Application Deferred / Rejected' : 'Application Stage Confirmed',
        itemLabel: `${updatedApp.applicantName} (${updatedApp.category})`,
        fromTabId: (adminSubTab as AdminWorkflowTabId) || 'support',
        destinationTabId: destTab,
        focusTargetId:
          destTab === 'cashbook_vouchers'
            ? `PV-${id}`
            : destTab === 'fund_loan_tracker'
              ? id
              : undefined,
        statusChange: targetStage,
        whatIsNext: notice.route.isRejected
          ? 'Application deferred — Re-Open Review from Support Apps if eligibility docs are resubmitted.'
          : notice.route.nextStage
            ? `Next: ${notice.route.nextStage} in ${notice.route.nextTab?.label || notice.route.currentTab.label}.`
            : 'Funding released — monitor receipts and loan recovery in Fund & Loan Tracking.',
        severity: notice.route.isRejected ? 'warning' : 'success',
      });

      const toEmail = updatedApp.email?.trim();
      if (toEmail) {
        void sendDecisionEmailDetailed({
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
        }).then((res) => {
          if (!res.ok) {
            console.warn('Decision email error:', res.error);
            showToast(`Stage saved, but email to ${toEmail} failed: ${res.error || 'relay unavailable'}`, 'error');
          }
        });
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
      let baseApp = activeApplications.find((a) => a.id === id) || null;
      try {
        const snap = await getDoc(doc(db, 'applications', id));
        if (snap.exists()) baseApp = snap.data() as Application;
      } catch {}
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

      setAllApplications((prev) => [updatedApp, ...prev.filter((a) => a.id !== id)]);
      try {
        await setDoc(doc(db, 'applications', id), updatedApp, { merge: true });
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Application' && t.sourceId === id
        );
        const cascade = buildApplicationStageCascade(updatedApp, activeConstituencies, existingTracker, actor, today);
        await syncCascadeBatch(cascade);
      } catch (err) {
        console.warn('Firestore update application intake fallback:', err);
      }

      const toEmail = updatedApp.email?.trim();
      let emailStatus: Application['decisionEmailStatus'] = 'No Email';
      let emailErrorReason: string | undefined;
      if (toEmail) {
        const emailRes = await sendDecisionEmailDetailed({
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
        emailStatus = emailRes.ok ? 'Sent' : 'Failed';
        emailErrorReason = emailRes.error;
      }

      const emailSentAt = new Date().toISOString();
      const finalApp: Application = sanitizeForFirestore({
        ...updatedApp,
        decisionEmailStatus: emailStatus,
        decisionEmailSentAt: emailSentAt,
      });
      setAllApplications((prev) => [finalApp, ...prev.filter((a) => a.id !== id)]);
      try {
        await setDoc(
          doc(db, 'applications', id),
          { decisionEmailStatus: emailStatus, decisionEmailSentAt: emailSentAt },
          { merge: true }
        );
      } catch {}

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
        `Intake decision "${nextStatus}" emailed (${emailStatus})${emailErrorReason ? ` [${emailErrorReason}]` : ''}${nextStatus === 'Approved' ? ` and forwarded to ${notice.route.currentTab.label}` : ''}`,
        undefined,
        { constituency: updatedApp.constituency }
      );

      notifyAdminProgress({
        actionLabel:
          nextStatus === 'Rejected'
            ? 'Intake Rejected & Notified'
            : nextStatus === 'Approved'
              ? 'Intake Approved & Routed'
              : `Intake Status: ${nextStatus}`,
        itemLabel: `${updatedApp.applicantName} (${updatedApp.category})`,
        fromTabId: 'support',
        destinationTabId: nextStatus === 'Rejected' ? 'support' : notice.route.currentTab.tabId,
        statusChange: `${nextStatus} (Email: ${emailStatus})`,
        whatIsNext:
          emailStatus === 'Failed'
            ? `Email to ${toEmail} failed (${emailErrorReason || 'check SMTP/Resend secrets'}). ${
                nextStatus === 'Rejected'
                  ? 'Status saved locally.'
                  : `Routed to ${notice.route.currentTab.label} for ${targetStage}.`
              }`
            : nextStatus === 'Rejected'
              ? 'Applicant notified — Re-Open Review from Support Apps if documentation is corrected.'
              : `Routed to ${notice.route.currentTab.label} for ${targetStage} departmental review.`,
        severity: emailStatus === 'Failed' || nextStatus === 'Rejected' ? 'warning' : 'success',
      });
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
      const emailRes = await sendDecisionEmailDetailed({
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
      const emailStatus: Application['decisionEmailStatus'] = emailRes.ok ? 'Sent' : 'Failed';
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
        emailRes.ok
          ? `Decision email re-sent to ${toEmail} (${emailRes.provider}).`
          : `Email delivery to ${toEmail} failed: ${emailRes.error || 'relay unavailable'}`,
        emailRes.ok ? 'success' : 'error'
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
          { role: 'assistant', text: data.text, model: data.model || 'gemini-helium' },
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
    const proj = allProjectsRef.current.find(p => p.id === id) || projects.find(p => p.id === id);
    if (!proj) return;
    const synced = sanitizeForFirestore(buildSyncedProjectPayload({ ...proj, status: nextStatus }));
    unmarkDeletedScope('projects', id);
    setAllProjects((prev) => [synced, ...prev.filter((p) => p.id !== id)]);
    delete dirtyProjIdsRef.current[id];
    try {
      await setDoc(doc(db, 'projects', id), synced, { merge: true });
    } catch (err) {
      console.warn('Firestore update project status fallback:', err);
    }
    await logAdminAction(
      'update_project',
      id,
      synced.name,
      `Updated status to "${nextStatus}" (${synced.pct}% utilized, ${synced.transparencyPct}% transparency, ${zmw(synced.spent)} used, ${zmw(synced.remaining ?? 0)} remaining)`,
      undefined,
      { constituency: synced.constituency, spentBefore: proj.spent, spentAfter: synced.spent }
    );
    notifyAdminProgress({
      actionLabel: 'Project Status Updated',
      itemLabel: synced.name,
      fromTabId: (adminSubTab as AdminWorkflowTabId) || 'projects',
      destinationTabId: 'projects',
      statusChange: sLabel(nextStatus),
      whatIsNext: 'Public Projects & Constituency scorecards automatically synchronized.',
    });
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
      setAllProjects((prev) => {
        const map = new Map(updates.map((u) => [u.id, { ...u.project, ...u.fields }]));
        return prev.map((p) => map.get(p.id) || p);
      });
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
      } catch (err) {
        console.warn('Firestore bulk update project status fallback:', err);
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
      notifyAdminProgress({
        actionLabel: 'Bulk Project Status Updated',
        itemLabel: `${updates.length} project${updates.length === 1 ? '' : 's'}`,
        fromTabId: 'projects',
        destinationTabId: 'projects',
        statusChange: sLabel(bulkProjStatus),
        whatIsNext: 'Updated utilization & transparency percentages are live on the public registry.',
      });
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
    const rawConst = constScope || newProjConst;
    const matchedConstInfo = activeConstituencies.find(
      (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(rawConst)
    );
    const projConst =
      matchedConstInfo?.name ||
      resolveCanonicalConstituencyName(rawConst, activeConstituencies) ||
      rawConst;
    const id = generateNextSequentialId('P', allProjects.map((p) => p.id));
    const trackingCode = generateTrackingCode(id);
    const budgetNum = Math.max(0, parseInt(newProjBudget, 10) || 0);
    const newProject = sanitizeForFirestore(buildSyncedProjectPayload({
      id,
      trackingCode,
      name: newProjName.trim(),
      constituency: projConst,
      province: matchedConstInfo?.province || 'Lusaka',
      sector: newProjSector,
      budget: budgetNum,
      spent: 0,
      baseSpent: 0,
      pct: 0,
      status: newProjStatus,
      mp: newProjMp.trim() || matchedConstInfo?.mp || 'Hon. MP',
      dailyLogs: [],
    }));

    unmarkDeletedScope('projects', id);
    setAllProjects((prev) => [newProject, ...prev]);
    try {
      await setDoc(doc(db, 'projects', id), newProject);
    } catch (err) {
      console.warn('Firestore add project fallback:', err);
    }
    await logAdminAction('create_project', id, newProject.name, `Published new project in ${newProject.constituency} with a budget of ${zmw(newProject.budget)}`, undefined, { constituency: newProject.constituency });
    setNewProjName('');
    setNewProjBudget('');
    setNewProjMp('');
    notifyAdminProgress({
      actionLabel: 'Project Published Live',
      itemLabel: `${id} — ${newProject.name}`,
      fromTabId: 'projects',
      destinationTabId: 'contracts_ipc',
      statusChange: 'Published',
      whatIsNext: 'Create Contract / IPC milestone schedule in Contracts & IPCs or click row to log daily spend.',
    });
  };

  // Admin: Delete Project
  const handleDeleteProject = async (id: string) => {
    const proj = projects.find(p => p.id === id) || allProjectsRef.current.find(p => p.id === id);
    const projName = proj ? proj.name : 'Unknown Project';
    markDeletedScopes([{ scope: 'projects', id }]);
    setAllProjects((prev) => prev.filter((p) => p.id !== id));
    try {
      await deleteDoc(doc(db, 'projects', id));
    } catch (err) {
      console.warn('Firestore delete project skipped/offline:', err);
    }
    await logAdminAction('delete_project', id, projName, `Deleted project "${projName}" from registry`, undefined, { constituency: proj?.constituency || '' });
    notifyAdminProgress({
      actionLabel: 'Project Deleted',
      itemLabel: projName,
      fromTabId: 'projects',
      destinationTabId: 'projects',
      statusChange: 'Removed',
      whatIsNext: 'Project permanently removed from registry and public displays.',
      severity: 'info',
    });
  };

  // Admin: Update project fields (recalculates remaining fund, pct, and transparency % automatically)
  const handleUpdateProjectAll = async (id: string, fields: Partial<Project>) => {
    const proj = projects.find(p => p.id === id) || allProjectsRef.current.find(p => p.id === id);
    if (!proj) return;
    const synced = sanitizeForFirestore(buildSyncedProjectPayload(proj, fields));
    unmarkDeletedScope('projects', id);
    setAllProjects((prev) => [synced, ...prev.filter((p) => p.id !== id)]);
    delete dirtyProjIdsRef.current[id];
    try {
      await setDoc(doc(db, 'projects', id), synced);
    } catch (err) {
      console.warn('Firestore save project fallback:', err);
    }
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
    notifyAdminProgress({
      actionLabel: 'Project Details Saved',
      itemLabel: synced.name,
      fromTabId: 'projects',
      destinationTabId: 'projects',
      statusChange: `${synced.transparencyPct}% Transparency`,
      whatIsNext: 'Updated figures synchronized with Constituency metrics & Contracts.',
    });
  };

  // Admin: Save full project from clickable AdminProjectEditModal (budget, metadata, daily logs, receipts)
  const handleSaveFullProject = async (
    updatedProject: Project,
    auditDescription: string,
    spentBefore: number,
    spentAfter: number
  ) => {
    const cleanProject = sanitizeForFirestore(updatedProject);
    unmarkDeletedScope('projects', cleanProject.id);
    setAllProjects((prev) => [cleanProject, ...prev.filter((p) => p.id !== cleanProject.id)]);
    delete dirtyProjIdsRef.current[cleanProject.id];
    try {
      await setDoc(doc(db, 'projects', cleanProject.id), cleanProject);
    } catch (err) {
      console.warn('Firestore save full project fallback:', err);
    }
    await logAdminAction('update_project', cleanProject.id, cleanProject.name, auditDescription, undefined, {
      constituency: cleanProject.constituency,
      ...(spentAfter !== spentBefore ? { spentBefore, spentAfter } : {}),
    });
    notifyAdminProgress({
      actionLabel: 'Project Ledger & Receipts Updated',
      itemLabel: cleanProject.name,
      fromTabId: 'projects',
      destinationTabId: 'projects',
      statusChange: `${cleanProject.pct}% Utilized`,
      whatIsNext: 'Expenditure logs & receipts synced across public project ledger.',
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
    const exists = activeConstituencies.some(c => c.name.toLowerCase() === cleanName.toLowerCase());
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
    const syncedMetrics = calculateConstituencyMetrics(baseConst, allProjectsRef.current, activeReports);
    const newConst: ConstituencyInfo = sanitizeForFirestore({
      ...baseConst,
      score: syncedMetrics.score,
    });
    unmarkDeletedScope('constituencies', cleanName);
    setDbConstituencies((prev) => [newConst, ...prev.filter((c) => c.name !== cleanName)]);
    try {
      await setDoc(doc(db, 'constituencies', cleanName), newConst);
    } catch (err) {
      console.warn('Firestore add constituency fallback:', err);
    }
    await logAdminAction('create_constituency', cleanName, cleanName, `Added new constituency "${cleanName}" represented by ${newConst.mp} (Transparency ${newConst.score}% synced to Project Registry)`, undefined, { constituency: cleanName });
    setNewConstName('');
    setNewConstMp('');
    setNewConstAllocated(String(CDF_PER_CONSTITUENCY));
    notifyAdminProgress({
      actionLabel: 'Constituency Created',
      itemLabel: cleanName,
      fromTabId: 'constituencies',
      destinationTabId: 'constituencies',
      statusChange: `${zmw(newConst.allocated)} Allocation`,
      whatIsNext: 'Assign WDC committees or add projects in Projects & Registry.',
    });
  };

  // Admin: Update Constituency (also recalculates transparency % from Project Registry + updated allocation and syncs MP across constituency projects)
  const handleUpdateConstituency = async (name: string, updatedFields: Partial<ConstituencyInfo>) => {
    const existing = activeConstituencies.find(c => c.name === name);
    const merged: ConstituencyInfo = {
      name,
      province: existing?.province || 'Lusaka',
      mp: existing?.mp || 'Hon. MP',
      party: existing?.party || 'TBC',
      allocated: existing?.allocated || CDF_PER_CONSTITUENCY,
      score: 0,
      ...updatedFields,
    };
    const recalculated = calculateConstituencyMetrics(merged, allProjectsRef.current, activeReports);
    const nextConst: ConstituencyInfo = sanitizeForFirestore({ ...merged, score: recalculated.score });
    unmarkDeletedScope('constituencies', name);
    setDbConstituencies((prev) => prev.map((c) => (c.name === name ? nextConst : c)));
    delete dirtyConstNamesRef.current[name];
    try {
      await updateDoc(doc(db, 'constituencies', name), sanitizeForFirestore({
        ...updatedFields,
        score: recalculated.score,
      }));
      // Propagate canonical MP change to Firestore project docs for this constituency so stored docs match UI resolution
      if (updatedFields.mp && updatedFields.mp !== existing?.mp) {
        const targetKey = name.trim().toLowerCase();
        const matchingProjects = allProjectsRef.current.filter(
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
    } catch (err) {
      console.warn('Firestore update constituency fallback:', err);
    }

    await logAdminAction(
      'update_constituency',
      name,
      name,
      `Updated constituency budget/MP (Allocated: ${zmw(recalculated.allocated)}, Remaining: ${zmw(recalculated.remaining)}, Auto Transparency: ${recalculated.score}%)`,
      undefined,
      { constituency: name }
    );
    notifyAdminProgress({
      actionLabel: 'Constituency Record Saved',
      itemLabel: name,
      fromTabId: 'constituencies',
      destinationTabId: 'constituencies',
      statusChange: `${recalculated.score}% Transparency`,
      whatIsNext: 'Allocation & MP updated across all public constituency scorecards.',
    });
  };

  // Admin: Delete Constituency
  const handleDeleteConstituency = async (name: string) => {
    markDeletedScopes([{ scope: 'constituencies', id: name }]);
    setDbConstituencies((prev) => prev.filter((c) => c.name !== name));
    try {
      await deleteDoc(doc(db, 'constituencies', name));
    } catch (err) {
      console.warn('Firestore delete constituency skipped/offline:', err);
    }
    logAdminAction('delete_constituency', name, name, `Deleted constituency "${name}"`, undefined, { constituency: name });
    notifyAdminProgress({
      actionLabel: 'Constituency Removed',
      itemLabel: name,
      fromTabId: 'constituencies',
      destinationTabId: 'constituencies',
      statusChange: 'Removed',
      whatIsNext: 'Constituency record permanently removed and will not reappear on reload.',
      severity: 'info',
    });
  };

  // Admin: Create Payment Method
  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPayId.trim() || !newPayName.trim()) {
      showToast('Provide payment ID and Name.', 'error');
      return;
    }
    const cleanId = newPayId.trim();
    const exists = activePaymentMethods.some(pm => pm.id === cleanId);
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
    unmarkDeletedScope('paymentMethods', cleanId);
    setPaymentMethods((prev) => [newPm, ...prev.filter((p) => p.id !== cleanId)]);
    try {
      await setDoc(doc(db, 'paymentMethods', cleanId), newPm);
    } catch (err) {
      console.warn('Firestore add payment gateway fallback:', err);
    }
    await logAdminAction('create_payment', cleanId, newPm.name, `Registered new payment channel: "${newPm.name}"`, undefined, { constituency: '' });
    setNewPayId('');
    setNewPayName('');
    setNewPayLabel('');
    setNewPayDetail('');
    setNewPayNote('');
    notifyAdminProgress({
      actionLabel: 'Payment Gateway Added',
      itemLabel: newPm.name,
      fromTabId: 'payments',
      destinationTabId: 'payments',
      statusChange: 'Live Channel',
      whatIsNext: 'Gateway is active for public ZMW transfers and Cashbook disbursements.',
    });
  };

  // Admin: Update Payment Method
  const handleUpdatePaymentMethod = async (id: string, updatedFields: Partial<PaymentMethod>) => {
    const pay = activePaymentMethods.find(p => p.id === id);
    const payName = pay ? pay.name : 'Unknown gateway';
    setPaymentMethods((prev) => prev.map((p) => (p.id === id ? { ...p, ...updatedFields } : p)));
    try {
      await updateDoc(doc(db, 'paymentMethods', id), sanitizeForFirestore(updatedFields));
    } catch (err) {
      console.warn('Firestore update payment gateway fallback:', err);
    }
    await logAdminAction('update_payment', id, payName, `Updated configuration details for payment gateway`, undefined, { constituency: '' });
    notifyAdminProgress({
      actionLabel: 'Payment Gateway Saved',
      itemLabel: payName,
      fromTabId: 'payments',
      destinationTabId: 'payments',
      statusChange: 'Updated',
      whatIsNext: 'Updated mobile money / bank instructions are live immediately.',
    });
  };

  // Admin: Delete Payment Method
  const handleDeletePaymentMethod = async (id: string) => {
    const pay = activePaymentMethods.find(p => p.id === id) || paymentMethods.find(p => p.id === id);
    const payName = pay ? pay.name : 'Unknown gateway';
    markDeletedScopes([{ scope: 'paymentMethods', id }]);
    setPaymentMethods((prev) => prev.filter((p) => p.id !== id));
    try {
      await deleteDoc(doc(db, 'paymentMethods', id));
    } catch (err) {
      console.warn('Firestore delete payment gateway skipped/offline:', err);
    }
    await logAdminAction('delete_payment', id, payName, `Removed payment gateway "${payName}" from active channels`, undefined, { constituency: '' });
    notifyAdminProgress({
      actionLabel: 'Payment Gateway Deleted',
      itemLabel: payName,
      fromTabId: 'payments',
      destinationTabId: 'payments',
      statusChange: 'Removed',
      whatIsNext: 'Payment channel permanently removed and will not reappear on reload.',
      severity: 'info',
    });
  };

  // Systematic stage progression for Community Project Requests (auto-lands in Projects & Constituencies at Stage 6)
  const handleTransitionRequestStage = async (
    id: string,
    targetStage: ProjectPipelineStage,
    note?: string,
    reviewEntry?: DepartmentalReviewEntry
  ) => {
    try {
      let baseReq = activeRequests.find((r) => r.id === id) || null;
      try {
        const snap = await getDoc(doc(db, 'requests', id));
        if (snap.exists()) baseReq = snap.data() as ProjectRequest;
      } catch {}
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

      setAllRequests((prev) => [updatedReq, ...prev.filter((r) => r.id !== id)]);
      try {
        await setDoc(doc(db, 'requests', id), updatedReq, { merge: true });
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Request' && t.sourceId === id
        );
        const existingProj = allProjectsRef.current.find(
          (p) => p.id === (linkedProjectId || buildPromotedProjectId(id)) || p.sourceRequestId === id
        );
        const cascade = buildRequestStageCascade(
          updatedReq,
          activeConstituencies,
          existingTracker,
          existingProj,
          actor,
          today
        );
        await syncCascadeBatch(cascade);
      } catch (err) {
        console.warn('Firestore transition request fallback:', err);
      }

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

      const destTab: AdminWorkflowTabId = notice.route.isRejected
        ? 'requests'
        : notice.route.nextTab?.tabId || notice.route.currentTab.tabId;
      notifyAdminProgress({
        actionLabel: notice.route.isRejected ? 'Request Deferred / Rejected' : 'Request Stage Confirmed',
        itemLabel: updatedReq.name,
        fromTabId: (adminSubTab as AdminWorkflowTabId) || 'requests',
        destinationTabId: destTab,
        focusTargetId: destTab === 'cashbook_vouchers' ? `PV-${id}` : undefined,
        statusChange: targetStage,
        whatIsNext: notice.route.isRejected
          ? 'Proposal deferred — Re-Open Review from Citizen Requests if community criteria change.'
          : notice.route.nextStage
            ? `Next: ${notice.route.nextStage} in ${notice.route.nextTab?.label || notice.route.currentTab.label}.`
            : 'Project published live in Projects & Constituencies.',
        severity: notice.route.isRejected ? 'warning' : 'success',
      });

      const toEmail = updatedReq.submitterEmail?.trim();
      if (toEmail) {
        void sendDecisionEmailDetailed({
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
        }).then((res) => {
          if (!res.ok) {
            console.warn('Request decision email error:', res.error);
            showToast(`Stage saved, but email to ${toEmail} failed: ${res.error || 'relay unavailable'}`, 'error');
          }
        });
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
      let baseReq = activeRequests.find((r) => r.id === id) || null;
      try {
        const snap = await getDoc(doc(db, 'requests', id));
        if (snap.exists()) baseReq = snap.data() as ProjectRequest;
      } catch {}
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

      setAllRequests((prev) => [updatedReq, ...prev.filter((r) => r.id !== id)]);
      try {
        await setDoc(doc(db, 'requests', id), updatedReq, { merge: true });
        const existingTracker = dbIcdfmisSupportTrackers.find(
          (t) => t.sourceKind === 'Request' && t.sourceId === id
        );
        const existingProj = allProjectsRef.current.find(
          (p) => p.id === buildPromotedProjectId(id) || p.sourceRequestId === id
        );
        const cascade = buildRequestStageCascade(
          updatedReq,
          activeConstituencies,
          existingTracker,
          existingProj,
          actor,
          today
        );
        await syncCascadeBatch(cascade);
      } catch (err) {
        console.warn('Firestore update request intake fallback:', err);
      }

      const toEmail = updatedReq.submitterEmail?.trim();
      let emailStatus: ProjectRequest['decisionEmailStatus'] = 'No Email';
      let emailErrorReason: string | undefined;
      if (toEmail) {
        const emailRes = await sendDecisionEmailDetailed({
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
        emailStatus = emailRes.ok ? 'Sent' : 'Failed';
        emailErrorReason = emailRes.error;
      }

      const emailSentAt = new Date().toISOString();
      const finalReq: ProjectRequest = sanitizeForFirestore({
        ...updatedReq,
        decisionEmailStatus: emailStatus,
        decisionEmailSentAt: emailSentAt,
      });
      setAllRequests((prev) => [finalReq, ...prev.filter((r) => r.id !== id)]);
      try {
        await setDoc(
          doc(db, 'requests', id),
          { decisionEmailStatus: emailStatus, decisionEmailSentAt: emailSentAt },
          { merge: true }
        );
      } catch {}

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
        `Request decision "${status}" emailed (${emailStatus})${emailErrorReason ? ` [${emailErrorReason}]` : ''}${status === 'Rejected' ? '' : ` & handed off to ${notice.route.currentTab.label}`}`,
        undefined,
        { constituency: updatedReq.constituency }
      );

      notifyAdminProgress({
        actionLabel:
          status === 'Rejected'
            ? 'Request Rejected & Notified'
            : status === 'Approved'
              ? 'Request Approved & Routed'
              : 'Request Marked Under Review',
        itemLabel: updatedReq.name,
        fromTabId: 'requests',
        destinationTabId: status === 'Rejected' ? 'requests' : notice.route.currentTab.tabId,
        statusChange: `${status} (Email: ${emailStatus})`,
        whatIsNext:
          emailStatus === 'Failed'
            ? `Email to ${toEmail} failed (${emailErrorReason || 'check SMTP/Resend secrets'}). ${
                status === 'Rejected'
                  ? 'Status saved.'
                  : `Routed to ${notice.route.currentTab.label} for ${targetStage} review.`
              }`
            : status === 'Rejected'
              ? 'Citizen notified — Re-Open Review from Stage Movement table if re-prioritized.'
              : `Routed to ${notice.route.currentTab.label} for ${targetStage} review.`,
        severity: emailStatus === 'Failed' || status === 'Rejected' ? 'warning' : 'success',
      });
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
      const emailRes = await sendDecisionEmailDetailed({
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
      const emailStatus: ProjectRequest['decisionEmailStatus'] = emailRes.ok ? 'Sent' : 'Failed';
      const emailSentAt = new Date().toISOString();
      try {
        await setDoc(
          doc(db, 'requests', req.id),
          sanitizeForFirestore({
            decisionEmailStatus: emailStatus,
            decisionEmailSentAt: emailSentAt,
            ...(note ? { adminDecisionNote: note } : {}),
          }),
          { merge: true }
        );
      } catch {}
      if (selectedRequest?.id === req.id) {
        setSelectedRequest({
          ...selectedRequest,
          decisionEmailStatus: emailStatus,
          decisionEmailSentAt: emailSentAt,
          ...(note ? { adminDecisionNote: note } : {}),
        });
      }
      showToast(
        emailRes.ok
          ? `Decision email re-sent to ${toEmail} (${emailRes.provider}).`
          : `Email delivery to ${toEmail} failed: ${emailRes.error || 'relay unavailable'}`,
        emailRes.ok ? 'success' : 'error'
      );
    } finally {
      setReqEmailBusyId(null);
    }
  };

  const handleUpdateReportStatus = async (id: string, status: Report['status']) => {
    let record = activeReports.find((r) => r.id === id) || null;
    try {
      const snap = await getDoc(doc(db, 'reports', id));
      if (snap.exists()) record = snap.data() as Report;
    } catch {}
    setAllReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      await updateDoc(doc(db, 'reports', id), { status });
    } catch (err) {
      console.warn('Firestore update report status fallback:', err);
    }
    logAdminAction('update_report', id, record?.proj || id, `Changed whistleblower report status to "${status}"`, undefined, { constituency: record?.constituency || '' });

    const toEmail = record?.email?.trim();
    if (toEmail) {
      void sendDecisionEmailDetailed({
        toEmail,
        toName: record?.contact || 'Reporter',
        refId: id,
        itemLabel: record?.type || 'Whistleblower Report',
        status,
        kind: 'report',
      }).then((res) => {
        if (!res.ok) {
          console.error('Report decision email failed:', res.error);
          showToast(`Status updated, but email to ${toEmail} failed: ${res.error || 'relay unavailable'}`, 'error');
        }
      });
    }
    notifyAdminProgress({
      actionLabel: status === 'Escalated to ACC' ? 'Report Escalated to ACC' : 'Whistleblower Case Updated',
      itemLabel: `${id}${record?.proj ? ` — ${record.proj}` : ''}`,
      fromTabId: 'reports',
      destinationTabId: status === 'Escalated to ACC' ? 'flagged' : 'reports',
      statusChange: status,
      whatIsNext:
        status === 'Escalated to ACC'
          ? 'Review flagged project evidence in Flagged Audit or ACC case log.'
          : status === 'Closed'
            ? 'Case resolved and archived in Whistleblower Reports Desk.'
            : 'Complete investigation & escalate or close file once verified.',
      severity: status === 'Escalated to ACC' ? 'warning' : 'success',
    });
  };

  const handleDeleteReport = async (id: string) => {
    const existing = activeReports.find((r) => r.id === id) || allReports.find((r) => r.id === id);
    markDeletedScopes([{ scope: 'reports', id }]);
    setAllReports((prev) => prev.filter((r) => r.id !== id));
    try {
      await deleteDoc(doc(db, 'reports', id));
    } catch (err) {
      console.warn('Firestore delete report skipped/offline:', err);
    }
    logAdminAction('delete_report', id, id, `Deleted whistleblower report ${id}`, undefined, { constituency: existing?.constituency || '' });
    notifyAdminProgress({
      actionLabel: 'Misuse Report Deleted',
      itemLabel: existing?.proj || id,
      fromTabId: 'reports',
      destinationTabId: 'reports',
      statusChange: 'Removed',
      whatIsNext: 'Report permanently removed and will not reappear on reload.',
      severity: 'info',
    });
  };

  const handleDeleteRequest = async (id: string) => {
    const existingReq = activeRequests.find((r) => r.id === id) || allRequests.find((r) => r.id === id);
    if (!existingReq) return;

    const today = new Date().toISOString().split('T')[0];
    const actor = currentUser?.name || currentUser?.username || 'CDF Admin';
    const hadDownstream = hasRequestDownstreamRecords(existingReq);
    const deletedDoc = buildDeletedRequestRecord(existingReq, {
      deletedBy: actor,
      deletionReason: reqEmailNotes[id]?.trim() || undefined,
      hadDownstreamRecords: hadDownstream,
    });

    // Preserve any downstream departmental & public project records before archiving the request
    // so deleting from Citizen Requests NEVER wipes records in Projects, Constituencies, or iCDFMIS tabs.
    let preservedCascade: StageCascadeArtifacts | null = null;
    if (hadDownstream) {
      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Request' && t.sourceId === id
      );
      const linkedProjId = existingReq.linkedProjectId || buildPromotedProjectId(id);
      const existingProj = allProjectsRef.current.find(
        (p) => p.id === linkedProjId || p.sourceRequestId === id
      );
      preservedCascade = buildRequestStageCascade(
        existingReq,
        activeConstituencies,
        existingTracker,
        existingProj,
        actor,
        today
      );
      if (preservedCascade.promotedProject) {
        const preservedProj = preservedCascade.promotedProject;
        setAllProjects((prev) =>
          prev.some((p) => p.id === preservedProj.id) ? prev : [preservedProj, ...prev]
        );
      }
      setDbIcdfmisAppraisals((prev) =>
        prev.some((a) => a.id === preservedCascade!.appraisal.id)
          ? prev
          : [preservedCascade!.appraisal, ...prev]
      );
      setDbIcdfmisWorkflows((prev) =>
        prev.some((w) => w.id === preservedCascade!.workflow.id)
          ? prev
          : [preservedCascade!.workflow, ...prev]
      );
      setDbIcdfmisSupportTrackers((prev) =>
        prev.some((t) => t.id === preservedCascade!.tracker.id)
          ? prev
          : [preservedCascade!.tracker, ...prev]
      );
      if (preservedCascade.requisition) {
        const reqRec = preservedCascade.requisition;
        setDbIcdfmisRequisitions((prev) =>
          prev.some((r) => r.id === reqRec.id) ? prev : [reqRec, ...prev]
        );
      }
      if (preservedCascade.contract) {
        const ctrRec = preservedCascade.contract;
        setDbIcdfmisContracts((prev) =>
          prev.some((c) => c.id === ctrRec.id) ? prev : [ctrRec, ...prev]
        );
      }
      if (preservedCascade.voucher) {
        const pvRec = preservedCascade.voucher;
        setDbIcdfmisVouchers((prev) =>
          prev.some((v) => v.id === pvRec.id) ? prev : [pvRec, ...prev]
        );
      }
    }

    // Only mark the request itself deleted (never mark projects, contracts, vouchers, etc. deleted!)
    markDeletedScopes([{ scope: 'requests', id }]);
    setAllRequests((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveOfflineSnapshotCache({ requests: next });
      return next;
    });
    setAllDeletedRequests((prev) => {
      const next = [deletedDoc, ...prev.filter((d) => d.id !== id)];
      saveOfflineSnapshotCache({ deletedRequests: next });
      return next;
    });
    if (selectedRequest?.id === id) {
      setSelectedRequest(null);
      setReqReviewOpen(false);
    }

    try {
      if (preservedCascade) {
        await syncCascadeBatch(preservedCascade);
      }
      const batch = writeBatch(db);
      batch.set(doc(db, 'deleted_requests', id), sanitizeForFirestore(deletedDoc));
      batch.delete(doc(db, 'requests', id));
      await batch.commit();
    } catch (err) {
      console.warn('Firestore archive request fallback:', err);
    }

    logAdminAction(
      'delete_request',
      id,
      existingReq.name || id,
      `Archived community request "${existingReq.name || id}" to Deleted Requests tab${
        hadDownstream ? ' (downstream departmental & registry records preserved)' : ''
      }`,
      undefined,
      { constituency: existingReq.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Request Moved to Deleted Tab',
      itemLabel: existingReq.name || id,
      fromTabId: 'requests',
      destinationTabId: 'requests',
      statusChange: 'Archived in Deleted',
      whatIsNext: hadDownstream
        ? 'Moved to the Deleted tab. Downstream Projects, Constituencies & departmental records remain intact.'
        : 'Moved to the Deleted tab inside Citizen Requests. You can restore or permanently purge it anytime.',
      severity: 'info',
    });
  };

  const handleRestoreDeletedRequest = async (id: string) => {
    const deletedDoc = allDeletedRequests.find((d) => d.id === id);
    if (!deletedDoc) return;

    const restored = sanitizeForFirestore(restoreRequestFromDeleted(deletedDoc));
    unmarkDeletedScope('requests', id);

    setAllDeletedRequests((prev) => {
      const next = prev.filter((d) => d.id !== id);
      saveOfflineSnapshotCache({ deletedRequests: next });
      return next;
    });
    setAllRequests((prev) => {
      const next = [restored, ...prev.filter((r) => r.id !== id)];
      saveOfflineSnapshotCache({ requests: next });
      return next;
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'requests', id), restored, { merge: true });
      batch.delete(doc(db, 'deleted_requests', id));
      await batch.commit();
    } catch (err) {
      console.warn('Firestore restore deleted request fallback:', err);
    }

    setAdminReqFolder(restored.status === 'Approved' ? 'approved' : 'active');
    logAdminAction(
      'update_request',
      id,
      restored.name || id,
      `Restored community request "${restored.name || id}" from Deleted Requests`,
      undefined,
      { constituency: restored.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Citizen Request Restored',
      itemLabel: restored.name || id,
      fromTabId: 'requests',
      destinationTabId: 'requests',
      statusChange: restored.status,
      whatIsNext:
        restored.status === 'Approved'
          ? 'Restored into the Approved sub-tab.'
          : 'Restored into the Active Queue for intake screening.',
      severity: 'success',
    });
  };

  const handlePurgeDeletedRequest = async (id: string) => {
    const deletedDoc = allDeletedRequests.find((d) => d.id === id);
    setAllDeletedRequests((prev) => {
      const next = prev.filter((d) => d.id !== id);
      saveOfflineSnapshotCache({ deletedRequests: next });
      return next;
    });
    try {
      await deleteDoc(doc(db, 'deleted_requests', id));
    } catch (err) {
      console.warn('Firestore permanent purge deleted request fallback:', err);
    }
    logAdminAction(
      'delete_request',
      id,
      deletedDoc?.name || id,
      `Permanently purged archived request ${id} from deleted_requests (downstream records untouched)`,
      undefined,
      { constituency: deletedDoc?.constituency || '' }
    );
    notifyAdminProgress({
      actionLabel: 'Archived Request Purged',
      itemLabel: deletedDoc?.name || id,
      fromTabId: 'requests',
      destinationTabId: 'requests',
      statusChange: 'Purged from Archive',
      whatIsNext: 'Removed from Deleted archive without affecting Projects or other departmental tabs.',
      severity: 'info',
    });
  };

  const handleDeleteApplication = async (id: string) => {
    const existingApp = activeApplications.find((a) => a.id === id) || allApplications.find((a) => a.id === id);
    markDeletedScopes([
      { scope: 'applications', id },
      { scope: 'appraisals', id: `APR-${id}` },
      { scope: 'workflows', id: `WFL-${id}` },
      { scope: 'trackers', id: `TRK-${id}` },
      { scope: 'requisitions', id: `REQ-SEP-${id}` },
      { scope: 'bursaries', id: `BUR-${id}` },
      { scope: 'vouchers', id: `PV-${id}` },
      { scope: 'vouchers', id: `CB-PAY-PV-${id}` },
    ]);
    setAllApplications((prev) => prev.filter((a) => a.id !== id));
    if (selectedApplication?.id === id) setSelectedApplication(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'applications', id));
      batch.delete(doc(db, 'icdfmis_appraisals', `APR-${id}`));
      batch.delete(doc(db, 'icdfmis_process_workflows', `WFL-${id}`));
      batch.delete(doc(db, 'icdfmis_support_trackers', `TRK-${id}`));
      batch.delete(doc(db, 'icdfmis_requisitions', `REQ-SEP-${id}`));
      batch.delete(doc(db, 'icdfmis_bursary_schedules', `BUR-${id}`));
      batch.delete(doc(db, 'icdfmis_vouchers', `PV-${id}`));
      await batch.commit();
    } catch (err) {
      console.warn('Firestore delete application skipped/offline:', err);
    }
    logAdminAction('delete_application', id, existingApp?.applicantName || id, `Deleted application ${id}`, undefined, { constituency: existingApp?.constituency || '' });
    notifyAdminProgress({
      actionLabel: 'Application Deleted',
      itemLabel: existingApp?.applicantName || id,
      fromTabId: 'support',
      destinationTabId: 'support',
      statusChange: 'Removed',
      whatIsNext: 'Application, linked bursary schedule, and downstream records permanently removed.',
      severity: 'info',
    });
  };

  // Deferred search queries keep typing instant (0ms) while heavy tables filter cleanly
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredConstSearch = useDeferredValue(constSearchQuery);
  const deferredAdminProjSearch = useDeferredValue(adminProjSearch);
  const deferredAdminConstSearch = useDeferredValue(adminConstSearch);

  // Filters calculation (memoized)
  const filteredProjects = useMemo(() => {
    const q = deferredSearchQuery.trim();
    return projects.filter((p) => {
      const projectMp = getProjectMp(p);
      const matchesSearch =
        !q ||
        matchesRecordSearch(q, {
          id: p.id,
          trackingCode: getRecordTrackingCode(p.id, p.trackingCode),
          extraIds: [p.sourceRequestId],
          textFields: [p.name, p.constituency, projectMp, p.contractor],
        });
      const matchesProvince = !filterProvince || p.province === filterProvince;
      const matchesStatus = !filterStatus || p.status === filterStatus;
      const matchesSector = !filterSector || p.sector === filterSector;
      return matchesSearch && matchesProvince && matchesStatus && matchesSector;
    });
  }, [projects, deferredSearchQuery, filterProvince, filterStatus, filterSector, getProjectMp]);

  const filteredAdminProjects = useMemo(() => {
    const q = deferredAdminProjSearch.trim();
    if (!q) return projects;
    return projects.filter((p) => {
      const resolvedMpName = getProjectMp(p);
      return matchesRecordSearch(q, {
        id: p.id,
        trackingCode: getRecordTrackingCode(p.id, p.trackingCode),
        extraIds: [p.sourceRequestId],
        textFields: [p.name, p.constituency, resolvedMpName, p.mp, p.contractor],
      });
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
        ? activeConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope))
        : activeConstituencies
    ),
    [activeConstituencies, constScope]
  );

  const isNationalAdmin = !currentUser?.constituency;
  const canDeleteAnnouncement = (a: Announcement): boolean => {
    if (isNationalAdmin) return true;
    return a.constituency === currentUser?.constituency;
  };
  const adminVisibleAnnouncements = useMemo(() => (
    isNationalAdmin
      ? activeAnnouncements
      : activeAnnouncements.filter((a) => a.postedByUsername && a.postedByUsername === currentUser?.username)
  ), [isNationalAdmin, activeAnnouncements, currentUser?.username]);

  // Compiled flagged projects for the Admin Dashboard Audit Table (scoped automatically to Constituency Admins)
  const flaggedAuditRows = useMemo(
    () => compileFlaggedProjectsAudit(projects, flaggedProjectIds, activeConstituencies, reports),
    [projects, flaggedProjectIds, activeConstituencies, reports]
  );

  // Per-Admin-Tab incoming stage queues & stage handoff dispatcher
  const adminTabIncoming = useMemo(
    () =>
      computeAdminTabIncomingQueues({
        applications: activeApplications,
        requests: activeRequests,
        tenderBids: activeTenderBids,
        constScope,
      }),
    [activeApplications, activeRequests, activeTenderBids, constScope]
  );

  const openDepartmentReviewById = (
    targetId: string,
    preferredKind?: 'Application' | 'Request' | 'Tender'
  ) => {
    const cleanId = targetId.trim();
    const matchedApp = activeApplications.find((a) => a.id === cleanId);
    const matchedReq = activeRequests.find(
      (r) => r.id === cleanId || r.linkedProjectId === cleanId
    );
    const matchedBid = activeTenderBids.find((b) => b.id === cleanId);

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

  const handleOpenCashbookFromModule = (
    fromTabId: AdminWorkflowTabId,
    targetVoucherId?: string,
    itemLabel?: string
  ) => {
    if (targetVoucherId) setFocusedVoucherId(targetVoucherId);
    setAdminSubTab('cashbook_vouchers');
    notifyAdminProgress({
      actionLabel: 'Routed to Treasury Cashbook',
      itemLabel: itemLabel || targetVoucherId || 'Payment Voucher Queue',
      fromTabId,
      destinationTabId: 'cashbook_vouchers',
      statusChange: targetVoucherId ? `Voucher ${targetVoucherId}` : '3-Gate Release Desk',
      whatIsNext: 'Complete Gate 1 (Pre-Audit), Gate 2 (Internal Audit), and Gate 3 (EFT Release & Cashbook Folio) in CDF Cashbook & Vouchers.',
      ...(targetVoucherId ? { focusTargetId: targetVoucherId } : {}),
    });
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
      setAllApplications((prev) => [updatedApp, ...prev.filter((a) => a.id !== app.id)]);
      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Application' && t.sourceId === app.id
      );
      const cascade = buildApplicationStageCascade(updatedApp, activeConstituencies, existingTracker, actor, today);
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
      try {
        await setDoc(doc(db, 'applications', app.id), updatedApp, { merge: true });
        await syncCascadeBatch(cascade);
      } catch (err) {
        console.warn('Firestore procurement handoff fallback:', err);
      }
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
      notifyAdminProgress({
        actionLabel: 'Procurement Verified & Voucher Queued',
        itemLabel: `${app.applicantName} (${voucherId})`,
        fromTabId: (adminSubTab as AdminWorkflowTabId) || 'requisitions_suppliers',
        destinationTabId: 'cashbook_vouchers',
        focusTargetId: voucherId,
        statusChange: 'Pending CDFC (3-Gate Ready)',
        whatIsNext: 'Complete Gate 1 Pre-Audit, Gate 2 Internal Audit & Gate 3 Cashbook Folio to release funds.',
      });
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
      setAllRequests((prev) => [updatedReq, ...prev.filter((r) => r.id !== req.id)]);
      const existingTracker = dbIcdfmisSupportTrackers.find(
        (t) => t.sourceKind === 'Request' && t.sourceId === req.id
      );
      const existingProj = allProjectsRef.current.find(
        (p) => p.id === (req.linkedProjectId || buildPromotedProjectId(req.id)) || p.sourceRequestId === req.id
      );
      const cascade = buildRequestStageCascade(updatedReq, activeConstituencies, existingTracker, existingProj, actor, today);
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
      try {
        await setDoc(doc(db, 'requests', req.id), updatedReq, { merge: true });
        await syncCascadeBatch(cascade);
      } catch (err) {
        console.warn('Firestore request procurement handoff fallback:', err);
      }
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
      notifyAdminProgress({
        actionLabel: 'PLGO & Procurement Verified',
        itemLabel: `${req.name} (${voucherId})`,
        fromTabId: (adminSubTab as AdminWorkflowTabId) || 'requisitions_suppliers',
        destinationTabId: 'cashbook_vouchers',
        focusTargetId: voucherId,
        statusChange: 'Pending CDFC (3-Gate Ready)',
        whatIsNext: 'Complete Gate 1 Pre-Audit, Gate 2 Internal Audit & Gate 3 Cashbook Folio to release funds.',
      });
      return;
    }

    const bid = record.data;
    const tenderAnn = activeAnnouncements.find((a) => a.id === bid.tenderId);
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
    setAllTenderBids((prev) => [updatedBid, ...prev.filter((b) => b.id !== bid.id)]);
    const cascade = buildTenderStageCascade(
      updatedBid,
      tenderAnn,
      activeConstituencies,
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
    try {
      await setDoc(doc(db, 'tender_applications', bid.id), updatedBid, { merge: true });
      await syncTenderCascadeBatch(cascade);
    } catch (err) {
      console.warn('Firestore tender procurement handoff fallback:', err);
    }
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
    notifyAdminProgress({
      actionLabel: 'Contract Award & Mobilization Queued',
      itemLabel: `${bid.companyName} (${voucherId})`,
      fromTabId: 'tender_bids',
      destinationTabId: 'cashbook_vouchers',
      focusTargetId: voucherId,
      statusChange: 'Pending CDFC (Mobilization Ready)',
      whatIsNext: 'Complete Gate 1 Pre-Audit, Gate 2 Internal Audit & Gate 3 Cashbook Folio to release 20% mobilization.',
    });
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

  const mergedWardMeetings = useMemo(
    () => mergeWardMeetings(dbWardMeetings),
    [dbWardMeetings]
  );

  const handleRsvpWardMeeting = async (meetingId: string) => {
    const target = mergedWardMeetings.find((m) => m.id === meetingId);
    if (!target) return;
    const updated: WardMeeting = sanitizeForFirestore({
      ...target,
      rsvpCount: (target.rsvpCount || 0) + 1,
    });
    setDbWardMeetings((prev) => [updated, ...prev.filter((m) => m.id !== meetingId)]);
    try {
      await setDoc(doc(db, 'ward_meetings', meetingId), updated, { merge: true });
      showToast(`RSVP confirmed for ${target.wardName} sitting.`, 'success');
    } catch (err) {
      if (!isNetworkOfflineError(err)) {
        console.warn('Ward meeting RSVP sync fallback:', err);
      }
      showToast(`RSVP saved locally for ${target.wardName} sitting.`, 'info');
    }
  };

  const handleSaveWardMeeting = async (meeting: WardMeeting) => {
    const clean = sanitizeForFirestore(meeting);
    setDbWardMeetings((prev) => [clean, ...prev.filter((m) => m.id !== clean.id)]);
    try {
      await setDoc(doc(db, 'ward_meetings', clean.id), clean, { merge: true });
      logAdminAction(
        'create_announcement',
        clean.id,
        clean.title,
        `Published/updated WDC ward sitting "${clean.title}" (${clean.wardName}, ${clean.constituency})`,
        undefined,
        { constituency: clean.constituency }
      );
      showToast(`Saved ward sitting "${clean.title}".`, 'success');
    } catch (err) {
      if (!isNetworkOfflineError(err)) {
        console.warn('Ward meeting save sync fallback:', err);
      }
      showToast(`Saved ward sitting locally.`, 'info');
    }
  };

  const mergedVouchersForInbox = useMemo(
    () =>
      filterIcdfmisByScope(
        filterOutDeleted(
          mergeTenderVouchers(
            mergeSystematicVouchers(
              dbIcdfmisVouchers,
              applications,
              requests,
              activeConstituencies,
              toDeletedIdSet(deletedRecordsMap.vouchers)
            ),
            tenderBids,
            activeAnnouncements,
            activeConstituencies,
            toDeletedIdSet(deletedRecordsMap.vouchers)
          ),
          deletedRecordsMap.vouchers
        ),
        constScope
      ),
    [dbIcdfmisVouchers, applications, requests, activeConstituencies, deletedRecordsMap.vouchers, tenderBids, activeAnnouncements, constScope]
  );

  const statutoryComplianceSummary = useMemo(
    () =>
      computeStatutoryCompliance(
        constScope,
        dashboardSummary.totalConstituencyAllocation,
        projects,
        applications
      ),
    [constScope, dashboardSummary.totalConstituencyAllocation, projects, applications]
  );

  const statutoryComplianceAlerts = useMemo(
    () =>
      evaluateStatutoryComplianceAlerts(
        constScope,
        dashboardSummary.totalConstituencyAllocation,
        projects,
        applications,
        mergedVouchersForInbox
      ),
    [constScope, dashboardSummary.totalConstituencyAllocation, projects, applications, mergedVouchersForInbox]
  );

  const transparencyRankings = useMemo(
    () => computeConstituencyTransparencyRankings(scopedConstituencies, projects, applications, reports),
    [scopedConstituencies, projects, applications, reports]
  );

  const nationalSectorBenchmarks = useMemo(
    () => computeNationalSectorBenchmarks(projects),
    [projects]
  );

  const unifiedActionInboxItems = useMemo(
    () =>
      buildUnifiedActionInbox({
        requests: activeRequests,
        applications: activeApplications,
        tenderBids: activeTenderBids,
        reports: activeReports,
        projects: mergedAllProjects,
        vouchers: mergedVouchersForInbox,
        constScope,
      }),
    [activeRequests, activeApplications, activeTenderBids, activeReports, mergedAllProjects, mergedVouchersForInbox, constScope]
  );

  const handleInspectInboxItem = (item: ActionInboxItem) => {
    if (item.reviewKind && item.reviewId) {
      openDepartmentReviewById(item.reviewId, item.reviewKind);
      return;
    }
    if (item.sourceKind === 'voucher' && item.reviewId) {
      setFocusedVoucherId(item.reviewId);
    }
    setAdminSubTab(item.targetAdminSubTab);
  };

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

  useEffect(() => {
    if (sortedConstituencies.length === 0) return;
    const stillVisible =
      selectedConstName &&
      sortedConstituencies.some(
        (c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(selectedConstName)
      );
    if (!stillVisible) {
      setSelectedConstName(sortedConstituencies[0].name);
    }
  }, [sortedConstituencies, selectedConstName]);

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
      const topContractors = compileContractorScorecards(projects, activeAnnouncements);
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
    const topContractors = compileContractorScorecards(scopedProjects, activeAnnouncements);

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
    activeAnnouncements,
    constituencyRanking,
    reports,
    requests,
  ]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex flex-col font-sans bg-bg text-ink selection:bg-pale overflow-x-clip">

      {/* TOPBAR */}
      <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 bg-forest rounded-lg flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4 text-emerald-200" />
            </div>
            <h1 className="font-serif font-bold text-sm sm:text-base md:text-lg tracking-tight text-white truncate min-w-0">
              Zambia CDF Tracker
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {citizenAccount && (
              <button
                onClick={() => setActiveTab('dashboard')}
                className="bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg px-2 sm:px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 max-w-[116px] sm:max-w-none"
              >
                <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{citizenAccount.name.split(' ')[0]}</span>
                {citizenAccount.premium && <Gem className="w-3 h-3 text-amber-400 shrink-0" />}
              </button>
            )}

            {currentUser ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 whitespace-nowrap">
                  <Shield className="w-3.5 h-3.5" />
                  <span>{currentUser.role}{currentUser.constituency ? ` · ${currentUser.constituency}` : ''}</span>
                </span>
                <button
                  onClick={handleSystemLogout}
                  className="text-slate-300 hover:text-white px-2 sm:px-2.5 py-1.5 hover:bg-slate-800 rounded-lg transition-colors text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowLoginModal(true)}
                className="bg-forest hover:bg-leaf text-white font-semibold text-xs rounded-lg px-3 sm:px-4 py-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowMobileNav((prev) => !prev)}
              aria-label={showMobileNav ? 'Close all sections menu' : 'Open all sections menu'}
              aria-expanded={showMobileNav}
              aria-controls="mobile-sections-drawer"
              className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 active:scale-[0.96] transition-all cursor-pointer"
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
            className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[45] max-w-md w-[92%] sm:w-auto px-4 py-2.5 rounded-lg shadow-lg border text-xs font-semibold flex items-center justify-between gap-3 ${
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

      {/* WORKSPACE TAB RAIL (scrollable on all devices + keyboard arrow navigation + mobile All-Sections drawer) */}
      <nav
        aria-label="Primary portal sections"
        className="bg-white border-b border-bo sticky top-16 z-40 transition-colors"
      >
        <div className="max-w-7xl mx-auto relative flex items-center">
          {canScrollTabsLeft && (
            <>
              <button
                type="button"
                onClick={() => scrollTabsBy(-240)}
                aria-label="Scroll navigation tabs left"
                className="shrink-0 min-w-[40px] min-h-[44px] inline-flex items-center justify-center bg-white border-r border-bo text-slate-600 hover:text-ink hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer z-20"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-10 top-0 bottom-0 w-6 bg-gradient-to-r from-white to-transparent z-10"
              />
            </>
          )}
          <div
            ref={tabsScrollRef}
            onScroll={updateTabScrollButtons}
            className="flex-1 overflow-x-auto tab-scrollbar scroll-smooth overscroll-x-contain"
          >
            <div
              role="tablist"
              aria-label="Portal section tabs"
              onKeyDown={handleTabRailKeyDown}
              className="px-2 sm:px-3 md:px-6 flex flex-row items-center gap-0.5 sm:gap-1 min-w-max"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'projects'}
                data-tab-id="projects"
                onClick={() => setActiveTab('projects')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'projects'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Projects</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'constituencies'}
                data-tab-id="constituencies"
                onClick={() => setActiveTab('constituencies')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'constituencies'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span>Constituencies &amp; Rankings</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ward_meetings'}
                data-tab-id="ward_meetings"
                onClick={() => setActiveTab('ward_meetings')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'ward_meetings'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Ward Meetings</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'contractors'}
                data-tab-id="contractors"
                onClick={() => setActiveTab('contractors')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'contractors'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span>Contractors</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'analytics'}
                data-tab-id="analytics"
                onClick={() => setActiveTab('analytics')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'analytics'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Analytics</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'announcements'}
                data-tab-id="announcements"
                onClick={() => setActiveTab('announcements')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'announcements'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <Megaphone className="w-4 h-4 shrink-0" />
                <span>Announcements</span>
                {activeAnnouncements.length > 0 && (
                  <span className="text-[11px] font-mono text-mu tabular-nums">({activeAnnouncements.length})</span>
                )}
              </button>

              <span className="h-5 w-px bg-bo mx-1 shrink-0" aria-hidden="true" />

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'support'}
                data-tab-id="support"
                onClick={() => setActiveTab('support')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'support'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <HandHeart className="w-4 h-4 shrink-0" />
                <span>Apply Support</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'dashboard'}
                data-tab-id="dashboard"
                onClick={() => setActiveTab('dashboard')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'dashboard'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span>{(citizenAccount || currentUser) ? 'My Dashboard' : 'Track QR'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'requests'}
                data-tab-id="requests"
                onClick={() => setActiveTab('requests')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'requests'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>Request Project</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'report'}
                data-tab-id="report"
                onClick={() => setActiveTab('report')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'report'
                    ? 'border-red-700 text-red-700 bg-red-50/60 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Report Misuse</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'pricing'}
                data-tab-id="pricing"
                onClick={() => setActiveTab('pricing')}
                className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                  activeTab === 'pricing'
                    ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                    : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                }`}
              >
                <Gem className="w-4 h-4 shrink-0" />
                <span>Pricing</span>
              </button>
              {currentUser && (
                <>
                  <span className="h-5 w-px bg-bo mx-1 shrink-0" aria-hidden="true" />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'admin'}
                    data-tab-id="admin"
                    onClick={() => setActiveTab('admin')}
                    className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:bg-slate-100 ${
                      activeTab === 'admin'
                        ? 'border-forest text-forest bg-emerald-50/50 font-semibold'
                        : 'border-transparent text-mu hover:text-ink hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <Shield className="w-4 h-4 shrink-0" />
                    <span>Admin Console</span>
                    {(unifiedActionInboxItems.length > 0 || flaggedAuditRows.length > 0) && (
                      <span className="text-[11px] font-mono font-semibold text-red-700 tabular-nums">
                        ({unifiedActionInboxItems.length})
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
          {canScrollTabsRight && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-10 top-0 bottom-0 w-6 bg-gradient-to-l from-white to-transparent z-10"
              />
              <button
                type="button"
                onClick={() => scrollTabsBy(240)}
                aria-label="Scroll navigation tabs right"
                className="shrink-0 min-w-[40px] min-h-[44px] inline-flex items-center justify-center bg-white border-l border-bo text-slate-600 hover:text-ink hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer z-20"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Mobile All-Sections Quick-Jump Drawer */}
        <AnimatePresence>
          {showMobileNav && (
            <motion.div
              id="mobile-sections-drawer"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="md:hidden border-t border-bo bg-slate-50 overflow-hidden"
            >
              <div className="p-3 grid grid-cols-2 gap-2">
                {([
                  { id: 'projects', label: 'Projects', icon: FileText },
                  { id: 'constituencies', label: 'Constituencies', icon: MapPin },
                  { id: 'ward_meetings', label: 'Ward Meetings', icon: Calendar },
                  { id: 'contractors', label: 'Contractors', icon: Building2 },
                  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                  { id: 'announcements', label: `Announcements${activeAnnouncements.length ? ` (${activeAnnouncements.length})` : ''}`, icon: Megaphone },
                  { id: 'support', label: 'Apply Support', icon: HandHeart },
                  { id: 'dashboard', label: (citizenAccount || currentUser) ? 'My Dashboard' : 'Track QR Pass', icon: LayoutDashboard },
                  { id: 'requests', label: 'Request Project', icon: Lightbulb },
                  { id: 'report', label: 'Report Misuse', icon: ShieldAlert },
                  { id: 'pricing', label: 'Pricing', icon: Gem },
                  ...(currentUser ? [{ id: 'admin', label: 'Admin Console', icon: Shield }] : []),
                ] as const).map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id as any);
                        setShowMobileNav(false);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 text-left transition-all active:scale-[0.98] cursor-pointer ${
                        isActive
                          ? item.id === 'report'
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-forest text-white border-forest'
                          : 'bg-white text-ink border-bo hover:bg-emerald-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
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
              openTendersCount={activeAnnouncements.filter((a) => a.type === 'Tender' && a.tenderStatus !== 'Closed' && a.tenderStatus !== 'Awarded').length}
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
                            <div className="text-xs text-mu mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>
                                {getProjectMp(p)}
                                {m.latestContractor ? ` · ${m.latestContractor}` : ''}
                              </span>
                              <QrTrackingModalTrigger
                                refId={p.id}
                                trackingCode={getRecordTrackingCode(p.id, p.trackingCode)}
                                kindLabel="CDF Registry Project"
                                title={p.name}
                                constituency={p.constituency}
                                status={p.status}
                                onOpenLiveDashboard={openLiveStatusDashboard}
                              />
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-sm">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedConstName(
                                  resolveCanonicalConstituencyName(p.constituency, activeConstituencies) ||
                                    p.constituency
                                );
                                setActiveTab('constituencies');
                              }}
                              className="font-medium text-forest hover:underline text-left cursor-pointer"
                              title={`Inspect ${p.constituency} in Constituencies tab`}
                            >
                              {p.constituency}
                            </button>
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

            <StatutoryAlertsBanner
              alerts={statutoryComplianceAlerts}
              scopeLabel={constScope || 'National CDF Registry'}
              onDrilldown={(view) => {
                if (view === 'admin_inbox' && currentUser) {
                  setAdminSubTab('inbox');
                  setActiveTab('admin');
                } else if (view === 'projects') {
                  setActiveTab('projects');
                }
              }}
            />

            <TransparencyRankingsPanel
              rankings={transparencyRankings}
              sectorBenchmarks={nationalSectorBenchmarks}
              selectedConstituency={selectedConstName}
              zmw={zmw}
              onSelectConstituency={(name) => setSelectedConstName(name)}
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
                                handleToggleWatchConstituency(selectedConstDetails.name)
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

        {/* TAB: WARD MEETINGS CALENDAR & RESOLUTION LOG */}
        {activeTab === 'ward_meetings' && (
          <WardMeetingsPanel
            meetings={mergedWardMeetings}
            constituencies={scopedConstituencies}
            requests={requests}
            constScope={constScope}
            isAdmin={Boolean(currentUser)}
            onRsvpMeeting={handleRsvpWardMeeting}
            onSaveMeeting={currentUser ? handleSaveWardMeeting : undefined}
            onJumpToRequests={() => setActiveTab('requests')}
          />
        )}

        {/* TAB: CONTRACTORS SCORECARD */}
        {activeTab === 'contractors' && (
          <div className="space-y-6 animate-tab-enter">
            <ContractorScorecardPanel
              projects={projects}
              announcements={activeAnnouncements}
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

                <StatutoryAlertsBanner
                  alerts={statutoryComplianceAlerts}
                  scopeLabel={constScope || 'National CDF Registry'}
                  onDrilldown={(view) => {
                    if (view === 'constituencies') setActiveTab('constituencies');
                    else if (view === 'projects') setActiveTab('projects');
                    else if (currentUser) {
                      setAdminSubTab('inbox');
                      setActiveTab('admin');
                    }
                  }}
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
                constituencies={activeConstituencies}
                onSubmitReport={handleSubmitReportPayload}
                onOpenLiveDashboard={openLiveStatusDashboard}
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
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-serif font-bold text-lg text-ink flex items-center gap-2">
                        <Lightbulb className="w-5 h-5 text-forest" />
                        <span>Request Community Project</span>
                      </h3>
                      <SmartDocumentScanner
                        scanContext="application"
                        buttonLabel="Scan Petitioner NRC / Letter"
                        compact
                        onApplyScan={(scan: SmartScanResult) => {
                          if (scan.fullName) setReqSubName(scan.fullName);
                          if (scan.phone) setReqSubContact(scan.phone);
                          if (scan.email) setReqSubEmail(scan.email);
                          if (scan.constituency) {
                            const matched = activeConstituencies.find((c) =>
                              c.name.toLowerCase().includes(scan.constituency.toLowerCase()) ||
                              scan.constituency.toLowerCase().includes(c.name.toLowerCase())
                            );
                            if (matched) setReqConst(matched.name);
                          }
                          if (scan.amountZmw > 0) setReqCost(String(scan.amountZmw));
                          if (scan.summary && !reqDesc.trim()) setReqDesc(scan.summary.slice(0, 350));
                        }}
                      />
                    </div>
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
                          {activeConstituencies.map((c) => (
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
                        trackingCode={lastSubmittedRequest.trackingCode}
                        title={lastSubmittedRequest.name}
                        constituency={lastSubmittedRequest.constituency}
                        stage={lastSubmittedRequest.stage}
                        onOpenLiveDashboard={openLiveStatusDashboard}
                      />
                    )}
                  </form>
                </div>

                <div className="md:col-span-4 bg-white border border-bo rounded-xl p-5 space-y-4 max-h-[720px] overflow-y-auto">
                  {(() => {
                    const publicPartitioned = partitionAdminRequests(activeRequests, allDeletedRequests);
                    const visiblePublicRequests =
                      publicReqViewTab === 'approved'
                        ? publicPartitioned.approved
                        : publicPartitioned.activeQueue;
                    return (
                      <>
                        <div className="flex items-center justify-between gap-2 border-b border-bo pb-3">
                          <h4 className="font-serif font-bold text-sm text-ink">Suggestion Registry</h4>
                          <span className="text-xs font-mono text-mu tabular-nums">
                            {activeRequests.length} live · {allDeletedRequests.length} archived
                          </span>
                        </div>

                        {/* Segmented small tabs: Active Queue · Approved · Deleted */}
                        <div
                          className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-[11px]"
                          role="tablist"
                          aria-label="Citizen Request Registry Views"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={publicReqViewTab === 'active'}
                            onClick={() => setPublicReqViewTab('active')}
                            className={`flex-1 px-2.5 py-1.5 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                              publicReqViewTab === 'active'
                                ? 'bg-white text-ink shadow-sm'
                                : 'text-mu hover:text-ink'
                            }`}
                          >
                            Open ({publicPartitioned.activeQueue.length})
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={publicReqViewTab === 'approved'}
                            onClick={() => setPublicReqViewTab('approved')}
                            className={`flex-1 px-2.5 py-1.5 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                              publicReqViewTab === 'approved'
                                ? 'bg-white text-emerald-800 shadow-sm'
                                : 'text-mu hover:text-ink'
                            }`}
                          >
                            Approved ({publicPartitioned.approved.length})
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={publicReqViewTab === 'deleted'}
                            onClick={() => setPublicReqViewTab('deleted')}
                            className={`flex-1 px-2.5 py-1.5 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                              publicReqViewTab === 'deleted'
                                ? 'bg-white text-red-700 shadow-sm'
                                : 'text-mu hover:text-ink'
                            }`}
                          >
                            Deleted ({publicPartitioned.deleted.length})
                          </button>
                        </div>

                        {publicReqViewTab !== 'deleted' ? (
                          <>
                            <p className="text-xs text-mu leading-relaxed">
                              {publicReqViewTab === 'approved'
                                ? 'Approved citizen proposals moving through WDC Appraisals, Procurement, Treasury Release, and Live Projects.'
                                : 'Open community proposals awaiting intake screening. Support proposals or leave a comment for administrators.'}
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
                              {[...visiblePublicRequests]
                                .sort((a, b) => (b.votes || 0) - (a.votes || 0))
                                .map((r) => {
                                  const myVote = getMyVoteForRequest(r);
                                  const reqStage = resolveRequestStage(r);
                                  return (
                                    <div key={r.id} className="pt-3 first:pt-0 space-y-2.5">
                                      <div className="flex justify-between items-start gap-2">
                                        <div className="min-w-0 space-y-1">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <QrTrackingModalTrigger
                                              refId={r.id}
                                              trackingCode={getRecordTrackingCode(r.id, r.trackingCode)}
                                              kindLabel="Project Request"
                                              title={r.name}
                                              constituency={r.constituency}
                                              status={r.status}
                                              stageLabel={reqStage}
                                              submittedDate={r.date}
                                              onOpenLiveDashboard={openLiveStatusDashboard}
                                            />
                                            <span className="text-[10px] font-mono text-mu">{r.id}</span>
                                          </div>
                                          <h5 className="font-semibold text-xs text-ink">{r.name}</h5>
                                          <p className="text-[11px] text-mu">{r.constituency}</p>
                                        </div>
                                        <span
                                          className={`text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 border ${
                                            r.status === 'Approved'
                                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                              : r.status === 'Rejected'
                                                ? 'bg-red-50 text-red-800 border-red-200'
                                                : r.status === 'Under Review'
                                                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                                          }`}
                                        >
                                          {r.status}
                                        </span>
                                      </div>

                                      <PipelineStageStepper
                                        kind="request"
                                        currentStage={reqStage}
                                        compact
                                        linkedProjectId={
                                          r.linkedProjectId ||
                                          (reqStage === 'Live in Public Registry' ? buildPromotedProjectId(r.id) : undefined)
                                        }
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
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              handleAddComment(r.id);
                                            }
                                          }}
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
                              {visiblePublicRequests.length === 0 && (
                                <p className="text-xs text-mu italic pt-2">
                                  {publicReqViewTab === 'approved'
                                    ? 'No approved project requests yet.'
                                    : 'No open community requests right now.'}
                                </p>
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="space-y-3">
                            <p className="text-xs text-mu leading-relaxed">
                              Archived proposals removed from the intake desk. Any projects already approved into CDF delivery remain live in Projects &amp; Constituencies.
                            </p>
                            <div className="space-y-2.5 divide-y divide-bo">
                              {publicPartitioned.deleted.map((d) => (
                                <div key={d.id} className="pt-2.5 first:pt-0 space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <h5 className="font-semibold text-xs text-ink truncate">{d.name}</h5>
                                      <p className="text-[11px] text-mu">
                                        {d.constituency} · {d.sector}
                                      </p>
                                    </div>
                                    <span className="text-[10px] font-mono text-red-700 shrink-0 tabular-nums">
                                      {d.deletedAt.slice(0, 10)}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-mu flex flex-wrap items-center gap-x-2">
                                    <span>Prior status: {d.status}</span>
                                    {d.hadDownstreamRecords && (
                                      <>
                                        <span>·</span>
                                        <span className="text-emerald-700 font-medium">
                                          Downstream project records preserved
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              ))}
                              {publicPartitioned.deleted.length === 0 && (
                                <p className="text-xs text-mu italic pt-2">No deleted requests in the archive.</p>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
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

            {activeAnnouncements.length > 0 ? (
              <div className="space-y-4">
                {activeAnnouncements.map((a) => {
                  const isTender = a.type === 'Tender';
                  const tenderReplies = isTender
                    ? activeTenderBids.filter((b) => b.tenderId === a.id)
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

                {activePaymentMethods.length > 0 && (
                  <details className="max-w-lg mx-auto bg-white border border-bo rounded-xl p-4 text-xs">
                    <summary className="font-semibold text-mu cursor-pointer select-none">
                      Or view manual transfer accounts ({activePaymentMethods.length} ZMW channels)
                    </summary>
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {activePaymentMethods.map((pm) => (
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
                          {activePaymentMethods.find((pm) => pm.id === selectedPaymentMethodId)?.detailLabel}
                        </span>
                        <div className="font-mono text-sm font-bold text-forest">
                          {activePaymentMethods.find((pm) => pm.id === selectedPaymentMethodId)?.detail}
                        </div>
                        <p className="text-[10px] text-mu leading-relaxed">
                          {activePaymentMethods.find((pm) => pm.id === selectedPaymentMethodId)?.note} Use your name as reference.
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

                <form
                  autoComplete="off"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendSignupOtp();
                  }}
                  className="space-y-3"
                >
                  <div className="space-y-1">
                    <label htmlFor="cdf-signup-name" className="text-xs text-mu font-semibold block">Full Name</label>
                    <input
                      id="cdf-signup-name"
                      name="cdf-signup-full-name"
                      type="text"
                      autoComplete="off"
                      readOnly={signupAutofillLocked}
                      onFocus={() => setSignupAutofillLocked(false)}
                      onPointerDown={() => setSignupAutofillLocked(false)}
                      placeholder="e.g. Mary Mwansa"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="cdf-signup-email" className="text-xs text-mu font-semibold block">Email Address</label>
                    <input
                      id="cdf-signup-email"
                      name="cdf-signup-email-addr"
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      readOnly={signupAutofillLocked}
                      onFocus={() => setSignupAutofillLocked(false)}
                      onPointerDown={() => setSignupAutofillLocked(false)}
                      placeholder="e.g. mary@example.com"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="cdf-signup-username" className="text-xs text-mu font-semibold block">Username (for quick login later — optional, defaults to your email prefix)</label>
                    <input
                      id="cdf-signup-username"
                      name="cdf-signup-user-handle"
                      type="text"
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      readOnly={signupAutofillLocked}
                      onFocus={() => setSignupAutofillLocked(false)}
                      onPointerDown={() => setSignupAutofillLocked(false)}
                      placeholder="e.g. mary_mwansa"
                      value={signupUsername}
                      onChange={(e) => setSignupUsername(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="cdf-signup-password" className="text-xs text-mu font-semibold block">Password (min 8 chars)</label>
                    <input
                      id="cdf-signup-password"
                      name="cdf-signup-new-pw"
                      type="password"
                      autoComplete="new-password"
                      readOnly={signupAutofillLocked}
                      onFocus={() => setSignupAutofillLocked(false)}
                      onPointerDown={() => setSignupAutofillLocked(false)}
                      placeholder="Minimum 8 characters"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="cdf-signup-wallet" className="text-xs text-mu font-semibold block">Paying Wallet / Account Number (for audit match)</label>
                    <input
                      id="cdf-signup-wallet"
                      name="cdf-signup-wallet-num"
                      type="text"
                      autoComplete="off"
                      readOnly={signupAutofillLocked}
                      onFocus={() => setSignupAutofillLocked(false)}
                      onPointerDown={() => setSignupAutofillLocked(false)}
                      placeholder="e.g. MoMo Number 096xxxxxxx"
                      value={signupWallet}
                      onChange={(e) => setSignupWallet(e.target.value)}
                      className="w-full px-3 py-2 border border-bo rounded-xl text-sm placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  {signupError && <div className="text-xs text-red-600 bg-red-50 p-3 rounded-lg font-medium">{signupError}</div>}

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSignupAutofillLocked(true);
                        setPricingStep(2);
                      }}
                      className="flex-1 bg-white border border-bo text-ink rounded-xl py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 bg-amber-600 hover:bg-amber-500 text-white rounded-xl py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      Sign Up
                    </button>
                  </div>
                </form>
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
                      <p className="text-[10px] text-mu leading-relaxed">After verifying your mobile money or bank transfer, an administrator will dispatch your one-time activation code securely.</p>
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

        {/* TAB: CITIZEN DASHBOARD (Nav tab hidden until logged in; also reachable directly via /dashboard QR link) */}
        {activeTab === 'dashboard' && (
          (citizenAccount || currentUser) ? (
            <CitizenDashboardPanel
              citizenAccount={citizenAccount}
              currentUser={currentUser}
              applications={activeApplications}
              requests={activeRequests}
              reports={activeReports}
              tenderBids={activeTenderBids}
              projects={mergedAllProjects}
              updates={liveUpdates}
              announcements={activeAnnouncements}
              watchlist={watchlist}
              recentRefs={recentSubmissionRefs}
              externalTrackRef={externalTrackRef}
              onOpenLiveDashboard={openLiveStatusDashboard}
              onInspectProject={(proj) => setSelectedProject(proj)}
              onInspectConstituency={(name) => {
                setSelectedConstName(name);
                setActiveTab('constituencies');
              }}
              onToggleWatchProject={handleToggleWatchProject}
              onToggleWatchConstituency={handleToggleWatchConstituency}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onLogoutCitizen={handleCitizenLogout}
            />
          ) : (
            <div data-testid="public-qr-dashboard-view" className="max-w-4xl mx-auto space-y-6 animate-tab-enter">
              <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-mono font-semibold text-emerald-300 uppercase tracking-wider block">
                    Public QR Verification Pass · Zambia CDF Dashboard
                  </span>
                  <h2 className="font-serif font-bold text-xl text-white">
                    Live System Application &amp; Project Status
                  </h2>
                  <p className="text-xs text-slate-300">
                    Open QR scanning lets anyone verify public CDF projects and open registry records. Other people&apos;s personal requests, reports, applications, and bids are private — sign in to view your own submissions.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowCitizenLoginModal(true)}
                    className="px-4 py-2 rounded-lg bg-forest hover:bg-leaf text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Sign In to My Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('projects')}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Browse Projects
                  </button>
                </div>
              </div>

              <div id="citizen-case-status-tracker-section">
                <CaseStatusTrackerCard
                  applications={activeApplications}
                  requests={activeRequests}
                  reports={activeReports}
                  tenderBids={activeTenderBids}
                  projects={mergedAllProjects}
                  recentRefs={recentSubmissionRefs}
                  externalTrackRef={externalTrackRef}
                  accessScope={{
                    isAdminOfficer: false,
                    viewerEmail: null,
                    ownedRefIds: recentSubmissionRefs.map((r) => r.id),
                  }}
                  onRequireSignIn={() => setShowCitizenLoginModal(true)}
                  onOpenLiveDashboard={openLiveStatusDashboard}
                  onInspectProject={(proj) => setSelectedProject(proj)}
                />
              </div>
            </div>
          )
        )}

        {/* TAB: APPLY SUPPORT APPLICATIONS */}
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

            <div className="bg-white border border-bo rounded-2xl p-6 shadow-sm">
              <div className="border-b border-bo pb-4 mb-6 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif font-extrabold text-xl text-ink">🤝 Apply for CDF Support & Empowerment</h3>
                  <SmartDocumentScanner
                    scanContext="application"
                    buttonLabel="Scan NRC / Admission Letter"
                    onApplyScan={(scan: SmartScanResult) => {
                      if (scan.fullName) setAppApplicantName(scan.fullName);
                      if (scan.nrc) setAppNrc(scan.nrc);
                      if (scan.phone) setAppContact(scan.phone);
                      if (scan.email) setAppEmail(scan.email);
                      if (scan.amountZmw > 0) setAppAmount(String(scan.amountZmw));
                      if (scan.constituency) {
                        const matched = activeConstituencies.find((c) =>
                          c.name.toLowerCase().includes(scan.constituency.toLowerCase()) ||
                          scan.constituency.toLowerCase().includes(c.name.toLowerCase())
                        );
                        if (matched) setAppConst(matched.name);
                      }
                      if (scan.institutionOrBusiness) {
                        if (appCategory === 'Bursary') setAppInstitution(scan.institutionOrBusiness);
                        else setAppBusinessName(scan.institutionOrBusiness);
                      }
                      if (scan.receiptOrVoucherNo && appCategory === 'Bursary') {
                        setAppAcceptanceLetterRef(scan.receiptOrVoucherNo);
                      }
                    }}
                  />
                </div>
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
                {/* Smart Duplicate NRC Pre-Screening Notice */}
                {(() => {
                  const cleanInputNrc = normalizeAlnum(appNrc);
                  if (cleanInputNrc.length < 7) return null;
                  const existingMatches = activeApplications.filter(
                    (a) => normalizeAlnum(a.nrc) === cleanInputNrc
                  );
                  if (existingMatches.length === 0) return null;
                  return (
                    <div
                      data-testid="duplicate-nrc-screening-alert"
                      className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <strong>Existing NRC Record Detected ({existingMatches.length}):</strong>{' '}
                        NRC <span className="font-mono font-semibold">{appNrc}</span> already appears on{' '}
                        {existingMatches
                          .slice(0, 3)
                          .map((m) => `${getRecordTrackingCode(m.id, m.trackingCode)} (${m.category} · ${m.status})`)
                          .join(', ')}.
                      </div>
                      <button
                        type="button"
                        onClick={() => openLiveStatusDashboard(getRecordTrackingCode(existingMatches[0].id, existingMatches[0].trackingCode))}
                        className="px-2.5 py-1 rounded-md bg-white border border-amber-300 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                      >
                        Check Existing Status
                      </button>
                    </div>
                  );
                })()}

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
                        {activeConstituencies.map((c) => (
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
                      trackingCode={lastSubmittedApp.trackingCode}
                      title={`${lastSubmittedApp.applicantName} (${lastSubmittedApp.category})`}
                      constituency={lastSubmittedApp.constituency}
                      stage={lastSubmittedApp.stage}
                      appCategory={lastSubmittedApp.category}
                      onOpenLiveDashboard={openLiveStatusDashboard}
                    />
                  )}
                </div>
              </form>
            </div>

            <div className="bg-slate-50 border border-bo rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-mu">
                After submitting, keep your printed QR verification pass or sign in to view your live status and watchlisted projects in <strong className="text-ink">My Dashboard</strong>.
              </span>
              {citizenAccount || currentUser ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className="px-3 py-1.5 rounded-lg bg-forest hover:bg-leaf text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  Open My Dashboard →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCitizenLoginModal(true)}
                  className="px-3 py-1.5 rounded-lg border border-bo bg-white hover:bg-slate-100 text-ink font-semibold cursor-pointer whitespace-nowrap"
                >
                  Citizen Sign In →
                </button>
              )}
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
              activeTab={(adminSubTab === 'inbox' ? 'support' : adminSubTab) as AdminWorkflowTabId}
              tabCounts={adminTabIncoming.counts}
              onNavigateTab={(t) => setAdminSubTab(t)}
            />

            {/* Grouped Admin Workspace Clusters (Unified Inbox + 4 Focused Clusters) */}
            {(() => {
              const isNationalAdmin = currentUser.role === 'Admin' && !currentUser.constituency;
              const WORKSPACE_CLUSTERS = [
                {
                  id: 'oversight' as const,
                  label: 'Oversight & Audit',
                  tabs: isNationalAdmin
                    ? (['flagged', 'reports', 'logs', 'access'] as const)
                    : (['flagged', 'reports', 'logs'] as const),
                  badge: flaggedAuditRows.length + reports.filter((r) => r.status !== 'Closed').length,
                },
                {
                  id: 'intake' as const,
                  label: 'Citizen Intake & Wards',
                  tabs: ['requests', 'support', 'announcements', 'constituencies'] as const,
                  badge: adminTabIncoming.counts.requests + adminTabIncoming.counts.support,
                },
                {
                  id: 'engineering' as const,
                  label: 'Appraisals, Tenders & IPCs',
                  tabs: ['wdc_appraisals', 'tender_bids', 'contracts_ipc', 'projects'] as const,
                  badge: adminTabIncoming.counts.wdc_appraisals + adminTabIncoming.counts.tender_bids + adminTabIncoming.counts.contracts_ipc,
                },
                {
                  id: 'treasury' as const,
                  label: 'Treasury, Bursaries & Funds',
                  tabs: ['cashbook_vouchers', 'requisitions_suppliers', 'bursary_schedules', 'fund_loan_tracker', 'sep_queries', 'payments'] as const,
                  badge: adminTabIncoming.counts.cashbook_vouchers + adminTabIncoming.counts.requisitions_suppliers + adminTabIncoming.counts.bursary_schedules,
                },
              ];

              const activeCluster =
                WORKSPACE_CLUSTERS.find((cl) => (cl.tabs as readonly string[]).includes(adminSubTab)) || null;

              const renderSubTabBtn = (tabId: typeof adminSubTab) => {
                const isActive = adminSubTab === tabId;
                const badgeMap: Partial<Record<typeof adminSubTab, number>> = {
                  requests: adminTabIncoming.counts.requests > 0 ? adminTabIncoming.counts.requests : requests.length,
                  reports: reports.length,
                  flagged: flaggedAuditRows.length,
                  support: adminTabIncoming.counts.support > 0 ? adminTabIncoming.counts.support : applications.length,
                  fund_loan_tracker: adminTabIncoming.counts.fund_loan_tracker,
                  wdc_appraisals: adminTabIncoming.counts.wdc_appraisals,
                  contracts_ipc: adminTabIncoming.counts.contracts_ipc,
                  tender_bids: adminTabIncoming.counts.tender_bids > 0 ? adminTabIncoming.counts.tender_bids : tenderBids.length,
                  cashbook_vouchers: adminTabIncoming.counts.cashbook_vouchers,
                  requisitions_suppliers: adminTabIncoming.counts.requisitions_suppliers,
                  bursary_schedules: adminTabIncoming.counts.bursary_schedules,
                  announcements: activeAnnouncements.length,
                };
                const labelMap: Record<typeof adminSubTab, string> = {
                  inbox: 'Action Inbox',
                  projects: 'Projects & Registry',
                  requests: 'Citizen Requests',
                  reports: 'Misuse Reports (ACC)',
                  flagged: 'Flagged Audit',
                  support: 'Support Apps',
                  fund_loan_tracker: 'Fund & Loan Tracking',
                  wdc_appraisals: 'WDC & Appraisals',
                  contracts_ipc: 'Contracts & IPCs',
                  tender_bids: 'Tender Bids',
                  cashbook_vouchers: 'CDF Cashbook & Vouchers',
                  sep_queries: 'SEP & Data Queries',
                  requisitions_suppliers: 'Requisitions & Suppliers',
                  bursary_schedules: 'Bursary Schedules',
                  announcements: 'Announcements',
                  constituencies: 'Constituencies',
                  payments: 'Payment Gateways',
                  logs: 'Live Feed',
                  access: 'Access Control',
                };
                const count = badgeMap[tabId];
                return (
                  <button
                    key={tabId}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setAdminSubTab(tabId)}
                    className={`min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0 active:bg-slate-100 ${
                      isActive
                        ? 'border-forest text-forest bg-forest/5'
                        : 'border-transparent text-mu hover:text-ink hover:bg-bg/40'
                    }`}
                  >
                    <span>{labelMap[tabId]}</span>
                    {typeof count === 'number' && count > 0 && (
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded tabular-nums ${
                          isActive ? 'bg-forest text-white' : 'bg-slate-100 text-ink'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              };

              return (
                <div className="bg-white border border-bo rounded-xl overflow-hidden">
                  {/* Primary Workspace Selector: Unified Action Inbox + 4 Clusters */}
                  <div className="px-3 py-2.5 bg-slate-50/70 border-b border-bo flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="admin-inbox-btn"
                      onClick={() => setAdminSubTab('inbox')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        adminSubTab === 'inbox'
                          ? 'bg-forest text-white'
                          : 'bg-white border border-bo text-ink hover:bg-slate-100'
                      }`}
                    >
                      <Inbox className="w-3.5 h-3.5 shrink-0" />
                      <span>Action Inbox</span>
                      <span
                        className={`font-mono text-[10px] px-1.5 py-0.5 rounded tabular-nums ${
                          adminSubTab === 'inbox' ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {unifiedActionInboxItems.length}
                      </span>
                    </button>

                    <span className="h-5 w-px bg-bo hidden sm:inline-block" aria-hidden="true" />

                    {WORKSPACE_CLUSTERS.map((cl) => {
                      const clusterActive = activeCluster?.id === cl.id;
                      return (
                        <button
                          key={cl.id}
                          type="button"
                          onClick={() => setAdminSubTab(cl.tabs[0])}
                          className={`px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                            clusterActive
                              ? 'bg-slate-900 text-white font-semibold'
                              : 'bg-white border border-bo text-mu hover:text-ink hover:bg-slate-100'
                          }`}
                        >
                          <span>{cl.label}</span>
                          {cl.badge > 0 && (
                            <span
                              className={`font-mono text-[10px] px-1.5 py-0.5 rounded tabular-nums ${
                                clusterActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-ink'
                              }`}
                            >
                              {cl.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Contextual Cluster Sub-Tab Rail (only 3-6 relevant tabs shown at once) */}
                  {activeCluster && (
                    <div
                      role="tablist"
                      aria-label={`${activeCluster.label} sub-tabs`}
                      onKeyDown={handleTabRailKeyDown}
                      className="px-2 sm:px-3 flex overflow-x-auto md:flex-wrap tab-scrollbar border-b border-bo gap-1 bg-white overscroll-x-contain"
                    >
                      {activeCluster.tabs.map((tabId) => renderSubTabBtn(tabId))}
                    </div>
                  )}
                </div>
              );
            })()}

            <AdminProgressDispatchBanner
              dispatch={adminProgressDispatch}
              activeTabId={adminSubTab as AdminProgressTabId}
              onNavigateTab={(tabId, focusTargetId) => {
                if (focusTargetId && tabId === 'cashbook_vouchers') {
                  setFocusedVoucherId(focusTargetId);
                } else if (focusTargetId && tabId === 'fund_loan_tracker') {
                  setFocusedTrackerId(focusTargetId);
                }
                setAdminSubTab(tabId);
              }}
              onDismiss={() => setAdminProgressDispatch(null)}
            />

            {/* TAB CONTENT: UNIFIED OFFICER ACTION INBOX */}
            {adminSubTab === 'inbox' && (
              <UnifiedActionInbox
                items={unifiedActionInboxItems}
                statutoryAlerts={statutoryComplianceAlerts}
                scopeLabel={constScope || 'National CDF Registry'}
                onInspectItem={handleInspectInboxItem}
                onOpenAdminSubTab={(sub) => setAdminSubTab(sub)}
              />
            )}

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
                    buildMergedSupportTrackers(
                      applications,
                      requests,
                      dbIcdfmisSupportTrackers,
                      true,
                      toDeletedIdSet(deletedRecordsMap.support_trackers)
                    ),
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
                  onOpenLiveDashboard={openLiveStatusDashboard}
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
                  announcements={activeAnnouncements}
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
                  onOpenLiveDashboard={openLiveStatusDashboard}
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
                  constituencies={constScope ? activeConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : activeConstituencies}
                  requisitions={filterIcdfmisByScope(
                    filterOutDeleted(
                      mergeTenderRequisitions(
                        mergeSystematicRequisitions(
                          dbIcdfmisRequisitions,
                          buildDefaultRequisitions(projects, applications),
                          applications,
                          requests,
                          activeConstituencies,
                          toDeletedIdSet(deletedRecordsMap.requisitions)
                        ),
                        tenderBids,
                        activeAnnouncements,
                        activeConstituencies,
                        toDeletedIdSet(deletedRecordsMap.requisitions)
                      ),
                      deletedRecordsMap.requisitions
                    ),
                    constScope
                  )}
                  suppliers={filterIcdfmisByScope(
                    filterOutDeleted(
                      mergeTenderSuppliers(
                        dbIcdfmisSuppliers.length > 0 ? dbIcdfmisSuppliers : buildDefaultSuppliers(projects),
                        tenderBids,
                        activeAnnouncements,
                        activeConstituencies,
                        toDeletedIdSet(deletedRecordsMap.suppliers)
                      ),
                      deletedRecordsMap.suppliers
                    ),
                    constScope
                  )}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onSaveRequisition={handleSaveIcdfmisRequisition}
                  onDeleteRequisition={handleDeleteIcdfmisRequisition}
                  onSaveSupplier={handleSaveIcdfmisSupplier}
                  onDeleteSupplier={handleDeleteIcdfmisSupplier}
                  onOpenCashbook={(targetVoucherId) =>
                    handleOpenCashbookFromModule('requisitions_suppliers', targetVoucherId)
                  }
                  onReviewLinkedItem={openDepartmentReviewById}
                  onReviewModuleRecord={(rec) => setReviewingModuleRecord(rec)}
                  onOpenLiveDashboard={openLiveStatusDashboard}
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
                  constituencies={constScope ? activeConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : activeConstituencies}
                  schedules={filterIcdfmisByScope(
                    filterOutDeleted(
                      mergeSystematicBursaries(
                        dbIcdfmisBursaries,
                        buildDefaultBursarySchedules(applications),
                        applications,
                        activeConstituencies,
                        toDeletedIdSet(deletedRecordsMap.bursaries)
                      ),
                      deletedRecordsMap.bursaries
                    ),
                    constScope
                  )}
                  zmw={zmw}
                  onSaveSchedule={handleSaveIcdfmisBursary}
                  onDeleteSchedule={handleDeleteIcdfmisBursary}
                  onReviewLinkedItem={openDepartmentReviewById}
                  onReviewModuleRecord={(rec) => setReviewingModuleRecord(rec)}
                  onOpenCashbook={(targetVoucherId) =>
                    handleOpenCashbookFromModule('bursary_schedules', targetVoucherId)
                  }
                  onOpenLiveDashboard={openLiveStatusDashboard}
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
                  constituencies={constScope ? activeConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : activeConstituencies}
                  projects={projects}
                  applications={applications}
                  requests={requests}
                  tenderBids={tenderBids}
                  appraisals={filterIcdfmisByScope(
                    filterOutDeleted(
                      mergeTenderAppraisals(
                        mergeSystematicAppraisals(
                          dbIcdfmisAppraisals,
                          buildDefaultAppraisals(projects, applications, requests),
                          applications,
                          requests,
                          activeConstituencies,
                          toDeletedIdSet(deletedRecordsMap.appraisals)
                        ),
                        tenderBids,
                        activeAnnouncements,
                        activeConstituencies,
                        toDeletedIdSet(deletedRecordsMap.appraisals)
                      ),
                      deletedRecordsMap.appraisals
                    ),
                    constScope
                  )}
                  committees={filterIcdfmisByScope(
                    filterOutDeleted<WdcCommittee>(
                      dbIcdfmisCommittees.length > 0 ? dbIcdfmisCommittees : buildDefaultWdcCommittees(activeConstituencies),
                      deletedRecordsMap.committees
                    ),
                    constScope
                  )}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onSaveAppraisal={handleSaveIcdfmisAppraisal}
                  onDeleteAppraisal={handleDeleteIcdfmisAppraisal}
                  onSaveCommittee={handleSaveIcdfmisCommittee}
                  onDeleteCommittee={handleDeleteIcdfmisCommittee}
                  onReviewLinkedItem={openDepartmentReviewById}
                  onReviewModuleRecord={(rec) => setReviewingModuleRecord(rec)}
                  onOpenLiveDashboard={openLiveStatusDashboard}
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
                    filterOutDeleted(
                      mergeTenderContracts(
                        mergeSystematicContracts(
                          dbIcdfmisContracts,
                          buildDefaultContractsFromProjects(projects),
                          requests,
                          activeConstituencies,
                          toDeletedIdSet(deletedRecordsMap.contracts)
                        ),
                        tenderBids,
                        activeAnnouncements,
                        activeConstituencies,
                        projects,
                        toDeletedIdSet(deletedRecordsMap.contracts)
                      ),
                      deletedRecordsMap.contracts
                    ),
                    constScope
                  )}
                  zmw={zmw}
                  onSaveContract={handleSaveIcdfmisContract}
                  onDeleteContract={handleDeleteIcdfmisContract}
                  onReviewLinkedItem={openDepartmentReviewById}
                  onReviewModuleRecord={(rec) => setReviewingModuleRecord(rec)}
                  onOpenCashbook={(targetVoucherId) =>
                    handleOpenCashbookFromModule('contracts_ipc', targetVoucherId)
                  }
                  onOpenGeoProofUpload={(projectId) => {
                    const matched =
                      allProjects.find((p) => p.id === projectId) ||
                      projects.find((p) => p.id === projectId);
                    if (matched) {
                      setEditingAdminProject(matched);
                    } else {
                      showToast(`Project ${projectId} could not be opened — open Projects & Registry to add photo proof.`, 'info');
                    }
                  }}
                  onOpenLiveDashboard={openLiveStatusDashboard}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS CDF CASHBOOK & PAYMENT VOUCHERS */}
            {adminSubTab === 'cashbook_vouchers' && (
              <div className="space-y-5">
                <MacroTreasurySplitPanel
                  constituencies={constScope ? activeConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : activeConstituencies}
                  vouchers={filterIcdfmisByScope(
                    filterOutDeleted<CashbookVoucherRecord>(dbIcdfmisVouchers, deletedRecordsMap.vouchers),
                    constScope
                  )}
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
                  constituencies={constScope ? activeConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : activeConstituencies}
                  projects={projects}
                  applications={applications}
                  requests={requests}
                  tenderBids={tenderBids}
                  focusedVoucherId={focusedVoucherId}
                  onClearFocusedVoucher={() => setFocusedVoucherId(null)}
                  vouchers={filterIcdfmisByScope(
                    filterOutDeleted(
                      mergeTenderVouchers(
                        mergeSystematicVouchers(
                          dbIcdfmisVouchers,
                          applications,
                          requests,
                          activeConstituencies,
                          toDeletedIdSet(deletedRecordsMap.vouchers)
                        ),
                        tenderBids,
                        activeAnnouncements,
                        activeConstituencies,
                        toDeletedIdSet(deletedRecordsMap.vouchers)
                      ),
                      deletedRecordsMap.vouchers
                    ),
                    constScope
                  )}
                  currentUserName={currentUser.name}
                  zmw={zmw}
                  onSaveVoucher={handleSaveIcdfmisVoucher}
                  onExecuteTreasuryGate={handleExecuteTreasuryGate}
                  onDeleteVoucher={handleDeleteIcdfmisVoucher}
                  onNavigateAdminTab={(tabId, focusTargetId) => {
                    if (focusTargetId && tabId === 'fund_loan_tracker') {
                      setFocusedTrackerId(focusTargetId);
                    }
                    setAdminSubTab(tabId);
                    notifyAdminProgress({
                      actionLabel: 'Opened Downstream Registry',
                      itemLabel: focusTargetId || 'Disbursed Record',
                      fromTabId: 'cashbook_vouchers',
                      destinationTabId: tabId,
                      statusChange: 'Tracking Active',
                      whatIsNext: 'Verify beneficiary utilization, school receipts, or project milestone delivery.',
                      ...(focusTargetId ? { focusTargetId } : {}),
                    });
                  }}
                  onOpenLiveDashboard={openLiveStatusDashboard}
                />
              </div>
            )}

            {/* TAB CONTENT: GRZ iCDFMIS MONITORING SEP & DATA QUERIES */}
            {adminSubTab === 'sep_queries' && (
              <IcdfmisSepDataQueriesPanel
                constScope={constScope}
                constituencies={constScope ? activeConstituencies.filter((c) => normalizeConstituencyKey(c.name) === normalizeConstituencyKey(constScope)) : activeConstituencies}
                projects={projects}
                applications={applications}
                requests={requests}
                tenderBids={tenderBids}
                committees={filterIcdfmisByScope(
                  filterOutDeleted<WdcCommittee>(
                    dbIcdfmisCommittees.length > 0 ? dbIcdfmisCommittees : buildDefaultWdcCommittees(activeConstituencies),
                    deletedRecordsMap.committees
                  ),
                  constScope
                )}
                vouchers={filterIcdfmisByScope(
                  filterOutDeleted(
                    mergeTenderVouchers(
                      mergeSystematicVouchers(
                        dbIcdfmisVouchers,
                        applications,
                        requests,
                        activeConstituencies,
                        toDeletedIdSet(deletedRecordsMap.vouchers)
                      ),
                      tenderBids,
                      activeAnnouncements,
                      activeConstituencies,
                      toDeletedIdSet(deletedRecordsMap.vouchers)
                    ),
                    deletedRecordsMap.vouchers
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
                                  <QrTrackingModalTrigger
                                    refId={p.id}
                                    trackingCode={getRecordTrackingCode(p.id, p.trackingCode)}
                                    kindLabel="CDF Registry Project"
                                    title={p.name}
                                    constituency={p.constituency}
                                    status={p.status}
                                    onOpenLiveDashboard={openLiveStatusDashboard}
                                  />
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
                            const found = activeConstituencies.find((c) => c.name === val);
                            if (found) {
                              setNewProjMp(found.mp);
                            }
                          }}
                          className="w-full px-3 py-2 border border-bo rounded-xl text-xs focus:outline-none bg-white"
                        >
                          {activeConstituencies.map((c) => (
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
              const q = adminReqSearch.trim();
              const { activeQueue, approved, deleted } = partitionAdminRequests(requests, deletedRequests);

              const folderItems =
                adminReqFolder === 'approved'
                  ? approved
                  : adminReqFolder === 'active'
                    ? activeQueue
                    : [];

              const filteredAdminRequests = [...folderItems]
                .filter((r) => {
                  const matchesStatus =
                    adminReqFolder !== 'active' ||
                    adminReqStatusFilter === 'ALL' ||
                    adminReqStatusFilter === 'Approved' ||
                    r.status === adminReqStatusFilter;
                  const matchesQuery =
                    !q ||
                    matchesRecordSearch(q, {
                      id: r.id,
                      trackingCode: getRecordTrackingCode(r.id, r.trackingCode),
                      extraIds: [r.linkedProjectId],
                      phone: r.submitterContact,
                      email: r.submitterEmail,
                      textFields: [r.name, r.constituency, r.submitterName, r.desc],
                    });
                  return matchesStatus && matchesQuery;
                })
                .sort((a, b) =>
                  requestSortMode === 'votes'
                    ? (b.votes || 0) - (a.votes || 0)
                    : (b.date || '').localeCompare(a.date || '')
                );

              const filteredDeletedRequests = deleted.filter((d) => {
                if (!q) return true;
                return matchesRecordSearch(q, {
                  id: d.id,
                  trackingCode: getRecordTrackingCode(d.id, d.trackingCode),
                  extraIds: [d.linkedProjectId],
                  phone: d.submitterContact,
                  email: d.submitterEmail,
                  textFields: [d.name, d.constituency, d.submitterName, d.deletedBy, d.deletionReason],
                });
              });

              return (
                <div className="space-y-5">
                  <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                        <span>✉️ Intake &amp; Email Decision Desk</span>
                        <span className="text-[11px] font-mono text-amber-900 tabular-nums">
                          {adminTabIncoming.counts.requests} awaiting screening · {approved.length} approved · {deleted.length} deleted
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        Review citizen infrastructure proposals and email an <strong>Approved</strong>, <strong>Under Review</strong>, or <strong>Rejected</strong> decision. Approved proposals move into the <strong>Approved</strong> sub-tab and enter <strong>WDC &amp; Appraisals</strong>. Deleting a request archives it in the <strong>Deleted</strong> sub-tab without deleting downstream projects or departmental records.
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
                            <span className="text-xs font-medium text-amber-800">
                              · {constScope} scope
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-mu mt-0.5">
                          Active proposals stay in the inbox until approved or archived; Approved and Deleted have dedicated small tabs below.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Segmented Folder Tabs: Active Queue | Approved | Deleted */}
                        <div
                          className="inline-flex bg-slate-100 border border-bo rounded-xl p-1 text-xs"
                          role="tablist"
                          aria-label="Admin Citizen Request Folders"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={adminReqFolder === 'active'}
                            onClick={() => {
                              setAdminReqFolder('active');
                              if (adminReqStatusFilter === 'Approved') setAdminReqStatusFilter('ALL');
                            }}
                            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                              adminReqFolder === 'active'
                                ? 'bg-white shadow-sm text-ink'
                                : 'text-mu hover:text-ink'
                            }`}
                          >
                            Active Queue ({activeQueue.length})
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={adminReqFolder === 'approved'}
                            onClick={() => setAdminReqFolder('approved')}
                            data-testid="admin-requests-approved-tab"
                            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                              adminReqFolder === 'approved'
                                ? 'bg-white shadow-sm text-emerald-800'
                                : 'text-mu hover:text-ink'
                            }`}
                          >
                            Approved ({approved.length})
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={adminReqFolder === 'deleted'}
                            onClick={() => setAdminReqFolder('deleted')}
                            data-testid="admin-requests-deleted-tab"
                            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                              adminReqFolder === 'deleted'
                                ? 'bg-white shadow-sm text-red-700'
                                : 'text-mu hover:text-ink'
                            }`}
                          >
                            Deleted ({deleted.length})
                          </button>
                        </div>

                        {adminReqFolder !== 'deleted' && (
                          <div className="inline-flex bg-bg border border-bo rounded-xl p-1 text-xs">
                            <button
                              type="button"
                              onClick={() => setRequestSortMode('votes')}
                              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                                requestSortMode === 'votes' ? 'bg-white shadow-sm text-ink' : 'text-mu'
                              }`}
                            >
                              👍 Most Supported
                            </button>
                            <button
                              type="button"
                              onClick={() => setRequestSortMode('date')}
                              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                                requestSortMode === 'date' ? 'bg-white shadow-sm text-ink' : 'text-mu'
                              }`}
                            >
                              🕒 Newest
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* KPI Summary Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                      {([
                        {
                          key: 'ALL',
                          folder: 'active',
                          label: 'Open Queue',
                          count: activeQueue.length,
                          color: 'text-ink border-bo bg-slate-50/70',
                          isActive: adminReqFolder === 'active' && adminReqStatusFilter === 'ALL',
                        },
                        {
                          key: 'Pending',
                          folder: 'active',
                          label: 'Pending',
                          count: activeQueue.filter((r) => r.status === 'Pending').length,
                          color: 'text-amber-800 border-amber-200 bg-amber-50/60',
                          isActive: adminReqFolder === 'active' && adminReqStatusFilter === 'Pending',
                        },
                        {
                          key: 'Under Review',
                          folder: 'active',
                          label: 'Under Review',
                          count: activeQueue.filter((r) => r.status === 'Under Review').length,
                          color: 'text-sky-800 border-sky-200 bg-sky-50/60',
                          isActive: adminReqFolder === 'active' && adminReqStatusFilter === 'Under Review',
                        },
                        {
                          key: 'Approved',
                          folder: 'approved',
                          label: 'Approved',
                          count: approved.length,
                          color: 'text-emerald-800 border-emerald-200 bg-emerald-50/60',
                          isActive: adminReqFolder === 'approved',
                        },
                        {
                          key: 'Deleted',
                          folder: 'deleted',
                          label: 'Deleted Archive',
                          count: deleted.length,
                          color: 'text-red-800 border-red-200 bg-red-50/60',
                          isActive: adminReqFolder === 'deleted',
                        },
                      ] as const).map((kpi) => (
                        <button
                          key={kpi.key}
                          type="button"
                          onClick={() => {
                            setAdminReqFolder(kpi.folder);
                            if (kpi.folder === 'active') {
                              setAdminReqStatusFilter(kpi.key as 'ALL' | 'Pending' | 'Under Review');
                            }
                          }}
                          className={`rounded-xl border p-2.5 cursor-pointer transition-all ${kpi.color} ${
                            kpi.isActive ? 'ring-2 ring-forest/40 shadow-sm' : 'opacity-85 hover:opacity-100'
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
                        placeholder={
                          adminReqFolder === 'deleted'
                            ? 'Search deleted requests by name, ID, constituency, or admin...'
                            : 'Search by project name, request ID, constituency, submitter, or description...'
                        }
                        value={adminReqSearch}
                        onChange={(e) => setAdminReqSearch(e.target.value)}
                        className="flex-1 px-3.5 py-2 border border-bo rounded-xl text-xs bg-white focus:outline-none focus:border-forest"
                      />
                      {(adminReqSearch || (adminReqFolder === 'active' && adminReqStatusFilter !== 'ALL')) && (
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

                  {adminReqFolder === 'deleted' ? (
                    filteredDeletedRequests.length > 0 ? (
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="admin-deleted-requests-list">
                        {filteredDeletedRequests.map((d) => (
                          <div
                            key={d.id}
                            className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-3 flex flex-col justify-between"
                          >
                            <div className="space-y-2.5">
                              <div className="flex justify-between items-start gap-3">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mu mb-1">
                                    <QrTrackingModalTrigger
                                      refId={d.id}
                                      trackingCode={getRecordTrackingCode(d.id, d.trackingCode)}
                                      kindLabel="Archived Project Request"
                                      title={d.name}
                                      constituency={d.constituency}
                                      status={d.status}
                                      submittedDate={d.date}
                                      onOpenLiveDashboard={openLiveStatusDashboard}
                                    />
                                    <span className="font-mono font-bold text-ink">{d.id}</span>
                                    <span>·</span>
                                    <span className="font-semibold text-forest">{d.constituency}</span>
                                    {d.sector && (
                                      <>
                                        <span>·</span>
                                        <span>{d.sector}</span>
                                      </>
                                    )}
                                    <span>·</span>
                                    <span>Filed {d.date}</span>
                                  </div>
                                  <h4 className="font-serif font-bold text-base text-ink leading-snug">{d.name}</h4>
                                  <p className="text-[11px] text-mu mt-1">
                                    {d.submitterName ? `Submitted by ${d.submitterName}` : 'Citizen proposal'}
                                    {d.cost ? ` · Est. Budget: ${zmw(Number(d.cost))}` : ''}
                                    {` · Prior status: ${d.status}`}
                                  </p>
                                </div>
                                <span className="text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200 shrink-0">
                                  Deleted
                                </span>
                              </div>

                              {d.desc && (
                                <p className="text-xs text-ink leading-relaxed bg-slate-50/70 border border-bo/60 rounded-xl p-3">
                                  {d.desc}
                                </p>
                              )}

                              <div className="bg-slate-50 border border-bo rounded-xl px-3 py-2 text-[11px] space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-mu">
                                  <span>
                                    Archived by <strong className="text-ink">{d.deletedBy}</strong>
                                  </span>
                                  <span className="font-mono tabular-nums">{d.deletedAt.slice(0, 10)}</span>
                                </div>
                                {d.deletionReason && (
                                  <p className="text-ink">
                                    <strong>Note:</strong> {d.deletionReason}
                                  </p>
                                )}
                                <p className={d.hadDownstreamRecords ? 'text-emerald-800 font-medium' : 'text-mu'}>
                                  {d.hadDownstreamRecords
                                    ? 'Downstream Projects, Constituencies & departmental records were preserved intact.'
                                    : 'Intake record archived in deleted_requests collection.'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-bo/60">
                              <button
                                type="button"
                                onClick={() => handleRestoreDeletedRequest(d.id)}
                                className="inline-flex items-center gap-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Restore to Requests
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePurgeDeletedRequest(d.id)}
                                className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors ml-auto whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Purge Permanently
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="bg-white border border-bo rounded-2xl p-10 text-center text-xs text-mu">
                        {deleted.length === 0
                          ? 'No citizen requests have been deleted. Deleted proposals move here without affecting Projects or departmental tabs.'
                          : 'No deleted requests match your search query.'}
                      </div>
                    )
                  ) : filteredAdminRequests.length > 0 ? (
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
                                  <QrTrackingModalTrigger
                                    refId={r.id}
                                    trackingCode={getRecordTrackingCode(r.id, r.trackingCode)}
                                    kindLabel="Project Request"
                                    title={r.name}
                                    constituency={r.constituency}
                                    status={r.status}
                                    stageLabel={reqStage}
                                    submittedDate={r.date}
                                    onOpenLiveDashboard={openLiveStatusDashboard}
                                  />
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
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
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
                                <span className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-md ${
                                  r.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' :
                                  r.status === 'Rejected' ? 'bg-red-100 text-red-800' :
                                  r.status === 'Under Review' ? 'bg-blue-100 text-blue-800' :
                                  'bg-amber-100 text-amber-800'
                                }`}>{r.status}</span>
                                <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-mu">
                                  <span className="text-emerald-800 font-semibold">👍 {r.votes || 0}</span>
                                  <span>·</span>
                                  <span className="text-red-700 font-semibold">👎 {r.rejects || 0}</span>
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
                                    Current Stage: <strong className="text-forest">{reqStage}</strong> · Desk:{' '}
                                    <strong className="text-ink">{reqRoute.currentTab.label}</strong>
                                  </>
                                )}
                              </span>
                              {r.linkedProjectId && (
                                <span className="text-[10px] font-mono font-semibold text-forest">
                                  Project {r.linkedProjectId}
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
                              placeholder="Optional note (emailed on decision, or saved as archive reason on Delete)..."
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
                              {r.status !== 'Approved' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateReqStatus(r.id, 'Approved', noteValue)}
                                  className="bg-emerald-100 hover:bg-emerald-200 disabled:opacity-50 text-emerald-800 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                >
                                  {isBusy ? 'Sending...' : '✉️ Approve & Email'}
                                </button>
                              )}
                              {r.status !== 'Under Review' && r.status !== 'Approved' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateReqStatus(r.id, 'Under Review', noteValue)}
                                  className="bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-700 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                >
                                  🔍 Under Review &amp; Email
                                </button>
                              )}
                              {r.status !== 'Rejected' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateReqStatus(r.id, 'Rejected', noteValue)}
                                  className="bg-red-100 hover:bg-red-200 disabled:opacity-50 text-red-800 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                                >
                                  ❌ Reject &amp; Email
                                </button>
                              )}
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
                                title="Archive to Deleted tab without removing downstream Projects or departmental records"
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
                      {adminReqFolder === 'approved'
                        ? approved.length === 0
                          ? 'No citizen requests have been approved yet. Approve a request from Active Queue to move it here.'
                          : 'No approved requests match your search query.'
                        : activeQueue.length === 0
                          ? 'All pending requests have been screened — check the Approved or Deleted sub-tabs.'
                          : 'No citizen requests match the current search or status filter.'}
                    </div>
                  )}

                  <StageMovementTable
                    requests={requests}
                    applications={applications}
                    vouchers={filterIcdfmisByScope(
                      filterOutDeleted(
                        mergeTenderVouchers(
                          mergeSystematicVouchers(
                            dbIcdfmisVouchers,
                            applications,
                            requests,
                            activeConstituencies,
                            toDeletedIdSet(deletedRecordsMap.vouchers)
                          ),
                          tenderBids,
                          activeAnnouncements,
                          activeConstituencies,
                          toDeletedIdSet(deletedRecordsMap.vouchers)
                        ),
                        deletedRecordsMap.vouchers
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
              const q = adminRepSearch.trim();
              const filteredAdminReports = [...reports]
                .filter((r) => {
                  const matchesStatus = adminRepStatusFilter === 'ALL' || r.status === adminRepStatusFilter;
                  const matchesAcc = !adminRepAccOnly || Boolean(r.acc);
                  const matchesQuery =
                    !q ||
                    matchesRecordSearch(q, {
                      id: r.id,
                      trackingCode: getRecordTrackingCode(r.id, r.trackingCode),
                      phone: r.contact,
                      email: r.email,
                      textFields: [r.type, r.constituency, r.proj, r.desc],
                    });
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
                                  onClick={() =>
                                    setInspectedAdminConstName((prev) =>
                                      prev && normalizeConstituencyKey(prev) === normalizeConstituencyKey(c.name)
                                        ? null
                                        : c.name
                                    )
                                  }
                                  className={`px-2 py-1 rounded-lg font-semibold text-[10px] cursor-pointer ${
                                    inspectedAdminConstName &&
                                    normalizeConstituencyKey(inspectedAdminConstName) === normalizeConstituencyKey(c.name)
                                      ? 'bg-emerald-700 text-white'
                                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  }`}
                                >
                                  Projects ({cm.projectsCount})
                                </button>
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

                  {inspectedAdminConstName && (() => {
                    const targetKey = normalizeConstituencyKey(inspectedAdminConstName);
                    const inspectedProjects = projects.filter(
                      (p) => normalizeConstituencyKey(p.constituency) === targetKey
                    );
                    return (
                      <div
                        data-testid="admin-constituency-projects-panel"
                        className="border-t border-bo pt-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="font-serif font-bold text-sm text-ink">
                              Linked CDF Projects in {inspectedAdminConstName} ({inspectedProjects.length})
                            </h4>
                            <p className="text-[11px] text-mu">
                              Synchronized live with Projects &amp; Registry and citizen Constituencies view.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedConstName(inspectedAdminConstName);
                                setActiveTab('constituencies');
                              }}
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Open Public Constituency View →
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectedAdminConstName(null)}
                              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Close
                            </button>
                          </div>
                        </div>
                        {inspectedProjects.length > 0 ? (
                          <div className="divide-y divide-bo border border-bo rounded-xl max-h-[260px] overflow-y-auto bg-slate-50/40">
                            {inspectedProjects.map((p) => {
                              const pm = calculateProjectMetrics(p);
                              return (
                                <div
                                  key={p.id}
                                  className="p-3 flex flex-wrap items-center justify-between gap-2 hover:bg-white transition-colors"
                                >
                                  <div className="min-w-0 flex-grow">
                                    <div className="font-semibold text-xs text-ink truncate">
                                      {p.name} <span className="font-mono text-[10px] text-mu">({p.id})</span>
                                    </div>
                                    <div className="text-[11px] text-mu font-mono tabular-nums mt-0.5">
                                      {p.sector} · Budget {zmw(pm.budget)} · Used {zmw(pm.spent)} ({pm.utilizationPct.toFixed(1)}%) · {pm.transparencyPct}% transp
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className={`text-[10px] px-2 py-0.5 rounded-md ${sClass(p.status)}`}>
                                      {sLabel(p.status)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setEditingAdminProject(p)}
                                      className="bg-forest hover:bg-leaf text-white px-2.5 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                                    >
                                      Edit / Log Spend
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-mu italic">
                            No projects linked to {inspectedAdminConstName} yet.
                          </p>
                        )}
                      </div>
                    );
                  })()}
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

            {/* TAB CONTENT: ACCESS CONTROL (NATIONAL ADMIN ONLY) */}
            {adminSubTab === 'access' && currentUser.role === 'Admin' && !currentUser.constituency && (
              <AdminAccessControlPanel
                adminToken={adminAuthToken}
                currentUsername={currentUser.username}
                constituencies={activeConstituencies}
              />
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
                      {activePaymentMethods.length} Registered Channels
                    </span>
                  </div>

                  <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                    {activePaymentMethods.map((pm) => (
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
                {(() => {
                  const filteredAdminApps = adminAppSearch.trim()
                    ? applications.filter((app) =>
                        matchesRecordSearch(adminAppSearch, {
                          id: app.id,
                          trackingCode: getRecordTrackingCode(app.id, app.trackingCode),
                          nrc: app.nrc,
                          phone: app.contact,
                          email: app.email,
                          textFields: [app.applicantName, app.constituency, app.category, app.businessName, app.institution, app.purpose],
                        })
                      )
                    : applications;

                  return (
                <div className="bg-white border border-bo rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="border-b border-bo pb-3 flex flex-wrap justify-between items-center gap-2">
                    <h3 className="font-serif font-bold text-base text-ink">
                      🤝 Citizen Empowerment Submissions
                      {constScope && <span className="ml-2 text-[11px] font-normal text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded-full">📍 {constScope} only</span>}
                    </h3>
                    <span className="text-xs bg-slate-100 border border-bo text-ink px-3 py-1 rounded-full font-bold tabular-nums">
                      {filteredAdminApps.length} / {applications.length} Live
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={adminAppSearch}
                        onChange={(e) => setAdminAppSearch(e.target.value)}
                        placeholder="Search Tracking Code (TRK-APP-...), NRC, applicant name, phone, email, or constituency..."
                        className="w-full pl-8 pr-3 py-2 border border-bo rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none focus:border-forest"
                      />
                    </div>
                    {adminAppSearch && (
                      <button
                        type="button"
                        onClick={() => setAdminAppSearch('')}
                        className="px-3 py-2 border border-bo rounded-xl text-xs font-semibold text-mu hover:text-ink bg-slate-50 cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {filteredAdminApps.length > 0 ? (
                    <div className="space-y-4">
                      {filteredAdminApps.map((app) => {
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
                                  <QrTrackingModalTrigger
                                    refId={app.id}
                                    trackingCode={getRecordTrackingCode(app.id, app.trackingCode)}
                                    kindLabel="Support Application"
                                    title={`${app.category} — ${app.applicantName}`}
                                    constituency={app.constituency}
                                    status={app.status}
                                    stageLabel={appStage}
                                    submittedDate={app.date}
                                    onOpenLiveDashboard={openLiveStatusDashboard}
                                  />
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
                    <p className="text-xs text-mu italic py-4 text-center">
                      {applications.length === 0
                        ? 'No applications logged in the system yet.'
                        : 'No support applications match that Tracking Code, NRC, name, or filter.'}
                    </p>
                  )}
                </div>
                  );
                })()}

                {/* Expanded Detailed Application Review Panel */}
                {selectedApplication && (() => {
                  const selStage = resolveApplicationStage(selectedApplication);
                  const selRoute = getStageRouteDescriptor('application', selStage, selectedApplication.category);
                  const isSelBusy = appEmailBusyId === selectedApplication.id;
                  return (
                  <div className="bg-slate-50 border border-bo rounded-2xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bo pb-3">
                      <div>
                        <span className="text-[10px] text-indigo-700 font-bold uppercase tracking-wider">Reviewing Application Panel</span>
                        <h4 className="font-serif font-bold text-base text-ink">
                          Applicant ID: {selectedApplication.id} · {selectedApplication.applicantName}
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {selectedApplication.status !== 'Approved' && (
                          <button
                            type="button"
                            disabled={isSelBusy}
                            onClick={() =>
                              handleUpdateApplicationStatus(
                                selectedApplication.id,
                                'Approved',
                                appEmailNotes[selectedApplication.id]
                              )
                            }
                            className="bg-green-50 hover:bg-green-100 disabled:opacity-50 text-green-800 border border-green-200 text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                          >
                            ✉️ Approve &amp; Email
                          </button>
                        )}
                        {selectedApplication.status !== 'Rejected' && (
                          <button
                            type="button"
                            disabled={isSelBusy}
                            onClick={() =>
                              handleUpdateApplicationStatus(
                                selectedApplication.id,
                                'Rejected',
                                appEmailNotes[selectedApplication.id]
                              )
                            }
                            className="bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 border border-red-200 text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                          >
                            ❌ Reject &amp; Email
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openDepartmentReviewById(selectedApplication.id, 'Application')}
                          className="bg-forest hover:bg-leaf text-white text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                        >
                          Review &amp; Advance Stage →
                        </button>
                        {selRoute.currentTab.tabId !== 'support' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (selRoute.isFundingLanded) {
                                setFocusedTrackerId(selectedApplication.id);
                                setAdminSubTab('fund_loan_tracker');
                              } else {
                                setAdminSubTab(selRoute.currentTab.tabId);
                              }
                            }}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                          >
                            {selRoute.isFundingLanded ? '💰 Track Funds →' : `Open ${selRoute.currentTab.label} →`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedApplication(null)}
                          className="bg-white hover:bg-slate-100 border border-bo text-mu hover:text-ink text-xs font-semibold px-3 py-1.5 rounded-xl cursor-pointer"
                        >
                          Close Panel
                        </button>
                      </div>
                    </div>

                    <PipelineStageStepper
                      kind="application"
                      currentStage={selStage}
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
                  );
                })()}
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
                        {activeConstituencies.map((c) => (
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
      <footer className="bg-slate-900 text-slate-400 text-xs pt-10 pb-8 px-6 border-t border-slate-800">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-2">
              <h4 className="font-serif font-bold text-base text-white">Zambia CDF Tracker</h4>
              <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                Community Development Fund transparency, public intake, and accountability portal aligned with the CDF
                Act No. 11 of 2018 and Constitution (Amendment) Act No. 13 of 2025.
              </p>
              <p className="text-xs text-emerald-400 font-medium pt-1">
                Designed and developed by Lloyd Kabanda · © 2026
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <h5 className="text-xs font-semibold text-white">Portal Directory</h5>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => { setActiveTab('projects'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Projects Registry
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => { setActiveTab('constituencies'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Constituency Index
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => { setActiveTab('ward_meetings'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Ward Meetings
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => { setActiveTab('report'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    ACC Whistleblowing Protocol
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <h5 className="text-xs font-semibold text-white">Governance &amp; Policies</h5>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    data-testid="footer-developer-about-link"
                    onClick={() => setLegalModalSection('developer')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    About
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    data-testid="footer-about-link"
                    onClick={() => setLegalModalSection('about')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Ministry Mandate
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    data-testid="footer-terms-link"
                    onClick={() => setLegalModalSection('terms')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Terms &amp; Conditions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    data-testid="footer-cookies-link"
                    onClick={() => setLegalModalSection('cookies')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Cookie &amp; Storage Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    data-testid="footer-cookie-prefs-link"
                    onClick={() => setLegalModalSection('cookies')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Manage Cookie Preferences
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-[11px] text-slate-400">
            <span>
              Aligned with Ministry of Local Government &amp; Rural Development (MLGRD) · Data Protection Act No. 3 of 2021
            </span>
            <span className="font-mono text-slate-300">
              ACC Toll-Free: 0800 302 302 · SMS 4747
            </span>
          </div>
        </div>
      </footer>

      {/* SECURE SIGN IN MODAL (isolated component for instant keystroke response) */}
      {showLoginModal && (
        <AdminLoginModal
          constituencies={activeConstituencies}
          revocationNotice={authRevocationNotice}
          onDismissRevocationNotice={() => setAuthRevocationNotice(null)}
          onClose={() => {
            setShowLoginModal(false);
            setAuthRevocationNotice(null);
          }}
          onLoginSuccess={(systemUser, token, auditDescription, actorOverride, targetConst) => {
            setAuthRevocationNotice(null);
            setAdminAuthToken(token);
            setCurrentUser(systemUser);
            if (systemUser.role !== 'Admin' || systemUser.constituency) {
              setAdminSubTab((prev) => (prev === 'access' ? 'inbox' : prev));
            }
            logAdminAction('login', systemUser.username, systemUser.name, auditDescription, actorOverride, { constituency: targetConst });
            setShowLoginModal(false);
          }}
          onLogFailedLogin={(targetId, targetName, description, targetConst) => {
            logAdminAction('failed_login', targetId, targetName, description, 'Unknown (failed login)', { constituency: targetConst });
          }}
          onSwitchToCitizenLogin={() => {
            setAuthRevocationNotice(null);
            setShowLoginModal(false);
            setShowCitizenLoginModal(true);
          }}
        />
      )}

      {/* DYNAMIC PROJECT LEDGER MODAL (CITIZEN + ADMIN VIEW) */}
      {selectedProject && (() => {
        const liveProject = mergedAllProjects.find((item) => item.id === selectedProject.id) || selectedProject;
        return (
          <ProjectLedgerModal
            project={liveProject}
            mpName={getProjectMp(liveProject)}
            canAdminEdit={Boolean(currentUser && (!currentUser.constituency || currentUser.constituency === liveProject.constituency))}
            lowBandwidthMode={lowBandwidthMode}
            isWatched={watchlist.projectIds.includes(liveProject.id)}
            onToggleWatch={() => handleToggleWatchProject(liveProject.id)}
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
            onInspectConstituency={(constituencyName) => {
              setSelectedProject(null);
              setSelectedConstName(
                resolveCanonicalConstituencyName(constituencyName, activeConstituencies) ||
                  constituencyName
              );
              setActiveTab('constituencies');
            }}
            onOpenLiveDashboard={(code) => {
              setSelectedProject(null);
              openLiveStatusDashboard(code);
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
          announcements={activeAnnouncements}
          onRemoveConstituency={handleToggleWatchConstituency}
          onRemoveProject={handleToggleWatchProject}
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
          constituencies={activeConstituencies}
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
          onLoginSuccess={(account, token, methodDescription, uid) => {
            logAdminAction('login', account.email, account.name, methodDescription, `${account.name} (Citizen)`, { constituency: '' });
            setCitizenUid(uid || null);
            setCitizenAuthToken(token);
            setCitizenAccount(account);
            if (
              Array.isArray(account.watchlistConstituencies) ||
              Array.isArray(account.watchlistProjectIds)
            ) {
              setWatchlist((prev) => {
                const next = {
                  constituencies: Array.from(
                    new Set([...(account.watchlistConstituencies || []), ...prev.constituencies])
                  ),
                  projectIds: Array.from(
                    new Set([...(account.watchlistProjectIds || []), ...prev.projectIds])
                  ),
                };
                saveWatchlist(next);
                return next;
              });
            }
            setShowCitizenLoginModal(false);
            setActiveTab('dashboard');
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
          constituencyOptions={activeConstituencies.map((c) => c.name)}
          onClose={() => setActiveBidTender(null)}
          onSubmitBid={handleSubmitTenderBid}
          onOpenLiveDashboard={openLiveStatusDashboard}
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
          onReopenRecord={async () => {
            const actor = currentUser.name || currentUser.username || 'CDF Admin';
            const reopenNote = 'Re-opened from deferred/rejected queue for fresh departmental screening.';
            const reopenEntry: DepartmentalReviewEntry = {
              stage: 'Re-Opened',
              department: 'Department Review Desk',
              reviewedBy: actor,
              meetingOrRefNo: `REOPEN/${new Date().toISOString().split('T')[0]}`,
              checksCompleted: ['reopen_verified'],
              outcome: 'Approved & Advanced',
              remarks: reopenNote,
              reviewedAt: new Date().toISOString().split('T')[0],
            };
            if (reviewModalRecord.kind === 'application') {
              await handleTransitionApplicationStage(
                reviewModalRecord.data.id,
                SUPPORT_PIPELINE_STAGES[0],
                reopenNote,
                reopenEntry
              );
            } else if (reviewModalRecord.kind === 'request') {
              await handleTransitionRequestStage(
                reviewModalRecord.data.id,
                PROJECT_PIPELINE_STAGES[0],
                reopenNote,
                reopenEntry
              );
            } else {
              await handleTransitionTenderStage(
                reviewModalRecord.data.id,
                TENDER_PIPELINE_STAGES[0],
                reopenNote,
                reopenEntry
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
            notifyAdminProgress({
              actionLabel: 'Opened Treasury Release Desk',
              itemLabel: targetVoucherId,
              fromTabId: adminSubTab as AdminWorkflowTabId,
              destinationTabId: 'cashbook_vouchers',
              statusChange: '3-Gate Release Desk',
              whatIsNext: 'Complete Pre-Audit, Internal Audit, and Cashbook EFT settlement to release funds.',
              focusTargetId: targetVoucherId,
            });
          }}
          onNavigateAdminTab={(tabId) => {
            setAdminSubTab(tabId);
            notifyAdminProgress({
              actionLabel: 'Navigated to Department Desk',
              itemLabel: reviewModalRecord.data.id,
              fromTabId: adminSubTab as AdminWorkflowTabId,
              destinationTabId: tabId,
              statusChange: 'Active Queue',
              whatIsNext: 'Continue processing or monitoring this submission in the selected department.',
            });
          }}
          onClose={() => setReviewModalRecord(null)}
        />
      )}

      {reviewingModuleRecord && currentUser && (
        <IcdfmisRecordReviewModal
          record={reviewingModuleRecord}
          currentOfficerName={currentUser.name || currentUser.username || 'CDF Officer'}
          onClose={() => setReviewingModuleRecord(null)}
          onSubmitReview={handleSubmitModuleRecordReview}
          onNavigateTab={(tabId) => {
            setAdminSubTab(tabId);
            notifyAdminProgress({
              actionLabel: 'Switched Department View',
              itemLabel: reviewingModuleRecord.data.id,
              fromTabId: adminSubTab as AdminWorkflowTabId,
              destinationTabId: tabId,
              statusChange: 'Active Queue',
              whatIsNext: 'Complete next verification or Treasury Cashbook step in this department.',
            });
          }}
        />
      )}

      {legalModalSection && (
        <LegalInfoModal
          section={legalModalSection}
          onChangeSection={setLegalModalSection}
          onClose={() => setLegalModalSection(null)}
          onConsentSaved={() => setShowCookieBanner(false)}
          onOpenReportTab={() => {
            setActiveTab('report');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {showCookieBanner && !legalModalSection && (
        <CookieConsentBanner
          onResolved={() => setShowCookieBanner(false)}
          onOpenPolicy={() => setLegalModalSection('cookies')}
        />
      )}
    </div>
    </MotionConfig>
  );
}
