import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Archive, Download, FileText, Trash2 } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';
import { formatCurrency, formatDateDisplay, MONTH_NAMES } from '../lib/currency';
import {
  computeEmployeeMonthlyStatement,
  computeProjectFinancials,
} from '../lib/financeEngine';
import {
  deleteEmployeeStatementRecord,
  saveEmployeeStatementRecord,
} from '../lib/firestoreService';
import {
  buildStatementFileName,
  downloadEmployeeStatementPdf,
  generateAllEmployeeStatementsZip,
} from '../lib/pdfGenerator';
import { BrandMark } from '../components/BrandMark';

export function EmployeeStatementsPage() {
  const [searchParams] = useSearchParams();
  const {
    employees,
    leads,
    projects,
    payments,
    commissions,
    payouts,
    statements,
    settings,
    showToast,
    requestConfirm,
  } = useBusinessData();

  const now = new Date();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    () => searchParams.get('employee') || ''
  );
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [generatingBulk, setGeneratingBulk] = useState(false);

  useEffect(() => {
    if (!selectedEmployeeId && employees.length > 0) {
      setSelectedEmployeeId(employees[0].id);
    }
  }, [employees, selectedEmployeeId]);

  const selectedEmployee = employees.find((e) => e.id === selectedEmployeeId) || employees[0];
  const baseCur = settings.defaultCurrency || 'USD';

  const statementData = useMemo(() => {
    if (!selectedEmployee) return null;
    return computeEmployeeMonthlyStatement(
      selectedEmployee,
      month,
      year,
      { leads, projects, payments, commissions, payouts },
      baseCur
    );
  }, [selectedEmployee, month, year, leads, projects, payments, commissions, payouts, baseCur]);

  const handleDownloadPdf = async () => {
    if (!statementData) return;
    const fileName = downloadEmployeeStatementPdf(statementData, settings, payments, commissions);
    try {
      await saveEmployeeStatementRecord({
        employeeId: statementData.employee.id,
        employeeName: statementData.employee.name,
        month: statementData.month,
        year: statementData.year,
        openingCommissionBalance: statementData.openingCommissionBalance,
        commissionEarnedInMonth: statementData.commissionEarnedInMonth,
        commissionPaidInMonth: statementData.commissionPaidInMonth,
        closingCommissionBalance: statementData.closingCommissionBalance,
        totalSalesValueInMonth: statementData.totalSalesValueInMonth,
        totalPaymentsReceivedInMonth: statementData.totalPaymentsReceivedInMonth,
        leadsAssignedInMonth: statementData.leadsAssignedInMonth,
        leadsConvertedInMonth: statementData.leadsConvertedInMonth,
        baseCurrency: baseCur,
        fileName,
      });
      showToast(`Statement downloaded (${fileName}) and saved to history.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF downloaded, history save failed.', 'error');
    }
  };

  const handleGenerateAllZip = async () => {
    if (employees.length === 0) {
      showToast('No employees available.', 'info');
      return;
    }
    setGeneratingBulk(true);
    try {
      const { zipFileName, generatedStatements } = await generateAllEmployeeStatementsZip({
        employees,
        month,
        year,
        data: { leads, projects, payments, commissions, payouts },
        settings,
      });

      await Promise.all(
        generatedStatements.map(({ stmt, fileName }) =>
          saveEmployeeStatementRecord({
            employeeId: stmt.employee.id,
            employeeName: stmt.employee.name,
            month: stmt.month,
            year: stmt.year,
            openingCommissionBalance: stmt.openingCommissionBalance,
            commissionEarnedInMonth: stmt.commissionEarnedInMonth,
            commissionPaidInMonth: stmt.commissionPaidInMonth,
            closingCommissionBalance: stmt.closingCommissionBalance,
            totalSalesValueInMonth: stmt.totalSalesValueInMonth,
            totalPaymentsReceivedInMonth: stmt.totalPaymentsReceivedInMonth,
            leadsAssignedInMonth: stmt.leadsAssignedInMonth,
            leadsConvertedInMonth: stmt.leadsConvertedInMonth,
            baseCurrency: baseCur,
            fileName,
          })
        )
      );

      showToast(
        `Generated ${generatedStatements.length} employee statements inside ${zipFileName}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk ZIP generation failed.', 'error');
    } finally {
      setGeneratingBulk(false);
    }
  };

  const handleDeleteHistory = async (id) => {
    const ok = await requestConfirm({
      title: 'Remove statement history entry?',
      message: 'This removes the statement log record; underlying financial data is unaffected.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteEmployeeStatementRecord(id);
      showToast('Statement log removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove record.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
            Employee Monthly Statement PDF Generator
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Preview monthly-scoped activity, opening/closing commission balances, and export PDFs or bulk ZIP archives.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!statementData}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#222222] dark:bg-[#2c3027] text-white text-sm font-semibold rounded-lg hover:bg-neutral-800 dark:hover:bg-[#383d32] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
          <button
            type="button"
            disabled={employees.length === 0 || generatingBulk}
            onClick={() => void handleGenerateAllZip()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Archive className="w-4 h-4" />
            {generatingBulk ? 'Packaging ZIP...' : 'Generate All Employee Statements'}
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
            Select Employee
          </label>
          <select
            value={selectedEmployee?.id || ''}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          >
            {employees.length === 0 ? (
              <option value="">No employees available</option>
            ) : (
              employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.status})
                </option>
              ))
            )}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
            Select Month
          </label>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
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
            Select Year
          </label>
          <input
            type="number"
            min={2020}
            max={2050}
            value={year}
            onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())}
            className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
          />
        </div>
      </div>

      {/* Statement Live Preview */}
      {!statementData ? (
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-10 text-center text-neutral-500 dark:text-neutral-400 text-sm">
          Add an employee to preview and generate monthly statements.
        </div>
      ) : (
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
          {/* Branded Header Preview */}
          <div className="bg-[#222222] dark:bg-[#141612] text-white p-6 border-b-4 border-[#b7f000] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BrandMark
                logoUrl={settings.companyLogoUrl}
                companyName={settings.companyName}
                size={44}
              />
              <div>
                <h3 className="font-display font-bold text-lg">
                  {settings.companyName || 'AYN Studios'}
                </h3>
                <p className="text-xs text-neutral-300">
                  Employee Monthly Performance & Commission Statement
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <div className="font-display font-bold text-base text-[#b7f000]">
                {statementData.monthLabel}
              </div>
              <div className="text-xs text-neutral-300 font-mono">
                File: {buildStatementFileName(statementData.employee.name, month, year)}
              </div>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Employee Info */}
            <div className="p-4 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl flex flex-wrap justify-between gap-4 text-sm">
              <div>
                <div className="font-bold text-base text-[#222222] dark:text-[#f3f4f0]">
                  {statementData.employee.name}
                </div>
                <div className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  {statementData.employee.email || 'No email'} · Joined{' '}
                  {formatDateDisplay(statementData.employee.joiningDate, settings.dateFormat)}
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  Current Commission Rate
                </div>
                <div className="font-mono font-bold text-[#222222] dark:text-[#b7f000]">
                  {statementData.employee.commissionPercentage}%
                </div>
              </div>
            </div>

            {/* Commission Balance Ledger + Monthly Performance Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#f3f4f0] dark:bg-[#22251e] border-b border-[#e4e5df] dark:border-[#2c3027] text-xs font-semibold text-[#222222] dark:text-[#f3f4f0]">
                  Commission Balance Ledger ({statementData.monthLabel})
                </div>
                <div className="p-4 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      Opening Unpaid Commission Balance
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(statementData.openingCommissionBalance, baseCur)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      (+) Commission Earned During Month
                    </span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{formatCurrency(statementData.commissionEarnedInMonth, baseCur)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      (-) Commission Paid During Month
                    </span>
                    <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                      -{formatCurrency(statementData.commissionPaidInMonth, baseCur)}
                    </span>
                  </div>
                  <div className="pt-2.5 border-t border-[#e4e5df] dark:border-[#2c3027] flex justify-between items-center font-bold bg-[#b7f000] text-[#222222] px-3 py-2.5 rounded-lg">
                    <span>(=) Closing Unpaid Commission Balance</span>
                    <span className="font-mono tabular-nums text-base">
                      {formatCurrency(statementData.closingCommissionBalance, baseCur)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#f3f4f0] dark:bg-[#22251e] border-b border-[#e4e5df] dark:border-[#2c3027] text-xs font-semibold text-[#222222] dark:text-[#f3f4f0]">
                  Monthly Activity Summary ({statementData.monthLabel} Only)
                </div>
                <div className="p-4 space-y-2.5 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      Projects Sold in Month
                    </span>
                    <span className="font-mono tabular-nums font-medium">
                      {statementData.projectsSoldInMonth.length}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      Total Sales Value (Month)
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(statementData.totalSalesValueInMonth, baseCur)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      Payments Received (Net in Month)
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(statementData.netPaymentsReceivedInMonth, baseCur)}
                    </span>
                  </div>
                  <div className="pt-2.5 border-t border-[#e4e5df] dark:border-[#2c3027] flex justify-between font-bold">
                    <span>Outstanding on Month&apos;s Projects</span>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {formatCurrency(statementData.outstandingOnMonthProjects, baseCur)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Projects Sold in Month */}
            <div>
              <h4 className="text-xs font-semibold text-[#222222] dark:text-[#f3f4f0] mb-2">
                Sales & Projects Sold During {statementData.monthLabel} (
                {statementData.projectsSoldInMonth.length})
              </h4>
              <div className="border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 border-b border-[#e4e5df] dark:border-[#2c3027]">
                    <tr>
                      <th className="py-2.5 px-3">Project</th>
                      <th className="py-2.5 px-3">Client</th>
                      <th className="py-2.5 px-3">Sale Date</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Snapshot %</th>
                      <th className="py-2.5 px-3 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
                    {statementData.projectsSoldInMonth.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-neutral-500 dark:text-neutral-400">
                          No projects sold during {statementData.monthLabel}.
                        </td>
                      </tr>
                    ) : (
                      statementData.projectsSoldInMonth.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-3 font-medium">{p.projectName}</td>
                          <td className="py-2.5 px-3">{p.clientName}</td>
                          <td className="py-2.5 px-3 font-mono">{p.saleDate}</td>
                          <td className="py-2.5 px-3">{p.status}</td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {p.commissionPercentageSnapshot}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {formatCurrency(p.totalValueInBase, baseCur)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Project-wise Commission Breakdown */}
            <div>
              <h4 className="text-xs font-semibold text-[#222222] dark:text-[#f3f4f0] mb-2">
                Project-Wise Payments & Commission Breakdown ({statementData.monthLabel})
              </h4>
              <div className="border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 border-b border-[#e4e5df] dark:border-[#2c3027]">
                    <tr>
                      <th className="py-2.5 px-3">Project</th>
                      <th className="py-2.5 px-3">Client</th>
                      <th className="py-2.5 px-3 text-right">Rate</th>
                      <th className="py-2.5 px-3 text-right">Paid in Month</th>
                      <th className="py-2.5 px-3 text-right">Outstanding</th>
                      <th className="py-2.5 px-3 text-right">Comm. Earned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
                    {statementData.projectCommissionBreakdown.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-neutral-500 dark:text-neutral-400">
                          No project payment or commission activity during {statementData.monthLabel}.
                        </td>
                      </tr>
                    ) : (
                      statementData.projectCommissionBreakdown.map((row) => {
                        const projObj = projects.find((p) => p.id === row.projectId);
                        const liveOutstanding = projObj
                          ? computeProjectFinancials(projObj, payments, commissions)
                              .outstandingAmountInBase
                          : row.outstandingInBase;
                        return (
                          <tr key={row.projectId}>
                            <td className="py-2.5 px-3 font-medium">{row.projectName}</td>
                            <td className="py-2.5 px-3">{row.clientName}</td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {row.commissionRate}%
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {formatCurrency(row.paymentsInMonthInBase, baseCur)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {formatCurrency(liveOutstanding, baseCur)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold">
                              {formatCurrency(row.commissionEarnedInMonthInBase, baseCur)}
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
        </div>
      )}

      {/* Previously Generated Statements */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e4e5df] dark:border-[#2c3027]">
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
            Previously Generated Statements ({statements.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 text-xs border-b border-[#e4e5df] dark:border-[#2c3027]">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium">Period</th>
                <th className="py-3 px-4 font-medium text-right">Sales</th>
                <th className="py-3 px-4 font-medium text-right">Comm. Earned</th>
                <th className="py-3 px-4 font-medium text-right">Closing Balance</th>
                <th className="py-3 px-4 font-medium">PDF Filename</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {statements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                    No statements generated yet.
                  </td>
                </tr>
              ) : (
                statements.map((st) => (
                  <tr key={st.id} className="hover:bg-[#f3f4f0]/60 dark:hover:bg-[#22251e]/60">
                    <td className="py-3 px-4 font-medium text-[#222222] dark:text-[#f3f4f0]">
                      {st.employeeName}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {MONTH_NAMES[st.month - 1]} {st.year}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(st.totalSalesValueInMonth, st.baseCurrency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(st.commissionEarnedInMonth, st.baseCurrency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatCurrency(st.closingCommissionBalance, st.baseCurrency)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-neutral-600 dark:text-neutral-400">
                      {st.fileName}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmployeeId(st.employeeId);
                            setMonth(st.month);
                            setYear(st.year);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#f3f4f0] dark:bg-[#22251e] hover:bg-[#b7f000] dark:hover:bg-[#b7f000] text-[#222222] dark:text-[#f3f4f0] dark:hover:text-[#222222] rounded-md cursor-pointer"
                          title="Load Statement"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteHistory(st.id)}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                          title="Delete History Record"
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
      </div>
    </div>
  );
}
