import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStageMovementRows,
  buildTreasuryGateArtifacts,
  canTransitionSequentially,
  getDepartmentReviewSpec,
  getNextTreasuryGate,
  validateDepartmentReviewSubmission,
  validateTreasuryGateSubmission,
} from './sequentialWorkflow';
import { Application, CashbookVoucherRecord, ProjectRequest } from '../types';
import { deriveIcdfmisCashbookAccounts } from './icdfmisEngine';
import type { ConstituencyInfo } from '../constituencies';

const SAMPLE_CONSTITUENCIES: ConstituencyInfo[] = [
  { name: 'Lusaka Central', province: 'Lusaka', mp: 'Hon. M. Sichone', allocated: 36100000, score: 85, party: 'UPND' },
];

test('canTransitionSequentially permits single-step progression and rejects stage skipping', () => {
  const okNext = canTransitionSequentially(
    'request',
    'CDFC & Field Approval',
    'PLGO Ratification & Procurement'
  );
  assert.equal(okNext.allowed, true);

  const skipCheck = canTransitionSequentially(
    'request',
    'CDFC & Field Approval',
    'Funding & Treasury Release'
  );
  assert.equal(skipCheck.allowed, false);
  assert.match(skipCheck.reason || '', /Sequential review required/i);

  const backwardsCheck = canTransitionSequentially(
    'application',
    'Funding Released',
    'CDFC & PLGO Approval'
  );
  assert.equal(backwardsCheck.allowed, false);

  const reopenCheck = canTransitionSequentially(
    'tender',
    'Rejected / Disqualified',
    'Bid Received & TPIN Screening'
  );
  assert.equal(reopenCheck.allowed, true);
});

test('validateDepartmentReviewSubmission requires ref number, all checklist items, and detailed remarks', () => {
  const spec = getDepartmentReviewSpec('request', 'CDFC & Field Approval');
  assert.equal(spec.nextStage, 'PLGO Ratification & Procurement');

  const missingResult = validateDepartmentReviewSubmission(spec, {
    reviewedBy: 'Eng. Mwamba',
    meetingOrRefNo: 'A1',
    checksCompleted: [spec.requiredChecks[0].id],
    remarks: 'short',
    outcome: 'Approved & Advanced',
  });
  assert.equal(missingResult.valid, false);
  assert.ok(missingResult.errors.length >= 3);

  const validResult = validateDepartmentReviewSubmission(spec, {
    reviewedBy: 'Eng. Mwamba',
    meetingOrRefNo: 'CDFC/APP/2026/042',
    checksCompleted: spec.requiredChecks.map((c) => c.id),
    remarks: 'Completed full site inspection, verified BOQ rates and WDC resolution.',
    outcome: 'Approved & Advanced',
  });
  assert.equal(validResult.valid, true);
});

