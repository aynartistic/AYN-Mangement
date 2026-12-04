import { MONTH_NAMES, roundMoney } from './currency';

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDateRangeBounds(preset, customStart, customEnd) {
  if (preset === 'all_time') return null;

  const now = new Date();
  const today = toIsoDate(now);

  if (preset === 'today') {
    return { startDate: today, endDate: today, label: 'Today' };
  }

  if (preset === 'this_week') {
    const dayOfWeek = now.getDay();
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMon);
    return { startDate: toIsoDate(monday), endDate: today, label: 'This Week' };
  }

  if (preset === 'this_month') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { startDate: toIsoDate(first), endDate: toIsoDate(last), label: 'This Month' };
  }

  if (preset === 'last_month') {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { startDate: toIsoDate(first), endDate: toIsoDate(last), label: 'Last Month' };
  }

  if (preset === 'this_year') {
    const first = new Date(now.getFullYear(), 0, 1);
    const last = new Date(now.getFullYear(), 11, 31);
    return { startDate: toIsoDate(first), endDate: toIsoDate(last), label: 'This Year' };
  }

  const start = customStart || '2000-01-01';
  const end = customEnd || today;
  return {
    startDate: start <= end ? start : end,
    endDate: end >= start ? end : start,
    label: `${start} to ${end}`,
  };
}

export function isDateInBounds(dateStr, bounds) {
  if (!bounds) return true;
  if (!dateStr) return false;
  return dateStr >= bounds.startDate && dateStr <= bounds.endDate;
}

export function computeProjectFinancials(project, allPayments, allCommissions) {
  const projectPayments = allPayments.filter((p) => p.projectId === project.id);

  let validPaymentsReceived = 0;
  let validPaymentsReceivedInBase = 0;
  let refundsTotal = 0;
  let refundsTotalInBase = 0;

  for (const p of projectPayments) {
    if (p.paymentType === 'Refund') {
      refundsTotal += p.amount;
      refundsTotalInBase += p.amountInBase;
    } else {
      validPaymentsReceived += p.amount;
      validPaymentsReceivedInBase += p.amountInBase;
    }
  }

  const netPaymentsReceived = roundMoney(validPaymentsReceived - refundsTotal);
  const netPaymentsReceivedInBase = roundMoney(validPaymentsReceivedInBase - refundsTotalInBase);

  const outstandingAmount =
    project.status === 'Cancelled'
      ? 0
      : roundMoney(Math.max(0, project.totalValue - netPaymentsReceived));
  const outstandingAmountInBase =
    project.status === 'Cancelled'
      ? 0
      : roundMoney(Math.max(0, project.totalValueInBase - netPaymentsReceivedInBase));

  const overpaidAmount =
    project.status === 'Cancelled'
      ? 0
      : roundMoney(Math.max(0, netPaymentsReceived - project.totalValue));

  let paymentStatus = 'Unpaid';
  if (netPaymentsReceived <= 0) {
    paymentStatus = 'Unpaid';
  } else if (netPaymentsReceived + 0.005 < project.totalValue) {
    paymentStatus = 'Partially Paid';
  } else if (Math.abs(netPaymentsReceived - project.totalValue) <= 0.01) {
    paymentStatus = 'Fully Paid';
  } else {
    paymentStatus = 'Overpaid';
  }

  const projCommissions = allCommissions.filter(
    (c) => c.projectId === project.id && !c.isVoided
  );
  const commissionEarned = roundMoney(
    projCommissions.reduce((sum, c) => sum + c.amount, 0)
  );
  const commissionEarnedInBase = roundMoney(
    projCommissions.reduce((sum, c) => sum + c.amountInBase, 0)
  );

  return {
    validPaymentsReceived: roundMoney(validPaymentsReceived),
    validPaymentsReceivedInBase: roundMoney(validPaymentsReceivedInBase),
    refundsTotal: roundMoney(refundsTotal),
    refundsTotalInBase: roundMoney(refundsTotalInBase),
    netPaymentsReceived,
    netPaymentsReceivedInBase,
    outstandingAmount,
    outstandingAmountInBase,
    overpaidAmount,
    paymentStatus,
    commissionEarned,
    commissionEarnedInBase,
  };
}

