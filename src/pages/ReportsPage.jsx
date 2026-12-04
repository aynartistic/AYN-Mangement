import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency, MONTH_NAMES, roundMoney } from '../lib/currency';
import {
  buildMonthlyTrendSeries,
  computeBusinessMetrics,
  computeEmployeeMetrics,
  computeProjectFinancials,
} from '../lib/financeEngine';
import { exportBusinessReportPdf } from '../lib/pdfGenerator';

const REPORT_OPTIONS = [
  { value: 'monthly_business', label: 'Monthly Business Report' },
  { value: 'yearly_business', label: 'Yearly Business Report' },
  { value: 'employee_performance', label: 'Employee Performance Report' },
  { value: 'employee_sales', label: 'Employee Sales Report' },
  { value: 'employee_commission', label: 'Employee Commission Report' },
  { value: 'payment_collection', label: 'Payment Collection Report' },
  { value: 'outstanding_payments', label: 'Outstanding Payments Report' },
  { value: 'business_expense', label: 'Business Expense Report' },
  { value: 'project_report', label: 'Project Report' },
];

export function ReportsPage() {
  const {
    employees,
    leads,
    projects,
    payments,
    commissions,
    payouts,
    expenses,
    settings,
  } = useBusinessData();
  const { isDark } = useTheme();

  const chartGridColor = isDark ? '#2c3027' : '#e4e5df';
  const chartTickColor = isDark ? '#a1a1aa' : '#555555';
  const chartSalesBar = isDark ? '#f3f4f0' : '#222222';
  const tooltipStyle = {
    backgroundColor: isDark ? '#181a15' : '#ffffff',
    border: `1px solid ${isDark ? '#2c3027' : '#e4e5df'}`,
    borderRadius: '8px',
    color: isDark ? '#f3f4f0' : '#222222',
    fontSize: '12px',
  };

  const now = new Date();
  const [reportType, setReportType] = useState('monthly_business');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [empFilter, setEmpFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [useCustomRange, setUseCustomRange] = useState(false);
  const [customStart, setCustomStart] = useState(`${now.getFullYear()}-01-01`);
  const [customEnd, setCustomEnd] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`
  );

  const baseCur = settings.defaultCurrency || 'USD';

  const activeBounds = useMemo(() => {
    if (useCustomRange) {
      return {
        startDate: customStart,
        endDate: customEnd,
        label: `${customStart} to ${customEnd}`,
      };
    }
    if (reportType === 'yearly_business') {
      return {
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        label: `Year ${year}`,
      };
    }
    const mm = String(month).padStart(2, '0');
    const lastDay = new Date(year, month, 0).getDate();
    return {
      startDate: `${year}-${mm}-01`,
      endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
      label: `${MONTH_NAMES[month - 1]} ${year}`,
    };
  }, [useCustomRange, customStart, customEnd, reportType, month, year]);

  const scopedProjects = useMemo(
    () =>
      projects.filter((p) => {
        if (empFilter !== 'All' && p.assignedEmployeeId !== empFilter) return false;
        if (statusFilter !== 'All' && p.status !== statusFilter) return false;
        return p.saleDate >= activeBounds.startDate && p.saleDate <= activeBounds.endDate;
      }),
    [projects, empFilter, statusFilter, activeBounds]
  );

  const scopedEmployees = useMemo(
    () =>
      empFilter === 'All' ? employees : employees.filter((e) => e.id === empFilter),
    [employees, empFilter]
  );

  const scopedBusiness = useMemo(
    () =>
      computeBusinessMetrics({
        employees: scopedEmployees,
        leads:
          empFilter === 'All'
            ? leads
            : leads.filter((l) => l.assignedEmployeeId === empFilter),
        projects: scopedProjects,
        payments:
          empFilter === 'All'
            ? payments
            : payments.filter((p) => p.employeeId === empFilter),
        commissions:
          empFilter === 'All'
            ? commissions
            : commissions.filter((c) => c.employeeId === empFilter),
        payouts:
          empFilter === 'All'
            ? payouts
            : payouts.filter((p) => p.employeeId === empFilter),
        expenses,
        dateBounds: activeBounds,
      }),
    [scopedEmployees, empFilter, leads, scopedProjects, payments, commissions, payouts, expenses, activeBounds]
  );

  const yearlyComparison = useMemo(
    () => buildMonthlyTrendSeries(projects, payments, commissions, expenses, 12, year),
    [projects, payments, commissions, expenses, year]
  );

  const reportPayload = useMemo(() => {
    const label = REPORT_OPTIONS.find((r) => r.value === reportType)?.label || 'Report';

    if (reportType === 'monthly_business' || reportType === 'yearly_business') {
      const summaryRows = [
        ['Total Sales Value', formatCurrency(scopedBusiness.totalSalesValueInBase, baseCur)],
        [
          'Payments Received (Gross)',
          formatCurrency(scopedBusiness.totalPaymentsReceivedGrossInBase, baseCur),
        ],
        ['Refunds Issued', formatCurrency(scopedBusiness.totalRefundsInBase, baseCur)],
        [
          'Net Revenue Collected',
          formatCurrency(scopedBusiness.netRevenueCollectedInBase, baseCur),
        ],
        ['Outstanding Receivables', formatCurrency(scopedBusiness.totalOutstandingInBase, baseCur)],
        ['Commissions Earned', formatCurrency(scopedBusiness.totalCommissionsEarnedInBase, baseCur)],
        ['Commissions Paid', formatCurrency(scopedBusiness.totalCommissionsPaidInBase, baseCur)],
        ['Business Expenses', formatCurrency(scopedBusiness.totalExpensesInBase, baseCur)],
        ['Net Cash Position', formatCurrency(scopedBusiness.netCashPositionInBase, baseCur)],
        ['Net Business Profit', formatCurrency(scopedBusiness.netBusinessProfitInBase, baseCur)],
      ];

      const empRows = scopedEmployees.map((emp) => {
        const m = computeEmployeeMetrics(
          emp,
          { leads, projects, payments, commissions, payouts },
          activeBounds
        );
        return [
          emp.name,
          m.totalSalesCount,
          formatCurrency(m.totalSalesValueInBase, baseCur),
          formatCurrency(m.netPaymentsReceivedInBase, baseCur),
          formatCurrency(m.totalOutstandingInBase, baseCur),
          formatCurrency(m.totalCommissionEarnedInBase, baseCur),
        ];
      });

      return {
        title: label,
        summaryRows,
        headers: ['Employee', 'Sales', 'Sales Value', 'Collected', 'Outstanding', 'Comm. Earned'],
        rows: empRows,
      };
    }

    if (reportType === 'employee_performance') {
      const rows = scopedEmployees.map((emp) => {
        const m = computeEmployeeMetrics(
          emp,
          { leads, projects, payments, commissions, payouts },
          activeBounds
        );
        return [
          emp.name,
          m.totalSalesCount,
          formatCurrency(m.totalSalesValueInBase, baseCur),
          formatCurrency(m.netPaymentsReceivedInBase, baseCur),
          formatCurrency(m.totalOutstandingInBase, baseCur),
          formatCurrency(m.totalCommissionEarnedInBase, baseCur),
          formatCurrency(m.totalPendingCommissionInBase, baseCur),
        ];
      });
      return {
        title: label,
        summaryRows: [
          ['Active Sales Count', String(scopedBusiness.totalSalesCount)],
          ['Sales Value', formatCurrency(scopedBusiness.totalSalesValueInBase, baseCur)],
          ['Payments Collected', formatCurrency(scopedBusiness.netRevenueCollectedInBase, baseCur)],
          ['Commissions Earned', formatCurrency(scopedBusiness.totalCommissionsEarnedInBase, baseCur)],
        ],
        headers: [
          'Employee',
          'Active Sales',
          'Sales Value',
          'Collected',
          'Outstanding',
          'Comm. Earned',
          'Pending Comm.',
        ],
        rows,
      };
    }

    if (reportType === 'employee_sales') {
      const rows = scopedEmployees.map((emp) => {
        const m = computeEmployeeMetrics(
          emp,
          { leads, projects, payments, commissions, payouts },
          activeBounds
        );
        return [
          emp.name,
          m.totalSalesCount,
          formatCurrency(m.totalSalesValueInBase, baseCur),
          formatCurrency(m.netPaymentsReceivedInBase, baseCur),
          formatCurrency(m.totalOutstandingInBase, baseCur),
        ];
      });
      return {
        title: label,
        summaryRows: [
          ['Active Sales Count', String(scopedBusiness.totalSalesCount)],
          ['Total Sales Value', formatCurrency(scopedBusiness.totalSalesValueInBase, baseCur)],
        ],
        headers: ['Employee', 'Sales Count', 'Sales Value', 'Payments Received', 'Outstanding'],
        rows,
      };
    }

    if (reportType === 'employee_commission') {
      const rows = scopedEmployees.map((emp) => {
        const m = computeEmployeeMetrics(
          emp,
          { leads, projects, payments, commissions, payouts },
          activeBounds
        );
        return [
          emp.name,
          `${emp.commissionPercentage}%`,
          formatCurrency(m.totalCommissionEarnedInBase, baseCur),
          formatCurrency(m.totalCommissionPaidInBase, baseCur),
          formatCurrency(m.totalPendingCommissionInBase, baseCur),
        ];
      });
      return {
        title: label,
        summaryRows: [
          ['Total Earned', formatCurrency(scopedBusiness.totalCommissionsEarnedInBase, baseCur)],
          ['Total Paid', formatCurrency(scopedBusiness.totalCommissionsPaidInBase, baseCur)],
          ['Net Period Balance', formatCurrency(scopedBusiness.totalPendingCommissionsInBase, baseCur)],
        ],
        headers: ['Employee', 'Current Rate', 'Earned', 'Paid', 'Pending Balance'],
        rows,
      };
    }

    if (reportType === 'payment_collection') {
      const filteredPays = payments.filter((p) => {
        if (empFilter !== 'All' && p.employeeId !== empFilter) return false;
        return p.paymentDate >= activeBounds.startDate && p.paymentDate <= activeBounds.endDate;
      });
      return {
        title: label,
        summaryRows: [
          [
            'Gross Payments',
            formatCurrency(scopedBusiness.totalPaymentsReceivedGrossInBase, baseCur),
          ],
          ['Refunds', formatCurrency(scopedBusiness.totalRefundsInBase, baseCur)],
          ['Net Collected', formatCurrency(scopedBusiness.netRevenueCollectedInBase, baseCur)],
        ],
        headers: ['Date', 'Project', 'Client', 'Type', 'Method', 'Amount'],
        rows: filteredPays.map((p) => [
          p.paymentDate,
          p.projectName,
          p.clientName,
          p.paymentType,
          p.paymentMethod,
          `${p.paymentType === 'Refund' ? '-' : ''}${formatCurrency(p.amountInBase, baseCur)}`,
        ]),
      };
    }

    if (reportType === 'outstanding_payments') {
      const unpaidProjects = projects
        .filter((p) => {
          if (p.status === 'Cancelled') return false;
          if (empFilter !== 'All' && p.assignedEmployeeId !== empFilter) return false;
          if (statusFilter !== 'All' && p.status !== statusFilter) return false;
          return true;
        })
        .map((p) => ({
          project: p,
          summary: computeProjectFinancials(p, payments, commissions),
        }))
        .filter((item) => item.summary.outstandingAmountInBase > 0);

      const totalOut = roundMoney(
        unpaidProjects.reduce((s, x) => s + x.summary.outstandingAmountInBase, 0)
      );

      return {
        title: label,
        summaryRows: [
          ['Projects with Balance', String(unpaidProjects.length)],
          ['Total Outstanding Balance', formatCurrency(totalOut, baseCur)],
        ],
        headers: ['Project', 'Client', 'Employee', 'Total Value', 'Collected', 'Outstanding'],
        rows: unpaidProjects.map(({ project, summary }) => [
          project.projectName,
          project.clientName,
          project.assignedEmployeeName,
          formatCurrency(project.totalValueInBase, baseCur),
          formatCurrency(summary.netPaymentsReceivedInBase, baseCur),
          formatCurrency(summary.outstandingAmountInBase, baseCur),
        ]),
      };
    }

    if (reportType === 'business_expense') {
      const filteredExp = expenses.filter(
        (e) => e.expenseDate >= activeBounds.startDate && e.expenseDate <= activeBounds.endDate
      );
      const totalExp = roundMoney(filteredExp.reduce((s, e) => s + e.amountInBase, 0));
      return {
        title: label,
        summaryRows: [
          ['Expense Entries', String(filteredExp.length)],
          ['Total Expenses', formatCurrency(totalExp, baseCur)],
        ],
        headers: ['Date', 'Title', 'Category', 'Method', 'Amount'],
        rows: filteredExp.map((e) => [
          e.expenseDate,
          e.title,
          e.category,
          e.paymentMethod,
          formatCurrency(e.amountInBase, baseCur),
        ]),
      };
    }

    return {
      title: label,
      summaryRows: [
        ['Total Projects', String(scopedProjects.length)],
        ['Active Sales Value', formatCurrency(scopedBusiness.totalSalesValueInBase, baseCur)],
      ],
      headers: ['Sale Date', 'Project', 'Client', 'Employee', 'Status', 'Value', 'Outstanding'],
      rows: scopedProjects.map((p) => {
        const s = computeProjectFinancials(p, payments, commissions);
        return [
          p.saleDate,
          p.projectName,
          p.clientName,
          p.assignedEmployeeName,
          p.status,
          formatCurrency(p.totalValueInBase, baseCur),
          formatCurrency(s.outstandingAmountInBase, baseCur),
        ];
      }),
    };
  }, [
    reportType,
    scopedBusiness,
    baseCur,
    scopedEmployees,
    leads,
    projects,
    payments,
    commissions,
    payouts,
    activeBounds,
    empFilter,
    statusFilter,
    expenses,
    scopedProjects,
  ]);

  const handleExportPdf = () => {
    exportBusinessReportPdf({
      title: reportPayload.title,
      subtitle: activeBounds.label,
      settings,
      summaryRows: reportPayload.summaryRows,
      tableHeaders: reportPayload.headers,
      tableRows: reportPayload.rows,
      fileName: `AYN_${reportType}_${activeBounds.startDate}_${activeBounds.endDate}.pdf`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Reports & Analytics
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Generate real-time financial, employee, payment, and project reports from Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportPdf}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export PDF
        </button>
      </div>

      {/* Report Selector & Filters */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg font-medium"
            >
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
              Month
            </label>
            <select
              disabled={useCustomRange || reportType === 'yearly_business'}
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg disabled:opacity-50"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
              Year
            </label>
            <input
              type="number"
              disabled={useCustomRange}
              min={2020}
              max={2050}
              value={year}
              onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
              Employee
            </label>
            <select
              value={empFilter}
              onChange={(e) => setEmpFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              <option value="All">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e4e5df] dark:border-[#2c3027]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#222222] dark:text-neutral-200 cursor-pointer">
              <input
                type="checkbox"
                checked={useCustomRange}
                onChange={(e) => setUseCustomRange(e.target.checked)}
                className="rounded"
              />
              Use Custom Date Range
            </label>
            {useCustomRange && (
              <div className="grid grid-cols-2 gap-1.5 w-full sm:w-auto min-w-0 text-xs">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full min-w-0 px-2 py-1 font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full min-w-0 px-2 py-1 font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded"
                />
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-neutral-500 dark:text-neutral-400">Project Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-md"
            >
              <option value="All">All</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {reportPayload.summaryRows.map(([k, v], idx) => (
          <div
            key={k}
            className={`rounded-xl p-4 border ${
              idx === 0
                ? 'bg-[#b7f000] border-[#a5d900] text-[#222222]'
                : idx === reportPayload.summaryRows.length - 1
                  ? 'bg-[#222222] dark:bg-[#1e211a] border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] dark:border-t-[#b7f000] text-white'
                  : 'bg-white dark:bg-[#181a15] border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0]'
            }`}
          >
            <div
              className={`text-[11px] font-medium ${
                idx === 0
                  ? 'text-[#222222]/80 font-semibold'
                  : idx === reportPayload.summaryRows.length - 1
                    ? 'text-neutral-300'
                    : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {k}
            </div>
            <div
              className={`font-mono tabular-nums text-base font-bold mt-1 ${
                idx === reportPayload.summaryRows.length - 1 && idx !== 0 ? 'text-[#b7f000]' : ''
              }`}
            >
              {v}
            </div>
          </div>
        ))}
      </div>

      {/* Yearly Comparison Chart when viewing Yearly Business Report */}
      {reportType === 'yearly_business' && (
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-4 sm:p-6 shadow-xs min-w-0">
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0] mb-1">
            {year} Monthly Comparison ({baseCur})
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
            Sales vs. Revenue Collected vs. Expenses
          </p>
          {yearlyComparison.every(
            (m) => m.sales === 0 && m.revenueCollected === 0 && m.expenses === 0
          ) ? (
            <div className="h-56 flex flex-col items-center justify-center text-center text-sm text-neutral-500 dark:text-neutral-400 bg-[#f3f4f0]/50 dark:bg-[#22251e]/50 rounded-xl border border-dashed border-[#e4e5df] dark:border-[#2c3027]">
              No sales, payments, or expenses recorded for {year}.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: chartTickColor }} />
                  <YAxis tick={{ fontSize: 11, fill: chartTickColor }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => formatCurrency(Number(val ?? 0), baseCur)}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, color: chartTickColor }} />
                  <Bar dataKey="sales" name="Sales" fill={chartSalesBar} radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="revenueCollected"
                    name="Collected"
                    fill="#b7f000"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* Report Data Table */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e4e5df] dark:border-[#2c3027] flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
            {reportPayload.title} — {activeBounds.label}
          </h3>
          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
            {reportPayload.rows.length} rows
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                {reportPayload.headers.map((h) => (
                  <th key={h} className="py-3 px-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {reportPayload.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={reportPayload.headers.length}
                    className="py-8 text-center text-neutral-500 dark:text-neutral-400"
                  >
                    No records found for this report period.
                  </td>
                </tr>
              ) : (
                reportPayload.rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60">
                    {r.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-2.5 px-4 ${
                          typeof cell === 'number' ||
                          (typeof cell === 'string' && /^[-+$€£₹]/.test(cell))
                            ? 'font-mono tabular-nums'
                            : ''
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
