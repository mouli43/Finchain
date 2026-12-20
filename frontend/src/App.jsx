import React, { useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import { LanguageProvider, LanguageSwitcher } from "./i18n";
import SystemStatusBar from "./components/SystemStatusBar";
import Toast from "./components/Toast";
import IdentityPanel from "./components/IdentityPanel";
import AuthPage from "./pages/AuthPage";
import BorrowerDashboard from "./pages/BorrowerDashboard";
import LenderDashboard from "./pages/LenderDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import AuditorDashboard from "./pages/AuditorDashboard";

function MainShell() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [toasts, setToasts] = useState([]);

  const notify = (message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  const dismiss = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Loading Fintrust...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <SystemStatusBar />
      <div className="flex justify-end px-4 pt-2"><LanguageSwitcher /></div>
      {!user ? (
        <AuthPage notify={notify} />
      ) : (
        <>
          <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />
          <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
            {activeTab === "identity" ? (
              <IdentityPanel user={user} notify={notify} />
            ) : user.role === "BORROWER" ? (
              <BorrowerDashboard notify={notify} />
            ) : user.role === "LENDER" ? (
              <LenderDashboard notify={notify} />
            ) : user.role === "ADMIN" ? (
              <AdminDashboard notify={notify} />
            ) : (
              <AuditorDashboard notify={notify} />
            )}
          </main>
        </>
      )}
      <Toast toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <MainShell />
      </AuthProvider>
    </LanguageProvider>
  );
}
