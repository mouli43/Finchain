import React, { useState } from "react";
import { apiRequest } from "../api";

export default function IdentityPanel({ user, notify }) {
  const [vcText, setVcText] = useState(
    user?.credential ? JSON.stringify(user.credential, null, 2) : ""
  );
  const [result, setResult] = useState(null);

  const handleVerify = async (overrideText) => {
    try {
      const parsed = JSON.parse(overrideText ?? vcText);
      const res = await apiRequest("/identity/verify", {
        method: "POST",
        body: JSON.stringify({ credential: parsed }),
      });
      setResult(res);
      notify(res.valid ? "Credential signature verified!" : res.reason, res.valid ? "success" : "error");
    } catch (err) {
      notify(`Verify error: ${err.message}`, "error");
    }
  };

  const handleTamperDemo = async () => {
    try {
      const parsed = JSON.parse(vcText);
      parsed.credentialSubject = {
        ...parsed.credentialSubject,
        role: "ADMIN_TAMPERED",
      };
      const tamperedStr = JSON.stringify(parsed, null, 2);
      setVcText(tamperedStr);
      await handleVerify(tamperedStr);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleReset = () => {
    if (user?.credential) {
      setVcText(JSON.stringify(user.credential, null, 2));
      setResult(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Ed25519 Verifiable Credential & DID</h2>
          <p className="text-xs text-slate-500">
            Platform-signed demo identity ({user?.did || "paste any VC JSON below"}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleVerify()}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
          >
            Verify Credential
          </button>
          <button
            onClick={handleTamperDemo}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm"
          >
            Tamper Payload & Verify (Fail Demo)
          </button>
          {user?.credential && (
            <button
              onClick={handleReset}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold"
            >
              Reset Original
            </button>
          )}
        </div>
      </div>

      <textarea
        rows={12}
        value={vcText}
        onChange={(e) => setVcText(e.target.value)}
        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
      />

      {result && (
        <div
          className={`p-3 rounded-lg border text-sm ${
            result.valid
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-red-50 border-red-300 text-red-900"
          }`}
        >
          <div className="font-bold">{result.valid ? "VERIFIED (Valid Ed25519 Signature)" : "VERIFICATION FAILED"}</div>
          <div className="text-xs mt-1">{result.reason}</div>
        </div>
      )}
    </div>
  );
}
