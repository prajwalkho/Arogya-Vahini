import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { AnalyticsResponse } from '../types';

export interface AnalyticsInsightItem {
  label: string;
  value: string;
  detail: string;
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

function formatFilterSummary(data: AnalyticsResponse): string {
  const daysLabel = data.filters.days === 'all' ? 'All Time' : `Last ${data.filters.days} Days`;
  const hospLabel = data.filters.hospital || 'All Hospitals';
  const genderLabel = data.filters.gender === 'all' ? 'All Genders' : data.filters.gender;
  return `${daysLabel} · ${hospLabel} · ${genderLabel}`;
}

function getLastTableFinalY(doc: jsPDF, fallbackY: number): number {
  const internal = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return internal.lastAutoTable?.finalY ?? fallbackY;
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 18) {
    doc.addPage();
    return 18;
  }
  return currentY;
}

function drawPdfSectionTitle(doc: jsPDF, title: string, subtitle: string | null, y: number): number {
  doc.setFillColor(236, 253, 245);
  doc.rect(14, y, 182, subtitle ? 11 : 7.5, 'F');
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.9);
  doc.line(14, y, 14, y + (subtitle ? 11 : 7.5));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(6, 78, 59);
  doc.text(title, 17.5, y + 5);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, 17.5, y + 9.2);
  }
  return y + (subtitle ? 13.5 : 10);
}

