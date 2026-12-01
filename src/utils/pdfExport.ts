import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { HealthRecord, PatientDossier, Referral, ReferralHistory } from '../types';
import { encodeCode128B, formatPatientBarcode, formatReferralBarcode } from './barcode';

function formatSafeDate(dateStr?: string | null, pattern = 'MMM d, yyyy HH:mm'): string {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return format(parsed, pattern);
}

function sanitizeFileSlug(value: string): string {
  return (value || 'record')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'record';
}

function getLastTableFinalY(doc: jsPDF, fallbackY: number): number {
  const internal = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return internal.lastAutoTable?.finalY ?? fallbackY;
}

/**
 * Draws a crisp vector Code-128B barcode directly on the PDF document.
 */
function drawVectorBarcode(doc: jsPDF, value: string, x: number, y: number, width: number, height: number) {
  const modules = encodeCode128B(value);
  if (!modules || modules.length === 0) return;

  const quietModules = 8;
  const totalModules = modules.reduce((sum, w) => sum + w, 0) + quietModules * 2;
  const unitW = width / totalModules;

  // White quiet-zone background
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, width, height + 5.5, 'F');

  doc.setFillColor(15, 23, 42);
  let cursor = quietModules;
  for (let i = 0; i < modules.length; i++) {
    const modW = modules[i];
    if (i % 2 === 0) {
      doc.rect(x + cursor * unitW, y + 1.2, modW * unitW, height - 1.2, 'F');
    }
    cursor += modW;
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(value, x + width / 2, y + height + 4.2, { align: 'center' });
}

