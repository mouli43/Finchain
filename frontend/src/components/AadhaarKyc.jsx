import React, { useState } from "react";
import { checkIdDocument } from "../utils/idCheck";

export default function AadhaarKyc({ kyc, onChange, notify }) {
  const [file, setFile] = useState(null);
  const [checking, setChecking] = useState(false);

  if (kyc?.status === "verified") {
    return (
      <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-sm text-emerald-900 flex items-center justify-between">
        <span>✅ ID document verified: {kyc.filename}</span>
        <button
          onClick={() => {
            try { localStorage.removeItem("finchain_kyc"); } catch {}
            onChange({ status: "not_started" });
          }}
          className="text-xs underline"
        >
          Change
        </button>
      </div>
    );
  }

  const handleFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const okTypes = ["image/jpeg", "image/png"];
    if (!okTypes.includes(f.type)) {
      notify("Only JPG or PNG images are allowed", "error");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      notify("File must be smaller than 5 MB", "error");
      return;
    }
    setFile(f);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return notify("Please choose a file first", "error");

    setChecking(true);
    try {
      const res = await checkIdDocument(file /*, account name here */);
      if (!res.ok) {
        notify(res.problems[0], "error");
        return;
      }
      const result = {
        status: "verified",
        filename: file.name,
        uploaded_at: new Date().toISOString(),
      };
      try { localStorage.setItem("finchain_kyc", JSON.stringify(result)); } catch {}
      notify("ID document verified", "success");
      onChange(result);
    } catch (err) {
      notify("Could not read the document. Try a clearer image.", "error");
    } finally {
      setChecking(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white border border-amber-300 shadow-sm rounded-xl p-5 space-y-3">
      <h2 className="text-lg font-bold text-slate-900">Upload ID Document</h2>
      <p className="text-xs text-slate-500">Aadhaar card image (JPG or PNG, max 5 MB)</p>

      <label className="block cursor-pointer border-2 border-dashed border-slate-300 rounded-lg p-4 text-center text-xs text-slate-600 hover:border-blue-600">
        {file ? `Selected: ${file.name}` : "Click to choose a file"}
        <input type="file" accept=".jpg,.jpeg,.png" className="hidden" onChange={handleFile} />
      </label>

      <button
        disabled={checking}
        className="w-full py-2 rounded-lg bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold disabled:opacity-50"
      >
        {checking ? "Checking document..." : "Upload"}
      </button>
    </form>
  );
}