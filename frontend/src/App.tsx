import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { EnvironmentProvider, useEnvironment } from './contexts/EnvironmentContext';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { VMsPage } from './pages/VMsPage';
import { VMDetail } from './pages/VMDetail';
import { LoginPage } from './pages/LoginPage';
import { ConnectEnvironmentPage } from './pages/ConnectEnvironmentPage';
import { EnvironmentsPage } from './pages/EnvironmentsPage';

const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5_000, retry: 1 },
  },
});

function ProtectedLayout() {
  const { isAuthenticated } = useAuth();
  const { activeEnvironment } = useEnvironment();
  if (!isAuthenticated)    return <Navigate to="/login"   replace />;
  if (!activeEnvironment)  return <Navigate to="/connect" replace />;
  return <Layout />;
}

function AuthRedirect() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />;
}

function ConnectRedirect() {
  const { isAuthenticated } = useAuth();
  const { activeEnvironment } = useEnvironment();
  if (!isAuthenticated)  return <Navigate to="/login" replace />;
  if (activeEnvironment) return <Navigate to="/"      replace />;
  return <ConnectEnvironmentPage />;
}

export function App() {
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <EnvironmentProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login"   element={<AuthRedirect />} />
              <Route path="/connect" element={<ConnectRedirect />} />
              <Route element={<ProtectedLayout />}>
                <Route path="/"              element={<Dashboard />} />
                <Route path="/vms"           element={<VMsPage />} />
                <Route path="/vms/:id"       element={<VMDetail />} />
                <Route path="/environments"  element={<EnvironmentsPage />} />
                <Route path="*"             element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: '#0D1627',
                color: '#e2e8f0',
                border: '1px solid #1A2D47',
                fontSize: '12px',
                fontFamily: 'Inter, sans-serif',
                borderRadius: '10px',
              },
            }}
          />
        </EnvironmentProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