test('3-Gate Treasury Fund Release validates every gate and posts paired Cashbook Payment without double counting', () => {
  const baseVoucher: CashbookVoucherRecord = {
    id: 'PV-APP-101',
    entryKind: 'Payment Voucher',
    voucherNo: 'PV-2026-0101',
    accountType: 'Empowerment Grant Account',
    constituency: 'Lusaka Central',
    district: 'LUSAKA',
    payeeOrSource: 'Chisomo Women Cooperative',
    particulars: 'Approved Grant requisition payout',
    amount: 40000,
    status: 'Pending CDFC',
    date: '2026-09-01',
    recordedBy: 'LA Finance',
  };

  // Gate 1: Accounts & Pre-Audit
  const g1 = getNextTreasuryGate(baseVoucher.status)!;
  assert.equal(g1.gateNumber, 1);
  const g1Fail = validateTreasuryGateSubmission(baseVoucher, g1, {
    officerName: 'Pre-Audit Clerk',
    refNo: '',
    notes: 'too short',
    checksCompleted: [],
    availableBalance: 500000,
  });
  assert.equal(g1Fail.valid, false);

  const g1Ok = validateTreasuryGateSubmission(baseVoucher, g1, {
    officerName: 'Pre-Audit Clerk',
    refNo: 'PA-2026-09',
    notes: 'Matched PV against PLGO requisition and verified co-op bank details.',
    checksCompleted: g1.requiredChecks.map((c) => c.id),
    availableBalance: 500000,
  });
  assert.equal(g1Ok.valid, true);
  const afterG1 = buildTreasuryGateArtifacts(baseVoucher, g1, {
    officerName: 'Pre-Audit Clerk',
    refNo: 'PA-2026-09',
    notes: 'Matched PV against PLGO requisition and verified co-op bank details.',
    checksCompleted: g1.requiredChecks.map((c) => c.id),
    availableBalance: 500000,
  }, '2026-09-02');
  assert.equal(afterG1.updatedVoucher.status, 'Audit Verified');
  assert.equal(afterG1.cashbookDebitEntry, undefined);

  // Gate 2: Internal Audit + Sub-account ceiling check
  const g2 = getNextTreasuryGate(afterG1.updatedVoucher.status)!;
  assert.equal(g2.gateNumber, 2);
  const ceilingFail = validateTreasuryGateSubmission(afterG1.updatedVoucher, g2, {
    officerName: 'Internal Auditor',
    refNo: 'IA-2026-14',
    notes: 'Checked duplicate NRCs and ceiling capacity.',
    checksCompleted: g2.requiredChecks.map((c) => c.id),
    availableBalance: 10000, // Less than 40000!
  });
  assert.equal(ceilingFail.valid, false);
  assert.match(ceilingFail.errors.join(' '), /Insufficient ceiling/i);

  const afterG2 = buildTreasuryGateArtifacts(afterG1.updatedVoucher, g2, {
    officerName: 'Internal Auditor',
    refNo: 'IA-2026-14',
    notes: 'Cleared duplicate NRC audit and confirmed statutory ceiling availability.',
    checksCompleted: g2.requiredChecks.map((c) => c.id),
    availableBalance: 500000,
  }, '2026-09-03');
  assert.equal(afterG2.updatedVoucher.status, 'LA Approved');

  // Gate 3: Mandatory Cashbook Entry + Dual Sign-Off
  const g3 = getNextTreasuryGate(afterG2.updatedVoucher.status)!;
  assert.equal(g3.gateNumber, 3);
  const g3MissingRef = validateTreasuryGateSubmission(afterG2.updatedVoucher, g3, {
    officerName: 'LA Treasurer',
    refNo: '',
    notes: 'Released via EFT',
    checksCompleted: g3.requiredChecks.map((c) => c.id),
    availableBalance: 500000,
    paymentChannel: 'Bank EFT',
    treasuryRefNo: '',
    cashbookFolio: '',
    confirmedAmount: 40000,
    laApproverName: 'Town Clerk',
    laApprovalRef: 'TC-99',
    dualSignOffConfirmed: true,
  });
  assert.equal(g3MissingRef.valid, false);

  const g3Input = {
    officerName: 'LA Treasurer',
    refNo: 'TC-99',
    notes: 'EFT settled to Chisomo Co-op Zanaco account under Folio CB-2026-F041.',
    checksCompleted: g3.requiredChecks.map((c) => c.id),
    availableBalance: 500000,
    paymentChannel: 'Bank EFT' as const,
    treasuryRefNo: 'EFT-ZNC-88412',
    cashbookFolio: 'CB-2026-F041',
    confirmedAmount: 40000,
    laApproverName: 'Town Clerk Banda',
    laApprovalRef: 'MIN-TC/2026/08',
    dualSignOffConfirmed: true,
  };
  const g3Valid = validateTreasuryGateSubmission(afterG2.updatedVoucher, g3, g3Input);
  assert.equal(g3Valid.valid, true);

  const afterG3 = buildTreasuryGateArtifacts(afterG2.updatedVoucher, g3, g3Input, '2026-09-04');
  assert.equal(afterG3.updatedVoucher.status, 'Paid');
  assert.equal(afterG3.updatedVoucher.linkedCashbookEntryId, 'CB-PAY-PV-APP-101');
  assert.ok(afterG3.cashbookDebitEntry);
  assert.equal(afterG3.cashbookDebitEntry!.entryKind, 'Cashbook Payment');
  assert.equal(afterG3.cashbookDebitEntry!.cashbookFolio, 'CB-2026-F041');
  assert.equal(afterG3.cashbookDebitEntry!.treasuryRefNo, 'EFT-ZNC-88412');

  // Verify deriveIcdfmisCashbookAccounts counts the K40,000 once (not K80,000!)
  const ledgersWithBoth = deriveIcdfmisCashbookAccounts(
    SAMPLE_CONSTITUENCIES,
    [],
    [],
    [afterG3.updatedVoucher, afterG3.cashbookDebitEntry!]
  );
  const grantLedger = ledgersWithBoth.find((l) => l.accountType === 'Empowerment Grant Account')!;
  assert.equal(grantLedger.vouchersDisbursed, 40000);
});

