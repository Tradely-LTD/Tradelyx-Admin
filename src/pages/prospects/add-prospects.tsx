import { useMemo, useState } from "react";

import { Btn, Drawer, formatNumber } from "@/common/ui/kit";
import { MAX_IMPORT, parseImport } from "./import-parser";
import { BUSINESS_TYPES, COUNTRIES, errorText } from "./options";
import { ImportRow, MANUAL_SOURCES, ProspectSource, useGetAssigneesQuery, useImportProspectsMutation } from "./prospects-api";
import { useProspectAccess } from "./use-prospect-access";

const EMPTY = { businessName: "", instagram: "", phone: "", email: "", country: "", city: "", businessType: "", product: "", location: "" };
const FIELDS = [
  ["businessName", "Business name", "Kano Grains", "text"],
  ["instagram", "Instagram", "@kano_grains or link", "text"],
  ["phone", "Phone / WhatsApp", "0803 123 4567", "tel"],
  ["email", "Email", "info@business.com", "email"],
  ["product", "Product", "sesame", "text"],
  ["location", "Location", "Kano", "text"],
] as const;
const field = "mt-1 h-9 w-full rounded-lg border-0 bg-white px-3 text-[13.5px] font-normal ring-1 ring-inset ring-rule focus:outline-none focus:ring-2 focus:ring-brand-900";