export function computeBusinessMetrics(params) {
  const {
    employees,
    leads,
    projects,
    payments,
    commissions,
    payouts,
    expenses,
    dateBounds,
  } = params;

  const filteredLeads = leads.filter((l) => isDateInBounds(l.leadDate, dateBounds));
  const convertedLeads = filteredLeads.filter((l) => l.status === 'Converted').length;
  const lostLeads = filteredLeads.filter((l) => l.status === 'Lost').length;
  const leadConversionRate =
    filteredLeads.length > 0 ? roundMoney((convertedLeads / filteredLeads.length) * 100) : 0;

  const filteredProjects = projects.filter((p) => isDateInBounds(p.saleDate, dateBounds));
  const activeProjects = filteredProjects.filter((p) => p.status !== 'Cancelled');
  const cancelledProjects = filteredProjects.filter((p) => p.status === 'Cancelled');

  const totalSalesValueInBase = roundMoney(
    activeProjects.reduce((sum, p) => sum + p.totalValueInBase, 0)
  );

  const filteredPayments = payments.filter((p) => isDateInBounds(p.paymentDate, dateBounds));
  let totalPaymentsReceivedGrossInBase = 0;
  let totalRefundsInBase = 0;
  for (const p of filteredPayments) {
    if (p.paymentType === 'Refund') {
      totalRefundsInBase += p.amountInBase;
    } else {
      totalPaymentsReceivedGrossInBase += p.amountInBase;
    }
  }
  totalPaymentsReceivedGrossInBase = roundMoney(totalPaymentsReceivedGrossInBase);
  totalRefundsInBase = roundMoney(totalRefundsInBase);
  const netRevenueCollectedInBase = roundMoney(
    totalPaymentsReceivedGrossInBase - totalRefundsInBase
  );

  const totalOutstandingInBase = roundMoney(
    activeProjects.reduce((sum, proj) => {
      const summary = computeProjectFinancials(proj, payments, commissions);
      return sum + summary.outstandingAmountInBase;
    }, 0)
  );

  const filteredCommissions = commissions.filter(
    (c) => !c.isVoided && isDateInBounds(c.earnedDate, dateBounds)
  );
  const totalCommissionsEarnedInBase = roundMoney(
    filteredCommissions.reduce((sum, c) => sum + c.amountInBase, 0)
  );

  const filteredPayouts = payouts.filter((p) => isDateInBounds(p.payoutDate, dateBounds));
  const totalCommissionsPaidInBase = roundMoney(
    filteredPayouts.reduce((sum, p) => sum + p.amountInBase, 0)
  );

  const totalPendingCommissionsInBase = roundMoney(
    totalCommissionsEarnedInBase - totalCommissionsPaidInBase
  );

  const filteredExpenses = expenses.filter((e) => isDateInBounds(e.expenseDate, dateBounds));
  const totalExpensesInBase = roundMoney(
    filteredExpenses.reduce((sum, e) => sum + e.amountInBase, 0)
  );

  const netCashPositionInBase = roundMoney(
    netRevenueCollectedInBase - totalCommissionsPaidInBase - totalExpensesInBase
  );

  const netBusinessProfitInBase = roundMoney(
    netRevenueCollectedInBase - totalCommissionsEarnedInBase - totalExpensesInBase
  );

  const accrualNetProfitInBase = roundMoney(
    totalSalesValueInBase - totalCommissionsEarnedInBase - totalExpensesInBase
  );

  return {
    totalEmployees: employees.length,
    activeEmployees: employees.filter((e) => e.status === 'Active').length,
    totalLeads: filteredLeads.length,
    convertedLeads,
    lostLeads,
    leadConversionRate,
    totalSalesCount: activeProjects.length,
    totalProjectsCount: filteredProjects.length,
    cancelledProjectsCount: cancelledProjects.length,
    totalSalesValueInBase,
    totalPaymentsReceivedGrossInBase,
    totalRefundsInBase,
    netRevenueCollectedInBase,
    totalOutstandingInBase,
    totalCommissionsEarnedInBase,
    totalCommissionsPaidInBase,
    totalPendingCommissionsInBase,
    totalExpensesInBase,
    netCashPositionInBase,
    netBusinessProfitInBase,
    accrualNetProfitInBase,
  };
}

