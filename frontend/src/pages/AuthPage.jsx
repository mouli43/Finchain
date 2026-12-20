import { useT } from "../i18n";
import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";


export default function AuthPage({ notify }) {
  const { login, register, loginWithGoogle } = useAuth();
  const t = useT();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("BORROWER");
  const [submitting, setSubmitting] = useState(false);

  const run = async (fn, okMsg) => {
    setSubmitting(true);
    try {
      await fn();
      notify(okMsg, "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (mode === "login") return run(() => login(email, password), "Signed in successfully");
    return run(
      () => register({ email, password, full_name: fullName, role }),
      "Registered & issued Ed25519 Verifiable Credential!"
    );
  };

  const input = "w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600";

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xl shadow-slate-200/60">
        <div className="text-center space-y-1">
          <img src="/logo.svg" alt="Fintrust" className="w-12 h-12 inline-block" />
          <h2 className="text-xl font-bold text-slate-900">Fintrust</h2>
          <p className="text-xs text-slate-500">AI-Powered Blockchain Smart Lending & Financial Trust Prototype</p>
        </div>

        <div className="flex rounded-lg bg-slate-100 p-1 border border-slate-200">
          {["login", "register"].map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)}
              className={`flex-1 py-1.5 text-sm font-medium rounded-md ${mode === m ? "bg-blue-800 text-white shadow-sm" : "text-slate-600"}`}>
              {m === "login" ? "Login" : "Register + Issue DID"}
            </button>
          ))}
        </div>

        <button type="button" disabled={submitting}
          onClick={() => run(loginWithGoogle, "Signed in with Google")}
          className="w-full py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-semibold text-sm shadow-sm">
          {t("google")}
        </button>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <div className="flex-1 border-t border-slate-200" /> {t("orEmail")} <div className="flex-1 border-t border-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Full Name (Synthetic)</label>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Aarav Demo" className={input} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
                <select value={role} onChange={(e) => setRole(e.target.value)} className={input}>
                  <option value="BORROWER">BORROWER</option>
                  <option value="LENDER">LENDER</option>
                  <option value="AUDITOR">AUDITOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">{t("email")}</label>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">{t("password")}</label>
            <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </div>
          <button disabled={submitting} className="w-full py-2.5 rounded-lg bg-blue-800 hover:bg-blue-900 disabled:opacity-50 text-white font-semibold text-sm shadow-sm">
            {submitting ? "Processing..." : mode === "login" ? "Sign In" : "Create Identity & Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
