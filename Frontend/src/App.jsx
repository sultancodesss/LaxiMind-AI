import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { WorkspaceProvider } from './context/WorkspaceContext';
import WorkspaceLayout from './Components/WorkspaceLayout';
import ChatWorkspace from './Pages/ChatWorkspace';
import DocumentsPage from './Pages/DocumentsPage';
import TranscriptionPage from './Pages/TranscriptionPage';
import TranslationPage from './Pages/TranslationPage';
import ReportsPage from './Pages/ReportsPage';
import SettingsPage from './Pages/SettingsPage';
import Profile from './Pages/Dashboard/Profile';
import Login from './Pages/Login';
import HelpPage from './Pages/HelpPage';
import PrivacyPage from './Pages/PrivacyPage';
import TermsPage from './Pages/TermsPage';
import './index.css';

function App() {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <BrowserRouter>
          <WorkspaceLayout>
            <Routes>
              {/* Primary workspace routes */}
              <Route path="/" element={<ChatWorkspace />} />
              <Route path="/chat" element={<ChatWorkspace />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/transcription" element={<TranscriptionPage />} />
              <Route path="/translation" element={<TranslationPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/account" element={<Profile />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Login />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />

              {/* Legacy route aliases preserved for continuity */}
              <Route path="/home" element={<Navigate to="/" replace />} />
              <Route path="/get-started" element={<Navigate to="/" replace />} />
              <Route path="/document-analysis" element={<DocumentsPage />} />
              <Route path="/legal-summary" element={<DocumentsPage />} />
              <Route path="/saved-reports" element={<ReportsPage />} />
              <Route path="/history" element={<ReportsPage />} />
              <Route path="/my-documents" element={<DocumentsPage />} />
              <Route path="/settings/account" element={<SettingsPage />} />
              <Route path="/dashboard" element={<Navigate to="/" replace />} />
              <Route path="/dashboard/ai" element={<DocumentsPage />} />
              <Route path="/dashboard/upload" element={<TranscriptionPage />} />
              <Route path="/dashboard/live" element={<TranscriptionPage />} />
              <Route path="/dashboard/translation" element={<TranslationPage />} />
              <Route path="/dashboard/reports" element={<ReportsPage />} />
              <Route path="/dashboard/setting" element={<SettingsPage />} />
              <Route path="/dashboard/profile" element={<Profile />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </WorkspaceLayout>
        </BrowserRouter>
      </WorkspaceProvider>
    </AuthProvider>
  );
}

export default App;
