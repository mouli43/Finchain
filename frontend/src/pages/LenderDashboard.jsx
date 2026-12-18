import React, { useEffect, useState } from "react";
import { apiRequest, downloadDocumentByCid } from "../api";
import RiskGauge from "../components/RiskGauge";
import TimelineView from "../components/TimelineView";

export default function LenderDashboard({ notify }) {
  const [loans, setLoans] = useState([]);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [reason, setReason] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [modelInfo, setModelInfo] = useState(null);
  const [invalidResult, setInvalidResult] = useState(null);

  const loadData = async (selectId = null) => {
    try {
      const [allLoans, mInfo] = await Promise.all([apiRequest("/loans"), apiRequest("/ml/model-info")]);
      setLoans(allLoans);
      setModelInfo(mInfo);
      const targetId = selectId || selectedLoan?.id || allLoans[0]?.id;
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

  const handleDecision = async (action) => {
    if (!selectedLoan) return;
    if (!reason.trim()) {
      notify("Decision reason is mandatory", "error");
      return;
    }
    try {
      const updated = await apiRequest(`/loans/${selectedLoan.id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setReason("");
      notify(`Loan #${updated.id} ${action}d on-chain!`, "success");
      await loadData(updated.id);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDisburse = async () => {
    if (!selectedLoan) return;
    try {
      const updated = await apiRequest(`/loans/${selectedLoan.id}/disburse`, { method: "POST" });
      notify(`Loan #${updated.id} disbursed on-chain!`, "success");
      await loadData(updated.id);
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
      notify(`Revert Captured: ${res.revert_reason}`, "error");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const visibleLoans = filter === "PENDING" ? loans.filter((l) => l.status === "Applied") : loans;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white">Loan Applications</h2>
            <div className="flex gap-1 text-xs">
              <button
                onClick={() => setFilter("ALL")}
                className={`px-2 py-1 rounded ${filter === "ALL" ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300"}`}
              >
                All ({loans.length})
              </button>
              <button
                onClick={() => setFilter("PENDING")}
                className={`px-2 py-1 rounded ${filter === "PENDING" ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300"}`}
              >
                Pending ({loans.filter((l) => l.status === "Applied").length})
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {visibleLoans.map((l) => (
              <button
                key={l.id}
                onClick={() => loadData(l.id)}
                className={`w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between ${
                  selectedLoan?.id === l.id
                    ? "bg-indigo-950/60 border-indigo-600"
                    : "bg-slate-950 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div>
                  <div className="font-bold text-white">
                    #{l.id} • {l.borrower_name}
                  </div>
                  <div className="text-slate-400">
                    {Number(l.requested_amount).toLocaleString()} FCT • AI: {l.risk_category} ({l.risk_score})
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">{l.status}</span>
              </button>
            ))}
          </div>
        </div>

        {modelInfo && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-1.5">
            <h3 className="font-bold text-slate-200">Live ML Model Info (/ml/model-info)</h3>
            <p className="text-slate-400">
              Primary: {modelInfo.primary_model?.name} ({(modelInfo.primary_model?.accuracy * 100).toFixed(2)}% acc)
            </p>
            <p className="text-slate-400">
              Baseline: {modelInfo.baseline_model?.name} ({(modelInfo.baseline_model?.accuracy * 100).toFixed(2)}% acc)
            </p>
            <p className="text-slate-400">Dataset: {modelInfo.dataset_rows} synthetic rows</p>
            <p className="text-slate-500">Explainability: {modelInfo.explainability_engine}</p>
          </div>
        )}
      </div>

      <div className="lg:col-span-8 space-y-5">
        {!selectedLoan ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
            Select a loan application to review AI risk & execute smart contract actions.
          </div>
        ) : (
          <>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    Loan #{selectedLoan.id} — {selectedLoan.borrower_name}
                  </h2>
                  <p className="text-xs text-slate-400 font-mono">{selectedLoan.borrower_did}</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-indigo-950 border border-indigo-600 text-indigo-200 text-sm font-bold">
                  {selectedLoan.status}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-950 border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Amount</div>
                  <div className="font-bold text-white">{Number(selectedLoan.requested_amount).toLocaleString()} FCT</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Monthly Income</div>
                  <div className="font-bold text-white">{Number(selectedLoan.monthly_income).toLocaleString()}</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Debt Ratio</div>
                  <div className="font-bold text-white">{(selectedLoan.existing_debt_ratio * 100).toFixed(1)}%</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Past Defaults</div>
                  <div className="font-bold text-white">{selectedLoan.past_defaults} / {selectedLoan.num_past_loans}</div>
                </div>
              </div>

              {selectedLoan.status === "Applied" && (
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <label className="block text-xs text-slate-400">Mandatory Underwriting Reason</label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Healthy repayment score and sustainable debt-to-income ratio"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleDecision("approve")}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
                    >
                      Approve & Generate PDF Agreement
                    </button>
                    <button
                      onClick={() => handleDecision("reject")}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
                    >
                      Reject On-Chain
                    </button>
                  </div>
                </div>
              )}

              {selectedLoan.status === "Approved" && (
                <button
                  onClick={handleDisburse}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
                >
                  Disburse Funds On-Chain
                </button>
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

            {selectedLoan.documents?.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="font-bold text-white text-sm">Stored Loan Documents</h3>
                {selectedLoan.documents.map((d) => (
                  <div key={d.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-200">{d.filename}</div>
                      <div className="font-mono text-slate-400 break-all">CID: {d.cid} ({d.storage_mode})</div>
                    </div>
                    <button
                      onClick={() =>
                        downloadDocumentByCid(d.cid, d.filename)
                          .then((r) => notify(`Downloaded (${r.mode}, SHA-256 verified=${r.verified})`, "success"))
                          .catch((e) => notify(e.message, "error"))
                      }
                      className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
                    >
                      Retrieve
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-slate-900 border border-amber-900/50 rounded-xl p-4 space-y-2">
              <h3 className="font-bold text-amber-300 text-sm">Try Invalid Contract Action (Revert Demo)</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => triggerInvalid("disburse_unapproved")}
                  className="px-3 py-1.5 rounded bg-amber-950 hover:bg-amber-900 border border-amber-700 text-amber-200 text-xs font-semibold"
                >
                  Disburse Unapproved Loan
                </button>
                <button
                  onClick={() => triggerInvalid("double_disburse")}
                  className="px-3 py-1.5 rounded bg-amber-950 hover:bg-amber-900 border border-amber-700 text-amber-200 text-xs font-semibold"
                >
                  Double Disburse Loan
                </button>
                <button
                  onClick={() => triggerInvalid("over_repay")}
                  className="px-3 py-1.5 rounded bg-amber-950 hover:bg-amber-900 border border-amber-700 text-amber-200 text-xs font-semibold"
                >
                  Over-Repay Balance
                </button>
              </div>
              {invalidResult && (
                <div className="p-2.5 rounded bg-red-950/70 border border-red-700 text-xs text-red-200 font-mono">
                  Reverted: {invalidResult.revert_reason}
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
              <h3 className="font-bold text-white text-sm">Loan Event Timeline</h3>
              <TimelineView events={selectedLoan.timeline} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
