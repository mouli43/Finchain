import React from "react";

export default function Toast({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-3 rounded-lg shadow-xl border text-sm flex items-start justify-between gap-3 ${
            t.type === "error"
              ? "bg-red-950/95 border-red-700 text-red-100"
              : "bg-emerald-950/95 border-emerald-700 text-emerald-100"
          }`}
        >
          <span>{t.message}</span>
          <button
            onClick={() => onDismiss(t.id)}
            className="text-xs opacity-70 hover:opacity-100 font-bold"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