function drawPdfFooters(doc: jsPDF, filterText: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Arogya-Vahini Health Analytics · ${filterText}`, 14, pageHeight - 8);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

/**
 * Generates a full executive PDF analytics report with vector charts & structured tables.
 */
export function downloadAnalyticsPdf(
  data: AnalyticsResponse,
  insights: AnalyticsInsightItem[] = []
): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const filterText = formatFilterSummary(data);

  // Header Banner
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, pageWidth, 32, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('AROGYA-VAHINI', 14, 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(167, 243, 208);
  doc.text('Health Data Analytics & Graphical Insights Report', 14, 19);

  doc.setFontSize(8);
  doc.setTextColor(209, 250, 229);
  doc.text(`Scope: ${filterText}`, 14, 25.5);
  doc.text(`Generated: ${format(new Date(), 'MMM d, yyyy · HH:mm')}`, pageWidth - 14, 25.5, {
    align: 'right',
  });

  let y = 38;

  // KPI Cards Row (4 cards)
  const kpiCards = [
    {
      label: 'PATIENTS IN COHORT',
      value: data.kpis.totalPatients.toLocaleString(),
      sub: `${data.kpis.uniqueVillages.toLocaleString()} localities`,
    },
    {
      label: 'REFERRAL COMPLETION',
      value: `${data.kpis.completionRate}%`,
      sub: `${data.kpis.completedReferrals} done · ${data.kpis.pendingReferrals} pending`,
    },
    {
      label: 'MEAN TURNAROUND',
      value: data.kpis.avgTurnaroundHours !== null ? `${data.kpis.avgTurnaroundHours} hrs` : 'N/A',
      sub: 'Issue to completion',
    },
    {
      label: 'CLINICAL RECORDS',
      value: data.kpis.totalRecords.toLocaleString(),
      sub: `${data.topDiagnoses.length} tracked diagnoses`,
    },
  ];

  const cardGap = 3;
  const cardW = (182 - cardGap * 3) / 4;
  kpiCards.forEach((card, idx) => {
    const cx = 14 + idx * (cardW + cardGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, y, cardW, 20, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, cx + 2.8, y + 5.2);

    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(card.value, cx + 2.8, y + 12.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(card.sub, cx + 2.8, y + 17.2, { maxWidth: cardW - 5.5 });
  });

  y += 25;

  // Quantitative Insights Row
  if (insights.length > 0) {
    const insW = (182 - cardGap * (insights.length - 1)) / insights.length;
    insights.forEach((ins, idx) => {
      const ix = 14 + idx * (insW + cardGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(ix, y, insW, 19, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(ins.label.toUpperCase(), ix + 2.5, y + 4.8, { maxWidth: insW - 5 });

      doc.setFontSize(8.8);
      doc.setTextColor(6, 78, 59);
      doc.text(ins.value, ix + 2.5, y + 10.2, { maxWidth: insW - 5 });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(71, 85, 105);
      doc.text(ins.detail, ix + 2.5, y + 14.3, { maxWidth: insW - 5 });
    });
    y += 24;
  }

  // GRAPH 1: Daily Registration & Referral Trend (Grouped Vertical Bar Chart)
  y = ensureSpace(doc, y, 74);
  y = drawPdfSectionTitle(
    doc,
    '1. DAILY REGISTRATION & REFERRAL TREND (CHART)',
    'Grouped daily volume comparing patients registered vs referrals issued (up to 30 active days)',
    y
  );

  if (data.dailyTrend.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No time-series activity recorded for selected filters.', 14, y + 4);
    y += 12;
  } else {
    const chartX = 24;
    const chartY = y + 6;
    const chartW = 170;
    const chartH = 44;

    // Legend
    doc.setFillColor(5, 150, 105);
    doc.rect(122, y - 0.5, 3, 3, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Patients Registered', 126.5, y + 2);

    doc.setFillColor(37, 99, 235);
    doc.rect(160, y - 0.5, 3, 3, 'F');
    doc.text('Referrals Created', 164.5, y + 2);

    const trendMax = Math.max(
      1,
      ...data.dailyTrend.map((d) => Math.max(d.patients, d.referrals, d.completed))
    );

    // Gridlines & Y-axis ticks
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const gy = chartY + chartH - (t / ticks) * chartH;
      const val = Math.round((t / ticks) * trendMax);
      doc.setDrawColor(t === 0 ? 148 : 226, t === 0 ? 163 : 232, t === 0 ? 184 : 240);
      doc.setLineWidth(t === 0 ? 0.35 : 0.2);
      doc.line(chartX, gy, chartX + chartW, gy);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(String(val), chartX - 2, gy + 1, { align: 'right' });
    }

    // Bars
    const slotW = chartW / data.dailyTrend.length;
    const barW = Math.min(3.2, Math.max(1.1, slotW * 0.34));

    data.dailyTrend.forEach((day, idx) => {
      const center = chartX + idx * slotW + slotW / 2;
      const pH = day.patients > 0 ? Math.max(0.8, (day.patients / trendMax) * chartH) : 0;
      const rH = day.referrals > 0 ? Math.max(0.8, (day.referrals / trendMax) * chartH) : 0;

      if (pH > 0) {
        doc.setFillColor(5, 150, 105);
        doc.rect(center - barW - 0.25, chartY + chartH - pH, barW, pH, 'F');
      }
      if (rH > 0) {
        doc.setFillColor(37, 99, 235);
        doc.rect(center + 0.25, chartY + chartH - rH, barW, rH, 'F');
      }
    });

    // X-axis date labels (evenly spaced up to 6 labels)
    const labelCount = Math.min(6, data.dailyTrend.length);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    for (let i = 0; i < labelCount; i++) {
      const idx =
        labelCount === 1
          ? 0
          : Math.round((i / (labelCount - 1)) * (data.dailyTrend.length - 1));
      const lx = chartX + idx * slotW + slotW / 2;
      doc.text(data.dailyTrend[idx].date.slice(5), lx, chartY + chartH + 4.5, { align: 'center' });
    }

    y = chartY + chartH + 10;
  }

  // GRAPH 2: Referrals by Destination Hospital (Stacked Horizontal Bar Chart)
  const hospChartNeeded = 20 + Math.max(1, data.byHospital.length) * 10;
  y = ensureSpace(doc, y, hospChartNeeded);
  y = drawPdfSectionTitle(
    doc,
    '2. REFERRALS BY DESTINATION HOSPITAL (STACKED CHART)',
    'Completed (emerald) vs Pending (blue) referral volume and completion rate per center',
    y
  );

  if (data.byHospital.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No hospital referral data recorded.', 14, y + 4);
    y += 12;
  } else {
    // Legend
    doc.setFillColor(5, 150, 105);
    doc.rect(140, y, 3, 2.8, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Completed', 144.5, y + 2.3);

    doc.setFillColor(59, 130, 246);
    doc.rect(168, y, 3, 2.8, 'F');
    doc.text('Pending', 172.5, y + 2.3);
    y += 5;

    const maxHospTotal = Math.max(1, ...data.byHospital.map((h) => h.total));
    const barTrackX = 68;
    const barTrackW = 86;

    for (const h of data.byHospital) {
      y = ensureSpace(doc, y, 10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(h.hospital, 14, y + 3.6, { maxWidth: 52 });

      // Track
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(barTrackX, y + 0.8, barTrackW, 3.6, 1, 1, 'F');

      const totalW = (h.total / maxHospTotal) * barTrackW;
      const doneW = h.total > 0 ? (h.completed / h.total) * totalW : 0;
      const pendW = Math.max(0, totalW - doneW);

      if (doneW > 0) {
        doc.setFillColor(5, 150, 105);
        doc.rect(barTrackX, y + 0.8, doneW, 3.6, 'F');
      }
      if (pendW > 0) {
        doc.setFillColor(59, 130, 246);
        doc.rect(barTrackX + doneW, y + 0.8, pendW, 3.6, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(71, 85, 105);
      doc.text(`${h.completed} done / ${h.pending} pend (${h.completionRate}%)`, 196, y + 3.6, {
        align: 'right',
      });

      y += 8.2;
    }
    y += 4;
  }

  // GRAPH 3: Clinical Diagnosis Burden (Horizontal Bar Chart)
  const diagChartNeeded = 18 + Math.max(1, data.topDiagnoses.length) * 8.5;
  y = ensureSpace(doc, y, diagChartNeeded);
  y = drawPdfSectionTitle(
    doc,
    '3. CLINICAL DIAGNOSIS BURDEN (BAR CHART)',
    'Most prevalent clinical diagnoses ranked by patient record count & vault share',
    y
  );

  if (data.topDiagnoses.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No clinical diagnosis records available.', 14, y + 4);
    y += 12;
  } else {
    const maxDiag = Math.max(1, ...data.topDiagnoses.map((d) => d.count));
    const barTrackX = 76;
    const barTrackW = 86;

    for (const d of data.topDiagnoses) {
      y = ensureSpace(doc, y, 9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(d.diagnosis, 14, y + 3.4, { maxWidth: 60 });

      doc.setFillColor(241, 245, 249);
      doc.roundedRect(barTrackX, y + 0.8, barTrackW, 3.4, 1, 1, 'F');

      const fillW = Math.max(1.5, (d.count / maxDiag) * barTrackW);
      doc.setFillColor(16, 185, 129);
      doc.roundedRect(barTrackX, y + 0.8, fillW, 3.4, 1, 1, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(51, 65, 85);
      doc.text(`${d.count.toLocaleString()} (${d.sharePercent}%)`, 196, y + 3.4, { align: 'right' });

      y += 7.6;
    }
    y += 5;
  }

  // GRAPH 4: Age & Gender Demographics (Stacked Cohort Bars + Gender Split)
  y = ensureSpace(doc, y, 70);
  y = drawPdfSectionTitle(
    doc,
    '4. AGE & GENDER DEMOGRAPHICS (COHORT CHART)',
    'Age-group distribution stacked by gender (Male / Female / Other) and overall gender split',
    y
  );

  // Legend
  doc.setFillColor(15, 118, 110);
  doc.rect(125, y, 3, 2.8, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  doc.text('Male', 129.5, y + 2.3);

  doc.setFillColor(37, 99, 235);
  doc.rect(144, y, 3, 2.8, 'F');
  doc.text('Female', 148.5, y + 2.3);

  doc.setFillColor(148, 163, 184);
  doc.rect(166, y, 3, 2.8, 'F');
  doc.text('Other', 170.5, y + 2.3);
  y += 5.5;

  const maxAge = Math.max(1, ...data.ageDistribution.map((a) => a.total));
  const ageTrackX = 44;
  const ageTrackW = 104;

  for (const age of data.ageDistribution) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(30, 41, 59);
    doc.text(`${age.bucket} yrs`, 14, y + 3.4);

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(ageTrackX, y + 0.8, ageTrackW, 3.6, 1, 1, 'F');

    const totalW = (age.total / maxAge) * ageTrackW;
    const maleW = age.total > 0 ? (age.male / age.total) * totalW : 0;
    const femW = age.total > 0 ? (age.female / age.total) * totalW : 0;
    const othW = Math.max(0, totalW - maleW - femW);

    if (maleW > 0) {
      doc.setFillColor(15, 118, 110);
      doc.rect(ageTrackX, y + 0.8, maleW, 3.6, 'F');
    }
    if (femW > 0) {
      doc.setFillColor(37, 99, 235);
      doc.rect(ageTrackX + maleW, y + 0.8, femW, 3.6, 'F');
    }
    if (othW > 0) {
      doc.setFillColor(148, 163, 184);
      doc.rect(ageTrackX + maleW + femW, y + 0.8, othW, 3.6, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    doc.text(`${age.total} (${age.male}M / ${age.female}F)`, 196, y + 3.4, { align: 'right' });

    y += 7.4;
  }

  // Overall Gender Split Proportional Bar
  if (data.genderDistribution.length > 0) {
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(30, 41, 59);
    doc.text('Overall Gender Split:', 14, y + 3.5);

    const gBarX = 52;
    const gBarW = 144;
    let gx = gBarX;
    const gColors: Record<string, [number, number, number]> = {
      Male: [15, 118, 110],
      Female: [37, 99, 235],
      Other: [148, 163, 184],
    };

    data.genderDistribution.forEach((g) => {
      const segW = (g.percent / 100) * gBarW;
      const [r, gr, b] = gColors[g.gender] || [100, 116, 139];
      if (segW > 0) {
        doc.setFillColor(r, gr, b);
        doc.rect(gx, y + 0.6, segW, 4, 'F');
        gx += segW;
      }
    });

    y += 8.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text(
      data.genderDistribution
        .map((g) => `${g.gender}: ${g.count.toLocaleString()} (${g.percent}%)`)
        .join('   ·   '),
      52,
      y
    );
    y += 8;
  }

  // SECTION 5: Top Locality & Village Clusters Table + Top Referral Reasons
  y = ensureSpace(doc, y, 45);
  y = drawPdfSectionTitle(
    doc,
    '5. TOP LOCALITY & VILLAGE CLUSTERS',
    'Ranked by referral demand and registered patient coverage',
    y
  );

  if (data.topVillages.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      headStyles: { fillColor: [6, 95, 70], textColor: [255, 255, 255], fontSize: 8.3, fontStyle: 'bold' },
      styles: { fontSize: 8.1, cellPadding: 2.2, textColor: [30, 41, 59] },
      head: [['Locality / Village', 'Registered Patients', 'Total Referrals']],
      body: data.topVillages.map((v) => [
        v.village,
        v.patientCount.toLocaleString(),
        v.referralCount.toLocaleString(),
      ]),
    });
    y = getLastTableFinalY(doc, y) + 8;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.text('No locality data available.', 14, y + 4);
    y += 12;
  }

  if (data.topReasons.length > 0) {
    y = ensureSpace(doc, y, 40);
    y = drawPdfSectionTitle(doc, '6. TOP REFERRAL REASONS', 'Primary clinical drivers for specialist transfers', y);
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      theme: 'grid',
      headStyles: { fillColor: [30, 64, 175], textColor: [255, 255, 255], fontSize: 8.3, fontStyle: 'bold' },
      styles: { fontSize: 8.1, cellPadding: 2.2, textColor: [30, 41, 59] },
      head: [['Clinical Referral Reason', 'Referral Count']],
      body: data.topReasons.map((r) => [r.reason, r.count.toLocaleString()]),
    });
  }

  drawPdfFooters(doc, filterText);
  const fileName = `arogya-vahini-analytics-${format(new Date(), 'yyyy-MM-dd')}.pdf`;
  doc.save(fileName);
  return fileName;
}

/**
 * Exports full analytics tables in CSV format (formula-injection protected).
 */
export function downloadAnalyticsCsv(data: AnalyticsResponse): string {
  const rows: string[] = [];

  rows.push(['Section', 'Metric / Label', 'Value 1', 'Value 2', 'Value 3'].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Timeframe (days)', data.filters.days, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Hospital Filter', data.filters.hospital || 'All', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Gender Filter', data.filters.gender, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Total Patients', data.kpis.totalPatients, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Total Referrals', data.kpis.totalReferrals, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Pending Referrals', data.kpis.pendingReferrals, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Completed Referrals', data.kpis.completedReferrals, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Completion Rate (%)', data.kpis.completionRate, '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Avg Turnaround (hrs)', data.kpis.avgTurnaroundHours ?? 'N/A', '', ''].map(escapeCsvCell).join(','));
  rows.push(['Summary', 'Clinical Records', data.kpis.totalRecords, '', ''].map(escapeCsvCell).join(','));

  for (const h of data.byHospital) {
    rows.push(
      ['Hospital Breakdown', h.hospital, `Total: ${h.total}`, `Pending: ${h.pending}`, `Completed: ${h.completed} (${h.completionRate}%)`]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  for (const d of data.topDiagnoses) {
    rows.push(['Top Diagnosis', d.diagnosis, `Count: ${d.count}`, `Share: ${d.sharePercent}%`, ''].map(escapeCsvCell).join(','));
  }
  for (const r of data.topReasons) {
    rows.push(['Top Referral Reason', r.reason, `Count: ${r.count}`, '', ''].map(escapeCsvCell).join(','));
  }
  for (const a of data.ageDistribution) {
    rows.push(
      ['Age Cohort', `${a.bucket} yrs`, `Total: ${a.total}`, `Male: ${a.male}`, `Female: ${a.female} / Other: ${a.other}`]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  for (const g of data.genderDistribution) {
    rows.push(['Gender Split', g.gender, `Count: ${g.count}`, `Share: ${g.percent}%`, ''].map(escapeCsvCell).join(','));
  }
  for (const t of data.dailyTrend) {
    rows.push(
      ['Daily Trend', t.date, `Patients: ${t.patients}`, `Referrals: ${t.referrals}`, `Completed: ${t.completed}`]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  for (const v of data.topVillages) {
    rows.push(['Village Cluster', v.village, `Patients: ${v.patientCount}`, `Referrals: ${v.referralCount}`, ''].map(escapeCsvCell).join(','));
  }

  const fileName = `arogya-vahini-analytics-${format(new Date(), 'yyyy-MM-dd')}.csv`;
  triggerBlobDownload(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' }), fileName);
  return fileName;
}

/**
 * Exports multi-worksheet Excel Workbook (.xls SpreadsheetML XML) compatible with Microsoft Excel & LibreOffice.
 */
export function downloadAnalyticsExcel(data: AnalyticsResponse): string {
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

  const summarySheet = buildSheet(
    'Overview KPIs',
    ['Metric', 'Value'],
    [
      ['Filter Scope', formatFilterSummary(data)],
      ['Total Patients', data.kpis.totalPatients],
      ['Total Referrals', data.kpis.totalReferrals],
      ['Pending Referrals', data.kpis.pendingReferrals],
      ['Completed Referrals', data.kpis.completedReferrals],
      ['Completion Rate (%)', data.kpis.completionRate],
      ['Mean Turnaround (hrs)', data.kpis.avgTurnaroundHours ?? 'N/A'],
      ['Clinical Vault Records', data.kpis.totalRecords],
      ['Unique Hospitals', data.kpis.uniqueHospitals],
      ['Unique Localities', data.kpis.uniqueVillages],
    ]
  );

  const trendSheet = buildSheet(
    'Daily Trend',
    ['Date', 'Patients Registered', 'Referrals Created', 'Referrals Completed'],
    data.dailyTrend.map((d) => [d.date, d.patients, d.referrals, d.completed])
  );

  const hospitalSheet = buildSheet(
    'Hospitals',
    ['Destination Hospital', 'Total Referrals', 'Completed', 'Pending', 'Completion Rate (%)'],
    data.byHospital.map((h) => [h.hospital, h.total, h.completed, h.pending, h.completionRate])
  );

  const diagnosesSheet = buildSheet(
    'Clinical Diagnoses',
    ['Diagnosis', 'Record Count', 'Share (%)'],
    data.topDiagnoses.map((d) => [d.diagnosis, d.count, d.sharePercent])
  );

  const demographicsSheet = buildSheet(
    'Demographics',
    ['Age Cohort', 'Total Patients', 'Male', 'Female', 'Other'],
    data.ageDistribution.map((a) => [`${a.bucket} yrs`, a.total, a.male, a.female, a.other])
  );

  const villagesSheet = buildSheet(
    'Village Clusters',
    ['Locality / Village', 'Patients', 'Referrals'],
    data.topVillages.map((v) => [v.village, v.patientCount, v.referralCount])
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
 ${summarySheet}
 ${trendSheet}
 ${hospitalSheet}
 ${diagnosesSheet}
 ${demographicsSheet}
 ${villagesSheet}
</Workbook>`;

  const fileName = `arogya-vahini-analytics-${format(new Date(), 'yyyy-MM-dd')}.xls`;
  triggerBlobDownload(new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' }), fileName);
  return fileName;
}

/**
 * Exports structured analytics payload as formatted JSON.
 */
export function downloadAnalyticsJson(data: AnalyticsResponse): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    source: 'Arogya-Vahini Health Data Analytics',
    ...data,
  };
  const fileName = `arogya-vahini-analytics-${format(new Date(), 'yyyy-MM-dd')}.json`;
  triggerBlobDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' }),
    fileName
  );
  return fileName;
}

