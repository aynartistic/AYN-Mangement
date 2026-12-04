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
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Calendar,
  Clock,
  CreditCard,
  DollarSign,
  FolderKanban,
  Percent,
  PieChart as PieChartIcon,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency, todayIsoDate } from '../lib/currency';
import {
  buildDashboardTrendSeries,
  buildExpenseCategoryBreakdown,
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

const EXPENSE_COLORS = [
  '#222222',
  '#84cc16',
  '#2563EB',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#0891B2',
  '#6B7280',
];

function ChartEmptyState({ icon: Icon, title, subtitle, actionTo, actionLabel }) {
  return (
    <div className="h-full min-h-[210px] flex flex-col items-center justify-center text-center px-4 py-6">
      <div className="w-11 h-11 rounded-xl bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] flex items-center justify-center mb-3 text-neutral-400 dark:text-neutral-500">
        <Icon className="w-5 h-5" />
      </div>
      <p className="text-sm font-medium text-[#222222] dark:text-[#f3f4f0]">{title}</p>
      {subtitle && (
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-xs">{subtitle}</p>
      )}
      {actionTo && actionLabel && (
        <Link
          to={actionTo}
          className="mt-3 px-3.5 py-1.5 bg-[#b7f000] text-[#222222] font-semibold text-xs rounded-lg hover:bg-[#a5d900] transition-colors"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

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

  const trendResult = useMemo(
    () =>
      buildDashboardTrendSeries(
        projects,
        payments,
        commissions,
        expenses,
        preset,
        dateBounds
      ),
    [projects, payments, commissions, expenses, preset, dateBounds]
  );

  const expenseBreakdown = useMemo(
    () => buildExpenseCategoryBreakdown(expenses, dateBounds),
    [expenses, dateBounds]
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

  const chartGridColor = isDark ? '#2c3027' : '#e4e5df';
  const chartTickColor = isDark ? '#a3a89e' : '#555555';
  const chartSalesBar = isDark ? '#e5e7eb' : '#222222';

  const collectionBreakdown = useMemo(() => {
    const items = [
      {
        name: 'Collected (Net)',
        value: Math.max(0, periodMetrics.netRevenueCollectedInBase),
        color: '#b7f000',
      },
      {
        name: 'Outstanding',
        value: Math.max(0, periodMetrics.totalOutstandingInBase),
        color: chartSalesBar,
      },
      {
        name: 'Refunds',
        value: Math.max(0, periodMetrics.totalRefundsInBase),
        color: '#DC2626',
      },
    ];
    return items.filter((item) => item.value > 0);
  }, [periodMetrics, chartSalesBar]);

  const collectionRatePct = useMemo(() => {
    const collectible =
      Math.max(0, periodMetrics.netRevenueCollectedInBase) +
      Math.max(0, periodMetrics.totalOutstandingInBase);
    if (collectible <= 0) return 0;
    return Math.round((Math.max(0, periodMetrics.netRevenueCollectedInBase) / collectible) * 100);
  }, [periodMetrics]);

  const employeeChartData = useMemo(
    () =>
      employeeStats
        .filter(
          (e) =>
            e.totalSalesValueInBase > 0 ||
            e.netPaymentsReceivedInBase > 0 ||
            e.totalCommissionEarnedInBase > 0
        )
        .map((e) => ({
          name: e.employee.name.length > 14 ? `${e.employee.name.slice(0, 12)}…` : e.employee.name,
          fullName: e.employee.name,
          sales: e.totalSalesValueInBase,
          commissions: e.totalCommissionEarnedInBase,
          collected: e.netPaymentsReceivedInBase,
        })),
    [employeeStats]
  );

  const periodLabel = dateBounds ? dateBounds.label : 'All Time';

  const tooltipStyle = isDark
    ? {
        backgroundColor: '#181a15',
        borderColor: '#2c3027',
        color: '#f3f4f0',
        borderRadius: 10,
        fontSize: 12,
        boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
      }
    : {
        backgroundColor: '#ffffff',
        borderColor: '#e4e5df',
        color: '#222222',
        borderRadius: 10,
        fontSize: 12,
        boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
      };

  const kpiCards = [
    {
      label: 'Total Employees',
      icon: Users,
      periodVal: String(periodMetrics.activeEmployees),
      periodSub: `${periodMetrics.totalEmployees} total roster`,
      lifetimeVal: `${lifetimeMetrics.activeEmployees} active / ${lifetimeMetrics.totalEmployees}`,
    },
    {
      label: 'Total Sales',
      icon: Briefcase,
      periodVal: String(periodMetrics.totalSalesCount),
      periodSub: 'Active sold projects',
      lifetimeVal: `${lifetimeMetrics.totalSalesCount} sales`,
    },
    {
      label: 'Total Projects',
      icon: FolderKanban,
      periodVal: String(periodMetrics.totalProjectsCount),
      periodSub: `${periodMetrics.cancelledProjectsCount} cancelled`,
      lifetimeVal: `${lifetimeMetrics.totalProjectsCount} total`,
    },
    {
      label: 'Total Sales Value',
      icon: TrendingUp,
      periodVal: formatCurrency(periodMetrics.totalSalesValueInBase, baseCur),
      periodSub: 'Excludes cancelled projects',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalSalesValueInBase, baseCur),
      limeSurface: true,
    },
    {
      label: 'Payments Received',
      icon: CreditCard,
      periodVal: formatCurrency(periodMetrics.totalPaymentsReceivedGrossInBase, baseCur),
      periodSub: `Refunds: ${formatCurrency(periodMetrics.totalRefundsInBase, baseCur)}`,
      lifetimeVal: formatCurrency(lifetimeMetrics.totalPaymentsReceivedGrossInBase, baseCur),
    },
    {
      label: 'Outstanding Payments',
      icon: Clock,
      periodVal: formatCurrency(periodMetrics.totalOutstandingInBase, baseCur),
      periodSub: 'Unpaid balance on period sales',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalOutstandingInBase, baseCur),
    },
    {
      label: 'Commissions Earned',
      icon: Percent,
      periodVal: formatCurrency(periodMetrics.totalCommissionsEarnedInBase, baseCur),
      periodSub: 'Net of refund reversals',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalCommissionsEarnedInBase, baseCur),
    },
    {
      label: 'Commissions Paid',
      icon: Wallet,
      periodVal: formatCurrency(periodMetrics.totalCommissionsPaidInBase, baseCur),
      periodSub: 'Payouts issued to team',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalCommissionsPaidInBase, baseCur),
    },
    {
      label: 'Pending Commissions',
      icon: Clock,
      periodVal: formatCurrency(periodMetrics.totalPendingCommissionsInBase, baseCur),
      periodSub: 'Earned minus paid in period',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalPendingCommissionsInBase, baseCur),
    },
    {
      label: 'Business Expenses',
      icon: Receipt,
      periodVal: formatCurrency(periodMetrics.totalExpensesInBase, baseCur),
      periodSub: 'Operating costs recorded',
      lifetimeVal: formatCurrency(lifetimeMetrics.totalExpensesInBase, baseCur),
    },
    {
      label: 'Net Business Revenue',
      icon: DollarSign,
      periodVal: formatCurrency(periodMetrics.netRevenueCollectedInBase, baseCur),
      periodSub: `Net Profit: ${formatCurrency(periodMetrics.netBusinessProfitInBase, baseCur)}`,
      lifetimeVal: formatCurrency(lifetimeMetrics.netRevenueCollectedInBase, baseCur),
      highlight: true,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-4 shadow-xs flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_PRESETS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setPreset(item.value)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                preset === item.value
                  ? 'bg-[#b7f000] text-[#222222] shadow-xs'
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
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f3f4f0] dark:bg-[#22251e] text-xs text-neutral-500 dark:text-neutral-400">
            <span>Period:</span>
            <strong className="text-[#222222] dark:text-[#f3f4f0]">{periodLabel}</strong>
            {dateBounds && (
              <span className="font-mono tabular-nums text-neutral-400 dark:text-neutral-500 hidden sm:inline">
                ({dateBounds.startDate} – {dateBounds.endDate})
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const CardIcon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-2xl p-5 border transition-all duration-150 hover:shadow-sm ${
                card.highlight
                  ? 'bg-[#222222] dark:bg-[#1e211a] border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] text-white'
                  : card.limeSurface
                    ? 'bg-[#b7f000] border-[#a5d900] text-[#222222]'
                    : 'bg-white dark:bg-[#181a15] border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      card.highlight
                        ? 'bg-white/10 text-[#b7f000]'
                        : card.limeSurface
                          ? 'bg-[#222222]/10 text-[#222222]'
                          : 'bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    <CardIcon className="w-3.5 h-3.5" />
                  </span>
                  <span
                    className={`text-xs font-semibold truncate ${
                      card.highlight
                        ? 'text-neutral-200'
                        : card.limeSurface
                          ? 'text-[#222222]/85'
                          : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    {card.label}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                    card.highlight
                      ? 'text-[#b7f000]'
                      : card.limeSurface
                        ? 'text-[#222222]/80 font-semibold'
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
          );
        })}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-4 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
                Sales, Revenue &amp; Expenses Trend
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {trendResult.granularity === 'day' ? 'Daily' : 'Monthly'} breakdown for{' '}
                {periodLabel} in {baseCur} (excludes cancelled projects)
              </p>
            </div>
            <Link
              to="/financial-overview"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#222222] dark:text-[#b7f000] hover:underline whitespace-nowrap"
            >
              Financial Ledger <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-72 w-full">
            {!trendResult.hasData ? (
              <ChartEmptyState
                icon={BarChart3}
                title={`No financial activity in ${periodLabel}`}
                subtitle="Record a project sale, client payment, or business expense to see the trend."
                actionTo="/projects"
                actionLabel="Record Sale / Project"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={trendResult.buckets}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: chartTickColor }}
                    interval="preserveStartEnd"
                  />
                  <YAxis tick={{ fontSize: 11, fill: chartTickColor }} />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value ?? 0), baseCur)}
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="sales"
                    name="Sales Value"
                    fill={chartSalesBar}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="revenueCollected"
                    name="Revenue Collected"
                    fill="#b7f000"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#DC2626"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Payment Collection Overview
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {periodLabel} cash collected vs. outstanding balance
            </p>
          </div>
          <div className="h-52 w-full my-2 relative">
            {collectionBreakdown.length === 0 ? (
              <ChartEmptyState
                icon={PieChartIcon}
                title="No collection data"
                subtitle={`No payments, receivables, or refunds recorded in ${periodLabel}.`}
              />
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={collectionBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={54}
                      outerRadius={78}
                      paddingAngle={collectionBreakdown.length > 1 ? 3 : 0}
                    >
                      {collectionBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value ?? 0), baseCur)}
                      contentStyle={tooltipStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono tabular-nums text-lg font-bold text-[#222222] dark:text-[#f3f4f0]">
                    {collectionRatePct}%
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Collected
                  </span>
                </div>
              </>
            )}
          </div>
          <div className="space-y-2 border-t border-[#e4e5df] dark:border-[#2c3027] pt-3 text-xs">
            <div className="flex justify-between items-center">
              <span className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <span className="w-2.5 h-2.5 rounded-full bg-[#b7f000]" />
                Net Collected
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#222222] dark:text-[#f3f4f0]">
                {formatCurrency(periodMetrics.netRevenueCollectedInBase, baseCur)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: chartSalesBar }}
                />
                Outstanding Receivables
              </span>
              <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                {formatCurrency(periodMetrics.totalOutstandingInBase, baseCur)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
                Refunds Issued
              </span>
              <span className="font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                {formatCurrency(periodMetrics.totalRefundsInBase, baseCur)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-4 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
                Employee Sales &amp; Commission Performance
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Comparison across {periodLabel.toLowerCase()} in {baseCur}
              </p>
            </div>
            <Link
              to="/employees"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#222222] dark:text-[#b7f000] hover:underline whitespace-nowrap"
            >
              Manage Team <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {employees.length === 0 ? (
            <ChartEmptyState
              icon={Users}
              title="No employees added yet"
              subtitle="Add your team members to track sales, payments collected, and commissions."
              actionTo="/employees"
              actionLabel="Add First Employee"
            />
          ) : employeeChartData.length === 0 ? (
            <ChartEmptyState
              icon={BarChart3}
              title={`No employee activity in ${periodLabel}`}
              subtitle="No sales, payments, or commissions were recorded for any team member in this period."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={employeeChartData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: chartTickColor }} />
                  <YAxis tick={{ fontSize: 11, fill: chartTickColor }} />
                  <Tooltip
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullName || ''
                    }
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

        <div className="min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Project Status Overview
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
              Projects recorded in {periodLabel}
            </p>
            {periodMetrics.totalProjectsCount === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500 dark:text-neutral-400 bg-[#f3f4f0]/60 dark:bg-[#22251e]/60 rounded-xl border border-dashed border-[#e4e5df] dark:border-[#2c3027]">
                No projects recorded in {periodLabel}.
              </div>
            ) : (
              <div className="space-y-3">
                {projectStatusData.map((row) => {
                  const total = Math.max(1, periodMetrics.totalProjectsCount);
                  const pct = Math.round((row.count / total) * 100);
                  return (
                    <div key={row.name} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-[#222222] dark:text-[#f3f4f0]">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: STATUS_COLORS[row.name] || chartSalesBar }}
                          />
                          {row.name}
                        </span>
                        <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 bg-[#f3f4f0] dark:bg-[#22251e] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: STATUS_COLORS[row.name] || chartSalesBar,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#e4e5df] dark:border-[#2c3027]">
            <div className="flex items-center justify-between text-xs mb-3">
              <span className="font-semibold text-[#222222] dark:text-[#f3f4f0]">
                Expenses by Category
              </span>
              <Link
                to="/expenses"
                className="text-[11px] font-medium text-neutral-500 dark:text-[#b7f000] hover:underline"
              >
                View All
              </Link>
            </div>
            {expenseBreakdown.categories.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                No expenses recorded in {periodLabel}.
              </p>
            ) : (
              <div className="space-y-2">
                {expenseBreakdown.categories.slice(0, 4).map((cat, idx) => (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-neutral-600 dark:text-neutral-300 truncate pr-2">
                        {cat.name}
                      </span>
                      <span className="font-mono tabular-nums font-medium text-[#222222] dark:text-[#f3f4f0] shrink-0">
                        {formatCurrency(cat.amount, baseCur)} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#f3f4f0] dark:bg-[#22251e] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${cat.percentage}%`,
                          backgroundColor: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 pt-3 border-t border-[#e4e5df] dark:border-[#2c3027] flex items-center justify-between text-xs">
              <span className="text-neutral-500 dark:text-neutral-400">Lifetime Projects</span>
              <span className="font-mono tabular-nums font-semibold text-[#222222] dark:text-[#f3f4f0]">
                {lifetimeMetrics.totalProjectsCount} total
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-[#e4e5df] dark:border-[#2c3027] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Employee Sales &amp; Commission Summary
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Showing activity for {periodLabel}
            </p>
          </div>
          <Link
            to="/statements"
            className="px-3.5 py-2 bg-[#b7f000] text-[#222222] text-xs font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap shadow-xs"
          >
            Generate Monthly Statements
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-300 text-xs uppercase tracking-wider border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-semibold">Employee</th>
                <th className="py-3 px-4 font-semibold text-right">Active Sales</th>
                <th className="py-3 px-4 font-semibold text-right">Sales Value</th>
                <th className="py-3 px-4 font-semibold text-right">Collected</th>
                <th className="py-3 px-4 font-semibold text-right">Comm. Earned</th>
                <th className="py-3 px-4 font-semibold text-right">Comm. Paid</th>
                <th className="py-3 px-4 font-semibold text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {employeeStats.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-neutral-500 dark:text-neutral-400 text-sm"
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
                    <td className="py-3.5 px-4">
                      <Link
                        to={`/employees/${row.employee.id}`}
                        className="font-semibold text-[#222222] dark:text-[#f3f4f0] hover:underline"
                      >
                        {row.employee.name}
                      </Link>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="font-mono">{row.employee.commissionPercentage}% rate</span>
                        <span>·</span>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            row.employee.status === 'Active'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {row.employee.status}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {row.totalSalesCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalSalesValueInBase, baseCur)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.netPaymentsReceivedInBase, baseCur)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalCommissionEarnedInBase, baseCur)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalCommissionPaidInBase, baseCur)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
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