test('buildStageMovementRows compiles requests and support applications with latest review and voucher refs', () => {
  const req: ProjectRequest = {
    id: 'REQ-500',
    submitterName: 'Chanda Mulenga',
    submitterContact: '0977001122',
    constituency: 'Matero',
    sector: 'Water',
    name: 'Solar Borehole',
    cost: '150000',
    beneficiaries: '1200',
    desc: 'Drilling clean water borehole',
    date: '2026-09-01',
    status: 'Approved',
    pipelineStage: 'CDFC & Field Approval',
    departmentalReviews: [
      {
        stage: 'WDC Intake & Desk Appraisal',
        department: 'Citizen Requests',
        reviewedBy: 'Intake Officer',
        meetingOrRefNo: 'INT-2026-05',
        checksCompleted: ['scope'],
        remarks: 'Approved at intake and sent to WDC & Appraisals.',
        outcome: 'Approved & Advanced',
        reviewedAt: '2026-09-02',
      },
    ],
  };

  const app: Application = {
    id: 'APP-700',
    category: 'Grant',
    applicantName: 'Kabwe Tailors Co-op',
    nrc: '112233/10/1',
    contact: '0966112233',
    email: 'tailors@example.zm',
    constituency: 'Kabwe Central',
    amount: '30000',
    purpose: 'Industrial sewing machines',
    date: '2026-09-01',
    status: 'Approved',
    pipelineStage: 'Requisition & Voucher Prepared',
  };

  const pv: CashbookVoucherRecord = {
    id: 'PV-APP-700',
    entryKind: 'Payment Voucher',
    voucherNo: 'PV-2026-0700',
    accountType: 'Empowerment Grant Account',
    constituency: 'Kabwe Central',
    district: 'KABWE',
    payeeOrSource: 'Kabwe Tailors Co-op',
    particulars: 'Sewing machines voucher',
    amount: 30000,
    status: 'Audit Verified',
    date: '2026-09-03',
    recordedBy: 'Accounts',
  };

  const rows = buildStageMovementRows({
    requests: [req],
    applications: [app],
    vouchers: [pv],
  });

  assert.equal(rows.length, 2);
  const reqRow = rows.find((r) => r.id === 'REQ-500')!;
  assert.equal(reqRow.currentDepartment, 'WDC & Appraisals');
  assert.equal(reqRow.lastReviewRef, 'INT-2026-05');

  const appRow = rows.find((r) => r.id === 'APP-700')!;
  assert.equal(appRow.treasuryStatus, 'Gate 2 Audit Verified');
  assert.match(appRow.treasuryRefOrFolio, /PV-2026-0700/);
});
