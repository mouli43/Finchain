import React from "react";

export default function RiskGauge({ category, score, probabilities, topFactors, anomalyFlag, anomalyNote, explainMethod }) {
  const colorMap = {
    Low: "text-emerald-400 border-emerald-700 bg-emerald-950/40",
    Medium: "text-amber-400 border-amber-700 bg-amber-950/40",
    High: "text-red-400 border-red-700 bg-red-950/40",
  };
  const badgeStyle = colorMap[category] || "text-slate-300 border-slate-700 bg-slate-900";

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400">AI Risk Assessment</p>
          <div className="flex items-center gap-3 mt-1">
            <span className={`px-3 py-1 rounded-full text-sm font-bold border ${badgeStyle}`}>
              {category} Risk
            </span>
            <span className="text-2xl font-bold text-white">{score}<span className="text-sm text-slate-400 font-normal">/100</span></span>
          </div>
        </div>
        {anomalyFlag && (
          <span className="px-2.5 py-1 rounded bg-rose-950 border border-rose-700 text-rose-200 text-xs font-semibold">
            Anomaly Flagged
          </span>
        )}
      </div>

      {/* Risk bar */}
      <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all ${
            score < 35 ? "bg-emerald-500" : score < 65 ? "bg-amber-500" : "bg-red-500"
          }`}
          style={{ width: `${Math.min(100, Math.max(4, score))}%` }}
        />
      </div>

      {probabilities && (
        <div className="grid grid-cols-3 gap-2 text-xs text-slate-300">
          <div className="bg-slate-950 px-2.5 py-1.5 rounded border border-slate-800">
            Low: <span className="font-semibold text-emerald-400">{((probabilities.Low || 0) * 100).toFixed(1)}%</span>
          </div>
          <div className="bg-slate-950 px-2.5 py-1.5 rounded border border-slate-800">
            Medium: <span className="font-semibold text-amber-400">{((probabilities.Medium || 0) * 100).toFixed(1)}%</span>
          </div>
          <div className="bg-slate-950 px-2.5 py-1.5 rounded border border-slate-800">
            High: <span className="font-semibold text-red-400">{((probabilities.High || 0) * 100).toFixed(1)}%</span>
          </div>
        </div>
      )}

      {topFactors && topFactors.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 mb-1.5">
            Top 3 Influential Factors ({explainMethod || "shap"}):
          </p>
          <ul className="space-y-1.5">
            {topFactors.map((f, idx) => (
              <li key={idx} className="text-xs bg-slate-950/70 border border-slate-800 rounded px-3 py-2 text-slate-200 flex items-center justify-between gap-2">
                <span>{f.explanation}</span>
                <span className={`shrink-0 font-semibold ${f.impact === "reduces risk" ? "text-emerald-400" : "text-rose-400"}`}>
                  {f.impact}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {anomalyNote && <p className="text-xs text-slate-400">{anomalyNote}</p>}
      <p className="text-[11px] text-slate-500 border-t border-slate-800 pt-2">
        Note: Synthetic data only, demo prototype, not a real credit decision, no fairness claim.
      </p>
    </div>
  );
}
