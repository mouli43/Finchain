import React, { useEffect, useState } from "react";
import { apiRequest } from "../api";

export default function SystemStatusBar({ refreshTrigger }) {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let mounted = true;
    const load = () => {
      apiRequest("/system/status")
        .then((res) => mounted && setStatus(res))
        .catch(() => mounted && setStatus({ api: "offline" }));
    };
    load();
    const timer = setInterval(load, 10000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [refreshTrigger]);

  if (!status) return null;

  const chainOk = status.blockchain?.connected;
  const ipfsMode = status.storage?.mode || "UNKNOWN";
  const mlOk = status.ml_model_loaded;

  return (
    <div className="bg-slate-900 border-b border-slate-800 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <span className="font-semibold text-slate-400 uppercase tracking-wider">System Status:</span>
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${chainOk ? "bg-emerald-400" : "bg-amber-400"}`} />
          <span className="text-slate-300">
            Chain:{" "}
            {chainOk
              ? `Hardhat Connected (Block #${status.blockchain.block_number ?? 0})`
              : "Offline (Ledger Fallback Active)"}
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${ipfsMode === "IPFS" ? "bg-emerald-400" : "bg-sky-400"}`} />
          <span className="text-slate-300">
            Storage: {ipfsMode === "IPFS" ? "IPFS Kubo Node" : "Local SHA-256 CAS Fallback"}
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${mlOk ? "bg-emerald-400" : "bg-red-400"}`} />
          <span className="text-slate-300">ML Engine: {mlOk ? "Loaded" : "Unavailable"}</span>
        </span>
      </div>
      <span className="text-slate-500">Simulated Test Tokens (FCT) • Demo Prototype Only</span>
    </div>
  );
}
