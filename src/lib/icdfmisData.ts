/**
 * Official Republic of Zambia iCDFMIS (https://icdfmis.grz.gov.zm/) Reference Data:
 * - 10 Provinces with official GRZ Province Codes (88, 90..98)
 * - 116 Districts grouped by Province (extracted from icdfmis.grz.gov.zm/register)
 * - 5 Core Statutory Purposes & CDF Governance Workflow Roles
 */

import { IcdfmisCdfAccountType, IcdfmisAppraisalStage } from '../types';

export interface GrzProvinceRef {
  code: string;
  name: string;
  districts: { code: string; name: string }[];
}

export const GRZ_ICDFMIS_PROVINCES: GrzProvinceRef[] = [
  {
    code: '90',
    name: 'Lusaka',
    districts: [
      { code: '9001', name: 'CHILANGA' },
      { code: '9002', name: 'CHIRUNDU' },
      { code: '9003', name: 'CHONGWE' },
      { code: '9004', name: 'KAFUE' },
      { code: '9005', name: 'LUANGWA' },
      { code: '9006', name: 'LUSAKA' },
      { code: '9007', name: 'RUFUNSA' },
      { code: '9008', name: 'SHIBUYUNJI' },
    ],
  },
  {
    code: '91',
    name: 'Copperbelt',
    districts: [
      { code: '9101', name: 'CHILILABOMBWE' },
      { code: '9102', name: 'CHINGOLA' },
      { code: '9103', name: 'KALULUSHI' },
      { code: '9104', name: 'KITWE' },
      { code: '9105', name: 'LUANSHYA' },
      { code: '9106', name: 'LUFWANYAMA' },
      { code: '9107', name: 'MASAITI' },
      { code: '9108', name: 'MPONGWE' },
      { code: '9109', name: 'MUFULIRA' },
      { code: '9110', name: 'NDOLA' },
    ],
  },
  {
    code: '92',
    name: 'Central',
    districts: [
      { code: '9201', name: 'CHIBOMBO' },
      { code: '9202', name: 'CHISAMBA' },
      { code: '9203', name: 'CHITAMBO' },
      { code: '9204', name: 'ITEZHI TEZHI' },
      { code: '9205', name: 'KABWE' },
      { code: '9206', name: 'KAPIRI MPOSHI' },
      { code: '9207', name: 'LUANO' },
      { code: '9208', name: 'MKUSHI' },
      { code: '9209', name: 'MUMBWA' },
      { code: '9210', name: 'SERENJE' },
      { code: '9211', name: 'NGABWE' },
    ],
  },
  {
    code: '95',
    name: 'Eastern',
    districts: [
      { code: '9501', name: 'CHADIZA' },
      { code: '9503', name: 'CHIPATA' },
      { code: '9504', name: 'KATETE' },
      { code: '9505', name: 'LUNDAZI' },
      { code: '9506', name: 'MAMBWE' },
      { code: '9507', name: 'NYIMBA' },
      { code: '9508', name: 'PETAUKE' },
      { code: '9509', name: 'SINDA' },
      { code: '9510', name: 'VUBWI' },
      { code: '9511', name: 'CHIPANGALI' },
      { code: '9512', name: 'CHASEFU' },
      { code: '9513', name: 'KASENENGWA' },
      { code: '9514', name: 'LUSANGAZI' },
      { code: '9515', name: 'LUMEZI' },
    ],
  },
  {
    code: '96',
    name: 'Luapula',
    districts: [
      { code: '9601', name: 'CHEMBE' },
      { code: '9602', name: 'CHIPILI' },
      { code: '9603', name: 'CHIENGE' },
      { code: '9604', name: 'KAWAMBWA' },
      { code: '9605', name: 'LUNGA' },
      { code: '9606', name: 'MANSA' },
      { code: '9607', name: 'MILENGE' },
      { code: '9608', name: 'MWANSABOMBWE' },
      { code: '9609', name: 'MWENSE' },
      { code: '9610', name: 'NCHELENGE' },
      { code: '9611', name: 'SAMFYA' },
      { code: '9612', name: 'CHIFUNABULI' },
    ],
  },
  {
    code: '88',
    name: 'Muchinga',
    districts: [
      { code: '8801', name: 'CHAMA' },
      { code: '8802', name: 'CHINSALI' },
      { code: '8803', name: 'ISOKA' },
      { code: '8804', name: 'MPIKA' },
      { code: '8805', name: 'NAKONDE' },
      { code: '8806', name: 'MAFINGA' },
      { code: '8807', name: "SHIWAN'GANDU" },
      { code: '8808', name: 'LAVUSHIMANDA' },
      { code: '8809', name: 'KANCHIBIYA' },
    ],
  },
  {
    code: '93',
    name: 'Northern',
    districts: [
      { code: '9301', name: 'CHILUBI' },
      { code: '9302', name: 'KAPUTA' },
      { code: '9303', name: 'KASAMA' },
      { code: '9304', name: 'LUWINGU' },
      { code: '9305', name: 'MBALA' },
      { code: '9306', name: 'MPOROKOSO' },
      { code: '9308', name: 'MUNGWI' },
      { code: '9309', name: 'NSAMA' },
      { code: '9311', name: 'MPULUNGU' },
      { code: '9312', name: 'SENGA HILL' },
      { code: '9313', name: 'LUNTE' },
      { code: '9314', name: 'LUPOSOSHI' },
    ],
  },
  {
    code: '97',
    name: 'North-Western',
    districts: [
      { code: '9701', name: 'CHAVUMA' },
      { code: '9702', name: 'IKELENGE' },
      { code: '9703', name: 'KABOMPO' },
      { code: '9704', name: 'KASEMPA' },
      { code: '9705', name: 'MANYINGA' },
      { code: '9706', name: 'MUFUMBWE' },
      { code: '9707', name: 'MWINILUNGA' },
      { code: '9708', name: 'SOLWEZI' },
      { code: '9709', name: 'ZAMBEZI' },
      { code: '9710', name: 'MUSHINDAMO' },
      { code: '9711', name: 'KALUMBILA' },
    ],
  },
  {
    code: '98',
    name: 'Southern',
    districts: [
      { code: '9801', name: 'CHIKANKATA' },
      { code: '9802', name: 'CHOMA' },
      { code: '9803', name: 'GWEMBE' },
      { code: '9804', name: 'KALOMO' },
      { code: '9805', name: 'KAZUNGULA' },
      { code: '9806', name: 'LIVINGSTONE' },
      { code: '9807', name: 'MAZABUKA' },
      { code: '9808', name: 'MONZE' },
      { code: '9809', name: 'NAMWALA' },
      { code: '9810', name: 'SIAVONGA' },
      { code: '9812', name: 'SINAZONGWE' },
      { code: '9813', name: 'PEMBA' },
      { code: '9814', name: 'ZIMBA' },
    ],
  },
  {
    code: '94',
    name: 'Western',
    districts: [
      { code: '9401', name: 'KALABO' },
      { code: '9402', name: 'KAOMA' },
      { code: '9403', name: 'LIMULUNGA' },
      { code: '9404', name: 'LUAMPA' },
      { code: '9405', name: 'LUKULU' },
      { code: '9406', name: 'MITETE' },
      { code: '9407', name: 'MONGU' },
      { code: '9408', name: 'MULOBEZI' },
      { code: '9409', name: 'MWANDI' },
      { code: '9410', name: 'NALOLO' },
      { code: '9411', name: 'NKEYEMA' },
      { code: '9412', name: 'SENANGA' },
      { code: '9413', name: 'SESHEKE' },
      { code: '9414', name: 'SHANGOMBO' },
      { code: '9415', name: 'SIKONGO' },
      { code: '9416', name: 'SIOMA' },
    ],
  },
];