export function computeEmployeeMetrics(employee, data, dateBounds = null) {
  const empLeads = data.leads.filter(
    (l) => l.assignedEmployeeId === employee.id && isDateInBounds(l.leadDate, dateBounds)
  );
  const convertedLeads = empLeads.filter((l) => l.status === 'Converted').length;
  const lostLeads = empLeads.filter((l) => l.status === 'Lost').length;
  const conversionRate =
    empLeads.length > 0 ? roundMoney((convertedLeads / empLeads.length) * 100) : 0;

  const empProjects = data.projects.filter(
    (p) =>
      p.assignedEmployeeId === employee.id &&
      p.status !== 'Cancelled' &&
      isDateInBounds(p.saleDate, dateBounds)
  );
  const totalSalesValueInBase = roundMoney(
    empProjects.reduce((s, p) => s + p.totalValueInBase, 0)
  );

  const empPayments = data.payments.filter(
    (p) => p.employeeId === employee.id && isDateInBounds(p.paymentDate, dateBounds)
  );
  let grossPay = 0;
  let refunds = 0;
  for (const p of empPayments) {
    if (p.paymentType === 'Refund') refunds += p.amountInBase;
    else grossPay += p.amountInBase;
  }

  const totalOutstandingInBase = roundMoney(
    empProjects.reduce((s, proj) => {
      return s + computeProjectFinancials(proj, data.payments, data.commissions).outstandingAmountInBase;
    }, 0)
  );

  const empComms = data.commissions.filter(
    (c) => c.employeeId === employee.id && !c.isVoided && isDateInBounds(c.earnedDate, dateBounds)
  );
  const totalCommissionEarnedInBase = roundMoney(
    empComms.reduce((s, c) => s + c.amountInBase, 0)
  );

  const empPayouts = data.payouts.filter(
    (p) => p.employeeId === employee.id && isDateInBounds(p.payoutDate, dateBounds)
  );
  const totalCommissionPaidInBase = roundMoney(
    empPayouts.reduce((s, p) => s + p.amountInBase, 0)
  );

  return {
    employee,
    totalAssignedLeads: empLeads.length,
    convertedLeads,
    lostLeads,
    conversionRate,
    totalSalesCount: empProjects.length,
    totalSalesValueInBase,
    totalPaymentsReceivedInBase: roundMoney(grossPay),
    totalRefundsInBase: roundMoney(refunds),
    netPaymentsReceivedInBase: roundMoney(grossPay - refunds),
    totalOutstandingInBase,
    totalCommissionEarnedInBase,
    totalCommissionPaidInBase,
    totalPendingCommissionInBase: roundMoney(
      totalCommissionEarnedInBase - totalCommissionPaidInBase
    ),
  };
}

