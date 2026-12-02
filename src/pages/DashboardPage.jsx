import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Calendar } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency, todayIsoDate } from '../lib/currency';
import {
  buildMonthlyTrendSeries,
  computeBusinessMetrics,
  computeEmployeeMetrics,
  getDateRangeBounds,
} from '../lib/financeEngine';

const DATE_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'all_time', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

const STATUS_COLORS = {
  Pending: '#D97706',
  'In Progress': '#2563EB',
  Completed: '#16A34A',
  Cancelled: '#DC2626',
};

export function DashboardPage() {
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

  const [preset, setPreset] = useState('this_month');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customEnd, setCustomEnd] = useState(todayIsoDate);

  const baseCur = settings.defaultCurrency || 'USD';
  const dateBounds = useMemo(
    () => getDateRangeBounds(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const periodMetrics = useMemo(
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

  const lifetimeMetrics = useMemo(
    () =>
      computeBusinessMetrics({
        employees,
        leads,
        projects,
        payments,
        commissions,
        payouts,
        expenses,
        dateBounds: null,
      }),
    [employees, leads, projects, payments, commissions, payouts, expenses]
  );

  const employeeStats = useMemo(
    () =>
      employees
        .map((emp) =>
          computeEmployeeMetrics(
            emp,
            { leads, projects, payments, commissions, payouts },
            dateBounds
          )
        )
        .sort((a, b) => b.totalSalesValueInBase - a.totalSalesValueInBase),
    [employees, leads, projects, payments, commissions, payouts, dateBounds]
  );

  const monthlySeries = useMemo(
    () => buildMonthlyTrendSeries(projects, payments, commissions, expenses, 6),
    [projects, payments, commissions, expenses]
  );

  const projectStatusData = useMemo(() => {
    const statuses = ['Pending', 'In Progress', 'Completed', 'Cancelled'];
    return statuses.map((st) => ({
      name: st,
      count: projects.filter((p) => {
        if (dateBounds) {
          return (
            p.status === st &&
            p.saleDate >= dateBounds.startDate &&
            p.saleDate <= dateBounds.endDate
          );
        }
        return p.status === st;
      }).length,
    }));
  }, [projects, dateBounds]);

  const collectionBreakdown = useMemo(
    () => [
      { name: 'Collected (Net)', value: Math.max(0, periodMetrics.netRevenueCollectedInBase) },
      { name: 'Outstanding', value: Math.max(0, periodMetrics.totalOutstandingInBase) },
      { name: 'Refunds', value: Math.max(0, periodMetrics.totalRefundsInBase) },
    ],
    [periodMetrics]
  );

  const periodLabel = dateBounds ? dateBounds.label : 'All Time';

  const chartGridColor = isDark ? '#2c3027' : '#e4e5df';
  const chartTickColor = isDark ? '#a3a89e' : '#555555';
  const chartSalesBar = isDark ? '#e5e7eb' : '#222222';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#181a15',
        borderColor: '#2c3027',
        color: '#f3f4f0',
        borderRadius: 8,
        fontSize: 12,
      }
    : {
        backgroundColor: '#ffffff',
        borderColor: '#e4e5df',
        color: '#222222',
        borderRadius: 8,
        fontSize: 12,
      };

  const kpiCards = [
    {
      label: 'Total Employees',
      periodVal: String(periodMetrics.activeEmployees),
      periodSub: `${periodMetrics.totalEmployees} total roster`,
      lifetimeVal: `${lifetimeMetrics.activeEmployees} active / ${lifetimeMetrics.totalEmployees}`,
    },
    {
      label: 'Total Sales',
      periodVal: String(periodMetrics.totalSalesCount),
      periodSub: 'Active sold projects',
      lifetimeVal: `${lifetimeMetrics.totalSalesCount} sales`,
    },
    {
      label: 'Total Projects',
      periodVal: String(periodMetrics.totalProjectsCount),
      periodSub: `${periodMetrics.cancelledProjectsCount} cancelled`,
      lifetimeVal: `${lifetimeMetrics.totalProjectsCount} total`,
    },
    {
      label: 'Total Sales Value',
      periodVal: formatCurrency(periodMetrics.totalSalesValueInBase, baseCur),
      periodSub: 'Excludes cancelled projects',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalSalesValueInBase, baseCur),
      limeSurface: true,
    },
    {
      label: 'Payments Received',
      periodVal: formatCurrency(periodMetrics.totalPaymentsReceivedGrossInBase, baseCur),
      periodSub: `Refunds: ${formatCurrency(periodMetrics.totalRefundsInBase, baseCur)}`,
      lifetimeVal: formatCurrency(lifetimeMetrics.totalPaymentsReceivedGrossInBase, baseCur),
    },
    {
      label: 'Outstanding Payments',
      periodVal: formatCurrency(periodMetrics.totalOutstandingInBase, baseCur),
      periodSub: 'Unpaid balance on period sales',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalOutstandingInBase, baseCur),
    },
    {
      label: 'Commissions Earned',
      periodVal: formatCurrency(periodMetrics.totalCommissionsEarnedInBase, baseCur),
      periodSub: 'Net of refund reversals',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalCommissionsEarnedInBase, baseCur),
    },
    {
      label: 'Commissions Paid',
      periodVal: formatCurrency(periodMetrics.totalCommissionsPaidInBase, baseCur),
      periodSub: 'Payouts issued to team',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalCommissionsPaidInBase, baseCur),
    },
    {
      label: 'Pending Commissions',
      periodVal: formatCurrency(periodMetrics.totalPendingCommissionsInBase, baseCur),
      periodSub: 'Earned minus paid in period',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalPendingCommissionsInBase, baseCur),
    },
    {
      label: 'Business Expenses',
      periodVal: formatCurrency(periodMetrics.totalExpensesInBase, baseCur),
      periodSub: 'Operating costs recorded',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalExpensesInBase, baseCur),
    },
    {
      label: 'Net Business Revenue',
      periodVal: formatCurrency(periodMetrics.netRevenueCollectedInBase, baseCur),
      periodSub: `Net Profit: ${formatCurrency(periodMetrics.netBusinessProfitInBase, baseCur)}`,
      lifetimeVal: formatCurrency(lifetimeMetrics.netRevenueCollectedInBase, baseCur),
      highlight: true,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_PRESETS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setPreset(item.value)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                preset === item.value
                  ? 'bg-[#b7f000] text-[#222222]'
                  : 'bg-[#f3f4f0] dark:bg-[#22251e] text-[#222222] dark:text-[#f3f4f0] hover:bg-neutral-200 dark:hover:bg-[#2c3027]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
              <Calendar className="w-4 h-4 text-neutral-500 dark:text-neutral-400 shrink-0 hidden sm:block" />
              <div className="grid grid-cols-2 gap-1.5 w-full sm:w-auto min-w-0">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg font-mono text-xs"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg font-mono text-xs"
                />
              </div>
            </div>
          )}
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Active Filter:{' '}
            <strong className="text-[#222222] dark:text-[#f3f4f0]">{periodLabel}</strong>
            {dateBounds && (
              <span className="ml-2 font-mono tabular-nums text-neutral-400 dark:text-neutral-500">
                ({dateBounds.startDate} – {dateBounds.endDate})
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className={`rounded-xl p-5 border transition-colors ${
              card.highlight
                ? 'bg-[#222222] dark:bg-[#1e211a] border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] text-white'
                : card.limeSurface
                  ? 'bg-[#b7f000] border-[#a5d900] text-[#222222]'
                  : 'bg-white dark:bg-[#181a15] border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span
                className={`text-xs font-semibold ${
                  card.highlight
                    ? 'text-neutral-300'
                    : card.limeSurface
                      ? 'text-[#222222]/80'
                      : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {card.label}
              </span>
              <span
                className={`text-[11px] font-mono ${
                  card.highlight
                    ? 'text-[#b7f000]'
                    : card.limeSurface
                      ? 'text-[#222222] font-semibold'
                      : 'text-neutral-400 dark:text-neutral-500'
                }`}
              >
                {periodLabel}
              </span>
            </div>
            <div
              className={`font-mono tabular-nums text-2xl font-bold tracking-tight ${
                card.highlight ? 'text-[#b7f000]' : ''
              }`}
            >
              {card.periodVal}
            </div>
            <div
              className={`text-xs mt-1 ${
                card.highlight
                  ? 'text-neutral-300'
                  : card.limeSurface
                    ? 'text-[#222222]/80'
                    : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {card.periodSub}
            </div>
            <div
              className={`mt-3 pt-2.5 border-t flex items-center justify-between text-xs ${
                card.highlight
                  ? 'border-white/15 text-neutral-300'
                  : card.limeSurface
                    ? 'border-[#222222]/15 text-[#222222]/85'
                    : 'border-[#e4e5df] dark:border-[#2c3027] text-neutral-500 dark:text-neutral-400'
              }`}
            >
              <span>Lifetime Total</span>
              <span className="font-mono tabular-nums font-semibold">{card.lifetimeVal}</span>
            </div>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
                Monthly Sales vs. Revenue Collected
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                6-month trajectory in {baseCur} (excludes cancelled projects)
              </p>
            </div>
            <Link
              to="/financial-overview"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#222222] dark:text-[#b7f000] hover:underline whitespace-nowrap"
            >
              Financial Ledger <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: chartTickColor }} />
                <YAxis tick={{ fontSize: 11, fill: chartTickColor }} />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0), baseCur)}
                  contentStyle={tooltipStyle}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="sales" name="Sales Value" fill={chartSalesBar} radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="revenueCollected"
                  name="Revenue Collected"
                  fill="#b7f000"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Payment Collection Overview
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {periodLabel} cash collected vs. outstanding balance
            </p>
          </div>
          <div className="h-52 w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={collectionBreakdown}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  <Cell fill="#b7f000" />
                  <Cell fill={chartSalesBar} />
                  <Cell fill="#DC2626" />
                </Pie>
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0), baseCur)}
                  contentStyle={tooltipStyle}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 border-t border-[#e4e5df] dark:border-[#2c3027] pt-3 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">Net Collected</span>
              <span className="font-mono tabular-nums font-semibold text-[#222222] dark:text-[#f3f4f0]">
                {formatCurrency(periodMetrics.netRevenueCollectedInBase, baseCur)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">Outstanding Receivables</span>
              <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                {formatCurrency(periodMetrics.totalOutstandingInBase, baseCur)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">Refunds Issued</span>
              <span className="font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                {formatCurrency(periodMetrics.totalRefundsInBase, baseCur)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
                Employee Sales & Commission Performance
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Comparison across {periodLabel.toLowerCase()}
              </p>
            </div>
            <Link
              to="/employees"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#222222] dark:text-[#b7f000] hover:underline whitespace-nowrap"
            >
              Manage Team <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {employeeStats.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-neutral-500 dark:text-neutral-400">
              <p>No employees added yet.</p>
              <Link
                to="/employees"
                className="mt-3 px-4 py-2 bg-[#b7f000] text-[#222222] font-semibold text-xs rounded-lg"
              >
                Add First Employee
              </Link>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={employeeStats.map((e) => ({
                    name: e.employee.name,
                    sales: e.totalSalesValueInBase,
                    commissions: e.totalCommissionEarnedInBase,
                    collected: e.netPaymentsReceivedInBase,
                  }))}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: chartTickColor }} />
                  <YAxis tick={{ fontSize: 11, fill: chartTickColor }} />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value ?? 0), baseCur)}
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="sales" name="Sales Value" fill={chartSalesBar} radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="collected"
                    name="Payments Collected"
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="commissions"
                    name="Comm. Earned"
                    fill="#b7f000"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 sm:p-6">
          <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
            Project Status Overview
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
            Projects recorded in {periodLabel}
          </p>
          <div className="space-y-3">
            {projectStatusData.map((row) => {
              const total = Math.max(1, periodMetrics.totalProjectsCount);
              const pct = Math.round((row.count / total) * 100);
              return (
                <div key={row.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#222222] dark:text-[#f3f4f0]">{row.name}</span>
                    <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                      {row.count} ({periodMetrics.totalProjectsCount > 0 ? pct : 0}%)
                    </span>
                  </div>
                  <div className="h-2 bg-[#f3f4f0] dark:bg-[#22251e] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${periodMetrics.totalProjectsCount > 0 ? pct : 0}%`,
                        backgroundColor: STATUS_COLORS[row.name] || chartSalesBar,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 pt-4 border-t border-[#e4e5df] dark:border-[#2c3027] flex items-center justify-between text-xs">
            <span className="text-neutral-500 dark:text-neutral-400">Lifetime Projects</span>
            <span className="font-mono tabular-nums font-semibold text-[#222222] dark:text-[#f3f4f0]">
              {lifetimeMetrics.totalProjectsCount} total
            </span>
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#e4e5df] dark:border-[#2c3027] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Employee Sales & Commission Summary
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Showing activity for {periodLabel}
            </p>
          </div>
          <Link
            to="/statements"
            className="px-3 py-1.5 bg-[#b7f000] text-[#222222] text-xs font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap"
          >
            Generate Monthly Statements
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-300 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium text-right">Active Sales</th>
                <th className="py-3 px-4 font-medium text-right">Sales Value</th>
                <th className="py-3 px-4 font-medium text-right">Collected</th>
                <th className="py-3 px-4 font-medium text-right">Comm. Earned</th>
                <th className="py-3 px-4 font-medium text-right">Comm. Paid</th>
                <th className="py-3 px-4 font-medium text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {employeeStats.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-neutral-500 dark:text-neutral-400 text-sm"
                  >
                    No employee data recorded yet.
                  </td>
                </tr>
              ) : (
                employeeStats.map((row) => (
                  <tr
                    key={row.employee.id}
                    className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <Link
                        to={`/employees/${row.employee.id}`}
                        className="font-medium text-[#222222] dark:text-[#f3f4f0] hover:underline"
                      >
                        {row.employee.name}
                      </Link>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400">
                        {row.employee.commissionPercentage}% rate · {row.employee.status}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {row.totalSalesCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalSalesValueInBase, baseCur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.netPaymentsReceivedInBase, baseCur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalCommissionEarnedInBase, baseCur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalCommissionPaidInBase, baseCur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatCurrency(row.totalPendingCommissionInBase, baseCur)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
