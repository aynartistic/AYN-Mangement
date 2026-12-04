import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, Eye, Plus, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import { formatCurrency, formatDateDisplay, todayIsoDate } from '../lib/currency';
import { computeEmployeeMetrics } from '../lib/financeEngine';
import {
  createEmployee,
  deleteEmployeeSafe,
  updateEmployee,
} from '../lib/firestoreService';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';

const PAGE_SIZE = 10;

export function EmployeesPage() {
  const {
    employees,
    leads,
    projects,
    payments,
    commissions,
    payouts,
    settings,
    showToast,
    requestConfirm,
  } = useBusinessData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [commissionPercentage, setCommissionPercentage] = useState('10');
  const [joiningDate, setJoiningDate] = useState(todayIsoDate);
  const [status, setStatus] = useState('Active');
  const [rateChangeNote, setRateChangeNote] = useState('');
  const [saving, setSaving] = useState(false);

  const baseCur = settings.defaultCurrency || 'USD';

  const enriched = useMemo(
    () =>
      employees.map((emp) =>
        computeEmployeeMetrics(emp, { leads, projects, payments, commissions, payouts })
      ),
    [employees, leads, projects, payments, commissions, payouts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((item) => {
      if (statusFilter !== 'All' && item.employee.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.employee.name.toLowerCase().includes(q) ||
        item.employee.email.toLowerCase().includes(q)
      );
    });
  }, [enriched, search, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const openAddModal = () => {
    setEditingEmployee(null);
    setName('');
    setEmail('');
    setCommissionPercentage('10');
    setJoiningDate(todayIsoDate());
    setStatus('Active');
    setRateChangeNote('');
    setModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingEmployee(emp);
    setName(emp.name);
    setEmail(emp.email);
    setCommissionPercentage(String(emp.commissionPercentage));
    setJoiningDate(emp.joiningDate);
    setStatus(emp.status);
    setRateChangeNote('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const rateNum = Number(commissionPercentage);
    if (!name.trim()) {
      showToast('Employee name is required.', 'error');
      return;
    }
    if (Number.isNaN(rateNum) || rateNum < 0 || rateNum > 100) {
      showToast('Commission percentage must be between 0 and 100.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingEmployee) {
        await updateEmployee(
          editingEmployee,
          {
            name: name.trim(),
            email: email.trim(),
            commissionPercentage: rateNum,
            joiningDate,
            status,
          },
          rateChangeNote
        );
        showToast('Employee updated. Existing project commission snapshots remain unchanged.');
      } else {
        await createEmployee({
          name: name.trim(),
          email: email.trim(),
          commissionPercentage: rateNum,
          joiningDate,
          status,
        });
        showToast('Employee added successfully.');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save employee.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (emp) => {
    const nextStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await updateEmployee(emp, {
        name: emp.name,
        email: emp.email,
        commissionPercentage: emp.commissionPercentage,
        joiningDate: emp.joiningDate,
        status: nextStatus,
      });
      showToast(`${emp.name} marked as ${nextStatus}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDelete = async (emp) => {
    const confirmed = await requestConfirm({
      title: `Delete ${emp.name}?`,
      message:
        'Employees with existing sales, projects, payments, or commissions are protected from deletion to preserve financial integrity. Continue?',
      confirmLabel: 'Delete Employee',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await deleteEmployeeSafe(emp.id);
      showToast(`${emp.name} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete employee.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Employee Roster
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Manage sales staff, commission rates, and performance profiles.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Employee
        </button>
      </div>

      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by employee name or email..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {['All', 'Active', 'Inactive'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#b7f000] text-[#222222]'
                  : 'bg-[#f3f4f0] dark:bg-[#22251e] text-[#222222] dark:text-[#f3f4f0] hover:bg-neutral-200 dark:hover:bg-[#2c3027]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-300 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium">Joining Date</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Rate</th>
                <th className="py-3 px-4 font-medium text-right">Sales Value</th>
                <th className="py-3 px-4 font-medium text-right">Comm. Earned</th>
                <th className="py-3 px-4 font-medium text-right">Pending Comm.</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-neutral-500 dark:text-neutral-400">
                    {employees.length === 0 ? (
                      <div className="space-y-3">
                        <p>No employees added yet.</p>
                        <button
                          type="button"
                          onClick={openAddModal}
                          className="px-4 py-2 bg-[#b7f000] text-[#222222] text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Add First Employee
                        </button>
                      </div>
                    ) : (
                      'No employees match the current filter.'
                    )}
                  </td>
                </tr>
              ) : (
                paginated.map((row) => (
                  <tr
                    key={row.employee.id}
                    className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <Link
                        to={`/employees/${row.employee.id}`}
                        className="font-semibold text-[#222222] dark:text-[#f3f4f0] hover:underline"
                      >
                        {row.employee.name}
                      </Link>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400">
                        {row.employee.email || 'No email'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                      {formatDateDisplay(row.employee.joiningDate, settings.dateFormat)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          row.employee.status === 'Active'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }
                      >
                        {row.employee.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                      {row.employee.commissionPercentage}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalSalesValueInBase, baseCur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(row.totalCommissionEarnedInBase, baseCur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatCurrency(row.totalPendingCommissionInBase, baseCur)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/employees/${row.employee.id}`}
                          className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-md"
                          title="View Profile"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(row.employee)}
                          className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-md cursor-pointer"
                          title="Edit Employee"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(row.employee)}
                          className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-md cursor-pointer"
                          title={row.employee.status === 'Active' ? 'Deactivate' : 'Activate'}
                        >
                          {row.employee.status === 'Active' ? (
                            <UserX className="w-4 h-4" />
                          ) : (
                            <UserCheck className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(row.employee)}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                          title="Delete Employee"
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEmployee ? 'Edit Employee' : 'Add New Employee'}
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
              {saving ? 'Saving...' : editingEmployee ? 'Save Changes' : 'Add Employee'}
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Employee Name *
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
            Email Address
          </label>
          <input
            type="email"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Commission % *
            </label>
            <input
              type="number"
              required
              min="0"
              max="100"
              step="0.01"
              value={commissionPercentage}
              onChange={(e) => setCommissionPercentage(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Joining Date *
            </label>
            <input
              type="date"
              required
              value={joiningDate}
              onChange={(e) => setJoiningDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Status *
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {editingEmployee &&
          Math.abs(Number(commissionPercentage) - editingEmployee.commissionPercentage) > 0.0001 && (
            <div className="p-3 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg space-y-2">
              <p className="text-xs text-neutral-700 dark:text-neutral-300">
                Changing commission from <strong>{editingEmployee.commissionPercentage}%</strong> to{' '}
                <strong>{commissionPercentage}%</strong> only applies to future projects. Previously
                created projects retain their commission percentage snapshot.
              </p>
              <input
                type="text"
                maxLength={500}
                value={rateChangeNote}
                onChange={(e) => setRateChangeNote(e.target.value)}
                placeholder="Optional note for commission history log..."
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-md focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
              />
            </div>
          )}
      </Modal>
    </div>
  );
}
