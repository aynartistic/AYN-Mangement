import { useMemo, useState } from 'react';
import { Edit2, Eye, Plus, Search, Trash2 } from 'lucide-react';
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
  createProject,
  deleteProjectSafe,
  updateProject,
} from '../lib/firestoreService';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';

const PROJECT_STATUSES = ['Pending', 'In Progress', 'Completed', 'Cancelled'];
const PAYMENT_METHODS = [
  'Bank Transfer',
  'CashApp',
  'PayPal',
  'Stripe',
  'Binance',
];
const PAGE_SIZE = 10;

export function ProjectsPage() {
  const {
    employees,
    projects,
    payments,
    commissions,
    settings,
    exchangeRates,
    showToast,
    requestConfirm,
  } = useBusinessData();

  const [search, setSearch] = useState('');
  const [empFilter, setEmpFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [detailProject, setDetailProject] = useState(null);

  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [projectName, setProjectName] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState('');
  const [totalValue, setTotalValue] = useState('0');
  const [upfrontCollected, setUpfrontCollected] = useState('0');
  const [upfrontPaymentMethod, setUpfrontPaymentMethod] = useState('Bank Transfer');
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [exchangeRateToBase, setExchangeRateToBase] = useState('1');
  const [saleDate, setSaleDate] = useState(todayIsoDate);
  const [startDate, setStartDate] = useState(todayIsoDate);
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('');
  const [status, setStatus] = useState('In Progress');
  const [commissionSnapshot, setCommissionSnapshot] = useState('10');
  const [commissionMethod, setCommissionMethod] = useState(
    settings.commissionCalculationMethod
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const baseCur = settings.defaultCurrency || 'USD';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (empFilter !== 'All' && p.assignedEmployeeId !== empFilter) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (dateFrom && p.saleDate < dateFrom) return false;
      if (dateTo && p.saleDate > dateTo) return false;
      if (!q) return true;
      return (
        p.projectName.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.serviceType.toLowerCase().includes(q) ||
        p.assignedEmployeeName.toLowerCase().includes(q)
      );
    });
  }, [projects, search, empFilter, statusFilter, dateFrom, dateTo]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const openAddModal = () => {
    if (employees.length === 0) {
      showToast('Please add at least one employee before creating a sale.', 'info');
      return;
    }
    const defaultEmp = employees.find((e) => e.status === 'Active') || employees[0];
    const dt = todayIsoDate();
    setEditingProject(null);
    setClientName('');
    setClientEmail('');
    setProjectName('');
    setServiceType('');
    setAssignedEmployeeId(defaultEmp?.id || '');
    setTotalValue('0');
    setUpfrontCollected('0');
    setUpfrontPaymentMethod('Bank Transfer');
    setCurrency(baseCur);
    setExchangeRateToBase('1');
    setSaleDate(dt);
    setStartDate(dt);
    setExpectedCompletionDate('');
    setStatus('In Progress');
    setCommissionSnapshot(String(defaultEmp?.commissionPercentage ?? 10));
    setCommissionMethod(settings.commissionCalculationMethod);
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (proj) => {
    setEditingProject(proj);
    setClientName(proj.clientName);
    setClientEmail(proj.clientEmail);
    setProjectName(proj.projectName);
    setServiceType(proj.serviceType);
    setAssignedEmployeeId(proj.assignedEmployeeId);
    setTotalValue(String(proj.totalValue));
    setUpfrontCollected('0');
    setUpfrontPaymentMethod('Bank Transfer');
    setCurrency(proj.currency);
    setExchangeRateToBase(String(proj.exchangeRateToBase));
    setSaleDate(proj.saleDate);
    setStartDate(proj.startDate);
    setExpectedCompletionDate(proj.expectedCompletionDate);
    setStatus(proj.status);
    setCommissionSnapshot(String(proj.commissionPercentageSnapshot));
    setCommissionMethod(proj.commissionMethodSnapshot);
    setNotes(proj.notes);
    setModalOpen(true);
  };

  const handleEmployeeChange = (empId) => {
    setAssignedEmployeeId(empId);
    if (!editingProject) {
      const emp = employees.find((e) => e.id === empId);
      if (emp) setCommissionSnapshot(String(emp.commissionPercentage));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === assignedEmployeeId);
    if (!emp) {
      showToast('Please select an assigned employee.', 'error');
      return;
    }

    const totalNum = Math.max(0, roundMoney(Number(totalValue) || 0));
    const upfrontNum = Math.max(0, roundMoney(Number(upfrontCollected) || 0));

    if (!editingProject && upfrontNum > totalNum) {
      showToast('Upfront collected amount cannot exceed the project total value.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        clientName,
        clientEmail,
        clientContact: editingProject?.clientContact || '',
        projectName,
        serviceType,
        assignedEmployeeId: emp.id,
        assignedEmployeeName: emp.name,
        leadId: editingProject?.leadId || '',
        totalValue: totalNum,
        currency,
        exchangeRateToBase: Number(exchangeRateToBase) || 1,
        baseCurrency: editingProject?.baseCurrency || baseCur,
        saleDate,
        startDate,
        expectedCompletionDate,
        status,
        commissionPercentageSnapshot: Number(commissionSnapshot) || 0,
        commissionMethodSnapshot: commissionMethod,
        notes,
        ...(!editingProject
          ? {
              upfrontCollected: upfrontNum,
              upfrontPaymentMethod,
            }
          : {}),
      };

      if (editingProject) {
        await updateProject(editingProject, payload);
        showToast('Sale & project updated.');
      } else {
        await createProject(payload);
        showToast(
          upfrontNum > 0
            ? 'Sale created and upfront payment recorded.'
            : 'Sale & project created.'
        );
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save project.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (proj) => {
    const ok = await requestConfirm({
      title: `Delete "${proj.projectName}"?`,
      message:
        'Projects with recorded payments cannot be deleted. If no payments exist, the project and its commission entry will be removed.',
      confirmLabel: 'Delete Project',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteProjectSafe(proj.id);
      showToast('Project deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete project.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Sales & Projects
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Track client contracts, payment collection status, and locked commission rate snapshots.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Sale / Project
        </button>
      </div>

      {(() => {
        const activeList = filtered.filter((p) => p.status !== 'Cancelled');
        const salesTotal = roundMoney(activeList.reduce((s, p) => s + p.totalValueInBase, 0));
        const collectedTotal = roundMoney(
          activeList.reduce(
            (s, p) => s + computeProjectFinancials(p, payments, commissions).netPaymentsReceivedInBase,
            0
          )
        );
        const outstandingTotal = roundMoney(
          activeList.reduce(
            (s, p) => s + computeProjectFinancials(p, payments, commissions).outstandingAmountInBase,
            0
          )
        );
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#b7f000] border border-[#a5d900] rounded-xl p-4 text-[#222222]">
              <div className="text-xs font-semibold text-[#222222]/80">
                Active Sales Value (Filtered)
              </div>
              <div className="font-mono tabular-nums text-xl font-bold mt-1">
                {formatCurrency(salesTotal, baseCur)}
              </div>
            </div>
            <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Net Collected on Projects
              </div>
              <div className="font-mono tabular-nums text-xl font-bold text-[#222222] dark:text-[#f3f4f0] mt-1">
                {formatCurrency(collectedTotal, baseCur)}
              </div>
            </div>
            <div className="bg-[#222222] dark:bg-[#1e211a] border border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] text-white rounded-xl p-4">
              <div className="text-xs text-neutral-300">Outstanding Receivables</div>
              <div className="font-mono tabular-nums text-xl font-bold text-[#b7f000] mt-1">
                {formatCurrency(outstandingTotal, baseCur)}
              </div>
            </div>
          </div>
        );
      })()}

      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search project, client, service, or employee..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
          />
        </div>
        <select
          value={empFilter}
          onChange={(e) => {
            setEmpFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
        >
          <option value="All">All Employees</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
        >
          <option value="All">All Statuses</option>
          {PROJECT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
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

      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-300 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-medium">Project & Client</th>
                <th className="py-3 px-4 font-medium">Employee & Snapshot</th>
                <th className="py-3 px-4 font-medium">Sale Date</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Total Value</th>
                <th className="py-3 px-4 font-medium text-right">Collected</th>
                <th className="py-3 px-4 font-medium text-right">Outstanding</th>
                <th className="py-3 px-4 font-medium">Pay Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-neutral-500 dark:text-neutral-400">
                    {projects.length === 0
                      ? 'No sales or projects recorded yet.'
                      : 'No projects match your filters.'}
                  </td>
                </tr>
              ) : (
                paginated.map((proj) => {
                  const summary = computeProjectFinancials(proj, payments, commissions);
                  return (
                    <tr
                      key={proj.id}
                      className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#222222] dark:text-[#f3f4f0]">
                          {proj.projectName}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          {proj.clientName} · {proj.serviceType}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#222222] dark:text-[#f3f4f0]">
                          {proj.assignedEmployeeName}
                        </div>
                        <div className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
                          {proj.commissionPercentageSnapshot}% ·{' '}
                          {proj.commissionMethodSnapshot === 'project_value'
                            ? 'Project Value'
                            : 'Payment Rec.'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                        {formatDateDisplay(proj.saleDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            proj.status === 'Cancelled'
                              ? 'text-red-600 dark:text-red-400'
                              : proj.status === 'Completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#222222] dark:text-[#f3f4f0]'
                          }
                        >
                          {proj.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div>{formatCurrency(proj.totalValueInBase, proj.baseCurrency)}</div>
                        {proj.currency !== proj.baseCurrency && (
                          <div className="text-[11px] text-neutral-400 dark:text-neutral-500">
                            {formatCurrency(proj.totalValue, proj.currency)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(summary.netPaymentsReceivedInBase, proj.baseCurrency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                        {formatCurrency(summary.outstandingAmountInBase, proj.baseCurrency)}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            summary.paymentStatus === 'Fully Paid'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : summary.paymentStatus === 'Unpaid'
                                ? 'text-red-600 dark:text-red-400 font-medium'
                                : summary.paymentStatus === 'Overpaid'
                                  ? 'text-blue-700 dark:text-blue-400 font-medium'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          {summary.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailProject(proj)}
                            className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-md cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(proj)}
                            className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-md cursor-pointer"
                            title="Edit Project"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(proj)}
                            className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                            title="Delete Project"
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProject ? 'Edit Sale / Project' : 'Add New Sale / Project'}
        subtitle={
          editingProject
            ? 'Update contract details, schedule, or status.'
            : 'Record a new client sale and optional upfront payment collected.'
        }
        maxWidth="2xl"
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
              {saving ? 'Saving...' : editingProject ? 'Save Changes' : 'Create Sale'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Project Name *
            </label>
            <input
              type="text"
              required
              maxLength={180}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g., Brand Identity & Web Redesign"
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Service Type *
            </label>
            <input
              type="text"
              required
              maxLength={150}
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              placeholder="e.g., Web Design, Video Production"
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Client Name *
            </label>
            <input
              type="text"
              required
              maxLength={150}
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Client Email <span className="text-neutral-400 font-normal">(Optional)</span>
            </label>
            <input
              type="email"
              maxLength={254}
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="client@company.com"
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Assigned Employee *
            </label>
            <select
              required
              value={assignedEmployeeId}
              onChange={(e) => handleEmployeeChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.commissionPercentage}% default)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Total Sale Value *
            </label>
            <input
              type="number"
              required
              min="0"
              step="0.01"
              value={totalValue}
              onChange={(e) => setTotalValue(e.target.value)}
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
                  editingProject?.baseCurrency || baseCur,
                  saleDate,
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
              Rate to {editingProject?.baseCurrency || baseCur} *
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

        {!editingProject ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
                  Upfront Amount Collected ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={upfrontCollected}
                  onChange={(e) => setUpfrontCollected(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
                  Upfront Payment Method
                </label>
                <select
                  value={upfrontPaymentMethod}
                  onChange={(e) => setUpfrontPaymentMethod(e.target.value)}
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

            {(() => {
              const totalNum = Math.max(0, roundMoney(Number(totalValue) || 0));
              const upfrontNum = Math.max(0, roundMoney(Number(upfrontCollected) || 0));
              const remainingNum = Math.max(0, roundMoney(totalNum - upfrontNum));
              const rateNum = Math.max(0.000001, Number(exchangeRateToBase) || 1);
              const exceeds = upfrontNum > totalNum;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-xs">
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block">
                      Total Sale Value
                    </span>
                    <strong className="font-mono tabular-nums text-sm text-[#222222] dark:text-[#f3f4f0]">
                      {formatCurrency(totalNum, currency)}
                    </strong>
                    {currency !== baseCur && (
                      <span className="block font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                        ≈ {formatCurrency(roundMoney(totalNum * rateNum), baseCur)}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block">
                      Upfront Collected
                    </span>
                    <strong className="font-mono tabular-nums text-sm text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(upfrontNum, currency)}
                    </strong>
                    {exceeds && (
                      <span className="block text-[11px] text-red-600 dark:text-red-400 font-medium">
                        Exceeds sale value
                      </span>
                    )}
                  </div>
                  <div className="bg-[#b7f000] border border-[#a5d900] rounded-lg px-2.5 py-1.5 text-[#222222]">
                    <span className="text-[11px] font-semibold text-[#222222]/80 block">
                      Remaining to Collect
                    </span>
                    <strong className="font-mono tabular-nums text-sm">
                      {formatCurrency(remainingNum, currency)}
                    </strong>
                    {currency !== baseCur && (
                      <span className="block font-mono text-[11px] text-[#222222]/80">
                        ≈ {formatCurrency(roundMoney(remainingNum * rateNum), baseCur)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          (() => {
            const editSummary = computeProjectFinancials(editingProject, payments, commissions);
            const totalNum = Math.max(0, roundMoney(Number(totalValue) || 0));
            const remainingEdited =
              status === 'Cancelled'
                ? 0
                : Math.max(0, roundMoney(totalNum - editSummary.netPaymentsReceived));
            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-xs">
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block">
                    Total Sale Value
                  </span>
                  <strong className="font-mono tabular-nums text-sm text-[#222222] dark:text-[#f3f4f0]">
                    {formatCurrency(totalNum, currency)}
                  </strong>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block">
                    Collected So Far
                  </span>
                  <strong className="font-mono tabular-nums text-sm text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(editSummary.netPaymentsReceived, editingProject.currency)}
                  </strong>
                </div>
                <div className="bg-[#b7f000] border border-[#a5d900] rounded-lg px-2.5 py-1.5 text-[#222222]">
                  <span className="text-[11px] font-semibold text-[#222222]/80 block">
                    Remaining to Collect
                  </span>
                  <strong className="font-mono tabular-nums text-sm">
                    {formatCurrency(remainingEdited, currency)}
                  </strong>
                </div>
              </div>
            );
          })()
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Sale Date *
            </label>
            <input
              type="date"
              required
              value={saleDate}
              onChange={(e) => {
                const dt = e.target.value;
                setSaleDate(dt);
                if (!editingProject) {
                  const info = resolveExchangeRate(currency, baseCur, dt, exchangeRates);
                  setExchangeRateToBase(String(info.rate));
                }
              }}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Expected Completion
            </label>
            <input
              type="date"
              value={expectedCompletionDate}
              onChange={(e) => setExpectedCompletionDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Status *
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {PROJECT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Commission % Snapshot *
            </label>
            <input
              type="number"
              required
              min="0"
              max="100"
              step="0.01"
              value={commissionSnapshot}
              onChange={(e) => setCommissionSnapshot(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Commission Basis *
            </label>
            <select
              value={commissionMethod}
              onChange={(e) => setCommissionMethod(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              <option value="project_value">Project Value Based</option>
              <option value="payment_received">Payment Received Based</option>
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
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(detailProject)}
        onClose={() => setDetailProject(null)}
        title={detailProject?.projectName || ''}
        subtitle={
          detailProject
            ? `${detailProject.clientName} · ${detailProject.serviceType} · Assigned to ${detailProject.assignedEmployeeName}`
            : undefined
        }
        maxWidth="2xl"
        footer={
          <button
            type="button"
            onClick={() => setDetailProject(null)}
            className="w-full sm:w-auto px-4 py-2 text-sm font-medium bg-[#f3f4f0] dark:bg-[#22251e] text-[#222222] dark:text-[#f3f4f0] rounded-lg hover:bg-neutral-200 dark:hover:bg-[#2c3027] cursor-pointer"
          >
            Close
          </button>
        }
      >
        {detailProject &&
          (() => {
            const summary = computeProjectFinancials(detailProject, payments, commissions);
            const projPayments = payments.filter((p) => p.projectId === detailProject.id);
            return (
              <>
                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 bg-[#f3f4f0] dark:bg-[#22251e] rounded-lg">
                    <span className="text-neutral-500 dark:text-neutral-400">Total Value</span>
                    <div className="font-mono font-bold text-sm mt-0.5">
                      {formatCurrency(detailProject.totalValueInBase, detailProject.baseCurrency)}
                    </div>
                  </div>
                  <div className="p-3 bg-[#f3f4f0] dark:bg-[#22251e] rounded-lg">
                    <span className="text-neutral-500 dark:text-neutral-400">Net Collected</span>
                    <div className="font-mono font-bold text-sm mt-0.5">
                      {formatCurrency(
                        summary.netPaymentsReceivedInBase,
                        detailProject.baseCurrency
                      )}
                    </div>
                  </div>
                  <div className="p-3 bg-[#b7f000] border border-[#a5d900] text-[#222222] rounded-lg">
                    <span className="text-[#222222]/80 font-semibold">Remaining</span>
                    <div className="font-mono font-bold text-sm mt-0.5">
                      {formatCurrency(
                        summary.outstandingAmountInBase,
                        detailProject.baseCurrency
                      )}
                    </div>
                  </div>
                  <div className="p-3 bg-[#222222] dark:bg-[#1e211a] border border-transparent dark:border-[#2c3027] text-white rounded-lg">
                    <span className="text-neutral-300">
                      Comm. ({detailProject.commissionPercentageSnapshot}%)
                    </span>
                    <div className="font-mono font-bold text-sm text-[#b7f000] mt-0.5">
                      {formatCurrency(summary.commissionEarnedInBase, detailProject.baseCurrency)}
                    </div>
                  </div>
                </div>

                {detailProject.clientEmail && (
                  <div className="text-xs text-neutral-600 dark:text-neutral-400">
                    Client Email:{' '}
                    <span className="font-medium text-[#222222] dark:text-[#f3f4f0]">
                      {detailProject.clientEmail}
                    </span>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-semibold text-[#222222] dark:text-[#f3f4f0] mb-2">
                    Payment History ({projPayments.length})
                  </h4>
                  <div className="border border-[#e4e5df] dark:border-[#2c3027] rounded-lg overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-300">
                        <tr>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Method</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
                        {projPayments.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="py-4 text-center text-neutral-500 dark:text-neutral-400"
                            >
                              No payments recorded for this project yet.
                            </td>
                          </tr>
                        ) : (
                          projPayments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-2 px-3 font-mono">{p.paymentDate}</td>
                              <td className="py-2 px-3">{p.paymentType}</td>
                              <td className="py-2 px-3">{p.paymentMethod}</td>
                              <td className="py-2 px-3 text-right font-mono">
                                {p.paymentType === 'Refund' ? '-' : ''}
                                {formatCurrency(p.amountInBase, p.baseCurrency)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            );
          })()}
      </Modal>
    </div>
  );
}
