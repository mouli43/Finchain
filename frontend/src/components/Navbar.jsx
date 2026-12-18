import React from "react";
import { useAuth } from "../context/AuthContext";

export default function Navbar({ activeTab, setActiveTab }) {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <header className="bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm px-6 py-3 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-blue-900 flex items-center justify-center font-bold text-white shadow-sm">
          FF
        </div>
        <div>
          <h1 className="font-bold text-slate-900 leading-tight">FinChain Forge 2K26</h1>
          <p className="text-xs text-slate-500">AI + Blockchain Smart Lending</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            activeTab === "dashboard"
              ? "bg-blue-800 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {user.role} Dashboard
        </button>
        <button
          onClick={() => setActiveTab("identity")}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            activeTab === "identity"
              ? "bg-blue-800 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          Digital Identity & VC
        </button>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <div className="text-right">
          <div className="font-medium text-slate-900">{user.full_name}</div>
          <div className="text-xs text-blue-700 font-mono">{user.did}</div>
        </div>
        <button
          onClick={logout}
          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-medium transition-colors"
        >
          Logout
        </button>
      </div>
    </header>
  );
}
