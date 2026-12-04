import { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import {
  formatCurrency,
  formatDateDisplay,
  resolveExchangeRate,
  roundMoney,
  SUPPORTED_CURRENCIES,
  todayIsoDate,
} from '../lib/currency';
import { computeProjectFinancials } from '../lib/financeEngine';
import {
  createPayment,
  deletePayment,
  updatePayment,
} from '../lib/firestoreService';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';

const PAYMENT_TYPES = [
  'Advance Payment',
  'Installment',
  'Final Payment',
  'Refund',
];

const PAYMENT_METHODS = [
  'Bank Transfer',
  'CashApp',
  'PayPal',
  'Stripe',
  'Binance',
  'Wire / SWIFT',
  'Wise',
  'Credit Card',
  'Cash',
  'Other',
];

const PAGE_SIZE = 10;

export function PaymentsPage() {
  const {
    projects,
    payments,
    commissions,
    settings,
    exchangeRates,
    showToast,
    requestConfirm,
  } = useBusinessData();

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);

  const [projectId, setProjectId] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [exchangeRateToBase, setExchangeRateToBase] = useState('1');
  const [paymentDate, setPaymentDate] = useState(todayIsoDate);
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [paymentType, setPaymentType] = useState('Advance Payment');
  const [transactionReference, setTransactionReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const baseCur = settings.defaultCurrency || 'USD';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (projectFilter !== 'All' && p.projectId !== projectFilter) return false;
      if (typeFilter !== 'All' && p.paymentType !== typeFilter) return false;
      if (dateFrom && p.paymentDate < dateFrom) return false;
      if (dateTo && p.paymentDate > dateTo) return false;
      if (!q) return true;
      return (
        p.projectName.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.transactionReference.toLowerCase().includes(q)
      );
    });
  }, [payments, search, projectFilter, typeFilter, dateFrom, dateTo]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const totals = useMemo(() => {
    let validGross = 0;
    let refunds = 0;
    for (const p of filtered) {
      if (p.paymentType === 'Refund') refunds += p.amountInBase;
      else validGross += p.amountInBase;
    }
    return {
      validGross: roundMoney(validGross),
      refunds: roundMoney(refunds),
      net: roundMoney(validGross - refunds),
    };
  }, [filtered]);

  const selectedProject = projects.find((p) => p.id === projectId);
  const selectedProjectSummary = selectedProject
    ? computeProjectFinancials(selectedProject, payments, commissions)
    : null;

  const openAddModal = () => {
    if (projects.length === 0) {
      showToast('Please create a project before recording payments.', 'info');
      return;
    }
    const firstProj = projects.find((p) => p.status !== 'Cancelled') || projects[0];
    const dt = todayIsoDate();
    const cur = firstProj?.currency || baseCur;
    const rateInfo = resolveExchangeRate(cur, baseCur, dt, exchangeRates);

    setEditingPayment(null);
    setProjectId(firstProj?.id || '');
    setAmount('');
    setCurrency(cur);
    setExchangeRateToBase(String(rateInfo.rate));
    setPaymentDate(dt);
    setPaymentMethod('Bank Transfer');
    setPaymentType('Advance Payment');
    setTransactionReference('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (pay) => {
    setEditingPayment(pay);
    setProjectId(pay.projectId);
    setAmount(String(pay.amount));
    setCurrency(pay.currency);
    setExchangeRateToBase(String(pay.exchangeRateToBase));
    setPaymentDate(pay.paymentDate);
    setPaymentMethod(pay.paymentMethod);
    setPaymentType(pay.paymentType);
    setTransactionReference(pay.transactionReference);
    setNotes(pay.notes);
    setModalOpen(true);
  };

  const handleProjectSelect = (nextProjId) => {
    setProjectId(nextProjId);
    const proj = projects.find((p) => p.id === nextProjId);
    if (proj && !editingPayment) {
      setCurrency(proj.currency);
      const info = resolveExchangeRate(proj.currency, baseCur, paymentDate, exchangeRates);
      setExchangeRateToBase(String(info.rate));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) {
      showToast('Please select a valid project.', 'error');
      return;
    }
    const amtNum = Number(amount);
    if (Number.isNaN(amtNum) || amtNum <= 0) {
      showToast('Payment amount must be greater than zero.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        project: proj,
        amount: amtNum,
        currency,
        exchangeRateToBase: Number(exchangeRateToBase) || 1,
        baseCurrency: editingPayment?.baseCurrency || baseCur,
        paymentDate,
        paymentMethod,
        paymentType,
        transactionReference,
        notes,
      };
      if (editingPayment) {
        await updatePayment(editingPayment, payload);
        showToast('Payment updated and financial/commission totals recalculated.');
      } else {
        await createPayment(payload);
        showToast(
          paymentType === 'Refund'
            ? 'Refund recorded and balances adjusted.'
            : 'Payment recorded and balances updated.'
        );
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save payment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pay) => {
    const ok = await requestConfirm({
      title: 'Delete payment record?',
      message: `Deleting this ${pay.paymentType} (${formatCurrency(pay.amountInBase, pay.baseCurrency)}) will automatically recalculate project outstanding balance and payment-based commissions.`,
      confirmLabel: 'Delete Payment',
      danger: true,
    });
    if (!ok) return;
    try {
      await deletePayment(pay.id);
      showToast('Payment deleted and financial balances recalculated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete payment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Payment Management
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Track advances, installments, final settlements, and refunds per project.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#b7f000] border border-[#a5d900] rounded-xl p-4 text-[#222222]">
          <div className="text-xs font-semibold text-[#222222]/80">
            Valid Payments Received (Filtered)
          </div>
          <div className="font-mono tabular-nums text-xl font-bold mt-1">
            {formatCurrency(totals.validGross, baseCur)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Refunds Issued (Filtered)
          </div>
          <div className="font-mono tabular-nums text-xl font-bold text-red-600 dark:text-red-400 mt-1">
            {formatCurrency(totals.refunds, baseCur)}
          </div>
        </div>
        <div className="bg-[#222222] dark:bg-[#1e211a] border border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] dark:border-t-[#b7f000] text-white rounded-xl p-4">
          <div className="text-xs text-neutral-300">Net Cash Collected (Filtered)</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[#b7f000] mt-1">
            {formatCurrency(totals.net, baseCur)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-neutral-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search project, client, or reference..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
        <select
          value={projectFilter}
          onChange={(e) => {
            setProjectFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
        >
          <option value="All">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.projectName}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
        >
          <option value="All">All Types</option>
          {PAYMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-1.5 min-w-0">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="w-full min-w-0 px-2 py-2 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="w-full min-w-0 px-2 py-2 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Project & Client</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Method & Ref</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-neutral-500 dark:text-neutral-400">
                    {payments.length === 0
                      ? 'No payments recorded yet.'
                      : 'No payments match your filters.'}
                  </td>
                </tr>
              ) : (
                paginated.map((pay) => {
                  const isRefund = pay.paymentType === 'Refund';
                  return (
                    <tr key={pay.id} className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                        {formatDateDisplay(pay.paymentDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#222222] dark:text-[#f3f4f0]">
                          {pay.projectName}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          {pay.clientName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            isRefund
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-[#222222] dark:text-[#f3f4f0]'
                          }
                        >
                          {pay.paymentType}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-300">
                        <div>{pay.paymentMethod}</div>
                        {pay.transactionReference && (
                          <div className="font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
                            {pay.transactionReference}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          isRefund
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[#222222] dark:text-[#f3f4f0]'
                        }`}
                      >
                        <div>
                          {isRefund ? '-' : ''}
                          {formatCurrency(pay.amountInBase, pay.baseCurrency)}
                        </div>
                        {pay.currency !== pay.baseCurrency && (
                          <div className="text-[11px] font-normal text-neutral-400 dark:text-neutral-500">
                            {formatCurrency(pay.amount, pay.currency)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(pay)}
                            className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-md cursor-pointer"
                            title="Edit Payment"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(pay)}
                            className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                            title="Delete Payment"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={page}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPayment ? 'Edit Payment' : 'Record Payment'}
        subtitle="Record an advance, installment, final payment, or refund."
        maxWidth="xl"
        onSubmit={handleSubmit}
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium bg-[#f3f4f0] dark:bg-[#22251e] text-[#222222] dark:text-[#f3f4f0] rounded-lg hover:bg-neutral-200 dark:hover:bg-[#2c3027] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 text-sm font-semibold bg-[#b7f000] text-[#222222] rounded-lg hover:bg-[#a5d900] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : editingPayment ? 'Update Payment' : 'Save Payment'}
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Project *
          </label>
          <select
            required
            value={projectId}
            onChange={(e) => handleProjectSelect(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectName} ({p.clientName})
              </option>
            ))}
          </select>
          {selectedProject && selectedProjectSummary && (
            <div className="mt-2 p-2.5 bg-[#f3f4f0] dark:bg-[#22251e] rounded-lg text-xs flex flex-wrap justify-between gap-2 text-neutral-600 dark:text-neutral-300 font-mono">
              <span>
                Total: {formatCurrency(selectedProject.totalValue, selectedProject.currency)}
              </span>
              <span>
                Outstanding:{' '}
                <strong className="text-[#222222] dark:text-[#f3f4f0]">
                  {formatCurrency(
                    selectedProjectSummary.outstandingAmount,
                    selectedProject.currency
                  )}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Amount *
            </label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Currency *
            </label>
            <select
              value={currency}
              onChange={(e) => {
                const nextCur = e.target.value;
                setCurrency(nextCur);
                const info = resolveExchangeRate(
                  nextCur,
                  editingPayment?.baseCurrency || baseCur,
                  paymentDate,
                  exchangeRates
                );
                setExchangeRateToBase(String(info.rate));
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
              Rate to {editingPayment?.baseCurrency || baseCur} *
            </label>
            <input
              type="number"
              required
              min="0.000001"
              step="any"
              value={exchangeRateToBase}
              onChange={(e) => setExchangeRateToBase(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Payment Date *
            </label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => {
                const dt = e.target.value;
                setPaymentDate(dt);
                if (!editingPayment) {
                  const info = resolveExchangeRate(currency, baseCur, dt, exchangeRates);
                  setExchangeRateToBase(String(info.rate));
                }
              }}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Payment Type *
            </label>
            <select
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {PAYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Method *
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Transaction Reference
          </label>
          <input
            type="text"
            maxLength={120}
            value={transactionReference}
            onChange={(e) => setTransactionReference(e.target.value)}
            placeholder="Invoice / TXN ID"
            className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Notes
          </label>
          <textarea
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
      </Modal>
    </div>
  );
}
