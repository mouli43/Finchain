import React, { useEffect, useState } from "react";
import { apiRequest, downloadDocumentByCid } from "../api";
import TimelineView from "../components/TimelineView";

export default function AuditorDashboard({ notify }) {
  const [loans, setLoans] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [timelineData, setTimelineData] = useState(null);
  const [integrity, setIntegrity] = useState(null);

  const loadLoans = async () => {
    try {
      const data = await apiRequest("/loans");
      setLoans(data);
      if (data.length && !selectedLoan) {
        selectLoan(data[0]);
      }
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const selectLoan = async (loan) => {
    setSelectedLoan(loan);
    try {
      const [tl, full] = await Promise.all([
        apiRequest(`/auditor/loans/${loan.id}/timeline`),
        apiRequest(`/loans/${loan.id}`),
      ]);
      setTimelineData(tl);
      setSelectedLoan(full);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const runVerify = async () => {
    try {
      const res = await apiRequest("/auditor/verify");
      setIntegrity(res);
      notify(
        res.status === "VERIFIED"
          ? `VERIFIED: All ${res.total_blocks} ledger blocks & ${res.total_loans_checked} loans intact.`
          : `TAMPERED: Detected ${res.issues.length} integrity violation(s)!`,
        res.status === "VERIFIED" ? "success" : "error"
      );
    } catch (err) {
      notify(err.message, "error");
    }
  };

  useEffect(() => {
    loadLoans();
  }, []);

  const filtered = loans.filter(
    (l) =>
      String(l.id).includes(search) ||
      l.borrower_name.toLowerCase().includes(search.toLowerCase()) ||
      l.status.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Global Ledger Integrity Banner */}
      <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Read-Only Audit & Tamper Verification</h2>
            <p className="text-xs text-slate-500">
              Recomputes every block&apos;s SHA-256 data_hash, prev_hash chain link, and compares DB records against anchored snapshots.
            </p>
          </div>
          <button
            onClick={runVerify}
            className="px-4 py-2.5 rounded-lg bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold shadow-sm"
          >
            Verify Integrity Now
          </button>
        </div>

        {integrity && (
          <div
            className={`p-4 rounded-xl border ${
              integrity.status === "VERIFIED"
                ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                : "bg-red-50 border-red-300 text-red-900"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-lg font-extrabold tracking-wide">
                STATUS: {integrity.status}
              </span>
              <span className="text-xs opacity-80">
                Checked {integrity.total_blocks} blocks across {integrity.total_loans_checked} loans
              </span>
            </div>
            {integrity.issues?.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs font-mono">
                {integrity.issues.map((issue, idx) => (
                  <li key={idx} className="bg-red-100/80 border border-red-200 p-2 rounded text-red-900">
                    [{issue.type}] {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Loan Search + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 shadow-sm rounded-xl p-4 space-y-3">
          <input
            placeholder="Search by loan ID, borrower, status..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
          <div className="space-y-2 max-h-[450px] overflow-y-auto">
            {filtered.map((l) => (
              <button
                key={l.id}
                onClick={() => selectLoan(l)}
                className={`w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between transition-colors ${
                  selectedLoan?.id === l.id
                    ? "bg-blue-50 border-blue-600"
                    : "bg-slate-50 border-slate-200 hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="font-bold text-slate-900">Loan #{l.id} • {l.borrower_name}</div>
                  <div className="text-slate-600">{Number(l.requested_amount).toLocaleString()} FCT</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">{l.status}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          {selectedLoan && (
            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Audit Trail — Loan #{selectedLoan.id}</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    On-Chain ID: #{selectedLoan.chain_loan_id ?? "N/A"} • Agreement CID: {selectedLoan.agreement_cid || "None"}
                  </p>
                </div>
                {selectedLoan.documents?.length > 0 && (
                  <button
                    onClick={() =>
                      downloadDocumentByCid(selectedLoan.documents[0].cid, selectedLoan.documents[0].filename)
                        .then((r) => notify(`Verified & downloaded (${r.mode})`, "success"))
                        .catch((e) => notify(e.message, "error"))
                    }
                    className="px-3 py-1.5 rounded bg-blue-800 hover:bg-blue-900 text-white text-xs font-semibold shadow-sm"
                  >
                    Verify & Download PDF
                  </button>
                )}
              </div>
              <TimelineView events={timelineData?.events || []} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
