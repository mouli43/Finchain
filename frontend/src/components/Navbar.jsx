import React from "react";
import { useAuth } from "../context/AuthContext";

export default function Navbar({ activeTab, setActiveTab }) {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <header className="bg-slate-900/90 border-b border-slate-800 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white">
          FF
        </div>
        <div>
          <h1 className="font-bold text-slate-100 leading-tight">FinChain Forge 2K26</h1>
          <p className="text-xs text-slate-400">AI + Blockchain Smart Lending</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
            activeTab === "dashboard" ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800"
          }`}
        >
          {user.role} Dashboard
        </button>
        <button
          onClick={() => setActiveTab("identity")}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
            activeTab === "identity" ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800"
          }`}
        >
          Digital Identity & VC
        </button>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <div className="text-right">
          <div className="font-medium text-slate-200">{user.full_name}</div>
          <div className="text-xs text-indigo-400 font-mono">{user.did}</div>
        </div>
        <button
          onClick={logout}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
        >
          Logout
        </button>
      </div>
    </header>
  );
}