export function computeEmployeeMonthlyStatement(employee, month, year, data, baseCurrency) {
  const monthStr = String(month).padStart(2, '0');
  const monthPrefix = `${year}-${monthStr}-`;
  const monthStart = `${year}-${monthStr}-01`;
  const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;

  const leadsInMonth = data.leads.filter(
    (l) => l.assignedEmployeeId === employee.id && l.leadDate.startsWith(monthPrefix)
  );
  const leadsConvertedInMonth = leadsInMonth.filter((l) => l.status === 'Converted').length;
  const leadsLostInMonth = leadsInMonth.filter((l) => l.status === 'Lost').length;
  const conversionRateInMonth =
    leadsInMonth.length > 0
      ? roundMoney((leadsConvertedInMonth / leadsInMonth.length) * 100)
      : 0;

  const projectsSoldInMonth = data.projects.filter(
    (p) => p.assignedEmployeeId === employee.id && p.saleDate.startsWith(monthPrefix)
  );
  const activeMonthProjects = projectsSoldInMonth.filter((p) => p.status !== 'Cancelled');
  const totalSalesValueInMonth = roundMoney(
    activeMonthProjects.reduce((s, p) => s + p.totalValueInBase, 0)
  );

  const paymentsInMonth = data.payments.filter(
    (p) => p.employeeId === employee.id && p.paymentDate.startsWith(monthPrefix)
  );
  let payGross = 0;
  let payRefund = 0;
  for (const p of paymentsInMonth) {
    if (p.paymentType === 'Refund') payRefund += p.amountInBase;
    else payGross += p.amountInBase;
  }

  const outstandingOnMonthProjects = roundMoney(
    activeMonthProjects.reduce((s, proj) => {
      return s + computeProjectFinancials(proj, data.payments, data.commissions).outstandingAmountInBase;
    }, 0)
  );

  const allEmpComms = data.commissions.filter(
    (c) => c.employeeId === employee.id && !c.isVoided
  );
  const allEmpPayouts = data.payouts.filter((p) => p.employeeId === employee.id);

  const earnedBeforeMonth = allEmpComms
    .filter((c) => c.earnedDate < monthStart)
    .reduce((s, c) => s + c.amountInBase, 0);
  const paidBeforeMonth = allEmpPayouts
    .filter((p) => p.payoutDate < monthStart)
    .reduce((s, p) => s + p.amountInBase, 0);

  const openingCommissionBalance = roundMoney(earnedBeforeMonth - paidBeforeMonth);

  const commissionsEarnedRecordsInMonth = allEmpComms.filter((c) =>
    c.earnedDate.startsWith(monthPrefix)
  );
  const payoutsInMonth = allEmpPayouts.filter((p) =>
    p.payoutDate.startsWith(monthPrefix)
  );

  const commissionEarnedInMonth = roundMoney(
    commissionsEarnedRecordsInMonth.reduce((s, c) => s + c.amountInBase, 0)
  );
  const commissionPaidInMonth = roundMoney(
    payoutsInMonth.reduce((s, p) => s + p.amountInBase, 0)
  );
  const closingCommissionBalance = roundMoney(
    openingCommissionBalance + commissionEarnedInMonth - commissionPaidInMonth
  );

  const involvedProjectIds = new Set([
    ...projectsSoldInMonth.map((p) => p.id),
    ...paymentsInMonth.map((p) => p.projectId),
    ...commissionsEarnedRecordsInMonth.map((c) => c.projectId),
  ]);

  const projectCommissionBreakdown = Array.from(involvedProjectIds)
    .map((pid) => {
      const proj = data.projects.find((p) => p.id === pid);
      if (!proj) return null;
      const projPaysInMonth = paymentsInMonth
        .filter((p) => p.projectId === pid)
        .reduce((s, p) => s + (p.paymentType === 'Refund' ? -p.amountInBase : p.amountInBase), 0);
      const projCommInMonth = commissionsEarnedRecordsInMonth
        .filter((c) => c.projectId === pid)
        .reduce((s, c) => s + c.amountInBase, 0);
      const summary = computeProjectFinancials(proj, data.payments, data.commissions);
      return {
        projectId: proj.id,
        projectName: proj.projectName,
        clientName: proj.clientName,
        projectValueInBase: proj.totalValueInBase,
        originalCurrency: proj.currency,
        originalValue: proj.totalValue,
        commissionRate: proj.commissionPercentageSnapshot,
        paymentsInMonthInBase: roundMoney(projPaysInMonth),
        outstandingInBase: summary.outstandingAmountInBase,
        commissionEarnedInMonthInBase: roundMoney(projCommInMonth),
      };
    })
    .filter((x) => x !== null);

  return {
    employee,
    month,
    year,
    monthLabel,
    monthPrefix,
    baseCurrency,
    leadsInMonth,
    leadsAssignedInMonth: leadsInMonth.length,
    leadsConvertedInMonth,
    leadsLostInMonth,
    conversionRateInMonth,
    projectsSoldInMonth,
    totalSalesValueInMonth,
    paymentsInMonth,
    totalPaymentsReceivedInMonth: roundMoney(payGross),
    totalRefundsInMonth: roundMoney(payRefund),
    netPaymentsReceivedInMonth: roundMoney(payGross - payRefund),
    outstandingOnMonthProjects,
    commissionsEarnedRecordsInMonth,
    payoutsInMonth,
    openingCommissionBalance,
    commissionEarnedInMonth,
    commissionPaidInMonth,
    closingCommissionBalance,
    projectCommissionBreakdown,
  };
}

