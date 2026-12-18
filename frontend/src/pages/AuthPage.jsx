import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";

const DEMO_USERS = [
  { label: "Borrower", email: "borrower@finchain.demo", pass: "demo1234" },
  { label: "Lender", email: "lender@finchain.demo", pass: "demo1234" },
  { label: "Admin", email: "admin@finchain.demo", pass: "demo1234" },
  { label: "Auditor", email: "auditor@finchain.demo", pass: "demo1234" },
];

export default function AuthPage({ notify }) {
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("borrower@finchain.demo");
  const [password, setPassword] = useState("demo1234");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("BORROWER");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
        notify("Signed in successfully", "success");
      } else {
        await register({ email, password, full_name: fullName, role });
        notify("Registered & issued Ed25519 Verifiable Credential!", "success");
      }
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    try {
      await loginWithGoogle();
      notify("Signed in with Google", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xl shadow-slate-200/60">
        <div className="text-center space-y-1">
          <div className="inline-flex w-11 h-11 rounded-xl bg-blue-900 items-center justify-center font-bold text-lg text-white mb-1 shadow-sm">
            FF
          </div>
          <h2 className="text-xl font-bold text-slate-900">FinChain Forge 2K26</h2>
          <p className="text-xs text-slate-500">
            AI-Powered Blockchain Smart Lending & Financial Trust Prototype
          </p>
        </div>

        <div className="flex rounded-lg bg-slate-100 p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
              mode === "login" ? "bg-blue-800 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
              mode === "register" ? "bg-blue-800 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Register + Issue DID
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting}
          className="w-full flex items-center justify-center gap-3 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-semibold text-sm shadow-sm transition-colors"
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/>
            <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/>
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
          </svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <div className="flex-1 border-t border-slate-200" />
          or use email
          <div className="flex-1 border-t border-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Full Name (Synthetic)</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Demo"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  <option value="BORROWER">BORROWER</option>
                  <option value="LENDER">LENDER</option>
                  <option value="AUDITOR">AUDITOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Password</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <button
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-blue-800 hover:bg-blue-900 disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors"
          >
            {submitting ? "Processing..." : mode === "login" ? "Sign In" : "Create Identity & Sign In"}
          </button>
        </form>

        {mode === "login" && (
          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs text-slate-500 mb-2">Quick-fill seeded demo credentials (password: demo1234):</p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_USERS.map((d) => (
                <button
                  key={d.label}
                  type="button"
                  onClick={() => {
                    setEmail(d.email);
                    setPassword(d.pass);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-xs text-slate-700 text-left transition-colors"
                >
                  <span className="font-semibold text-blue-700">{d.label}</span>
                  <div className="text-[11px] text-slate-500 truncate">{d.email}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
