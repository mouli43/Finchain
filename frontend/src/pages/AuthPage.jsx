import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";

const DEMO_USERS = [
  { label: "Borrower", email: "borrower@finchain.demo", pass: "demo1234" },
  { label: "Lender", email: "lender@finchain.demo", pass: "demo1234" },
  { label: "Admin", email: "admin@finchain.demo", pass: "demo1234" },
  { label: "Auditor", email: "auditor@finchain.demo", pass: "demo1234" },
];

export default function AuthPage({ notify }) {
  const { login, register } = useAuth();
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

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="text-center space-y-1">
          <div className="inline-flex w-11 h-11 rounded-xl bg-indigo-600 items-center justify-center font-bold text-lg text-white mb-1">
            FF
          </div>
          <h2 className="text-xl font-bold text-white">FinChain Forge 2K26</h2>
          <p className="text-xs text-slate-400">
            AI-Powered Blockchain Smart Lending & Financial Trust Prototype
          </p>
        </div>

        <div className="flex rounded-lg bg-slate-950 p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md ${
              mode === "login" ? "bg-indigo-600 text-white" : "text-slate-400"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md ${
              mode === "register" ? "bg-indigo-600 text-white" : "text-slate-400"
            }`}
          >
            Register + Issue DID
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Full Name (Synthetic)</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Demo"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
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
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Password</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-sm"
          >
            {submitting ? "Processing..." : mode === "login" ? "Sign In" : "Create Identity & Sign In"}
          </button>
        </form>

        {mode === "login" && (
          <div className="border-t border-slate-800 pt-3">
            <p className="text-xs text-slate-400 mb-2">Quick-fill seeded demo credentials (password: demo1234):</p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_USERS.map((d) => (
                <button
                  key={d.label}
                  type="button"
                  onClick={() => {
                    setEmail(d.email);
                    setPassword(d.pass);
                  }}
                  className="px-2.5 py-1.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 text-left"
                >
                  <span className="font-semibold text-indigo-400">{d.label}</span>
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