/** Add one business, or paste a list. Staff only. */
export default function AddProspects({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"one" | "paste">("one");
  const [one, setOne] = useState(EMPTY);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"seller" | "buyer">("seller");
  const [importSource, setImportSource] = useState<ProspectSource>("instagram");
  const [assignedTo, setAssignedTo] = useState("");
  const [result, setResult] = useState<{ summary: string; details: string[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { data: assignees } = useGetAssigneesQuery();
  const [save, { isLoading }] = useImportProspectsMutation();
  const { features, loading } = useProspectAccess();
  // An older backend can't take a country, city or type, so it gets today's guess and no new fields
  const pasted = useMemo(() => parseImport(text, !!features), [text, features]);
  const single = Object.fromEntries(Object.entries(one).filter(([k, v]) => v !== "" || !["country", "city", "businessType"].includes(k))) as ImportRow;
  const rows: ImportRow[] = mode === "one" ? (one.businessName.trim() || one.instagram.trim() ? [single] : []) : pasted.rows;
  const tooMany = rows.length > MAX_IMPORT;

  const submit = async () => {
    setProblem(null);
    setResult(null);
    // What the server calls row 3 may be line 7 of what they pasted
    const at = (row: number) => {
      const name = rows[row - 1]?.businessName;
      return mode === "one" ? "" : `line ${pasted.lines[row - 1] ?? row}${name ? ` (${name})` : ""}: `;
    };
    try {
      const { data } = await save({ rows: rows.map((r) => ({ ...r, kind, source: importSource })), assignedTo: assignedTo || null }).unwrap();
      const notSent = mode === "paste" ? pasted.notSent : [];
      const skipped = data.skipped.length + notSent.length;
      setResult({
        summary: [
          `${data.added} added`,
          data.duplicates ? `${data.duplicates} already in the list` : "",
          data.alreadyUsers ? `${data.alreadyUsers} already on TradelyX (marked, no need to contact)` : "",
          skipped ? `${skipped} not added` : "",
        ].filter(Boolean).join(" · "),
        details: [
          ...notSent.map((n) => `line ${n.line}: not added, ${n.reason}`),
          ...data.skipped.map((s) => `${at(s.row)}not added, ${s.reason}`),
          ...(data.unrecognised ?? []).map((u) => `${at(u.row)}${u.field === "country" ? "country" : "business type"} '${u.value}' not recognised`),
        ],
      });
      // Lines that weren't added stay in the box to be fixed; the others are recognised as duplicates
      if (!(mode === "paste" && features && skipped)) setText("");
      setOne(EMPTY);
    } catch (err) {
      setProblem(errorText(err, "Could not add them. Try again."));
    }
  };

  const input = ([key, label, placeholder, type]: (typeof FIELDS)[number]) => (
    <label key={key} className="block text-[12.5px] font-semibold text-ink">
      {label}
      <input
        type={type}
        value={one[key]}
        onChange={(e) => setOne({ ...one, [key]: e.target.value })}
        placeholder={placeholder}
        className={field}
      />
    </label>
  );

  return (
    <Drawer
      open
      onClose={onClose}
      title="Add prospects"
      subtitle="Businesses you've found on Instagram, in directories or at events"
      footer={
        <div className="flex justify-end gap-2">
          <Btn variant="secondary" onClick={onClose}>Done</Btn>
          <Btn onClick={submit} loading={isLoading} disabled={!rows.length || tooMany || loading}>{mode === "one" ? "Add business" : `Add ${rows.length || ""}`}</Btn>
        </div>
      }
    >
      {problem && <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger-deep">{problem}</p>}
      {result && (
        <div role="status" className="mb-4 rounded-lg bg-brand-50 px-3 py-2.5 text-[13px] text-brand-950">
          <p>{result.summary}</p>
          {!!result.details.length && (
            <ul className="mt-1.5 max-h-40 list-disc space-y-0.5 overflow-y-auto pl-4 [overflow-wrap:anywhere]">
              {result.details.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          )}
        </div>
      )}

      <div className="mb-4 flex gap-1.5">
        {([["one", "One business"], ["paste", "Paste a list"]] as const).map(([m, label]) => (
          <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${mode === m ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"}`}>
            {label}
          </button>
        ))}
      </div>

      {mode === "one" ? (
        <div className="grid grid-cols-2 gap-3">
          {FIELDS.slice(0, 2).map(input)}
          {features?.countryAndType && (
            <label className="block text-[12.5px] font-semibold text-ink">
              Country
              <select value={one.country} onChange={(e) => setOne({ ...one, country: e.target.value })} className={`${field} cursor-pointer`}>
                <option value="">Work it out from the phone</option>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </label>
          )}
          {features?.city && (
            <label className="block text-[12.5px] font-semibold text-ink">
              City
              <input value={one.city} onChange={(e) => setOne({ ...one, city: e.target.value })} maxLength={120} placeholder="Leeds" className={field} />
            </label>
          )}
          {FIELDS.slice(2).map(input)}
          {features?.countryAndType && (
            <label className="block text-[12.5px] font-semibold text-ink">
              Business type
              <select value={one.businessType} onChange={(e) => setOne({ ...one, businessType: e.target.value })} className={`${field} cursor-pointer`}>
                <option value="">Not set</option>
                {Object.entries(BUSINESS_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          )}
          <p className="col-span-2 text-[12px] text-ink-faint">Add at least the name or Instagram, and one way to reach them.{features && " Start the phone with its country code, like +44, so we can tell the country."}</p>
        </div>
      ) : (
      <>
      <label htmlFor="prospect-lines" className="mb-1.5 block text-[13px] font-semibold text-ink">One business per line</label>
      <p className="mb-2 text-[12px] text-ink-soft">
        {features && (
          <>
            Best with a header row, so each value goes to the right place, for example:
            <code className="my-1.5 block rounded bg-paper px-2 py-1.5 text-[12px] text-ink">Name, Country, City, Business type, Phone, Email</code>
            Product, Instagram and Location work too, in any order, and a cell can be empty. Up to {MAX_IMPORT} at a time. Without a header row,{" "}
          </>
        )}
        {features ? "separate" : "Separate"} details with commas, or paste rows from a spreadsheet. Phones, emails and Instagram handles are recognised wherever they are; other text fills name, product and location in that order. Check each one afterwards in its panel.
      </p>
      <textarea
        id="prospect-lines"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={9}
        placeholder={features ? "Name, Country, City, Business type, Phone, Email\nLeeds Foods, UK, Leeds, Importer, +44 113 496 0123, info@leedsfoods.co.uk\nHamburg Gewürze, Germany, Hamburg, Wholesaler, , kontakt@hh-gewuerze.de" : "Kano Grains, @kano_grains, 0803 123 4567, sesame, Kano\nAbuja Agro, ginger, 0809 222 1111, info@abujaagro.com\nhttps://instagram.com/ginger_hub_ng"}
        className="w-full rounded-lg border-0 bg-white p-3 font-mono text-[12.5px] text-ink shadow-sm ring-1 ring-inset ring-rule focus:outline-none focus:ring-2 focus:ring-brand-900"
      />
      {tooMany && <p role="alert" className="mt-1.5 rounded-lg bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-deep">That's {formatNumber(rows.length)} businesses. Load up to {MAX_IMPORT} at a time: nothing has been added.</p>}
      {pasted.header && (
        <p className="mt-1.5 text-[12px] text-ink-soft">
          Header row found.{!rows.length && " Add the businesses under it."}
          {!!pasted.unusedColumns.length && ` Not used: ${pasted.unusedColumns.join(", ")}.`}
        </p>
      )}
      {!!pasted.notSent.length && (
        <ul className="mt-1.5 max-h-32 list-disc space-y-0.5 overflow-y-auto pl-4 text-[12.5px] text-danger-deep">
          {pasted.notSent.map((n) => <li key={n.line}>Line {n.line} won't be added: it {n.reason}</li>)}
        </ul>
      )}
      <p className="mt-1 text-[12px] text-ink-faint">{rows.length} {rows.length === 1 ? "business" : "businesses"} found. Duplicates and existing TradelyX accounts are detected automatically.</p>
      </>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3">
        <label className="text-[13px] font-semibold text-ink">
          They are
          <select value={kind} onChange={(e) => setKind(e.target.value as "seller" | "buyer")} className="mt-1.5 h-10 w-full cursor-pointer rounded-lg border-0 bg-white px-3 text-[13px] font-normal ring-1 ring-inset ring-rule">
            <option value="seller">Sellers (suppliers)</option>
            <option value="buyer">Buyers</option>
          </select>
        </label>
        <label className="text-[13px] font-semibold text-ink">
          Found on
          <select value={importSource} onChange={(e) => setImportSource(e.target.value as ProspectSource)} className="mt-1.5 h-10 w-full cursor-pointer rounded-lg border-0 bg-white px-3 text-[13px] font-normal ring-1 ring-inset ring-rule">
            {Object.entries(MANUAL_SOURCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-[13px] font-semibold text-ink">
          Give them to
          <select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="mt-1.5 h-10 w-full cursor-pointer rounded-lg border-0 bg-white px-3 text-[13px] font-normal ring-1 ring-inset ring-rule">
            <option value="">Nobody yet</option>
            {assignees?.map((a) => <option key={a.id} value={a.id}>{a.name}{a.role === "admin" || a.role === "country_admin" ? " (staff)" : " (agent)"}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-3 text-[12px] text-ink-faint">Prospects given to an agent carry the agent's referral code in the sign-up link, so the agent is credited.</p>
    </Drawer>
  );
}
