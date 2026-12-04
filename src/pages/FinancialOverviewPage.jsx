import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBusinessData } from '../context/BusinessDataContext';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency, todayIsoDate } from '../lib/currency';
import { computeBusinessMetrics, getDateRangeBounds } from '../lib/financeEngine';

const PRESETS = [
  { value: 'all_time', label: 'All Time' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export function FinancialOverviewPage() {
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

  const [preset, setPreset] = useState('all_time');
  const [customStart, setCustomStart] = useState(() => `${new Date().getFullYear()}-01-01`);
  const [customEnd, setCustomEnd] = useState(todayIsoDate);

  const baseCur = settings.defaultCurrency || 'USD';
  const dateBounds = useMemo(
    () => getDateRangeBounds(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const metrics = useMemo(
    () =>
      computeBusinessMetrics({
        employees,
        leads,
        projects,
        payments,
        commissions,
        payouts,
        expenses,
        dateBounds,
      }),
    [employees, leads, projects, payments, commissions, payouts, expenses, dateBounds]
  );

  const stats = [
    {
      label: 'Total Sales Value',
      value: formatCurrency(metrics.totalSalesValueInBase, baseCur),
      note: 'Contracted value of non-cancelled projects (not cash received)',
    },
    {
      label: 'Total Payments Received (Gross)',
      value: formatCurrency(metrics.totalPaymentsReceivedGrossInBase, baseCur),
      note: 'Valid client payments collected before refunds',
    },
    {
      label: 'Total Refunds',
      value: formatCurrency(metrics.totalRefundsInBase, baseCur),
      note: 'Tracked separately; deducted to compute Net Revenue Collected',
      tone: 'danger',
    },
    {
      label: 'Net Revenue Collected',
      value: formatCurrency(metrics.netRevenueCollectedInBase, baseCur),
      note: 'Payments Received minus Refunds',
      lime: true,
    },
    {
      label: 'Total Outstanding Client Payments',
      value: formatCurrency(metrics.totalOutstandingInBase, baseCur),
      note: 'Unpaid receivables still owed by clients',
      tone: 'warn',
    },
    {
      label: 'Employee Commissions Earned',
      value: formatCurrency(metrics.totalCommissionsEarnedInBase, baseCur),
      note: 'Total earned commission obligations (net of refund reversals)',
    },
    {
      label: 'Employee Commissions Paid',
      value: formatCurrency(metrics.totalCommissionsPaidInBase, baseCur),
      note: 'Actual cash payouts disbursed to employees',
    },
    {
      label: 'Pending Employee Commissions',
      value: formatCurrency(metrics.totalPendingCommissionsInBase, baseCur),
      note: 'Commission Liability = Earned - Paid (not yet paid out)',
      tone: 'warn',
    },
    {
      label: 'Total Business Expenses',
      value: formatCurrency(metrics.totalExpensesInBase, baseCur),
      note: 'Operating expenses recorded in period',
    },
    {
      label: 'Net Cash Position',
      value: formatCurrency(metrics.netCashPositionInBase, baseCur),
      note: 'Actual cash in hand after refunds, commission payouts, and expenses',
      dark: true,
    },
  ];

  const chartData = useMemo(
    () => [
      {
        name: 'Sales Value',
        value: metrics.totalSalesValueInBase,
        color: isDark ? '#e5e7eb' : '#222222',
      },
      {
        name: 'Net Collected',
        value: metrics.netRevenueCollectedInBase,
        color: '#b7f000',
      },
      {
        name: 'Outstanding',
        value: metrics.totalOutstandingInBase,
        color: '#D97706',
      },
      {
        name: 'Comm. Paid',
        value: metrics.totalCommissionsPaidInBase,
        color: '#2563EB',
      },
      {
        name: 'Expenses',
        value: metrics.totalExpensesInBase,
        color: '#DC2626',
      },
      {
        name: 'Net Cash',
        value: metrics.netCashPositionInBase,
        color: '#16A34A',
      },
    ],
    [metrics, isDark]
  );

  const hasChartData = chartData.some((item) => item.value !== 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Business Financial Overview
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Accrual vs. cash position reconciliation in base currency ({baseCur}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPreset(p.value)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                preset === p.value
                  ? 'bg-[#b7f000] text-[#222222]'
                  : 'text-[#222222] dark:text-neutral-300 hover:bg-[#f3f4f0] dark:hover:bg-[#22251e]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {preset === 'custom' && (
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
          <span className="font-medium text-[#222222] dark:text-[#f3f4f0] shrink-0">
            Custom Range:
          </span>
          <div className="grid grid-cols-2 gap-2 w-full sm:w-auto min-w-0">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="w-full min-w-0 px-2.5 py-1.5 font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="w-full min-w-0 px-2.5 py-1.5 font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
        </div>
      )}

      {/* Financial Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className={`rounded-2xl p-5 border shadow-xs transition-all hover:shadow-sm ${
              s.dark
                ? 'bg-[#222222] dark:bg-[#1e211a] border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] dark:border-t-[#b7f000] text-white'
                : s.lime
                  ? 'bg-[#b7f000] border-[#a5d900] text-[#222222]'
                  : 'bg-white dark:bg-[#181a15] border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0]'
            }`}
          >
            <div
              className={`text-xs font-semibold ${
                s.dark
                  ? 'text-neutral-300'
                  : s.lime
                    ? 'text-[#222222]/80'
                    : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {s.label}
            </div>
            <div
              className={`font-mono tabular-nums text-xl font-bold mt-1.5 ${
                s.dark
                  ? 'text-[#b7f000]'
                  : s.lime
                    ? 'text-[#222222]'
                    : s.tone === 'danger'
                      ? 'text-red-600 dark:text-red-400'
                      : s.tone === 'warn'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-[#222222] dark:text-[#f3f4f0]'
              }`}
            >
              {s.value}
            </div>
            <p
              className={`text-[11px] mt-2 leading-relaxed ${
                s.dark
                  ? 'text-neutral-300'
                  : s.lime
                    ? 'text-[#222222]/80'
                    : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {s.note}
            </p>
          </div>
        ))}
      </div>

      {/* Cashflow & Financial Breakdown Chart */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-4 sm:p-6 shadow-xs">
        <div className="mb-4">
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
            Financial Position Breakdown ({baseCur})
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Visual comparison of contracted sales, collected revenue, payouts, expenses, and net cash for{' '}
            {dateBounds ? dateBounds.label : 'All Time'}
          </p>
        </div>
        {!hasChartData ? (
          <div className="h-56 flex items-center justify-center text-sm text-neutral-500 dark:text-neutral-400 bg-[#f3f4f0]/50 dark:bg-[#22251e]/50 rounded-xl border border-dashed border-[#e4e5df] dark:border-[#2c3027]">
            No financial records found for {dateBounds ? dateBounds.label : 'All Time'}.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? '#2c3027' : '#e4e5df'}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: isDark ? '#a3a89e' : '#555555' }}
                />
                <YAxis tick={{ fontSize: 11, fill: isDark ? '#a3a89e' : '#555555' }} />
                <Tooltip
                  formatter={(val) => formatCurrency(Number(val ?? 0), baseCur)}
                  contentStyle={
                    isDark
                      ? {
                          backgroundColor: '#181a15',
                          borderColor: '#2c3027',
                          color: '#f3f4f0',
                          borderRadius: 10,
                          fontSize: 12,
                        }
                      : {
                          backgroundColor: '#ffffff',
                          borderColor: '#e4e5df',
                          color: '#222222',
                          borderRadius: 10,
                          fontSize: 12,
                        }
                  }
                />
                <Bar dataKey="value" name="Amount" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Profit & Cash Reconciliation Breakdown with Transparent Formulas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Net Cash Position Formula & Ledger
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Pending (unpaid) commissions are a liability and are NOT subtracted from cash in hand.
            </p>
          </div>
          <div className="divide-y divide-[#e4e5df] dark:divide-[#2c3027] text-sm">
            <div className="py-2.5 flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                Gross Client Payments Received
              </span>
              <span className="font-mono tabular-nums">
                {formatCurrency(metrics.totalPaymentsReceivedGrossInBase, baseCur)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                (-) Client Refunds Issued
              </span>
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                -{formatCurrency(metrics.totalRefundsInBase, baseCur)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between font-medium">
              <span>(=) Net Cash Collected</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(metrics.netRevenueCollectedInBase, baseCur)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                (-) Commission Payouts Paid
              </span>
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                -{formatCurrency(metrics.totalCommissionsPaidInBase, baseCur)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                (-) Business Expenses Paid
              </span>
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                -{formatCurrency(metrics.totalExpensesInBase, baseCur)}
              </span>
            </div>
            <div className="py-3 flex justify-between font-bold text-base">
              <span>(=) Net Cash Position</span>
              <span className="font-mono tabular-nums text-[#222222] dark:text-[#b7f000]">
                {formatCurrency(metrics.netCashPositionInBase, baseCur)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Net Business Profit (Accounting Formula)
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Recognized Cash Revenue minus total Commission Obligations Earned and Business Expenses.
            </p>
          </div>
          <div className="divide-y divide-[#e4e5df] dark:divide-[#2c3027] text-sm">
            <div className="py-2.5 flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                Net Revenue Collected (Cash Basis)
              </span>
              <span className="font-mono tabular-nums">
                {formatCurrency(metrics.netRevenueCollectedInBase, baseCur)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                (-) Total Commissions Earned
              </span>
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                -{formatCurrency(metrics.totalCommissionsEarnedInBase, baseCur)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                (-) Total Business Expenses
              </span>
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                -{formatCurrency(metrics.totalExpensesInBase, baseCur)}
              </span>
            </div>
            <div className="py-3 flex justify-between font-bold text-base">
              <span>(=) Net Business Profit (Cash-Collected)</span>
              <span
                className={`font-mono tabular-nums ${
                  metrics.netBusinessProfitInBase >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatCurrency(metrics.netBusinessProfitInBase, baseCur)}
              </span>
            </div>
            <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-300 bg-[#f3f4f0] dark:bg-[#22251e] px-3 rounded-lg mt-2">
              <span>
                Contracted / Accrual Profit (Total Sales Value − Commissions Earned − Expenses)
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#222222] dark:text-[#f3f4f0] shrink-0">
                {formatCurrency(metrics.accrualNetProfitInBase, baseCur)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
