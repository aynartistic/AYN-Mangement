import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
import { ArrowLeft, FileText } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency, formatDateDisplay } from '../lib/currency';
import {
  buildMonthlyTrendSeries,
  computeEmployeeMetrics,
  computeProjectFinancials,
} from '../lib/financeEngine';
import { fetchEmployeeCommissionHistory } from '../lib/firestoreService';

export function EmployeeProfilePage() {
  const { employeeId } = useParams();
  const { employees, leads, projects, payments, commissions, payouts, settings } =
    useBusinessData();
  const { isDark } = useTheme();

  const [rateHistory, setRateHistory] = useState([]);

  const employee = employees.find((e) => e.id === employeeId);
  const baseCur = settings.defaultCurrency || 'USD';

  useEffect(() => {
    if (!employeeId) return;
    fetchEmployeeCommissionHistory(employeeId)
      .then((list) =>
        setRateHistory(list.sort((a, b) => b.changedAt.localeCompare(a.changedAt)))
      )
      .catch(() => setRateHistory([]));
  }, [employeeId, employee?.commissionPercentage]);

  const metrics = useMemo(() => {
    if (!employee) return null;
    return computeEmployeeMetrics(employee, {
      leads,
      projects,
      payments,
      commissions,
      payouts,
    });
  }, [employee, leads, projects, payments, commissions, payouts]);

  const empProjects = useMemo(
    () => projects.filter((p) => p.assignedEmployeeId === employeeId),
    [projects, employeeId]
  );
  const empPayments = useMemo(
    () => payments.filter((p) => p.employeeId === employeeId),
    [payments, employeeId]
  );
  const empComms = useMemo(
    () => commissions.filter((c) => c.employeeId === employeeId && !c.isVoided),
    [commissions, employeeId]
  );

  const monthlyHistory = useMemo(() => {
    if (!employeeId) return [];
    return buildMonthlyTrendSeries(empProjects, empPayments, empComms, [], 6);
  }, [employeeId, empProjects, empPayments, empComms]);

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

  if (!employee || !metrics) {
    return (
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-8 text-center">
        <p className="text-neutral-600 dark:text-neutral-300 mb-4">Employee record not found.</p>
        <Link
          to="/employees"
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#222222] dark:bg-[#b7f000] text-white dark:text-[#222222] text-sm font-medium rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Employees
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/employees"
            className="p-2 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg text-[#222222] dark:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
              {employee.name}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {employee.email || 'No email'} · Joined{' '}
              {formatDateDisplay(employee.joiningDate, settings.dateFormat)} · Status:{' '}
              <span className="font-medium text-[#222222] dark:text-[#f3f4f0]">
                {employee.status}
              </span>{' '}
              · Current Rate: <strong className="font-mono">{employee.commissionPercentage}%</strong>
            </p>
          </div>
        </div>
        <Link
          to={`/statements?employee=${employee.id}`}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] whitespace-nowrap shrink-0"
        >
          <FileText className="w-4 h-4" />
          Monthly Statement PDF
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Sales Value',
            val: formatCurrency(metrics.totalSalesValueInBase, baseCur),
            sub: `${metrics.totalSalesCount} active projects`,
            lime: true,
          },
          {
            label: 'Payments Received',
            val: formatCurrency(metrics.netPaymentsReceivedInBase, baseCur),
            sub: `Outstanding: ${formatCurrency(metrics.totalOutstandingInBase, baseCur)}`,
          },
          {
            label: 'Commission Earned',
            val: formatCurrency(metrics.totalCommissionEarnedInBase, baseCur),
            sub: `Paid: ${formatCurrency(metrics.totalCommissionPaidInBase, baseCur)}`,
          },
          {
            label: 'Pending Commission',
            val: formatCurrency(metrics.totalPendingCommissionInBase, baseCur),
            sub: 'Available balance owed',
            dark: true,
          },
        ].map((card) => (
          <div
            key={card.label}
            className={`rounded-xl p-5 border ${
              card.dark
                ? 'bg-[#222222] dark:bg-[#1e211a] border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] text-white'
                : card.lime
                  ? 'bg-[#b7f000] border-[#a5d900] text-[#222222]'
                  : 'bg-white dark:bg-[#181a15] border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0]'
            }`}
          >
            <div
              className={`text-xs font-semibold ${
                card.dark
                  ? 'text-neutral-300'
                  : card.lime
                    ? 'text-[#222222]/80'
                    : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {card.label}
            </div>
            <div
              className={`font-mono tabular-nums text-xl font-bold mt-1 ${
                card.dark ? 'text-[#b7f000]' : ''
              }`}
            >
              {card.val}
            </div>
            <div
              className={`text-xs mt-1 ${
                card.dark
                  ? 'text-[#b7f000]'
                  : card.lime
                    ? 'text-[#222222]/80'
                    : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {card.sub}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 min-w-0 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 sm:p-6">
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0] mb-1">
            Monthly Performance History
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
            Last 6 months in {baseCur}
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: chartTickColor }} />
                <YAxis tick={{ fontSize: 11, fill: chartTickColor }} />
                <Tooltip
                  formatter={(val) => formatCurrency(Number(val ?? 0), baseCur)}
                  contentStyle={tooltipStyle}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="sales" name="Sales Value" fill={chartSalesBar} radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="revenueCollected"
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
        </div>

        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 sm:p-6">
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0] mb-1">
            Commission Rate History
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
            Historical project rates remain locked to their creation snapshot.
          </p>
          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {rateHistory.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Current rate: {employee.commissionPercentage}% (initial rate).
              </p>
            ) : (
              rateHistory.map((h) => (
                <div
                  key={h.id}
                  className="p-3 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg text-xs space-y-1"
                >
                  <div className="flex justify-between font-mono tabular-nums font-semibold text-[#222222] dark:text-[#f3f4f0]">
                    <span>
                      {h.previousPercentage}% → {h.newPercentage}%
                    </span>
                    <span className="text-neutral-500 dark:text-neutral-400">
                      {h.changedAt ? h.changedAt.slice(0, 10) : '—'}
                    </span>
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-300">{h.note}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#e4e5df] dark:border-[#2c3027]">
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
            Project & Commission History
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-300 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-medium">Project</th>
                <th className="py-3 px-4 font-medium">Sale Date</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Rate Snapshot</th>
                <th className="py-3 px-4 font-medium text-right">Project Value</th>
                <th className="py-3 px-4 font-medium text-right">Collected</th>
                <th className="py-3 px-4 font-medium text-right">Outstanding</th>
                <th className="py-3 px-4 font-medium text-right">Comm. Earned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {empProjects.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-neutral-500 dark:text-neutral-400"
                  >
                    No projects assigned to this employee yet.
                  </td>
                </tr>
              ) : (
                empProjects.map((proj) => {
                  const summary = computeProjectFinancials(proj, payments, commissions);
                  return (
                    <tr
                      key={proj.id}
                      className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#222222] dark:text-[#f3f4f0]">
                          {proj.projectName}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          {proj.clientName}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs">
                        {formatDateDisplay(proj.saleDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4 text-xs">{proj.status}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {proj.commissionPercentageSnapshot}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(proj.totalValueInBase, baseCur)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(summary.netPaymentsReceivedInBase, baseCur)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(summary.outstandingAmountInBase, baseCur)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatCurrency(summary.commissionEarnedInBase, baseCur)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
