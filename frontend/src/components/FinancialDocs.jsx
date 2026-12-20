
export default function FinancialDocs({ docs, onChange, notify }) {
  const [busy, setBusy] = useState(null);

  const [borrower, setBorrower] = useState(loadBorrower);

  const type = docs?._type || "business";
  const list = docsFor(type);

  const updateBorrower = (field, value) => {
    const updated = { ...borrower, [field]: value };
    setBorrower(updated);

    try {
      localStorage.setItem("finchain_borrower", JSON.stringify(updated));
    } catch {}
  };

  const save = (next) => {
    try {
      localStorage.setItem("finchain_docs", JSON.stringify(next));
    } catch {}
    onChange(next);
  };

  const upload = async (doc, file) => {
    if (!file) return;

    const ok = [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ];

    if (!ok.includes(file.type))
      return notify("Only PDF, JPG or PNG files are allowed", "error");

    if (file.size > 5 * 1024 * 1024)
      return notify("File must be smaller than 5 MB", "error");

    let status = "pending_review";

    if (doc.check && file.type.startsWith("image/")) {
      setBusy(doc.key);

      try {
        const { data } = await Tesseract.recognize(file, "eng");

        if (!doc.check((data.text || "").toUpperCase() + " " + (data.text || ""))) {
          setBusy(null);
          return notify(doc.failMsg, "error");
        }

        status = "verified";
      } catch {
        setBusy(null);
        return notify("Could not read the image. Try a clearer photo.", "error");
      }

      setBusy(null);
    } else if (doc.key === "pan") {
      return notify("Upload the PAN as a JPG or PNG image", "error");
    }

    notify(`${doc.label} uploaded`, "success");

    save({
      ...docs,
      _type: type,
      [doc.key]: {
        filename: file.name,
        status
      }
    });
  };

  return (
    <div className="space-y-4">

      {/* BORROWER DETAILS */}
      <div className="bg-white border border-blue-200 shadow-sm rounded-xl p-5 space-y-4">

        <h2 className="text-lg font-bold text-slate-900">
          Borrower Details
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          {/* Borrower Name */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Borrower Full Name *
            </label>

            <input
              type="text"
              placeholder="Enter borrower full name"
              value={borrower.name || ""}
              onChange={(e) =>
                updateBorrower("name", e.target.value)
              }
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Loan Amount */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Asking Loan Amount (₹) *
            </label>

            <input
              type="number"
              min="1"
              placeholder="Enter loan amount"
              value={borrower.loanAmount || ""}
              onChange={(e) =>
                updateBorrower("loanAmount", e.target.value)
              }
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Loan Purpose */}
          <div className="md:col-span-2">
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Loan Purpose *
            </label>

            <textarea
              rows="2"
              placeholder="Example: Business expansion, working capital, machinery purchase..."
              value={borrower.loanPurpose || ""}
              onChange={(e) =>
                updateBorrower("loanPurpose", e.target.value)
              }
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

        </div>
      </div>

      {/* FINANCIAL DOCUMENTS */}
      <div className="bg-white border border-amber-300 shadow-sm rounded-xl p-5 space-y-3">

        <h2 className="text-lg font-bold text-slate-900">
          Financial Documents
        </h2>

        <div className="flex gap-2 text-xs">

          {[
            ["business", "Business owner"],
            ["salaried", "Salaried"]
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => save({ ...docs, _type: k })}
              className={`px-3 py-1.5 rounded-lg border font-semibold ${
                type === k
                  ? "bg-blue-800 text-white border-blue-800"
                  : "bg-white text-slate-700 border-slate-300"
              }`}
            >
              {label}
            </button>
          ))}

        </div>

        <div className="space-y-2">

          {list.map((d) => {
            const done = docs?.[d.key];

            return (
              <div
                key={d.key}
                className="flex items-center justify-between gap-2 border border-slate-200 rounded-lg p-3 text-xs"
              >

                <div>
                  <div className="font-semibold text-slate-900">
                    {d.label}
                    {d.required && (
                      <span className="text-red-600"> *</span>
                    )}
                  </div>

                  <div className="text-slate-500">
                    {done
                      ? `✅ ${done.filename} (${done.status.replace("_", " ")})`
                      : d.hint}
                  </div>
                </div>

                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 font-semibold text-slate-700">

                  {busy === d.key
                    ? "Checking..."
                    : done
                    ? "Replace"
                    : "Upload"}

                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    disabled={busy === d.key}
                    onChange={(e) => {
                      upload(d, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />

                </label>

              </div>
            );
          })}

        </div>
      </div>

    </div>
  );
}
