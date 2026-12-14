import test from 'node:test';
import assert from 'node:assert/strict';
import { GRZ_ICDFMIS_PROVINCES } from './icdfmisData';
import {
  buildDistrictComplianceTable,
  computeIpcFinancialSummary,
  deriveDisaggregatedSepSummary,
  deriveIcdfmisCashbookAccounts,
  exportIcdfmisCsv,
  filterIcdfmisByScope,
} from './icdfmisEngine';
import { Application, CashbookVoucherRecord, ContractIpcRecord, Project, WdcCommittee } from '../types';
import { ConstituencyInfo } from '../constituencies';

test('GRZ iCDFMIS dataset covers all 10 Zambian provinces and 116 official districts', () => {
  assert.equal(GRZ_ICDFMIS_PROVINCES.length, 10);
  const totalDistricts = GRZ_ICDFMIS_PROVINCES.reduce((s, p) => s + p.districts.length, 0);
  assert.equal(totalDistricts, 116);
});

test('deriveIcdfmisCashbookAccounts calculates 6 statutory account ceilings, disbursements, and revolving returns', () => {
  const constituencies: ConstituencyInfo[] = [
    { name: 'Lusaka Central', province: 'Lusaka', mp: 'Hon. M. Haimbe', party: 'UPND', score: 80, allocated: 40_000_000 },
  ];
  const projects: Project[] = [
    { id: 'P1', name: 'Clinic', constituency: 'Lusaka Central', province: 'Lusaka', sector: 'Health', budget: 1_000_000, spent: 600_000, pct: 60, status: 'ongoing', mp: 'Hon. M. Haimbe' },
  ];
  const applications: Application[] = [
    {
      id: 'APP-1', category: 'Empowerment Loan', applicantName: 'Coop A', nrc: '111111/10/1',
      contact: '0977000001', email: '', constituency: 'Lusaka Central', amount: '50000',
      purpose: 'Poultry revolving loan', date: '2026-08-01', status: 'Approved',
    },
    {
      id: 'APP-2', category: 'Bursary', applicantName: 'Student B', nrc: '222222/10/1',
      contact: '0977000002', email: '', constituency: 'Lusaka Central', amount: '12000',
      levelOfStudy: 'Skills Training / Trade', purpose: 'TEVETA plumbing', date: '2026-08-02', status: 'Approved',
    },
  ];
  const vouchers: CashbookVoucherRecord[] = [
    {
      id: 'PV-1', entryKind: 'Payment Voucher', voucherNo: 'PV-2026-001',
      accountType: 'Empowerment Loan & Revolving Fund', constituency: 'Lusaka Central', district: 'LUSAKA',
      payeeOrSource: 'Coop A', particulars: 'Loan tranche + repayment', amount: 25_000, repaymentReturned: 10_000,
      status: 'Paid', date: '2026-08-10', recordedBy: 'LA Treasurer',
    },
  ];

  const accounts = deriveIcdfmisCashbookAccounts(constituencies, projects, applications, vouchers);
  assert.equal(accounts.length, 6);

  const loanAcc = accounts.find((a) => a.accountType === 'Empowerment Loan & Revolving Fund')!;
  assert.equal(loanAcc.budgetCeiling, 4_800_000); // 12% of 40M
  assert.equal(loanAcc.vouchersDisbursed, 75_000); // 50k approved app + 25k paid voucher
  assert.equal(loanAcc.revolvingReturned, 10_000);
  assert.equal(loanAcc.availableBalance, 4_735_000);

  const bursaryAcc = accounts.find((a) => a.accountType === 'Bursary Account')!;
  assert.equal(bursaryAcc.vouchersDisbursed, 12_000);

  // An intake-approved application waiting in CDFC & PLGO Approval (pre-release) must NOT inflate disbursed cashbook totals
  const preReleaseApps: Application[] = [
    ...applications,
    {
      id: 'APP-PRE-RELEASE',
      category: 'Grant',
      applicantName: 'Coop B',
      nrc: '333333/10/1',
      contact: '0977000003',
      email: 'coopb@example.zm',
      constituency: 'Lusaka Central',
      amount: '45000',
      purpose: 'Tailoring grant pending WDC & Requisitions',
      date: '2026-08-05',
      status: 'Approved',
      pipelineStage: 'CDFC & PLGO Approval',
    },
  ];
  const accountsWithPreRelease = deriveIcdfmisCashbookAccounts(
    constituencies,
    projects,
    preReleaseApps,
    vouchers
  );
  const grantAcc = accountsWithPreRelease.find((a) => a.accountType === 'Empowerment Grant Account')!;
  assert.equal(grantAcc.vouchersDisbursed, 0);
});