/**
 * Exports a clean standalone 2x2 SVG dashboard graphic of all 4 analytics charts.
 */
export function downloadAnalyticsChartsSvg(data: AnalyticsResponse): string {
  const width = 1120;
  const height = 760;

  // Panel 1: Daily Trend (top-left)
  const trendMax = Math.max(1, ...data.dailyTrend.map((d) => Math.max(d.patients, d.referrals)));
  const p1X = 36;
  const p1Y = 92;
  const p1ChartX = p1X + 36;
  const p1ChartY = p1Y + 52;
  const p1ChartW = 445;
  const p1ChartH = 180;
  const slotW = data.dailyTrend.length > 0 ? p1ChartW / data.dailyTrend.length : 12;
  const barW = Math.min(8, Math.max(2.5, slotW * 0.34));

  const trendBars = data.dailyTrend
    .map((d, idx) => {
      const cx = p1ChartX + idx * slotW + slotW / 2;
      const ph = d.patients > 0 ? Math.max(2, (d.patients / trendMax) * p1ChartH) : 0;
      const rh = d.referrals > 0 ? Math.max(2, (d.referrals / trendMax) * p1ChartH) : 0;
      return `${ph ? `<rect x="${(cx - barW - 0.8).toFixed(1)}" y="${(p1ChartY + p1ChartH - ph).toFixed(1)}" width="${barW.toFixed(1)}" height="${ph.toFixed(1)}" fill="#059669" rx="1"/>` : ''}${rh ? `<rect x="${(cx + 0.8).toFixed(1)}" y="${(p1ChartY + p1ChartH - rh).toFixed(1)}" width="${barW.toFixed(1)}" height="${rh.toFixed(1)}" fill="#2563eb" rx="1"/>` : ''}`;
    })
    .join('');

  // Panel 2: Hospitals (top-right)
  const p2X = 576;
  const p2Y = 92;
  const maxHosp = Math.max(1, ...data.byHospital.map((h) => h.total));
  const hospBars = data.byHospital
    .slice(0, 6)
    .map((h, i) => {
      const ry = p2Y + 54 + i * 36;
      const totalW = (h.total / maxHosp) * 260;
      const doneW = h.total > 0 ? (h.completed / h.total) * totalW : 0;
      const pendW = Math.max(0, totalW - doneW);
      return `
        <text x="${p2X + 18}" y="${ry + 10}" font-size="11" font-weight="600" fill="#0f172a">${escapeXml(h.hospital)}</text>
        <text x="${p2X + 490}" y="${ry + 10}" font-size="10" text-anchor="end" fill="#475569">${h.completed} done · ${h.pending} pend (${h.completionRate}%)</text>
        <rect x="${p2X + 18}" y="${ry + 16}" width="472" height="9" fill="#f1f5f9" rx="4"/>
        <rect x="${p2X + 18}" y="${ry + 16}" width="${(doneW * 1.8).toFixed(1)}" height="9" fill="#059669" rx="2"/>
        <rect x="${(p2X + 18 + doneW * 1.8).toFixed(1)}" y="${ry + 16}" width="${(pendW * 1.8).toFixed(1)}" height="9" fill="#3b82f6" rx="2"/>
      `;
    })
    .join('');

  // Panel 3: Top Diagnoses (bottom-left)
  const p3X = 36;
  const p3Y = 416;
  const maxDiag = Math.max(1, ...data.topDiagnoses.map((d) => d.count));
  const diagBars = data.topDiagnoses
    .slice(0, 7)
    .map((d, i) => {
      const ry = p3Y + 50 + i * 34;
      const fw = Math.max(4, (d.count / maxDiag) * 280);
      return `
        <text x="${p3X + 18}" y="${ry + 10}" font-size="11" font-weight="500" fill="#0f172a">${escapeXml(d.diagnosis)}</text>
        <text x="${p3X + 490}" y="${ry + 10}" font-size="10" text-anchor="end" fill="#475569">${d.count} (${d.sharePercent}%)</text>
        <rect x="${p3X + 18}" y="${ry + 16}" width="472" height="8" fill="#f1f5f9" rx="4"/>
        <rect x="${p3X + 18}" y="${ry + 16}" width="${(fw * 1.68).toFixed(1)}" height="8" fill="#10b981" rx="4"/>
      `;
    })
    .join('');

  // Panel 4: Age & Gender Demographics (bottom-right)
  const p4X = 576;
  const p4Y = 416;
  const maxAge = Math.max(1, ...data.ageDistribution.map((a) => a.total));
  const ageBars = data.ageDistribution
    .map((a, i) => {
      const ry = p4Y + 56 + i * 38;
      const tw = (a.total / maxAge) * 250;
      const mw = a.total > 0 ? (a.male / a.total) * tw : 0;
      const fw = a.total > 0 ? (a.female / a.total) * tw : 0;
      const ow = Math.max(0, tw - mw - fw);
      return `
        <text x="${p4X + 18}" y="${ry + 11}" font-size="11" font-weight="600" fill="#334155">${escapeXml(a.bucket)} yrs</text>
        <rect x="${p4X + 95}" y="${ry + 2}" width="250" height="11" fill="#f1f5f9" rx="5"/>
        <rect x="${p4X + 95}" y="${ry + 2}" width="${mw.toFixed(1)}" height="11" fill="#0f766e" rx="2"/>
        <rect x="${(p4X + 95 + mw).toFixed(1)}" y="${ry + 2}" width="${fw.toFixed(1)}" height="11" fill="#2563eb" rx="2"/>
        <rect x="${(p4X + 95 + mw + fw).toFixed(1)}" y="${ry + 2}" width="${ow.toFixed(1)}" height="11" fill="#94a3b8" rx="2"/>
        <text x="${p4X + 490}" y="${ry + 11}" font-size="10.5" text-anchor="end" fill="#475569">${a.total} (${a.male}M / ${a.female}F)</text>
      `;
    })
    .join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, Segoe UI, sans-serif">
  <rect width="${width}" height="${height}" fill="#f8fafc"/>
  <rect width="${width}" height="72" fill="#064e3b"/>
  <text x="36" y="34" font-size="22" font-weight="700" fill="#ffffff">Arogya-Vahini Health Data Analytics</text>
  <text x="36" y="54" font-size="12" fill="#a7f3d0">${escapeXml(formatFilterSummary(data))} · Patients: ${data.kpis.totalPatients.toLocaleString()} · Referrals: ${data.kpis.totalReferrals.toLocaleString()} · Completion: ${data.kpis.completionRate}%</text>

  <rect x="${p1X}" y="${p1Y}" width="508" height="300" rx="12" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="${p1X + 18}" y="${p1Y + 28}" font-size="15" font-weight="700" fill="#0f172a">Daily Registration &amp; Referral Trend</text>
  <rect x="${p1X + 275}" y="${p1Y + 18}" width="10" height="10" fill="#059669" rx="2"/>
  <text x="${p1X + 290}" y="${p1Y + 27}" font-size="11" fill="#475569">Patients</text>
  <rect x="${p1X + 355}" y="${p1Y + 18}" width="10" height="10" fill="#2563eb" rx="2"/>
  <text x="${p1X + 370}" y="${p1Y + 27}" font-size="11" fill="#475569">Referrals</text>
  <line x1="${p1ChartX}" y1="${p1ChartY + p1ChartH}" x2="${p1ChartX + p1ChartW}" y2="${p1ChartY + p1ChartH}" stroke="#cbd5e1"/>
  ${trendBars}

  <rect x="${p2X}" y="${p2Y}" width="508" height="300" rx="12" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="${p2X + 18}" y="${p2Y + 28}" font-size="15" font-weight="700" fill="#0f172a">Referrals by Destination Hospital</text>
  ${hospBars}

  <rect x="${p3X}" y="${p3Y}" width="508" height="310" rx="12" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="${p3X + 18}" y="${p3Y + 28}" font-size="15" font-weight="700" fill="#0f172a">Clinical Diagnosis Burden</text>
  ${diagBars}

  <rect x="${p4X}" y="${p4Y}" width="508" height="310" rx="12" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="${p4X + 18}" y="${p4Y + 28}" font-size="15" font-weight="700" fill="#0f172a">Age &amp; Gender Demographics</text>
  ${ageBars}
</svg>`;

  const fileName = `arogya-vahini-analytics-charts-${format(new Date(), 'yyyy-MM-dd')}.svg`;
  triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8;' }), fileName);
  return fileName;
}
