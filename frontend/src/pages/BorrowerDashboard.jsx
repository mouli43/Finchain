import React, { useEffect, useState } from "react";
import { apiRequest, downloadDocumentByCid } from "../api";
import RiskGauge from "../components/RiskGauge";
import TimelineView from "../components/TimelineView";

export default function BorrowerDashboard({ notify }) {
  const [products, setProducts] = useState([]);
  const [loans, setLoans] = useState([]);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [repayAmount, setRepayAmount] = useState("");
  const [invalidResult, setInvalidResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    product_id: "",
    requested_amount: 120000,
    tenure_months: 24,
    purpose: "Inventory Expansion",
    monthly_income: 85000,
    repayment_history_score: 84,
    existing_debt_ratio: 0.18,
    employment_years: 5.0,
    num_past_loans: 2,
    past_defaults: 0,
  });

  const loadData = async (selectId = null) => {
    try {
      const [prods, myLoans] = await Promise.all([apiRequest("/products"), apiRequest("/loans")]);
      setProducts(prods);
      setLoans(myLoans);
      if (prods.length && !form.product_id) {
        setForm((f) => ({ ...f, product_id: prods[0].id }));
      }
      const targetId = selectId || selectedLoan?.id || myLoans[0]?.id;
      if (targetId) {
        const detail = await apiRequest(`/loans/${targetId}`);
        setSelectedLoan(detail);
      }
    } catch (err) {
      notify(err.message, "error");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApply = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        product_id: form.product_id ? Number(form.product_id) : null,
        requested_amount: Number(form.requested_amount),
        tenure_months: Number(form.tenure_months),
        monthly_income: Number(form.monthly_income),
        repayment_history_score: Number(form.repayment_history_score),
        existing_debt_ratio: Number(form.existing_debt_ratio),
        employment_years: Number(form.employment_years),
        num_past_loans: Number(form.num_past_loans),
        past_defaults: Number(form.past_defaults),
      };
      const created = await apiRequest("/loans/apply", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      notify(`Loan #${created.id} submitted & AI scored: ${created.risk_category} Risk!`, "success");
      await loadData(created.id);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRepay = async (e) => {
    e.preventDefault();
    if (!selectedLoan || !repayAmount) return;
    try {
      const updated = await apiRequest(`/loans/${selectedLoan.id}/repay`, {
        method: "POST",
        body: JSON.stringify({ amount: Number(repayAmount) }),
      });
      setSelectedLoan(updated);
      setRepayAmount("");
      notify("Repayment confirmed on-chain & recorded in ledger!", "success");
      await loadData(updated.id);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleUploadDoc = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedLoan) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await apiRequest(`/loans/${selectedLoan.id}/documents`, {
        method: "POST",
        body: fd,
      });
      notify(`Uploaded ${res.filename} (${res.storage_mode})`, "success");
      await loadData(selectedLoan.id);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDownload = async (cid, filename) => {
    try {
      const res = await downloadDocumentByCid(cid, filename);
      notify(
        `Retrieved via ${res.mode} • SHA-256 ${res.verified ? "VERIFIED" : "MISMATCH"}`,
        res.verified ? "success" : "error"
      );
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const triggerInvalid = async (action) => {
    if (!selectedLoan) return;
    try {
      const res = await apiRequest(`/loans/${selectedLoan.id}/demo-invalid`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setInvalidResult(res);
      notify(`Smart Contract Revert Captured: ${res.revert_reason}`, "error");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Apply Form + My Loans */}
      <div className="lg:col-span-5 space-y-6">
        <form onSubmit={handleApply} className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Apply for Smart Loan</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2">
              <label className="text-slate-600 font-medium">Loan Product</label>
              <select
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.interest_rate_annual}% APR)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-slate-600 font-medium">Amount (FCT)</label>
              <input
                type="number"
                value={form.requested_amount}
                onChange={(e) => setForm({ ...form, requested_amount: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-slate-600 font-medium">Tenure (Months)</label>
              <input
                type="number"
                value={form.tenure_months}
                onChange={(e) => setForm({ ...form, tenure_months: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-slate-600 font-medium">Monthly Income</label>
              <input
                type="number"
                value={form.monthly_income}
                onChange={(e) => setForm({ ...form, monthly_income: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-slate-600 font-medium">Repayment Score (0-100)</label>
              <input
                type="number"
                value={form.repayment_history_score}
                onChange={(e) => setForm({ ...form, repayment_history_score: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-slate-600 font-medium">Debt Ratio (0.0-1.0)</label>
              <input
                type="number"
                step="0.01"
                value={form.existing_debt_ratio}
                onChange={(e) => setForm({ ...form, existing_debt_ratio: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-slate-600 font-medium">Employment Years</label>
              <input
                type="number"
                step="0.5"
                value={form.employment_years}
                onChange={(e) => setForm({ ...form, employment_years: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-slate-600 font-medium">Past Loans</label>
              <input
                type="number"
                value={form.num_past_loans}
                onChange={(e) => setForm({ ...form, num_past_loans: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="text-slate-600 font-medium">Past Defaults</label>
              <input
                type="number"
                value={form.past_defaults}
                onChange={(e) => setForm({ ...form, past_defaults: e.target.value })}
                className="mt-1 w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>
          <button
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-blue-800 hover:bg-blue-900 text-white font-semibold text-sm shadow-sm transition-colors"
          >
            {submitting ? "Scoring & Submitting On-Chain..." : "Submit Loan Application"}
          </button>
        </form>

        <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-3">
          <h3 className="font-bold text-slate-900">My Loan Applications ({loans.length})</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {loans.map((l) => (
              <button
                key={l.id}
                onClick={() => loadData(l.id)}
                className={`w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between transition-colors ${
                  selectedLoan?.id === l.id
                    ? "bg-blue-50 border-blue-600"
                    : "bg-slate-50 border-slate-200 hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="font-bold text-slate-900">
                    Loan #{l.id} • {Number(l.requested_amount).toLocaleString()} FCT
                  </div>
                  <div className="text-slate-600">
                    AI: {l.risk_category} ({l.risk_score}/100)
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">{l.status}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Selected Loan Details */}
      <div className="lg:col-span-7 space-y-6">
        {!selectedLoan ? (
          <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-8 text-center text-slate-500">
            Select or submit a loan application to view AI explanation, repayments, documents, and audit timeline.
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Loan #{selectedLoan.id} — {Number(selectedLoan.requested_amount).toLocaleString()} FCT
                  </h2>
                  <p className="text-xs text-slate-500">
                    Chain ID: #{selectedLoan.chain_loan_id ?? "N/A"} • Tenure: {selectedLoan.tenure_months}m • APR: {selectedLoan.interest_rate_annual}%
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-sm font-bold">
                  {selectedLoan.status}
                </span>
              </div>

              {selectedLoan.decision_reason && (
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-700">
                  <span className="font-semibold text-slate-600">Lender Decision Reason: </span>
                  {selectedLoan.decision_reason}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Disbursed</div>
                  <div className="text-base font-bold text-slate-900">{Number(selectedLoan.disbursed_amount).toLocaleString()} FCT</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Repaid</div>
                  <div className="text-base font-bold text-emerald-700">{Number(selectedLoan.repaid_amount).toLocaleString()} FCT</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Outstanding</div>
                  <div className="text-base font-bold text-amber-700">{Number(selectedLoan.outstanding_balance).toLocaleString()} FCT</div>
                </div>
              </div>

              {selectedLoan.status === "Disbursed" && (
                <form onSubmit={handleRepay} className="flex gap-2">
                  <input
                    type="number"
                    placeholder={`Repay amount (max ${selectedLoan.outstanding_balance})`}
                    value={repayAmount}
                    onChange={(e) => setRepayAmount(e.target.value)}
                    className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm">
                    Repay On-Chain
                  </button>
                </form>
              )}
            </div>

            <RiskGauge
              category={selectedLoan.risk_category}
              score={selectedLoan.risk_score}
              probabilities={selectedLoan.risk_probabilities}
              topFactors={selectedLoan.top_factors}
              anomalyFlag={selectedLoan.anomaly_flag}
              anomalyNote={selectedLoan.anomaly_note}
              explainMethod={selectedLoan.explainability_method}
            />

            {/* Documents & CIDs */}
            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">Decentralized Documents (IPFS / SHA-256 CAS)</h3>
                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs text-slate-700 font-semibold">
                  Upload Supporting Doc
                  <input type="file" className="hidden" onChange={handleUploadDoc} />
                </label>
              </div>
              {(!selectedLoan.documents || !selectedLoan.documents.length) ? (
                <p className="text-xs text-slate-500">Agreement PDF is auto-generated and anchored when the lender approves.</p>
              ) : (
                <div className="space-y-2">
                  {selectedLoan.documents.map((d) => (
                    <div key={d.id} className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{d.filename} ({d.doc_type})</div>
                        <div className="font-mono text-slate-600 break-all">CID: {d.cid}</div>
                        <div className="text-slate-500">Mode: {d.storage_mode}</div>
                      </div>
                      <button
                        onClick={() => handleDownload(d.cid, d.filename)}
                        className="px-3 py-1.5 rounded bg-blue-800 hover:bg-blue-900 text-white font-semibold shadow-sm"
                      >
                        Retrieve / Download
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Try Invalid Action Demo */}
            <div className="bg-white border border-amber-300 shadow-sm rounded-xl p-4 space-y-3">
              <h3 className="font-bold text-amber-800 text-sm">Try Invalid Smart Contract Action (Revert Demo)</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => triggerInvalid("borrower_approve")}
                  className="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold"
                >
                  Borrower Self-Approve (Must Revert)
                </button>
                <button
                  onClick={() => triggerInvalid("over_repay")}
                  className="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold"
                >
                  Over-Repay Balance (Must Revert)
                </button>
              </div>
              {invalidResult && (
                <div className="p-2.5 rounded bg-red-50 border border-red-300 text-xs text-red-900 font-mono">
                  Reverted: {invalidResult.revert_reason}
                </div>
              )}
            </div>

            {/* EMI Schedule */}
            {selectedLoan.emi_schedule && (
              <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm">EMI Schedule (Simulated)</h3>
                <div className="max-h-48 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-1.5">#</th>
                        <th>EMI (FCT)</th>
                        <th>Principal</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedLoan.emi_schedule.map((row) => (
                        <tr key={row.installment} className="border-b border-slate-100 text-slate-700">
                          <td className="py-1.5">{row.installment}</td>
                          <td>{row.emi_amount}</td>
                          <td>{row.principal_component}</td>
                          <td className={row.status === "Paid" ? "text-emerald-700 font-semibold" : "text-slate-500"}>
                            {row.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-3">
              <h3 className="font-bold text-slate-900">Event Timeline</h3>
              <TimelineView events={selectedLoan.timeline} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
