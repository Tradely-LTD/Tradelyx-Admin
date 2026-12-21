import { FormEvent, useState } from "react";
import { Receipt } from "lucide-react";

import { Btn, Modal, Pill, Skeleton, formatDate } from "@/common/ui/kit";
import { countryName } from "@/pages/pricing/labels";
import { messageOf, money } from "@/pages/pricing/format";
import { inputCls } from "@/pages/pricing/ui";
import { type Line, type Vat, useGetAdminReceiptQuery } from "./memberships-api";
import { RECEIPT_NUMBER } from "./refunds";

/** Lines, VAT and total as on the receipt (criterion 33): credits are negative. */
export function LinesTable({ lines, vat, total, currency, subtotal }: { lines: Line[]; vat: Vat; total: number; currency: string; subtotal?: number }) {
  return (
    <table className="w-full text-[13.5px]">
      <tbody>
        {lines.map((l, i) => (
          <tr key={`${l.code}-${i}`}>
            <td className="py-1 pr-3 text-ink-soft">{l.label}</td>
            <td className={`tnum py-1 text-right ${l.amount < 0 ? "text-brand-950" : "text-ink"}`}>{money(l.amount, currency)}</td>
          </tr>
        ))}
        {subtotal !== undefined && (
          <tr className="border-t border-rule">
            <td className="py-1 pr-3 text-ink-soft">Subtotal</td>
            <td className="tnum py-1 text-right text-ink">{money(subtotal, currency)}</td>
          </tr>
        )}
        {vat && vat.amount !== 0 && (
          <tr>
            <td className="py-1 pr-3 text-ink-soft">VAT ({vat.percent}%)</td>
            <td className="tnum py-1 text-right text-ink">{money(vat.amount, currency)}</td>
          </tr>
        )}
        <tr className="border-t border-rule">
          <td className="pt-1.5 pr-3 font-bold text-ink">Total</td>
          <td className="tnum pt-1.5 text-right font-bold text-ink">{money(total, currency)}</td>
        </tr>
      </tbody>
    </table>
  );
}

/** Any member's receipt or credit note, as the member sees it (GET /membership/admin/receipts/:number). */
export function ReceiptModal({ number, onClose }: { number: string | null; onClose: () => void }) {
  const { data: r, isLoading, error } = useGetAdminReceiptQuery(number ?? "", { skip: !number });
  const credit = r?.type === "credit_note";
  return (
    <Modal
      open={!!number}
      onClose={onClose}
      width="max-w-xl"
      title={
        <span className="inline-flex items-center gap-2">
          <span className="font-mono">{number}</span>
          {r && (credit ? <Pill tone="orange">Credit note</Pill> : <Pill tone="green">Receipt</Pill>)}
        </span>
      }
      subtitle={r ? `Issued ${formatDate(r.issuedAt, true)}${r.emailedAt ? " · emailed" : " · not emailed"}` : undefined}
    >
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : error || !r ? (
        <p className="text-sm text-danger-deep">{messageOf(error, "Couldn't load this receipt.")}</p>
      ) : (
        <div className="space-y-5 text-[13.5px]">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="eyebrow mb-1">From</p>
              <p className="font-semibold text-ink">{r.issuer.legalName}</p>
              {r.issuer.address && <p className="whitespace-pre-line text-ink-soft">{r.issuer.address}</p>}
              {r.issuer.tin && <p className="text-ink-soft">TIN {r.issuer.tin}</p>}
            </div>
            <div>
              <p className="eyebrow mb-1">Bill to</p>
              <p className="font-semibold text-ink">{r.billTo.name}</p>
              {r.billTo.company && <p className="text-ink-soft">{r.billTo.company}</p>}
              <p className="text-ink-soft">{[r.billTo.email, countryName(r.billTo.country)].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          {credit && r.originalReceiptNumber && <p className="text-ink-soft">Credit note for receipt <span className="font-mono text-ink">{r.originalReceiptNumber}</span></p>}
          <LinesTable lines={r.lines} vat={r.vat} total={r.total} currency={r.currency} subtotal={r.subtotal} />
          <div className="rounded-lg bg-paper px-3.5 py-2.5 text-[13px] text-ink-soft">
            <p>
              Paid by <span className="font-semibold text-ink">{r.method ?? "—"}</span>
              {r.providerReference && (
                <>
                  {" "}· ref <span className="font-mono text-ink">{r.providerReference}</span>
                </>
              )}
            </p>
            {r.reason && <p className="mt-1">Reason: {r.reason}</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Open a receipt (TXR-…) or credit note (TXC-…) by its number */
export function ReceiptLookup() {
  const [value, setValue] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const number = value.trim().toUpperCase();
  const ok = RECEIPT_NUMBER.test(number);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ok) setOpen(number);
  };
  return (
    <>
      <form onSubmit={submit} className="flex gap-2">
        <input className={`${inputCls} w-48 font-mono uppercase`} value={value} onChange={(e) => setValue(e.target.value)} placeholder="TXR-2026-000001" aria-label="Receipt number" />
        <Btn type="submit" variant="secondary" icon={<Receipt size={15} />} disabled={!ok}>
          Open receipt
        </Btn>
      </form>
      <ReceiptModal number={open} onClose={() => setOpen(null)} />
    </>
  );
}
