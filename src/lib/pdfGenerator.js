import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import { formatCurrency, formatDateDisplay, MONTH_NAMES } from './currency';
import {
  computeEmployeeMonthlyStatement,
  computeProjectFinancials,
} from './financeEngine';

function sanitizeFileSegment(name) {
  return (name || 'Employee')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function buildStatementFileName(employeeName, month, year) {
  const safeName = sanitizeFileSegment(employeeName);
  const monthName = MONTH_NAMES[month - 1] || `Month_${month}`;
  return `${safeName}_${monthName}_${year}.pdf`;
}

function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createEmployeeStatementPdf(stmt, settings, allPayments, allCommissions) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const baseCur = settings.defaultCurrency || stmt.baseCurrency || 'USD';
  const dateFmt = settings.dateFormat || 'YYYY-MM-DD';
  const generatedOn = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  // Header Banner (#222222 Charcoal + #b7f000 Lime Green Accent)
  doc.setFillColor(34, 34, 34);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFillColor(183, 240, 0);
  doc.rect(0, 88, pageWidth, 4, 'F');

  let textStartX = 40;
  if (settings.companyLogoUrl && settings.companyLogoUrl.startsWith('data:image/')) {
    try {
      const fmt = settings.companyLogoUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(settings.companyLogoUrl, fmt, 40, 20, 46, 46);
      textStartX = 98;
    } catch {
      textStartX = 40;
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.companyName || 'AYN Studios', textStartX, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(210, 214, 208);
  doc.text('EMPLOYEE MONTHLY PERFORMANCE & COMMISSION STATEMENT', textStartX, 58);
  if (settings.businessEmail) {
    doc.text(settings.businessEmail, textStartX, 72);
  }

  // Right side period meta
  doc.setTextColor(183, 240, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(stmt.monthLabel, pageWidth - 40, 42, { align: 'right' });
  doc.setTextColor(210, 214, 208);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Generated: ${generatedOn}`, pageWidth - 40, 58, { align: 'right' });
  doc.text(`Currency: ${baseCur}`, pageWidth - 40, 72, { align: 'right' });

  let y = 114;

  // Employee Info Card
  doc.setFillColor(243, 244, 240);
  doc.roundedRect(40, y, pageWidth - 80, 62, 4, 4, 'F');
  doc.setDrawColor(220, 222, 216);
  doc.roundedRect(40, y, pageWidth - 80, 62, 4, 4, 'S');

  doc.setTextColor(34, 34, 34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(stmt.employee.name, 54, y + 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(85, 85, 85);
  doc.text(`Email: ${stmt.employee.email || '—'}`, 54, y + 38);
  doc.text(
    `Joining Date: ${formatDateDisplay(stmt.employee.joiningDate, dateFmt)}   |   Status: ${stmt.employee.status}`,
    54,
    y + 52
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(34, 34, 34);
  doc.text(
    `Current Default Rate: ${stmt.employee.commissionPercentage}%`,
    pageWidth - 54,
    y + 24,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(95, 95, 95);
  doc.text(
    'Project-specific rate snapshots govern each project below',
    pageWidth - 54,
    y + 40,
    { align: 'right' }
  );

  y += 80;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(34, 34, 34);
  doc.text('Monthly Commission Balance & Performance Summary', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [['Commission Balance Ledger', 'Amount', 'Monthly Performance Metric', 'Value']],
    body: [
      [
        'Opening Unpaid Commission Balance',
        formatCurrency(stmt.openingCommissionBalance, baseCur),
        'Total Sales Value (Month)',
        formatCurrency(stmt.totalSalesValueInMonth, baseCur),
      ],
      [
        '(+) Commission Earned During Month',
        formatCurrency(stmt.commissionEarnedInMonth, baseCur),
        'Payments Received (Month)',
        formatCurrency(stmt.totalPaymentsReceivedInMonth, baseCur),
      ],
      [
        '(-) Commission Paid During Month',
        formatCurrency(stmt.commissionPaidInMonth, baseCur),
        'Projects Sold (Month)',
        `${stmt.projectsSoldInMonth.length}`,
      ],
      [
        '(=) Closing Unpaid Commission Balance',
        formatCurrency(stmt.closingCommissionBalance, baseCur),
        'Outstanding on Month Sales',
        formatCurrency(stmt.outstandingOnMonthProjects, baseCur),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [34, 34, 34], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [34, 34, 34] },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
  });

  y = doc.lastAutoTable.finalY + 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Sales & Projects Sold in ${stmt.monthLabel}`, 40, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [['Project Name', 'Client', 'Sale Date', 'Status', 'Rate', `Value (${baseCur})`]],
    body:
      stmt.projectsSoldInMonth.length > 0
        ? stmt.projectsSoldInMonth.map((p) => [
            p.projectName,
            p.clientName,
            formatDateDisplay(p.saleDate, dateFmt),
            p.status,
            `${p.commissionPercentageSnapshot}%`,
            p.currency !== baseCur
              ? `${formatCurrency(p.totalValueInBase, baseCur)} (${formatCurrency(p.totalValue, p.currency)})`
              : formatCurrency(p.totalValueInBase, baseCur),
          ])
        : [['No projects sold during this month', '—', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: [34, 34, 34], textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 4.5 },
    columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right' } },
  });

  y = doc.lastAutoTable.finalY + 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Payments Received in ${stmt.monthLabel}`, 40, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [['Date', 'Project', 'Type', 'Method', `Amount (${baseCur})`]],
    body:
      stmt.paymentsInMonth.length > 0
        ? stmt.paymentsInMonth.map((p) => [
            formatDateDisplay(p.paymentDate, dateFmt),
            p.projectName,
            p.paymentType,
            p.paymentMethod,
            `${p.paymentType === 'Refund' ? '-' : ''}${formatCurrency(p.amountInBase, baseCur)}`,
          ])
        : [['No payments recorded during this month', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: [34, 34, 34], textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 4.5 },
    columnStyles: { 4: { halign: 'right' } },
  });

  y = doc.lastAutoTable.finalY + 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Project-Wise Commission & Outstanding Breakdown (${stmt.monthLabel})`, 40, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [
      [
        'Project',
        'Client',
        'Snapshot %',
        'Project Value',
        'Paid in Month',
        'Outstanding',
        'Comm. Earned',
      ],
    ],
    body:
      stmt.projectCommissionBreakdown.length > 0
        ? stmt.projectCommissionBreakdown.map((row) => {
            const projObj = stmt.projectsSoldInMonth.find((p) => p.id === row.projectId);
            const liveOutstanding = projObj
              ? computeProjectFinancials(projObj, allPayments, allCommissions).outstandingAmountInBase
              : row.outstandingInBase;
            return [
              row.projectName,
              row.clientName,
              `${row.commissionRate}%`,
              formatCurrency(row.projectValueInBase, baseCur),
              formatCurrency(row.paymentsInMonthInBase, baseCur),
              formatCurrency(liveOutstanding, baseCur),
              formatCurrency(row.commissionEarnedInMonthInBase, baseCur),
            ];
          })
        : [['No project commission activity in this month', '—', '—', '—', '—', '—', '—']],
    theme: 'grid',
    headStyles: { fillColor: [34, 34, 34], textColor: [255, 255, 255], fontSize: 7.5 },
    styles: { fontSize: 7.5, cellPadding: 4 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
  });

  y = doc.lastAutoTable.finalY + 18;

  if (stmt.payoutsInMonth.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`Commission Payouts Issued in ${stmt.monthLabel}`, 40, y);
    y += 6;

    autoTable(doc, {
      startY: y,
      margin: { left: 40, right: 40 },
      head: [['Payout Date', 'Method', 'Notes', `Amount (${baseCur})`]],
      body: stmt.payoutsInMonth.map((p) => [
        formatDateDisplay(p.payoutDate, dateFmt),
        p.paymentMethod,
        p.notes || '—',
        formatCurrency(p.amountInBase, baseCur),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [34, 34, 34], textColor: [255, 255, 255], fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 4.5 },
      columnStyles: { 3: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageH = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(
      `${settings.companyName || 'AYN Studios'} · Confidential Employee Statement`,
      40,
      pageH - 22
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 40, pageH - 22, { align: 'right' });
  }

  return doc;
}

export function downloadEmployeeStatementPdf(stmt, settings, allPayments, allCommissions) {
  const pdf = createEmployeeStatementPdf(stmt, settings, allPayments, allCommissions);
  const fileName = buildStatementFileName(stmt.employee.name, stmt.month, stmt.year);
  pdf.save(fileName);
  return fileName;
}

export async function generateAllEmployeeStatementsZip(params) {
  const { employees, month, year, data, settings } = params;
  const zip = new JSZip();
  const baseCur = settings.defaultCurrency || 'USD';
  const generatedStatements = [];

  for (const emp of employees) {
    const stmt = computeEmployeeMonthlyStatement(emp, month, year, data, baseCur);
    const pdf = createEmployeeStatementPdf(stmt, settings, data.payments, data.commissions);
    const fileName = buildStatementFileName(emp.name, month, year);
    const arrayBuffer = pdf.output('arraybuffer');
    zip.file(fileName, arrayBuffer);
    generatedStatements.push({ stmt, fileName });
  }

  const monthName = MONTH_NAMES[month - 1] || `Month_${month}`;
  const zipFileName = `AYN_Employee_Statements_${monthName}_${year}.zip`;
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, zipFileName);

  return { zipFileName, generatedStatements };
}

export function exportBusinessReportPdf(params) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(34, 34, 34);
  doc.rect(0, 0, pageWidth, 76, 'F');
  doc.setFillColor(183, 240, 0);
  doc.rect(0, 76, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(params.settings.companyName || 'AYN Studios', 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(210, 214, 208);
  doc.text(params.title.toUpperCase(), 40, 56);

  doc.setTextColor(183, 240, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(params.subtitle, pageWidth - 40, 40, { align: 'right' });
  doc.setTextColor(210, 214, 208);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Generated ${new Date().toLocaleDateString()}`, pageWidth - 40, 56, { align: 'right' });

  let y = 98;
  if (params.summaryRows.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: 40, right: 40 },
      head: [['Key Metric', 'Value']],
      body: params.summaryRows,
      theme: 'grid',
      headStyles: { fillColor: [34, 34, 34], textColor: [255, 255, 255], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 5 },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [params.tableHeaders],
    body: params.tableRows.length > 0 ? params.tableRows : [params.tableHeaders.map(() => '—')],
    theme: 'striped',
    headStyles: { fillColor: [34, 34, 34], textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 4.5 },
  });

  doc.save(params.fileName);
}
