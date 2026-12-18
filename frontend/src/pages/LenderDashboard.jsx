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
        <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Loan Applications</h2>
            <div className="flex gap-1 text-xs">
              <button
                onClick={() => setFilter("ALL")}
                className={`px-2 py-1 rounded font-medium ${filter === "ALL" ? "bg-blue-800 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
              >
                All ({loans.length})
              </button>
              <button
                onClick={() => setFilter("PENDING")}
                className={`px-2 py-1 rounded font-medium ${filter === "PENDING" ? "bg-blue-800 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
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
                className={`w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between transition-colors ${
                  selectedLoan?.id === l.id
                    ? "bg-blue-50 border-blue-600"
                    : "bg-slate-50 border-slate-200 hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="font-bold text-slate-900">
                    #{l.id} • {l.borrower_name}
                  </div>
                  <div className="text-slate-600">
                    {Number(l.requested_amount).toLocaleString()} FCT • AI: {l.risk_category} ({l.risk_score})
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">{l.status}</span>
              </button>
            ))}
          </div>
        </div>

        {modelInfo && (
          <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 text-xs space-y-1.5">
            <h3 className="font-bold text-slate-900">Live ML Model Info (/ml/model-info)</h3>
            <p className="text-slate-600">
              Primary: {modelInfo.primary_model?.name} ({(modelInfo.primary_model?.accuracy * 100).toFixed(2)}% acc)
            </p>
            <p className="text-slate-600">
              Baseline: {modelInfo.baseline_model?.name} ({(modelInfo.baseline_model?.accuracy * 100).toFixed(2)}% acc)
            </p>
            <p className="text-slate-600">Dataset: {modelInfo.dataset_rows} synthetic rows</p>
            <p className="text-slate-500">Explainability: {modelInfo.explainability_engine}</p>
          </div>
        )}
      </div>

      <div className="lg:col-span-8 space-y-5">
        {!selectedLoan ? (
          <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-8 text-center text-slate-500">
            Select a loan application to review AI risk & execute smart contract actions.
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Loan #{selectedLoan.id} — {selectedLoan.borrower_name}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono">{selectedLoan.borrower_did}</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-sm font-bold">
                  {selectedLoan.status}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">Amount</div>
                  <div className="font-bold text-slate-900">{Number(selectedLoan.requested_amount).toLocaleString()} FCT</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">Monthly Income</div>
                  <div className="font-bold text-slate-900">{Number(selectedLoan.monthly_income).toLocaleString()}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">Debt Ratio</div>
                  <div className="font-bold text-slate-900">{(selectedLoan.existing_debt_ratio * 100).toFixed(1)}%</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">Past Defaults</div>
                  <div className="font-bold text-slate-900">{selectedLoan.past_defaults} / {selectedLoan.num_past_loans}</div>
                </div>
              </div>

              {selectedLoan.status === "Applied" && (
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <label className="block text-xs font-medium text-slate-600">Mandatory Underwriting Reason</label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Healthy repayment score and sustainable debt-to-income ratio"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleDecision("approve")}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm"
                    >
                      Approve & Generate PDF Agreement
                    </button>
                    <button
                      onClick={() => handleDecision("reject")}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm"
                    >
                      Reject On-Chain
                    </button>
                  </div>
                </div>
              )}

              {selectedLoan.status === "Approved" && (
                <button
                  onClick={handleDisburse}
                  className="px-4 py-2 rounded-lg bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold shadow-sm"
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
              <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm">Stored Loan Documents</h3>
                {selectedLoan.documents.map((d) => (
                  <div key={d.id} className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">{d.filename}</div>
                      <div className="font-mono text-slate-600 break-all">CID: {d.cid} ({d.storage_mode})</div>
                    </div>
                    <button
                      onClick={() =>
                        downloadDocumentByCid(d.cid, d.filename)
                          .then((r) => notify(`Downloaded (${r.mode}, SHA-256 verified=${r.verified})`, "success"))
                          .catch((e) => notify(e.message, "error"))
                      }
                      className="px-3 py-1.5 rounded bg-blue-800 hover:bg-blue-900 text-white font-semibold shadow-sm"
                    >
                      Retrieve
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-white border border-amber-300 shadow-sm rounded-xl p-4 space-y-2">
              <h3 className="font-bold text-amber-800 text-sm">Try Invalid Contract Action (Revert Demo)</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => triggerInvalid("disburse_unapproved")}
                  className="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold"
                >
                  Disburse Unapproved Loan
                </button>
                <button
                  onClick={() => triggerInvalid("double_disburse")}
                  className="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold"
                >
                  Double Disburse Loan
                </button>
                <button
                  onClick={() => triggerInvalid("over_repay")}
                  className="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold"
                >
                  Over-Repay Balance
                </button>
              </div>
              {invalidResult && (
                <div className="p-2.5 rounded bg-red-50 border border-red-300 text-xs text-red-900 font-mono">
                  Reverted: {invalidResult.revert_reason}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">Loan Event Timeline</h3>
              <TimelineView events={selectedLoan.timeline} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
