import { useMemo, useState } from 'react';
import { DollarSign, Search, Trash2 } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import {
  formatCurrency,
  formatDateDisplay,
  resolveExchangeRate,
  roundMoney,
  SUPPORTED_CURRENCIES,
  todayIsoDate,
} from '../lib/currency';
import { computeEmployeeMetrics } from '../lib/financeEngine';
import {
  createCommissionPayout,
  deleteCommissionPayout,
} from '../lib/firestoreService';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';

const PAYOUT_METHODS = ['Bank Transfer', 'Wise', 'PayPal', 'Cash', 'Check', 'Other'];
const PAGE_SIZE = 10;

export function CommissionsPage() {
  const {
    employees,
    leads,
    projects,
    payments,
    commissions,
    payouts,
    settings,
    exchangeRates,
    showToast,
    requestConfirm,
  } = useBusinessData();

  const [tab, setTab] = useState('earned');
  const [empFilter, setEmpFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [payoutEmployeeId, setPayoutEmployeeId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutCurrency, setPayoutCurrency] = useState(settings.defaultCurrency || 'USD');
  const [payoutRate, setPayoutRate] = useState('1');
  const [payoutDate, setPayoutDate] = useState(todayIsoDate);
  const [payoutMethod, setPayoutMethod] = useState('Bank Transfer');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const baseCur = settings.defaultCurrency || 'USD';

  const employeeBalances = useMemo(
    () =>
      employees.map((emp) =>
        computeEmployeeMetrics(emp, { leads, projects, payments, commissions, payouts })
      ),
    [employees, leads, projects, payments, commissions, payouts]
  );

  const totals = useMemo(() => {
    const earned = roundMoney(
      commissions.filter((c) => !c.isVoided).reduce((s, c) => s + c.amountInBase, 0)
    );
    const paid = roundMoney(payouts.reduce((s, p) => s + p.amountInBase, 0));
    return {
      earned,
      paid,
      pending: roundMoney(earned - paid),
    };
  }, [commissions, payouts]);

  const filteredEarned = useMemo(() => {
    const q = search.trim().toLowerCase();
    return commissions.filter((c) => {
      if (empFilter !== 'All' && c.employeeId !== empFilter) return false;
      if (dateFrom && c.earnedDate < dateFrom) return false;
      if (dateTo && c.earnedDate > dateTo) return false;
      if (!q) return true;
      return (
        c.projectName.toLowerCase().includes(q) ||
        c.employeeName.toLowerCase().includes(q)
      );
    });
  }, [commissions, empFilter, dateFrom, dateTo, search]);

  const filteredPayouts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payouts.filter((p) => {
      if (empFilter !== 'All' && p.employeeId !== empFilter) return false;
      if (dateFrom && p.payoutDate < dateFrom) return false;
      if (dateTo && p.payoutDate > dateTo) return false;
      if (!q) return true;
      return (
        p.employeeName.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q)
      );
    });
  }, [payouts, empFilter, dateFrom, dateTo, search]);

  const activeListLength = tab === 'earned' ? filteredEarned.length : filteredPayouts.length;
  const paginatedEarned = useMemo(
    () => filteredEarned.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredEarned, page]
  );
  const paginatedPayouts = useMemo(
    () => filteredPayouts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredPayouts, page]
  );

  const openPayoutModal = (presetEmployeeId) => {
    if (employees.length === 0) {
      showToast('No employees available for payout.', 'info');
      return;
    }
    const targetId = presetEmployeeId || employees[0].id;
    const balanceRow = employeeBalances.find((b) => b.employee.id === targetId);
    const dt = todayIsoDate();

    setPayoutEmployeeId(targetId);
    setPayoutAmount(
      balanceRow && balanceRow.totalPendingCommissionInBase > 0
        ? String(balanceRow.totalPendingCommissionInBase)
        : ''
    );
    setPayoutCurrency(baseCur);
    setPayoutRate('1');
    setPayoutDate(dt);
    setPayoutMethod('Bank Transfer');
    setPayoutNotes('');
    setPayoutModalOpen(true);
  };

  const handlePayoutSubmit = async (e) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === payoutEmployeeId);
    if (!emp) {
      showToast('Please select an employee.', 'error');
      return;
    }
    const amt = Number(payoutAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      showToast('Payout amount must be greater than zero.', 'error');
      return;
    }

    setSaving(true);
    try {
      await createCommissionPayout({
        employeeId: emp.id,
        employeeName: emp.name,
        amount: amt,
        currency: payoutCurrency,
        exchangeRateToBase: Number(payoutRate) || 1,
        baseCurrency: baseCur,
        payoutDate,
        paymentMethod: payoutMethod,
        notes: payoutNotes,
      });
      showToast(`Commission payout recorded for ${emp.name}.`);
      setPayoutModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to record payout.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayout = async (id) => {
    const ok = await requestConfirm({
      title: 'Delete commission payout?',
      message: 'Removing this payout increases the employee pending commission balance.',
      confirmLabel: 'Delete Payout',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteCommissionPayout(id);
      showToast('Commission payout removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete payout.', 'error');
    }
  };

  const selectedPayoutEmpBalance = employeeBalances.find(
    (b) => b.employee.id === payoutEmployeeId
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Commission Management
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Default calculation method:{' '}
            <strong className="text-[#222222] dark:text-[#f3f4f0]">
              {settings.commissionCalculationMethod === 'project_value'
                ? 'Method A — Project Value Based'
                : 'Method B — Payment Received Based'}
            </strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => openPayoutModal()}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <DollarSign className="w-4 h-4" />
          Record Commission Payout
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#b7f000] border border-[#a5d900] rounded-xl p-5 text-[#222222]">
          <div className="text-xs font-semibold text-[#222222]/80">Total Commissions Earned</div>
          <div className="font-mono tabular-nums text-2xl font-bold mt-1">
            {formatCurrency(totals.earned, baseCur)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-5">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Total Commissions Paid
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
            {formatCurrency(totals.paid, baseCur)}
          </div>
        </div>
        <div className="bg-[#222222] dark:bg-[#1e211a] border border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] dark:border-t-[#b7f000] text-white rounded-xl p-5">
          <div className="text-xs text-neutral-300">Total Pending Commissions</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#b7f000] mt-1">
            {formatCurrency(totals.pending, baseCur)}
          </div>
        </div>
      </div>

      {/* Employee Commission Balances */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e4e5df] dark:border-[#2c3027]">
          <h3 className="font-display font-semibold text-sm text-[#222222] dark:text-[#f3f4f0]">
            Employee Commission Balances
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-2.5 px-4 font-medium">Employee</th>
                <th className="py-2.5 px-4 font-medium text-right">Current Rate</th>
                <th className="py-2.5 px-4 font-medium text-right">Earned</th>
                <th className="py-2.5 px-4 font-medium text-right">Paid</th>
                <th className="py-2.5 px-4 font-medium text-right">Pending</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {employeeBalances.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-neutral-500 dark:text-neutral-400 text-sm">
                    No employees found.
                  </td>
                </tr>
              ) : (
                employeeBalances.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60">
                    <td className="py-2.5 px-4 font-medium text-[#222222] dark:text-[#f3f4f0]">
                      {row.employee.name}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                      {row.employee.commissionPercentage}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalCommissionEarnedInBase, baseCur)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalCommissionPaidInBase, baseCur)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatCurrency(row.totalPendingCommissionInBase, baseCur)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openPayoutModal(row.employee.id)}
                        className="px-3 py-1 text-xs font-semibold bg-[#f3f4f0] dark:bg-[#22251e] hover:bg-[#b7f000] dark:hover:bg-[#b7f000] text-[#222222] dark:text-[#f3f4f0] dark:hover:text-[#222222] rounded-md transition-colors cursor-pointer"
                      >
                        Pay Commission
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ledger & Payout History Tabs + Filters */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#e4e5df] dark:border-[#2c3027] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#f3f4f0] dark:bg-[#22251e] rounded-lg w-full sm:w-fit">
            <button
              type="button"
              onClick={() => {
                setTab('earned');
                setPage(1);
              }}
              className={`flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'earned'
                  ? 'bg-[#b7f000] text-[#222222]'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Earned Commissions ({filteredEarned.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('payouts');
                setPage(1);
              }}
              className={`flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'payouts'
                  ? 'bg-[#b7f000] text-[#222222]'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Payout History ({filteredPayouts.length})
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 w-full lg:w-auto">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
              />
            </div>
            <select
              value={empFilter}
              onChange={(e) => {
                setEmpFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              <option value="All">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {tab === 'earned' ? (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                  <th className="py-3 px-4 font-medium">Earned Date</th>
                  <th className="py-3 px-4 font-medium">Employee</th>
                  <th className="py-3 px-4 font-medium">Project</th>
                  <th className="py-3 px-4 font-medium">Source</th>
                  <th className="py-3 px-4 font-medium text-right">Rate</th>
                  <th className="py-3 px-4 font-medium text-right">Basis</th>
                  <th className="py-3 px-4 font-medium text-right">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
                {paginatedEarned.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                      No earned commission entries match your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedEarned.map((c) => (
                    <tr
                      key={c.id}
                      className={`hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60 ${
                        c.isVoided ? 'opacity-50 line-through' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                        {formatDateDisplay(c.earnedDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#222222] dark:text-[#f3f4f0]">
                        {c.employeeName}
                      </td>
                      <td className="py-3 px-4 text-[#222222] dark:text-[#f3f4f0]">
                        {c.projectName}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-neutral-600 dark:text-neutral-300">
                        {c.sourceType}
                        {c.isVoided ? ' (Voided)' : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {c.commissionPercentage}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(c.basisAmount, c.currency)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          c.amountInBase < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[#222222] dark:text-[#f3f4f0]'
                        }`}
                      >
                        {formatCurrency(c.amountInBase, c.baseCurrency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                  <th className="py-3 px-4 font-medium">Payout Date</th>
                  <th className="py-3 px-4 font-medium">Employee</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium">Notes</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
                {paginatedPayouts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                      No commission payouts recorded yet.
                    </td>
                  </tr>
                ) : (
                  paginatedPayouts.map((p) => (
                    <tr key={p.id} className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                        {formatDateDisplay(p.payoutDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#222222] dark:text-[#f3f4f0]">
                        {p.employeeName}
                      </td>
                      <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-300">
                        {p.paymentMethod}
                      </td>
                      <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-400 max-w-xs truncate">
                        {p.notes || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(p.amountInBase, p.baseCurrency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeletePayout(p.id)}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                          title="Delete Payout"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
        <Pagination
          currentPage={page}
          totalItems={activeListLength}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Record Commission Payout Modal */}
      <Modal
        open={payoutModalOpen}
        onClose={() => setPayoutModalOpen(false)}
        title="Record Commission Payout"
        maxWidth="lg"
        onSubmit={handlePayoutSubmit}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPayoutModalOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium bg-[#f3f4f0] dark:bg-[#22251e] text-[#222222] dark:text-[#f3f4f0] rounded-lg hover:bg-neutral-200 dark:hover:bg-[#2c3027] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm font-semibold bg-[#b7f000] text-[#222222] rounded-lg hover:bg-[#a5d900] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Recording...' : 'Record Payout'}
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Employee *
          </label>
          <select
            required
            value={payoutEmployeeId}
            onChange={(e) => {
              const id = e.target.value;
              setPayoutEmployeeId(id);
              const bal = employeeBalances.find((b) => b.employee.id === id);
              if (bal && bal.totalPendingCommissionInBase > 0) {
                setPayoutAmount(String(bal.totalPendingCommissionInBase));
              }
            }}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          {selectedPayoutEmpBalance && (
            <div className="mt-2 p-2.5 bg-[#f3f4f0] dark:bg-[#22251e] rounded-lg text-xs font-mono flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-300">
                Current Pending Commission:
              </span>
              <strong className="text-[#222222] dark:text-[#f3f4f0]">
                {formatCurrency(selectedPayoutEmpBalance.totalPendingCommissionInBase, baseCur)}
              </strong>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Payout Amount *
            </label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={payoutAmount}
              onChange={(e) => setPayoutAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Currency *
            </label>
            <select
              value={payoutCurrency}
              onChange={(e) => {
                const nextCur = e.target.value;
                setPayoutCurrency(nextCur);
                const info = resolveExchangeRate(nextCur, baseCur, payoutDate, exchangeRates);
                setPayoutRate(String(info.rate));
              }}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Rate to {baseCur} *
            </label>
            <input
              type="number"
              required
              min="0.000001"
              step="any"
              value={payoutRate}
              onChange={(e) => setPayoutRate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Payout Date *
            </label>
            <input
              type="date"
              required
              value={payoutDate}
              onChange={(e) => setPayoutDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Payment Method *
            </label>
            <select
              value={payoutMethod}
              onChange={(e) => setPayoutMethod(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {PAYOUT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Notes
          </label>
          <textarea
            rows={2}
            maxLength={2000}
            value={payoutNotes}
            onChange={(e) => setPayoutNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
      </Modal>
    </div>
  );
}
