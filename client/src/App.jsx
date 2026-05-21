import { Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import HomePage from './pages/HomePage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MedicationMgt from './pages/MedicationMgt';
import ProfileSettings from './pages/ProfileSettings';
import SignupPage from './pages/SignupPage';
import TreatmentInfo from './pages/TreatmentInfo';
import TreatmentManagement from './pages/TreatmentManagement';

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/medications" element={<MedicationMgt />} />
        <Route path="/profile" element={<ProfileSettings />} />
        <Route path="/treatments" element={<TreatmentManagement />} />
        <Route path="/treatments/:treatmentId" element={<TreatmentInfo />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ToastContainer
        position="top-center"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnHover
        draggable
      />
    </>
  );
}
