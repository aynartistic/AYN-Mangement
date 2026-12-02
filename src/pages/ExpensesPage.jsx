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
import { createExpense, deleteExpense, updateExpense } from '../lib/firestoreService';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';

const EXPENSE_CATEGORIES = [
  'Software & Tools',
  'Marketing & Ads',
  'Salaries & Stipends',
  'Office & Utilities',
  'Contractors & Outsourcing',
  'Travel & Events',
  'Legal & Accounting',
  'Other',
];

const PAYMENT_METHODS = [
  'Bank Transfer',
  'Corporate Card',
  'PayPal',
  'Wise',
  'Cash',
  'Other',
];

const PAGE_SIZE = 10;

export function ExpensesPage() {
  const { expenses, settings, exchangeRates, showToast, requestConfirm } = useBusinessData();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [exchangeRateToBase, setExchangeRateToBase] = useState('1');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate);
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const baseCur = settings.defaultCurrency || 'USD';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (catFilter !== 'All' && exp.category !== catFilter) return false;
      if (dateFrom && exp.expenseDate < dateFrom) return false;
      if (dateTo && exp.expenseDate > dateTo) return false;
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        exp.description.toLowerCase().includes(q)
      );
    });
  }, [expenses, search, catFilter, dateFrom, dateTo]);

  const totalFilteredInBase = useMemo(
    () => roundMoney(filtered.reduce((s, e) => s + e.amountInBase, 0)),
    [filtered]
  );

  const paginated = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  const openAddModal = () => {
    setEditingExpense(null);
    setTitle('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount('');
    setCurrency(baseCur);
    setExchangeRateToBase('1');
    setExpenseDate(todayIsoDate());
    setPaymentMethod('Bank Transfer');
    setDescription('');
    setModalOpen(true);
  };

  const openEditModal = (exp) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setCategory(exp.category);
    setAmount(String(exp.amount));
    setCurrency(exp.currency);
    setExchangeRateToBase(String(exp.exchangeRateToBase));
    setExpenseDate(exp.expenseDate);
    setPaymentMethod(exp.paymentMethod);
    setDescription(exp.description);
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!title.trim()) {
      showToast('Expense title is required.', 'error');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      showToast('Amount must be greater than zero.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title,
        category,
        amount: amt,
        currency,
        exchangeRateToBase: Number(exchangeRateToBase) || 1,
        baseCurrency: editingExpense?.baseCurrency || baseCur,
        expenseDate,
        paymentMethod,
        description,
      };
      if (editingExpense) {
        await updateExpense(editingExpense, payload);
        showToast('Expense updated.');
      } else {
        await createExpense(payload);
        showToast('Expense recorded.');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save expense.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exp) => {
    const ok = await requestConfirm({
      title: `Delete expense "${exp.title}"?`,
      message: 'This removes the expense and updates business cash & profit calculations.',
      confirmLabel: 'Delete Expense',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteExpense(exp.id);
      showToast('Expense deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete expense.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Business Expenses
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Track agency overhead, tools, marketing spend, and operating costs.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Expense
        </button>
      </div>

      {/* Filters & Total */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-neutral-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search expense title or description..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
        >
          <option value="All">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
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
        <div className="bg-[#b7f000] border border-[#a5d900] rounded-lg px-3.5 py-2 text-right font-mono tabular-nums text-sm text-[#222222]">
          <span className="text-[11px] font-semibold text-[#222222]/80 block">
            Filtered Total
          </span>
          <strong className="text-base">{formatCurrency(totalFilteredInBase, baseCur)}</strong>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Title & Description</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-neutral-500 dark:text-neutral-400">
                    {expenses.length === 0
                      ? 'No business expenses recorded yet.'
                      : 'No expenses match your filters.'}
                  </td>
                </tr>
              ) : (
                paginated.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60">
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                      {formatDateDisplay(exp.expenseDate, settings.dateFormat)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#222222] dark:text-[#f3f4f0]">
                        {exp.title}
                      </div>
                      {exp.description && (
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md truncate">
                          {exp.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-neutral-700 dark:text-neutral-300">
                      {exp.category}
                    </td>
                    <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-300">
                      {exp.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      <div>{formatCurrency(exp.amountInBase, exp.baseCurrency)}</div>
                      {exp.currency !== exp.baseCurrency && (
                        <div className="text-[11px] font-normal text-neutral-400 dark:text-neutral-500">
                          {formatCurrency(exp.amount, exp.currency)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(exp)}
                          className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-md cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(exp)}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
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

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingExpense ? 'Edit Expense' : 'Record Business Expense'}
        maxWidth="lg"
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
              {saving ? 'Saving...' : editingExpense ? 'Save Changes' : 'Add Expense'}
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Expense Title *
          </label>
          <input
            type="text"
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Adobe Creative Cloud, Meta Ads"
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Payment Method *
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
                  editingExpense?.baseCurrency || baseCur,
                  expenseDate,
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
              Rate to {editingExpense?.baseCurrency || baseCur} *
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

        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Expense Date *
          </label>
          <input
            type="date"
            required
            value={expenseDate}
            onChange={(e) => {
              const dt = e.target.value;
              setExpenseDate(dt);
              if (!editingExpense) {
                const info = resolveExchangeRate(currency, baseCur, dt, exchangeRates);
                setExchangeRateToBase(String(info.rate));
              }
            }}
            className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Description
          </label>
          <textarea
            rows={2}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
      </Modal>
    </div>
  );
}