function drawFooterOnAllPages(doc: jsPDF, label: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Arogya-Vahini Rural Health Vault · Confidential Medical Record · ${label}`,
      14,
      pageHeight - 8
    );
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

function drawSectionHeading(doc: jsPDF, title: string, y: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y > pageHeight - 36) {
    doc.addPage();
    y = 18;
  }
  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, doc.internal.pageSize.getWidth() - 28, 7.5, 'F');
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.8);
  doc.line(14, y, 14, y + 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(6, 78, 59);
  doc.text(title, 17.5, y + 5.2);
  return y + 10.5;
}

/**
 * Generates and downloads a comprehensive, multi-section clinical PDF dossier for a patient.
 */
export function downloadPatientDossierPdf(dossier: PatientDossier): string {
  const { patient, records, referrals, summary } = dossier;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const barcodeCode = formatPatientBarcode(patient.id);

  // Header Banner
  doc.setFillColor(6, 78, 59); // emerald-950/900 clinical dark green
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('AROGYA-VAHINI', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(167, 243, 208);
  doc.text('Detailed Patient Clinical Dossier & Health Vault Report', 14, 19.5);

  doc.setFontSize(8);
  doc.setTextColor(209, 250, 229);
  doc.text(`Generated: ${format(new Date(), 'MMM d, yyyy · HH:mm')}`, 14, 26.5);
  doc.text(`Patient UUID: ${patient.id}`, 14, 30.8);

  // Native vector barcode on top-right
  drawVectorBarcode(doc, barcodeCode, pageWidth - 68, 5.5, 54, 17);

  let cursorY = 42;

  // Section 1: Patient Identity & Demographics
  cursorY = drawSectionHeading(doc, '1. PATIENT IDENTITY & DEMOGRAPHICS', cursorY);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: { fontSize: 8.8, cellPadding: 2.5, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 34 },
      1: { cellWidth: 57 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 34 },
      3: { cellWidth: 57 },
    },
    body: [
      ['Full Name', patient.name || 'N/A', 'Patient Pass Code', barcodeCode],
      ['Age / Gender', `${patient.age ?? 'N/A'} years · ${patient.gender || 'N/A'}`, 'Blood Group', patient.blood_group || 'Not recorded'],
      ['Primary Contact', patient.contact || 'N/A', 'ABHA / Health ID', patient.abha_id || 'Not linked'],
      ['Emergency Contact', patient.emergency_contact || 'Not recorded', 'Registered On', formatSafeDate(patient.created_at, 'MMM d, yyyy')],
      ['Full Address', { content: patient.address || 'Not recorded', colSpan: 3 }],
    ],
  });

  cursorY = getLastTableFinalY(doc, cursorY) + 7;

  // Section 2: Clinical Alerts, Vitals & Care Summary
  cursorY = drawSectionHeading(doc, '2. CLINICAL PROFILE, ALERTS & LATEST VITALS', cursorY);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: { fontSize: 8.8, cellPadding: 2.6, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 42 },
      1: { cellWidth: 140 },
    },
    body: [
      ['Known Allergies', patient.allergies || 'None reported'],
      ['Chronic Conditions', patient.chronic_conditions || 'None reported'],
      ['Latest Vitals', patient.vitals || 'Not recorded'],
      ['Clinical Care Notes', patient.notes || 'No additional notes recorded.'],
      [
        'Vault Activity Summary',
        `Records: ${summary.totalRecords} · Total Referrals: ${summary.totalReferrals} (Completed: ${summary.completedReferrals}, Pending: ${summary.pendingReferrals}) · Last Activity: ${formatSafeDate(summary.lastVisitAt)}`,
      ],
    ],
  });

  cursorY = getLastTableFinalY(doc, cursorY) + 8;

  // Section 3: Medical History & Prescriptions
  cursorY = drawSectionHeading(doc, `3. MEDICAL HISTORY & PRESCRIPTIONS (${records.length})`, cursorY);

  if (records.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      headStyles: { fillColor: [6, 95, 70], textColor: [255, 255, 255], fontSize: 8.5, fontStyle: 'bold' },
      styles: { fontSize: 8.2, cellPadding: 2.4, textColor: [30, 41, 59], overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 27 },
        1: { cellWidth: 24 },
        2: { cellWidth: 34, fontStyle: 'bold' },
        3: { cellWidth: 55 },
        4: { cellWidth: 42 },
      },
      head: [['Date & Time', 'Doctor ID', 'Diagnosis', 'Prescription / Plan', 'Diagnostic Reports']],
      body: records.map((rec) => [
        formatSafeDate(rec.created_at, 'MMM d, yyyy\nHH:mm'),
        rec.doctor_id || 'DOC-001',
        rec.diagnosis || 'N/A',
        rec.prescription || 'N/A',
        rec.reports || 'None attached',
      ]),
    });
    cursorY = getLastTableFinalY(doc, cursorY) + 8;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No medical records have been logged for this patient yet.', 14, cursorY + 2);
    cursorY += 10;
  }

  // Section 4: Referral & Transfer History
  cursorY = drawSectionHeading(doc, `4. REFERRAL & HOSPITAL TRANSFER LOG (${referrals.length})`, cursorY);

  if (referrals.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      headStyles: { fillColor: [30, 64, 175], textColor: [255, 255, 255], fontSize: 8.5, fontStyle: 'bold' },
      styles: { fontSize: 8.2, cellPadding: 2.4, textColor: [30, 41, 59], overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 28, font: 'courier' },
        2: { cellWidth: 44 },
        3: { cellWidth: 44 },
        4: { cellWidth: 20, fontStyle: 'bold' },
        5: { cellWidth: 20 },
      },
      head: [['Date', 'Barcode ID', 'Transfer Route', 'Reason', 'Status', 'Updates']],
      body: referrals.map((ref) => [
        formatSafeDate(ref.created_at, 'MMM d, yyyy'),
        formatReferralBarcode(ref.token),
        `${ref.from_hospital || 'PHC'} -> ${ref.to_hospital || 'Specialist'}`,
        ref.reason || 'N/A',
        (ref.status || 'pending').toUpperCase(),
        `${ref.history?.length || 1} event(s)`,
      ]),
    });
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No hospital referrals have been issued for this patient.', 14, cursorY + 2);
  }

  drawFooterOnAllPages(doc, `${patient.name} (${barcodeCode})`);

  const fileName = `Arogya-Vahini_Patient_${sanitizeFileSlug(patient.name)}_${patient.id.slice(0, 8)}.pdf`;
  doc.save(fileName);
  return fileName;
}

/**
 * Generates and downloads a hospital referral pass PDF.
 */
export function downloadReferralPdf(data: {
  referral: Referral;
  records: HealthRecord[];
  history: ReferralHistory[];
}): string {
  const { referral, records, history } = data;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const barcodeCode = formatReferralBarcode(referral.token);

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('AROGYA-VAHINI', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(167, 243, 208);
  doc.text('Universal Hospital Referral Pass & Clinical Summary', 14, 19.5);

  doc.setFontSize(8);
  doc.setTextColor(209, 250, 229);
  doc.text(`Issued: ${formatSafeDate(referral.created_at)}`, 14, 26.5);
  doc.text(`Token UUID: ${referral.token}`, 14, 30.8);

  drawVectorBarcode(doc, barcodeCode, pageWidth - 68, 5.5, 54, 17);

  let cursorY = 42;
  cursorY = drawSectionHeading(doc, '1. PATIENT & REFERRAL DETAILS', cursorY);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: { fontSize: 8.8, cellPadding: 2.5, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
      3: { cellWidth: 55 },
    },
    body: [
      ['Patient Name', referral.patient_name || 'N/A', 'Referral Status', (referral.status || 'pending').toUpperCase()],
      ['Age / Gender', `${referral.age ?? 'N/A'} years · ${referral.gender || 'N/A'}`, 'Barcode ID', barcodeCode],
      ['Referring Center', referral.from_hospital || 'Rural PHC Center', 'Receiving Hospital', referral.to_hospital || 'N/A'],
      ['Referral Reason', { content: referral.reason || 'N/A', colSpan: 3 }],
    ],
  });

  cursorY = getLastTableFinalY(doc, cursorY) + 7;
  cursorY = drawSectionHeading(doc, `2. RECENT MEDICAL SUMMARY (${records.length})`, cursorY);

  if (records.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      headStyles: { fillColor: [6, 95, 70], textColor: [255, 255, 255], fontSize: 8.5, fontStyle: 'bold' },
      styles: { fontSize: 8.2, cellPadding: 2.4, textColor: [30, 41, 59], overflow: 'linebreak' },
      head: [['Date', 'Doctor ID', 'Diagnosis', 'Prescription / Notes', 'Reports']],
      body: records.map((rec) => [
        formatSafeDate(rec.created_at, 'MMM d, yyyy'),
        rec.doctor_id || 'DOC-001',
        rec.diagnosis || 'N/A',
        rec.prescription || 'N/A',
        rec.reports || 'None',
      ]),
    });
    cursorY = getLastTableFinalY(doc, cursorY) + 7;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No recent medical records attached.', 14, cursorY + 2);
    cursorY += 10;
  }

  cursorY = drawSectionHeading(doc, '3. STATUS AUDIT TIMELINE', cursorY);
  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 8.5, fontStyle: 'bold' },
    styles: { fontSize: 8.3, cellPadding: 2.4, textColor: [30, 41, 59] },
    head: [['Status', 'Timestamp']],
    body: (history.length > 0 ? history : [{ id: '1', referral_id: referral.id, status: referral.status, created_at: referral.created_at }]).map((h) => [
      h.status.toUpperCase(),
      formatSafeDate(h.created_at, 'PPPP p'),
    ]),
  });

  drawFooterOnAllPages(doc, `Referral ${barcodeCode}`);

  const fileName = `Arogya-Vahini_Referral_${referral.token.slice(0, 8)}.pdf`;
  doc.save(fileName);
  return fileName;
}