test('computeIpcFinancialSummary applies variations and 10% statutory retention accurately', () => {
  const contracts: ContractIpcRecord[] = [
    {
      id: 'C1', projectId: 'P1', projectName: 'School', constituency: 'Matero',
      contractorName: 'Builders Ltd', contractorGrade: 'NCC Grade 2', contractType: 'Works',
      contractSum: 1_000_000, variationAmount: 100_000, ipcNumber: 'IPC-02',
      ipcCertifiedGross: 500_000, retentionPct: 10, ipcStatus: 'Paid',
      completionDate: '2026-12-01', updatedAt: '2026-08-15',
    },
    {
      id: 'C2', projectId: 'P2', projectName: 'Borehole', constituency: 'Matero',
      contractorName: 'Hydro Ltd', contractorGrade: 'NCC Grade 4', contractType: 'Works',
      contractSum: 400_000, variationAmount: 0, ipcNumber: 'IPC-01',
      ipcCertifiedGross: 200_000, retentionPct: 10, ipcStatus: 'Engineer Certified',
      completionDate: '2026-11-15', updatedAt: '2026-08-16',
    },
  ];
  const summary = computeIpcFinancialSummary(contracts);
  assert.equal(summary.totalContractSum, 1_400_000);
  assert.equal(summary.adjustedContractValue, 1_500_000);
  assert.equal(summary.totalCertifiedGross, 700_000);
  assert.equal(summary.totalRetentionHeld, 70_000);
  assert.equal(summary.totalNetPayable, 630_000);
  assert.equal(summary.paidCount, 1);
  assert.equal(summary.pendingCount, 1);
});

test('deriveDisaggregatedSepSummary separates Secondary vs Skills Bursaries and Empowerment Loans', () => {
  const apps: Application[] = [
    {
      id: 'A1', category: 'Bursary', applicantName: 'S1', nrc: '1', contact: '1', email: '',
      constituency: 'Choma', amount: '5000', levelOfStudy: 'Secondary School', purpose: 'Boarding fees',
      date: '2026-08-01', status: 'Approved',
    },
    {
      id: 'A2', category: 'Bursary', applicantName: 'S2', nrc: '2', contact: '2', email: '',
      constituency: 'Choma', amount: '9000', levelOfStudy: 'Skills Training / Trade', purpose: 'Welding TEVETA',
      date: '2026-08-01', status: 'Pending',
    },
    {
      id: 'A3', category: 'Empowerment Loan', applicantName: 'Coop', nrc: '3', contact: '3', email: '',
      constituency: 'Choma', amount: '40000', purpose: 'Machinery loan', date: '2026-08-01', status: 'Approved',
    },
  ];
  const rows = deriveDisaggregatedSepSummary(apps, [], []);
  const sec = rows.find((r) => r.component === 'Secondary School Bursaries')!;
  const skills = rows.find((r) => r.component === 'Skills Development Bursaries')!;
  const loans = rows.find((r) => r.component === 'Empowerment Loans')!;
  assert.equal(sec.totalCount, 1);
  assert.equal(sec.approvedAmount, 5000);
  assert.equal(skills.pendingCount, 1);
  assert.equal(loans.approvedAmount, 40000);
});

test('filterIcdfmisByScope enforces Constituency Admin isolation and buildDistrictComplianceTable aggregates districts', () => {
  const scoped = filterIcdfmisByScope(
    [{ constituency: 'Matero' }, { constituency: 'Chawama' }, { constituency: 'matero' }],
    'Matero'
  );
  assert.equal(scoped.length, 2);

  const distRows = buildDistrictComplianceTable(
    [{ name: 'Lusaka Central', province: 'Lusaka', mp: 'Hon. X', party: 'UPND', score: 85, allocated: 30_000_000 }],
    [{ id: 'P1', name: 'School', constituency: 'Lusaka Central', province: 'Lusaka', sector: 'Education', budget: 500_000, spent: 250_000, pct: 50, status: 'ongoing', mp: 'Hon. X' }],
    [],
    [{ id: 'W1', province: 'Lusaka', district: 'LUSAKA', constituency: 'Lusaka Central', wardName: 'Ward 1', chairpersonName: 'A', chairpersonPhone: '1', secretaryName: 'B', memberCount: 10, activeGroupMembers: 20, status: 'Active', lastSittingDate: '2026-08-01' }] as WdcCommittee[],
    'Lusaka'
  );
  assert.equal(distRows.length, 8); // Lusaka Province has 8 districts
  const lusakaDist = distRows.find((d) => d.districtName === 'LUSAKA')!;
  assert.equal(lusakaDist.projectCount, 1);
  assert.equal(lusakaDist.wdcActiveCount, 1);

  const csv = exportIcdfmisCsv(['District', 'Note'], [['LUSAKA', '10% retention, "verified"']]);
  assert.match(csv, /"10% retention, ""verified"""/);
});
