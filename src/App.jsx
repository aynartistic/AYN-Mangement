import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BusinessDataProvider } from './context/BusinessDataContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/ToastContainer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { CommissionsPage } from './pages/CommissionsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { FinancialOverviewPage } from './pages/FinancialOverviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { EmployeeStatementsPage } from './pages/EmployeeStatementsPage';
import { SettingsPage } from './pages/SettingsPage';

function ProtectedApp() {
  const { loading, isAdminReady, twoFactorStatus } = useAuth();

  if (loading || twoFactorStatus === 'loading') {
    return (
      <div className="min-h-screen bg-[#f3f4f0] dark:bg-[#0f110d] flex items-center justify-center">
        <div className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
          Verifying AYN Studios administrator session...
        </div>
      </div>
    );
  }

  if (!isAdminReady) {
    return <LoginPage />;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/employees" element={<EmployeesPage />} />
        <Route path="/employees/:employeeId" element={<EmployeeProfilePage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/commissions" element={<CommissionsPage />} />
        <Route path="/expenses" element={<ExpensesPage />} />
        <Route path="/financial-overview" element={<FinancialOverviewPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/statements" element={<EmployeeStatementsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <BusinessDataProvider>
              <ProtectedApp />
              <ToastContainer />
              <ConfirmDialog />
            </BusinessDataProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