export function buildMonthlyTrendSeries(
  projects,
  payments,
  commissions,
  expenses,
  monthsCount = 6,
  anchorYear
) {
  const buckets = [];

  if (anchorYear) {
    for (let m = 0; m < 12; m++) {
      const prefix = `${anchorYear}-${String(m + 1).padStart(2, '0')}`;
      buckets.push({
        key: prefix,
        label: `${MONTH_NAMES[m].slice(0, 3)}`,
        sales: 0,
        revenueCollected: 0,
        commissions: 0,
        expenses: 0,
      });
    }
  } else {
    const now = new Date();
    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.push({
        key: prefix,
        label: `${MONTH_NAMES[d.getMonth()].slice(0, 3)} '${String(d.getFullYear()).slice(2)}`,
        sales: 0,
        revenueCollected: 0,
        commissions: 0,
        expenses: 0,
      });
    }
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));

  for (const p of projects) {
    if (p.status === 'Cancelled') continue;
    const b = bucketMap.get(p.saleDate.slice(0, 7));
    if (b) b.sales = roundMoney(b.sales + p.totalValueInBase);
  }

  for (const pay of payments) {
    const b = bucketMap.get(pay.paymentDate.slice(0, 7));
    if (b) {
      const delta = pay.paymentType === 'Refund' ? -pay.amountInBase : pay.amountInBase;
      b.revenueCollected = roundMoney(b.revenueCollected + delta);
    }
  }

  for (const c of commissions) {
    if (c.isVoided) continue;
    const b = bucketMap.get(c.earnedDate.slice(0, 7));
    if (b) b.commissions = roundMoney(b.commissions + c.amountInBase);
  }

  for (const e of expenses) {
    const b = bucketMap.get(e.expenseDate.slice(0, 7));
    if (b) b.expenses = roundMoney(b.expenses + e.amountInBase);
  }

  return buckets;
}

