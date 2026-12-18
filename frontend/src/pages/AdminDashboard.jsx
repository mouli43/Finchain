import React, { useEffect, useState } from "react";
import { apiRequest } from "../api";

export default function AdminDashboard({ notify }) {
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loans, setLoans] = useState([]);
  const [activity, setActivity] = useState([]);
  const [newProd, setNewProd] = useState({
    name: "",
    min_amount: 10000,
    max_amount: 500000,
    interest_rate_annual: 11.5,
    min_tenure_months: 6,
    max_tenure_months: 36,
    description: "",
  });

  const loadAll = async () => {
    try {
      const [u, p, l, a] = await Promise.all([
        apiRequest("/admin/users"),
        apiRequest("/products"),
        apiRequest("/loans"),
        apiRequest("/admin/activity"),
      ]);
      setUsers(u);
      setProducts(p);
      setLoans(l);
      setActivity(a);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRoleChange = async (userId, role) => {
    try {
      await apiRequest(`/admin/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      notify("Updated user role", "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/admin/products", {
        method: "POST",
        body: JSON.stringify({
          ...newProd,
          min_amount: Number(newProd.min_amount),
          max_amount: Number(newProd.max_amount),
          interest_rate_annual: Number(newProd.interest_rate_annual),
          min_tenure_months: Number(newProd.min_tenure_months),
          max_tenure_months: Number(newProd.max_tenure_months),
        }),
      });
      setNewProd({ ...newProd, name: "", description: "" });
      notify("Created loan product", "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteProduct = async (id) => {
    try {
      await apiRequest(`/admin/products/${id}`, { method: "DELETE" });
      notify("Deactivated loan product", "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleTamper = async (loanId) => {
    try {
      const res = await apiRequest(`/admin/tamper/${loanId}`, { method: "POST" });
      notify(`Simulated tampering on Loan #${res.loan_id}! Auditor Verify Integrity will now flag TAMPERED.`, "error");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleRestore = async (loanId) => {
    try {
      await apiRequest(`/admin/restore/${loanId}`, { method: "POST" });
      notify(`Restored Loan #${loanId} to anchored snapshot.`, "success");
      loadAll();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Tamper Simulation Demo */}
      <div className="bg-slate-900 border border-rose-900/60 rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-bold text-rose-300">Tamper Simulation Console (Demo Only)</h2>
        <p className="text-xs text-slate-400">
          Mutates a loan row directly in SQLite without writing a ledger block, then lets you restore from backup.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {loans.map((l) => (
            <div key={l.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-white">Loan #{l.id} • {Number(l.requested_amount).toLocaleString()} FCT</div>
                <div className="text-slate-400">Status: {l.status} • Risk Score: {l.risk_score}</div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleTamper(l.id)}
                  className="px-2.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                >
                  Simulate Tampering
                </button>
                <button
                  onClick={() => handleRestore(l.id)}
                  className="px-2.5 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-semibold"
                >
                  Restore
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Loan Products CRUD */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleCreateProduct} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="font-bold text-white">Create Loan Product</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              required
              placeholder="Product Name"
              value={newProd.name}
              onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
              className="col-span-2 bg-slate-950 border border-slate-800 rounded px-3 py-2 text-white"
            />
            <input
              type="number"
              placeholder="Min Amount"
              value={newProd.min_amount}
              onChange={(e) => setNewProd({ ...newProd, min_amount: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded px-3 py-2 text-white"
            />
            <input
              type="number"
              placeholder="Max Amount"
              value={newProd.max_amount}
              onChange={(e) => setNewProd({ ...newProd, max_amount: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded px-3 py-2 text-white"
            />
            <input
              type="number"
              step="0.1"
              placeholder="APR %"
              value={newProd.interest_rate_annual}
              onChange={(e) => setNewProd({ ...newProd, interest_rate_annual: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded px-3 py-2 text-white"
            />
            <input
              placeholder="Description"
              value={newProd.description}
              onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
              className="bg-slate-950 border border-slate-800 rounded px-3 py-2 text-white"
            />
          </div>
          <button className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold">
            Add Product
          </button>
        </form>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2">
          <h3 className="font-bold text-white">Active Loan Products</h3>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {products.map((p) => (
              <div key={p.id} className="bg-slate-950 border border-slate-800 rounded p-3 text-xs flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-100">{p.name} ({p.interest_rate_annual}% APR)</div>
                  <div className="text-slate-400">
                    {Number(p.min_amount).toLocaleString()} – {Number(p.max_amount).toLocaleString()} FCT
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteProduct(p.id)}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-rose-800 text-slate-200"
                >
                  Deactivate
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Users & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="font-bold text-white">Registered Users ({users.length})</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {users.map((u) => (
              <div key={u.id} className="bg-slate-950 border border-slate-800 rounded p-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-white">{u.full_name} ({u.email})</div>
                  <div className="font-mono text-slate-500">{u.did}</div>
                </div>
                <select
                  value={u.role}
                  onChange={(e) => handleRoleChange(u.id, e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200"
                >
                  <option value="BORROWER">BORROWER</option>
                  <option value="LENDER">LENDER</option>
                  <option value="AUDITOR">AUDITOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="font-bold text-white">System Activity Log</h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
            {activity.map((a) => (
              <div key={a.id} className="bg-slate-950 border border-slate-800 rounded p-2">
                <span className="font-bold text-indigo-400">{a.action}</span> • {a.actor_email} ({a.actor_role})
                <div className="text-slate-400">{a.details}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
