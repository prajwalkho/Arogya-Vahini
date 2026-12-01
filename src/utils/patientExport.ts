import { format } from 'date-fns';
import { PatientDossier } from '../types';
import { formatPatientBarcode, formatReferralBarcode } from './barcode';
import { downloadPatientDossierPdf } from './pdfExport';

export type PatientExportFormat = 'pdf' | 'excel' | 'csv' | 'json' | 'txt';

function sanitizeFileSlug(value: string): string {
  return (
    (value || 'patient')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'patient'
  );
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function escapeXml(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return safe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatSafeDate(dateStr?: string | null, pattern = 'MMM d, yyyy HH:mm'): string {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return format(parsed, pattern);
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildFileBase(dossier: PatientDossier): string {
  return `Arogya-Vahini_Patient_${sanitizeFileSlug(dossier.patient.name)}_${dossier.patient.id.slice(0, 8)}`;
}

/**
 * Exports full patient dossier in CSV format (formula-injection protected).
 */
export function downloadPatientDossierCsv(dossier: PatientDossier): string {
  const { patient, records, referrals, summary } = dossier;
  const barcode = formatPatientBarcode(patient.id);
  const rows: string[] = [];

  rows.push(['Section', 'Field / Date', 'Value 1', 'Value 2', 'Value 3', 'Value 4'].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Patient UUID', patient.id, '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Patient Barcode', barcode, '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Full Name', patient.name, '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Age & Gender', `${patient.age} yrs`, patient.gender, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Blood Group', patient.blood_group || 'Not recorded', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Primary Contact', patient.contact || 'N/A', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Emergency Contact', patient.emergency_contact || 'Not recorded', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'ABHA / Health ID', patient.abha_id || 'Not linked', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Residential Address', patient.address || 'Not recorded', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Identity', 'Registered On', formatSafeDate(patient.created_at), '', '', ''].map(escapeCsvCell).join(','));

  rows.push(['Clinical Profile', 'Known Allergies', patient.allergies || 'None reported', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Clinical Profile', 'Chronic Conditions', patient.chronic_conditions || 'None reported', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Clinical Profile', 'Latest Vitals', patient.vitals || 'Not recorded', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Clinical Profile', 'Care Notes', patient.notes || 'None', '', '', ''].map(escapeCsvCell).join(','));
  rows.push(
    [
      'Activity Summary',
      'Totals',
      `Records: ${summary.totalRecords}`,
      `Referrals: ${summary.totalReferrals}`,
      `Completed: ${summary.completedReferrals}`,
      `Last Activity: ${formatSafeDate(summary.lastVisitAt)}`,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const rec of records) {
    rows.push(
      [
        'Medical Record',
        formatSafeDate(rec.created_at),
        rec.doctor_id || 'DOC-001',
        rec.diagnosis || '',
        rec.prescription || '',
        rec.reports || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const ref of referrals) {
    rows.push(
      [
        'Hospital Referral',
        formatSafeDate(ref.created_at),
        formatReferralBarcode(ref.token),
        `${ref.from_hospital || 'PHC'} -> ${ref.to_hospital || 'Specialist'}`,
        ref.reason || '',
        (ref.status || 'pending').toUpperCase(),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const fileName = `${buildFileBase(dossier)}.csv`;
  triggerBlobDownload(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' }), fileName);
  return fileName;
}

/**
 * Exports multi-worksheet Excel Workbook (.xls SpreadsheetML XML).
 */
export function downloadPatientDossierExcel(dossier: PatientDossier): string {
  const { patient, records, referrals, summary } = dossier;
  const barcode = formatPatientBarcode(patient.id);

  const buildRow = (cells: Array<string | number>, isHeader = false) => {
    const cellXml = cells
      .map((val) => {
        const isNum = typeof val === 'number' && !Number.isNaN(val);
        const type = isNum ? 'Number' : 'String';
        const styleAttr = isHeader ? ' ss:StyleID="Header"' : '';
        return `<Cell${styleAttr}><Data ss:Type="${type}">${isNum ? val : escapeXml(val)}</Data></Cell>`;
      })
      .join('');
    return `<Row>${cellXml}</Row>`;
  };

  const buildSheet = (name: string, headers: string[], bodyRows: Array<Array<string | number>>) => {
    const safeName = escapeXml(name.slice(0, 31));
    return `<Worksheet ss:Name="${safeName}"><Table>${buildRow(headers, true)}${bodyRows
      .map((r) => buildRow(r))
      .join('')}</Table></Worksheet>`;
  };

  const profileSheet = buildSheet(
    'Patient Profile',
    ['Field', 'Details'],
    [
      ['Patient UUID', patient.id],
      ['Patient Pass Barcode', barcode],
      ['Full Name', patient.name || 'N/A'],
      ['Age (Years)', patient.age ?? 0],
      ['Gender', patient.gender || 'N/A'],
      ['Blood Group', patient.blood_group || 'Not recorded'],
      ['Primary Contact', patient.contact || 'N/A'],
      ['Emergency Contact', patient.emergency_contact || 'Not recorded'],
      ['ABHA / Health ID', patient.abha_id || 'Not linked'],
      ['Address', patient.address || 'Not recorded'],
      ['Known Allergies', patient.allergies || 'None reported'],
      ['Chronic Conditions', patient.chronic_conditions || 'None reported'],
      ['Latest Vitals', patient.vitals || 'Not recorded'],
      ['Clinical Notes', patient.notes || 'None'],
      ['Registered On', formatSafeDate(patient.created_at)],
      ['Total Medical Records', summary.totalRecords],
      ['Total Referrals', summary.totalReferrals],
      ['Completed Referrals', summary.completedReferrals],
      ['Pending Referrals', summary.pendingReferrals],
    ]
  );

  const recordsSheet = buildSheet(
    'Medical History',
    ['Date & Time', 'Doctor ID', 'Diagnosis', 'Prescription / Plan', 'Diagnostic Reports'],
    records.map((rec) => [
      formatSafeDate(rec.created_at),
      rec.doctor_id || 'DOC-001',
      rec.diagnosis || 'N/A',
      rec.prescription || 'N/A',
      rec.reports || 'None attached',
    ])
  );

  const referralsSheet = buildSheet(
    'Hospital Referrals',
    ['Date', 'Barcode ID', 'From Hospital', 'To Hospital', 'Reason', 'Status'],
    referrals.map((ref) => [
      formatSafeDate(ref.created_at),
      formatReferralBarcode(ref.token),
      ref.from_hospital || 'Rural PHC Center',
      ref.to_hospital || 'N/A',
      ref.reason || 'N/A',
      (ref.status || 'pending').toUpperCase(),
    ])
  );

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#065F46" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 ${profileSheet}
 ${recordsSheet}
 ${referralsSheet}
</Workbook>`;

  const fileName = `${buildFileBase(dossier)}.xls`;
  triggerBlobDownload(new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' }), fileName);
  return fileName;
}

/**
 * Exports structured patient dossier payload as formatted JSON.
 */
export function downloadPatientDossierJson(dossier: PatientDossier): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    source: 'Arogya-Vahini Health Vault',
    barcode: formatPatientBarcode(dossier.patient.id),
    ...dossier,
  };
  const fileName = `${buildFileBase(dossier)}.json`;
  triggerBlobDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' }),
    fileName
  );
  return fileName;
}

/**
 * Exports a clean readable plain-text clinical dossier summary (.txt).
 */
export function downloadPatientDossierText(dossier: PatientDossier): string {
  const { patient, records, referrals, summary } = dossier;
  const barcode = formatPatientBarcode(patient.id);

  const lines: string[] = [
    '====================================================================',
    'AROGYA-VAHINI - PATIENT CLINICAL DOSSIER SUMMARY',
    '====================================================================',
    `Generated      : ${format(new Date(), 'MMM d, yyyy HH:mm')}`,
    `Patient UUID   : ${patient.id}`,
    `Pass Barcode   : ${barcode}`,
    '',
    '1. DEMOGRAPHICS & IDENTITY',
    '--------------------------------------------------------------------',
    `Full Name      : ${patient.name || 'N/A'}`,
    `Age / Gender   : ${patient.age ?? 'N/A'} years · ${patient.gender || 'N/A'}`,
    `Blood Group    : ${patient.blood_group || 'Not recorded'}`,
    `Primary Phone  : ${patient.contact || 'N/A'}`,
    `Emergency Phone: ${patient.emergency_contact || 'Not recorded'}`,
    `ABHA Card ID   : ${patient.abha_id || 'Not linked'}`,
    `Address        : ${patient.address || 'Not recorded'}`,
    `Registered On  : ${formatSafeDate(patient.created_at, 'PPP')}`,
    '',
    '2. CLINICAL PROFILE & VITALS',
    '--------------------------------------------------------------------',
    `Allergies      : ${patient.allergies || 'None reported'}`,
    `Chronic Conds  : ${patient.chronic_conditions || 'None reported'}`,
    `Latest Vitals  : ${patient.vitals || 'Not recorded'}`,
    `Care Notes     : ${patient.notes || 'None'}`,
    `Summary        : ${summary.totalRecords} records | ${summary.totalReferrals} referrals (${summary.completedReferrals} completed, ${summary.pendingReferrals} pending)`,
    '',
    `3. MEDICAL HISTORY (${records.length})`,
    '--------------------------------------------------------------------',
  ];

  if (records.length === 0) {
    lines.push('No medical records recorded.');
  } else {
    records.forEach((rec, i) => {
      lines.push(
        `[${i + 1}] ${rec.diagnosis} (${formatSafeDate(rec.created_at)}) — Doctor: ${rec.doctor_id || 'DOC-001'}`,
        `    Prescription: ${rec.prescription || 'N/A'}`,
        `    Reports     : ${rec.reports || 'None attached'}`,
        ''
      );
    });
  }

  lines.push(
    `4. HOSPITAL REFERRALS (${referrals.length})`,
    '--------------------------------------------------------------------'
  );

  if (referrals.length === 0) {
    lines.push('No hospital referrals issued.');
  } else {
    referrals.forEach((ref, i) => {
      lines.push(
        `[${i + 1}] ${ref.from_hospital} -> ${ref.to_hospital} [${(ref.status || 'pending').toUpperCase()}]`,
        `    Date: ${formatSafeDate(ref.created_at)} | Barcode: ${formatReferralBarcode(ref.token)}`,
        `    Reason: ${ref.reason || 'N/A'}`,
        ''
      );
    });
  }

  const fileName = `${buildFileBase(dossier)}.txt`;
  triggerBlobDownload(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' }), fileName);
  return fileName;
}

export function exportPatientDossier(dossier: PatientDossier, fmt: PatientExportFormat): string {
  switch (fmt) {
    case 'pdf':
      return downloadPatientDossierPdf(dossier);
    case 'excel':
      return downloadPatientDossierExcel(dossier);
    case 'csv':
      return downloadPatientDossierCsv(dossier);
    case 'json':
      return downloadPatientDossierJson(dossier);
    case 'txt':
      return downloadPatientDossierText(dossier);
  }
}