export const ICDFMIS_CDF_PURPOSES: {
  key: string;
  label: string;
  accountType: IcdfmisCdfAccountType;
  statutoryShareLabel: string;
  shareFraction: number;
  description: string;
}[] = [
  {
    key: 'projects',
    label: 'Community Projects',
    accountType: 'Community Projects Account',
    statutoryShareLabel: '60% Statutory Allocation (incl. 5% Disaster Reserve)',
    shareFraction: 0.55,
    description: 'Ward-prioritized classrooms, clinics, boreholes, feeder roads, and public markets.',
  },
  {
    key: 'disaster',
    label: 'Disaster Contingency',
    accountType: 'Disaster Account',
    statutoryShareLabel: '5% Disaster Contingency Ring-Fence',
    shareFraction: 0.05,
    description: 'Emergency flood, drought, and bridge washout infrastructure response.',
  },
  {
    key: 'grants',
    label: 'Empowerment Grants',
    accountType: 'Empowerment Grant Account',
    statutoryShareLabel: 'Part of 20% Youth, Women & Community Empowerment (40% of SEP)',
    shareFraction: 0.08,
    description: 'Non-repayable seed capital disbursed to cooperatives, youth clubs, and women groups.',
  },
  {
    key: 'loans',
    label: 'Empowerment Loans & Revolving Fund',
    accountType: 'Empowerment Loan & Revolving Fund',
    statutoryShareLabel: 'Part of 20% Youth, Women & Community Empowerment (60% of SEP)',
    shareFraction: 0.12,
    description: 'Soft revolving loans tracked through Constituency Loan & Revolving Fund Accounts.',
  },
  {
    key: 'bursaries',
    label: 'Secondary Boarding & Skills Bursaries',
    accountType: 'Bursary Account',
    statutoryShareLabel: '20% Secondary Boarding & TEVETA Skills Bursaries',
    shareFraction: 0.15,
    description: 'Tuition and boarding support for secondary school and TEVETA skills trainees.',
  },
  {
    key: 'admin',
    label: 'CDF Administration',
    accountType: 'Administration Account',
    statutoryShareLabel: '5% Administrative & WDC Operations',
    shareFraction: 0.05,
    description: 'WDC sittings, field appraisals, monitoring & evaluation, and council cashbook operations.',
  },
];

export const ICDFMIS_APPRAISAL_STAGES: IcdfmisAppraisalStage[] = [
  'WDC Intake',
  'Desk Appraisal',
  'Field Appraisal',
  'CDFC Approved',
  'PLGO Ratified',
  'Disbursed',
  'Deferred / Rejected',
];

export const ICDFMIS_CONTRACTOR_GRADES = [
  'NCC Grade 1',
  'NCC Grade 2',
  'NCC Grade 3',
  'NCC Grade 4',
  'NCC Grade 5',
  'NCC Grade 6',
] as const;

/** Infer the official iCDFMIS District name for any constituency in Zambia. */
export function inferDistrictForConstituency(constituencyName: string, provinceName: string): string {
  const cleanConst = constituencyName.trim().toUpperCase();
  const prov = GRZ_ICDFMIS_PROVINCES.find(
    (p) => p.name.toLowerCase() === provinceName.trim().toLowerCase()
  );
  if (!prov) return cleanConst.split(/\s+/)[0] || 'LUSAKA';

  const matched = prov.districts.find((d) => cleanConst.includes(d.name) || d.name.includes(cleanConst.split(/\s+/)[0]));
  if (matched) return matched.name;
  return prov.districts[0]?.name || cleanConst;
}
