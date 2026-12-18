import React from "react";

export default function RiskGauge({ category, score, probabilities, topFactors, anomalyFlag, anomalyNote, explainMethod }) {
  const colorMap = {
    Low: "text-emerald-800 border-emerald-300 bg-emerald-50",
    Medium: "text-amber-800 border-amber-300 bg-amber-50",
    High: "text-red-800 border-red-300 bg-red-50",
  };
  const badgeStyle = colorMap[category] || "text-slate-700 border-slate-300 bg-slate-100";

  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-500 font-medium">AI Risk Assessment</p>
          <div className="flex items-center gap-3 mt-1">
            <span className={`px-3 py-1 rounded-full text-sm font-bold border ${badgeStyle}`}>
              {category} Risk
            </span>
            <span className="text-2xl font-bold text-slate-900">{score}<span className="text-sm text-slate-500 font-normal">/100</span></span>
          </div>
        </div>
        {anomalyFlag && (
          <span className="px-2.5 py-1 rounded bg-rose-50 border border-rose-300 text-rose-800 text-xs font-semibold">
            Anomaly Flagged
          </span>
        )}
      </div>

      {/* Risk bar */}
      <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all ${
            score < 35 ? "bg-emerald-500" : score < 65 ? "bg-amber-500" : "bg-red-500"
          }`}
          style={{ width: `${Math.min(100, Math.max(4, score))}%` }}
        />
      </div>

      {probabilities && (
        <div className="grid grid-cols-3 gap-2 text-xs text-slate-700">
          <div className="bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
            Low: <span className="font-semibold text-emerald-700">{((probabilities.Low || 0) * 100).toFixed(1)}%</span>
          </div>
          <div className="bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
            Medium: <span className="font-semibold text-amber-700">{((probabilities.Medium || 0) * 100).toFixed(1)}%</span>
          </div>
          <div className="bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
            High: <span className="font-semibold text-red-700">{((probabilities.High || 0) * 100).toFixed(1)}%</span>
          </div>
        </div>
      )}

      {topFactors && topFactors.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-600 mb-1.5">
            Top 3 Influential Factors ({explainMethod || "shap"}):
          </p>
          <ul className="space-y-1.5">
            {topFactors.map((f, idx) => (
              <li key={idx} className="text-xs bg-slate-50 border border-slate-200 rounded px-3 py-2 text-slate-800 flex items-center justify-between gap-2">
                <span>{f.explanation}</span>
                <span className={`shrink-0 font-semibold ${f.impact === "reduces risk" ? "text-emerald-700" : "text-rose-700"}`}>
                  {f.impact}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {anomalyNote && <p className="text-xs text-slate-600">{anomalyNote}</p>}
      <p className="text-[11px] text-slate-500 border-t border-slate-200 pt-2">
        Note: Synthetic data only, demo prototype, not a real credit decision, no fairness claim.
      </p>
    </div>
  );
}
