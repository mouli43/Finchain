import React from "react";

export default function TimelineView({ events }) {
  if (!events || !events.length) {
    return <p className="text-sm text-slate-400">No ledger events recorded yet.</p>;
  }
  return (
    <div className="space-y-3">
      {events.map((ev) => (
        <div key={ev.block_id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-700 text-indigo-200 font-semibold">
                Block #{ev.block_id}
              </span>
              <span className="font-bold text-slate-100">{ev.event_type}</span>
              <span className="text-slate-400">({ev.actor_role})</span>
            </div>
            <span className="text-slate-500">{new Date(ev.timestamp).toLocaleString()}</span>
          </div>
          <div className="text-slate-400 font-mono break-all">
            Actor DID: {ev.actor_did}
          </div>
          <div className="text-slate-400 font-mono break-all">
            Tx Hash: <span className="text-emerald-400">{ev.tx_hash}</span>
          </div>
          <div className="text-slate-500 font-mono break-all">
            Block Hash: {ev.block_hash}
          </div>
          {ev.payload?.details && (
            <div className="text-slate-300 bg-slate-900 rounded p-2 mt-1 font-mono overflow-x-auto">
              {JSON.stringify(ev.payload.details)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