function parseIsoDateLocal(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function buildDashboardTrendSeries(
  projects,
  payments,
  commissions,
  expenses,
  preset,
  dateBounds
) {
  const buckets = [];
  let granularity = 'month';

  if (!dateBounds) {
    // All Time: span from earliest record month to latest/current month
    const allDates = [
      ...projects.map((p) => p.saleDate),
      ...payments.map((p) => p.paymentDate),
      ...commissions.filter((c) => !c.isVoided).map((c) => c.earnedDate),
      ...expenses.map((e) => e.expenseDate),
    ].filter((d) => typeof d === 'string' && d.length >= 7);

    const now = new Date();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let minYm = currentYm;
    let maxYm = currentYm;
    if (allDates.length > 0) {
      allDates.sort();
      minYm = allDates[0].slice(0, 7);
      const lastRecordYm = allDates[allDates.length - 1].slice(0, 7);
      maxYm = lastRecordYm > currentYm ? lastRecordYm : currentYm;
    } else {
      const sixAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      minYm = `${sixAgo.getFullYear()}-${String(sixAgo.getMonth() + 1).padStart(2, '0')}`;
    }

    const [startY, startM] = minYm.split('-').map(Number);
    const [endY, endM] = maxYm.split('-').map(Number);
    const cur = new Date(startY, startM - 1, 1);
    const end = new Date(endY, endM - 1, 1);
    const multiYear = startY !== endY;

    while (cur <= end) {
      const prefix = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
      const label = multiYear
        ? `${MONTH_NAMES[cur.getMonth()].slice(0, 3)} '${String(cur.getFullYear()).slice(2)}`
        : MONTH_NAMES[cur.getMonth()].slice(0, 3);
      buckets.push({
        key: prefix,
        label,
        sales: 0,
        revenueCollected: 0,
        commissions: 0,
        expenses: 0,
      });
      cur.setMonth(cur.getMonth() + 1);
    }
  } else {
    const startDt = parseIsoDateLocal(dateBounds.startDate);
    const endDt = parseIsoDateLocal(dateBounds.endDate);

    if (startDt && endDt) {
      const diffDays = Math.round((endDt - startDt) / 86400000) + 1;
      if (diffDays <= 45) {
        granularity = 'day';
        const cur = new Date(startDt);
        while (cur <= endDt) {
          const iso = toIsoDate(cur);
          const monthShort = MONTH_NAMES[cur.getMonth()].slice(0, 3);
          const label =
            preset === 'this_week'
              ? `${cur.toLocaleDateString('en-US', { weekday: 'short' })} ${cur.getDate()}`
              : `${monthShort} ${cur.getDate()}`;
          buckets.push({
            key: iso,
            label,
            sales: 0,
            revenueCollected: 0,
            commissions: 0,
            expenses: 0,
          });
          cur.setDate(cur.getDate() + 1);
        }
      } else {
        granularity = 'month';
        const cur = new Date(startDt.getFullYear(), startDt.getMonth(), 1);
        const end = new Date(endDt.getFullYear(), endDt.getMonth(), 1);
        const multiYear = startDt.getFullYear() !== endDt.getFullYear();
        while (cur <= end) {
          const prefix = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
          const label = multiYear
            ? `${MONTH_NAMES[cur.getMonth()].slice(0, 3)} '${String(cur.getFullYear()).slice(2)}`
            : MONTH_NAMES[cur.getMonth()].slice(0, 3);
          buckets.push({
            key: prefix,
            label,
            sales: 0,
            revenueCollected: 0,
            commissions: 0,
            expenses: 0,
          });
          cur.setMonth(cur.getMonth() + 1);
        }
      }
    }
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  const keySliceLen = granularity === 'day' ? 10 : 7;

  for (const p of projects) {
    if (p.status === 'Cancelled' || !isDateInBounds(p.saleDate, dateBounds)) continue;
    const b = bucketMap.get(String(p.saleDate || '').slice(0, keySliceLen));
    if (b) b.sales = roundMoney(b.sales + p.totalValueInBase);
  }

  for (const pay of payments) {
    if (!isDateInBounds(pay.paymentDate, dateBounds)) continue;
    const b = bucketMap.get(String(pay.paymentDate || '').slice(0, keySliceLen));
    if (b) {
      const delta = pay.paymentType === 'Refund' ? -pay.amountInBase : pay.amountInBase;
      b.revenueCollected = roundMoney(b.revenueCollected + delta);
    }
  }

  for (const c of commissions) {
    if (c.isVoided || !isDateInBounds(c.earnedDate, dateBounds)) continue;
    const b = bucketMap.get(String(c.earnedDate || '').slice(0, keySliceLen));
    if (b) b.commissions = roundMoney(b.commissions + c.amountInBase);
  }

  for (const e of expenses) {
    if (!isDateInBounds(e.expenseDate, dateBounds)) continue;
    const b = bucketMap.get(String(e.expenseDate || '').slice(0, keySliceLen));
    if (b) b.expenses = roundMoney(b.expenses + e.amountInBase);
  }

  const hasData = buckets.some(
    (b) => b.sales !== 0 || b.revenueCollected !== 0 || b.commissions !== 0 || b.expenses !== 0
  );

  return { buckets, granularity, hasData };
}

export function buildExpenseCategoryBreakdown(expenses, dateBounds) {
  const filtered = expenses.filter((e) => isDateInBounds(e.expenseDate, dateBounds));
  const map = new Map();
  let total = 0;

  for (const e of filtered) {
    const cat = e.category || 'Other';
    const amt = Number(e.amountInBase || 0);
    map.set(cat, roundMoney((map.get(cat) || 0) + amt));
    total = roundMoney(total + amt);
  }

  const categories = Array.from(map.entries())
    .map(([name, amount]) => ({
      name,
      amount,
      percentage: total > 0 ? roundMoney((amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return { categories, totalExpensesInBase: total };
}
