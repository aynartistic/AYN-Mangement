import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { saveCompanySettings } from '../lib/firestoreService';
import { useAuth } from './AuthContext';

const DEFAULT_SETTINGS = {
  id: 'company',
  companyName: 'AYN Studios',
  companyLogoUrl: '',
  businessEmail: '',
  defaultCurrency: 'USD',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  dateFormat: 'YYYY-MM-DD',
  commissionCalculationMethod: 'project_value',
  updatedAt: '',
};

const BusinessDataContext = createContext(null);

function tsToIso(val) {
  if (!val) return '';
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val?.toDate === 'function') {
    return val.toDate().toISOString();
  }
  return String(val);
}

export function BusinessDataProvider({ children }) {
  const { isAdminReady } = useAuth();

  const [admins, setAdmins] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [leads, setLeads] = useState([]);
  const [projects, setProjects] = useState([]);
  const [payments, setPayments] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [statements, setStatements] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [exchangeRates, setExchangeRates] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  const initializedSettingsRef = useRef(false);

  const showToast = useCallback((message, type = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const requestConfirm = useCallback((options) => {
    return new Promise((resolve) => {
      setConfirmState({ ...options, resolve });
    });
  }, []);

  const resolveConfirm = useCallback((accepted) => {
    setConfirmState((prev) => {
      if (prev) prev.resolve(accepted);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!isAdminReady) {
      setDataLoading(false);
      setAdmins([]);
      setEmployees([]);
      setLeads([]);
      setProjects([]);
      setPayments([]);
      setCommissions([]);
      setPayouts([]);
      setExpenses([]);
      setStatements([]);
      setExchangeRates([]);
      setSettings(DEFAULT_SETTINGS);
      initializedSettingsRef.current = false;
      return undefined;
    }

    setDataLoading(true);
    let pendingInitial = 10;
    const markLoaded = () => {
      pendingInitial = Math.max(0, pendingInitial - 1);
      if (pendingInitial === 0) setDataLoading(false);
    };

    const unsubs = [];

    unsubs.push(
      onSnapshot(
        collection(db, 'admins'),
        (snap) => {
          setAdmins(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                uid: String(data.uid ?? d.id),
                email: String(data.email ?? ''),
                displayName: String(data.displayName ?? ''),
                role: 'admin',
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
          );
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'employees'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name ?? ''),
                email: String(data.email ?? ''),
                commissionPercentage: Number(data.commissionPercentage ?? 0),
                joiningDate: String(data.joiningDate ?? ''),
                status: data.status === 'Inactive' ? 'Inactive' : 'Active',
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
          setEmployees(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'employees')
      )
    );

    setLeads([]);

    unsubs.push(
      onSnapshot(
        collection(db, 'projects'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                clientName: String(data.clientName ?? ''),
                clientEmail: String(data.clientEmail ?? ''),
                clientContact: String(data.clientContact ?? ''),
                projectName: String(data.projectName ?? ''),
                serviceType: String(data.serviceType ?? ''),
                assignedEmployeeId: String(data.assignedEmployeeId ?? ''),
                assignedEmployeeName: String(data.assignedEmployeeName ?? ''),
                leadId: String(data.leadId ?? ''),
                totalValue: Number(data.totalValue ?? 0),
                currency: String(data.currency ?? 'USD'),
                exchangeRateToBase: Number(data.exchangeRateToBase ?? 1),
                baseCurrency: String(data.baseCurrency ?? 'USD'),
                totalValueInBase: Number(data.totalValueInBase ?? 0),
                saleDate: String(data.saleDate ?? ''),
                startDate: String(data.startDate ?? ''),
                expectedCompletionDate: String(data.expectedCompletionDate ?? ''),
                status: data.status,
                commissionPercentageSnapshot: Number(data.commissionPercentageSnapshot ?? 0),
                commissionMethodSnapshot:
                  data.commissionMethodSnapshot === 'payment_received'
                    ? 'payment_received'
                    : 'project_value',
                notes: String(data.notes ?? ''),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
          setProjects(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'payments'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                projectId: String(data.projectId ?? ''),
                projectName: String(data.projectName ?? ''),
                employeeId: String(data.employeeId ?? ''),
                clientName: String(data.clientName ?? ''),
                amount: Number(data.amount ?? 0),
                currency: String(data.currency ?? 'USD'),
                exchangeRateToBase: Number(data.exchangeRateToBase ?? 1),
                baseCurrency: String(data.baseCurrency ?? 'USD'),
                amountInBase: Number(data.amountInBase ?? 0),
                paymentDate: String(data.paymentDate ?? ''),
                paymentMethod: String(data.paymentMethod ?? ''),
                paymentType: data.paymentType,
                transactionReference: String(data.transactionReference ?? ''),
                notes: String(data.notes ?? ''),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
          setPayments(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'commissions'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                sourceType: data.sourceType,
                sourceId: String(data.sourceId ?? ''),
                projectId: String(data.projectId ?? ''),
                projectName: String(data.projectName ?? ''),
                employeeId: String(data.employeeId ?? ''),
                employeeName: String(data.employeeName ?? ''),
                commissionPercentage: Number(data.commissionPercentage ?? 0),
                basisAmount: Number(data.basisAmount ?? 0),
                amount: Number(data.amount ?? 0),
                currency: String(data.currency ?? 'USD'),
                exchangeRateToBase: Number(data.exchangeRateToBase ?? 1),
                baseCurrency: String(data.baseCurrency ?? 'USD'),
                amountInBase: Number(data.amountInBase ?? 0),
                earnedDate: String(data.earnedDate ?? ''),
                isVoided: Boolean(data.isVoided),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.earnedDate.localeCompare(a.earnedDate));
          setCommissions(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'commissions')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'commissionPayouts'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                employeeId: String(data.employeeId ?? ''),
                employeeName: String(data.employeeName ?? ''),
                amount: Number(data.amount ?? 0),
                currency: String(data.currency ?? 'USD'),
                exchangeRateToBase: Number(data.exchangeRateToBase ?? 1),
                baseCurrency: String(data.baseCurrency ?? 'USD'),
                amountInBase: Number(data.amountInBase ?? 0),
                payoutDate: String(data.payoutDate ?? ''),
                paymentMethod: String(data.paymentMethod ?? ''),
                notes: String(data.notes ?? ''),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.payoutDate.localeCompare(a.payoutDate));
          setPayouts(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'commissionPayouts')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'expenses'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                title: String(data.title ?? ''),
                category: String(data.category ?? ''),
                amount: Number(data.amount ?? 0),
                currency: String(data.currency ?? 'USD'),
                exchangeRateToBase: Number(data.exchangeRateToBase ?? 1),
                baseCurrency: String(data.baseCurrency ?? 'USD'),
                amountInBase: Number(data.amountInBase ?? 0),
                expenseDate: String(data.expenseDate ?? ''),
                paymentMethod: String(data.paymentMethod ?? ''),
                description: String(data.description ?? ''),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
          setExpenses(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'employeeStatements'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                employeeId: String(data.employeeId ?? ''),
                employeeName: String(data.employeeName ?? ''),
                month: Number(data.month ?? 1),
                year: Number(data.year ?? 2026),
                openingCommissionBalance: Number(data.openingCommissionBalance ?? 0),
                commissionEarnedInMonth: Number(data.commissionEarnedInMonth ?? 0),
                commissionPaidInMonth: Number(data.commissionPaidInMonth ?? 0),
                closingCommissionBalance: Number(data.closingCommissionBalance ?? 0),
                totalSalesValueInMonth: Number(data.totalSalesValueInMonth ?? 0),
                totalPaymentsReceivedInMonth: Number(data.totalPaymentsReceivedInMonth ?? 0),
                leadsAssignedInMonth: Number(data.leadsAssignedInMonth ?? 0),
                leadsConvertedInMonth: Number(data.leadsConvertedInMonth ?? 0),
                baseCurrency: String(data.baseCurrency ?? 'USD'),
                fileName: String(data.fileName ?? ''),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setStatements(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'employeeStatements')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'settings'),
        (snap) => {
          const companyDoc = snap.docs.find((d) => d.id === 'company');
          if (companyDoc) {
            const data = companyDoc.data();
            setSettings({
              id: companyDoc.id,
              companyName: String(data.companyName ?? 'AYN Studios'),
              companyLogoUrl: String(data.companyLogoUrl ?? ''),
              businessEmail: String(data.businessEmail ?? ''),
              defaultCurrency: String(data.defaultCurrency ?? 'USD'),
              timeZone: String(data.timeZone ?? 'UTC'),
              dateFormat: data.dateFormat ?? 'YYYY-MM-DD',
              commissionCalculationMethod:
                data.commissionCalculationMethod === 'payment_received'
                  ? 'payment_received'
                  : 'project_value',
              updatedAt: tsToIso(data.updatedAt),
            });
          } else if (!initializedSettingsRef.current) {
            initializedSettingsRef.current = true;
            void saveCompanySettings({
              companyName: DEFAULT_SETTINGS.companyName,
              companyLogoUrl: DEFAULT_SETTINGS.companyLogoUrl,
              businessEmail: DEFAULT_SETTINGS.businessEmail,
              defaultCurrency: DEFAULT_SETTINGS.defaultCurrency,
              timeZone: DEFAULT_SETTINGS.timeZone,
              dateFormat: DEFAULT_SETTINGS.dateFormat,
              commissionCalculationMethod: DEFAULT_SETTINGS.commissionCalculationMethod,
            });
          }
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'settings')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'exchangeRates'),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                fromCurrency: String(data.fromCurrency ?? 'USD'),
                toCurrency: String(data.toCurrency ?? 'USD'),
                rate: Number(data.rate ?? 1),
                effectiveDate: String(data.effectiveDate ?? ''),
                note: String(data.note ?? ''),
                isActive: Boolean(data.isActive),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
          setExchangeRates(list);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'exchangeRates')
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [isAdminReady]);

  return (
    <BusinessDataContext.Provider
      value={{
        admins,
        employees,
        leads,
        projects,
        payments,
        commissions,
        payouts,
        expenses,
        statements,
        settings,
        exchangeRates,
        dataLoading,
        toasts,
        showToast,
        dismissToast,
        confirmState,
        requestConfirm,
        resolveConfirm,
      }}
    >
      {children}
    </BusinessDataContext.Provider>
  );
}

export function useBusinessData() {
  const ctx = useContext(BusinessDataContext);
  if (!ctx) throw new Error('useBusinessData must be used inside BusinessDataProvider');
  return ctx;
}
