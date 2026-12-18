import React from "react";

export default function TimelineView({ events }) {
  if (!events || !events.length) {
    return <p className="text-sm text-slate-500">No ledger events recorded yet.</p>;
  }
  return (
    <div className="space-y-3">
      {events.map((ev) => (
        <div key={ev.block_id} className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold">
                Block #{ev.block_id}
              </span>
              <span className="font-bold text-slate-900">{ev.event_type}</span>
              <span className="text-slate-500">({ev.actor_role})</span>
            </div>
            <span className="text-slate-500">{new Date(ev.timestamp).toLocaleString()}</span>
          </div>
          <div className="text-slate-600 font-mono break-all">
            Actor DID: {ev.actor_did}
          </div>
          <div className="text-slate-600 font-mono break-all">
            Tx Hash: <span className="text-emerald-700 font-semibold">{ev.tx_hash}</span>
          </div>
          <div className="text-slate-500 font-mono break-all">
            Block Hash: {ev.block_hash}
          </div>
          {ev.payload?.details && (
            <div className="text-slate-700 bg-white border border-slate-200 rounded p-2 mt-1 font-mono overflow-x-auto">
              {JSON.stringify(ev.payload.details)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
