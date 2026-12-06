import { Link, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import SymptomChecker from './components/SymptomChecker';
import { useAuth } from './context/useAuth';
import Appointments from './pages/Appointments';
import Dashboard from './pages/Dashboard';
import Doctors from './pages/Doctors';
import Invoices from './pages/Invoices';
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import MedicalRecords from './pages/MedicalRecords';
import Patients from './pages/Patients';
import Register from './pages/Register';
import WorkspacePage from './pages/WorkspacePage';

const allRoles = ['ADMIN', 'DOCTOR', 'RECEPTIONIST', 'PATIENT'];

function GuestRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Loading ApexHealth…
      </div>
    );
  }
  return user ? <Navigate to="/dashboard" replace /> : <Outlet />;
}

function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
        404 · Page not found
      </p>
      <h1 className="mt-3 text-3xl font-semibold text-slate-900">That page isn&apos;t here.</h1>
      <p className="mt-2 text-sm text-slate-500">
        The link may have changed, or the page may not exist.
      </p>
      <Link
        className="mt-6 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        to="/dashboard"
      >
        Go to dashboard
      </Link>
    </main>
  );
}

function App() {
  return (
    <>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route element={<ProtectedRoute roles={['ADMIN', 'DOCTOR', 'RECEPTIONIST']} />}>
              <Route path="patients" element={<Patients />} />
            </Route>
            <Route element={<ProtectedRoute roles={allRoles} />}>
              <Route path="doctors" element={<Doctors />} />
            </Route>
            <Route element={<ProtectedRoute roles={['ADMIN']} />}>
              <Route
                path="departments"
                element={
                  <WorkspacePage
                    title="Departments"
                    description="Organize the hospital's active departments and services."
                  />
                }
              />
            </Route>
            <Route element={<ProtectedRoute roles={allRoles} />}>
              <Route path="appointments" element={<Appointments />} />
            </Route>
            <Route element={<ProtectedRoute roles={['DOCTOR', 'PATIENT']} />}>
              <Route path="medical-records" element={<MedicalRecords />} />
            </Route>
            <Route element={<ProtectedRoute roles={['ADMIN', 'RECEPTIONIST', 'PATIENT']} />}>
              <Route path="invoices" element={<Invoices />} />
            </Route>
          </Route>
        </Route>

        <Route path="/" element={<LandingPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <SymptomChecker />
    </>
  );
}

export default App;
