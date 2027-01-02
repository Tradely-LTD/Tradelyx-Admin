import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { formatDate } from "@/common/ui/kit";
import { messageOf, money, parseAmount } from "@/pages/pricing/format";
import { SOURCE_LABEL } from "@/pages/pricing/labels";
import { Field, Notice, ReasonDialog, inputCls } from "@/pages/pricing/ui";
import { type PaymentRow, type SubscriptionRow, useRecordRefundMutation } from "./memberships-api";
import { refundPreview, refundableOf, unusedOf } from "./refunds";

/**
 * Record a refund (criterion 46, D12). Staff move the money first, in
 * Paystack or by bank transfer, then record it here with the provider's
 * refund reference. A full refund always ends the plan; a partial one asks.
 * The joining fee goes back only when ticked (then it is due again on the
 * next purchase). VAT is reversed in proportion. A credit note is issued and
 * emailed.
 */
export default function RefundDialog({ payment, payments, sub, planName, receiptNumber, onClose }: { payment: PaymentRow | null; payments: PaymentRow[]; sub: SubscriptionRow | null; planName: string | null; receiptNumber: string | null; onClose: () => void }) {
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [planAmount, setPlanAmount] = useState("");
  const [includeJoiningFee, setIncludeJoiningFee] = useState(false);
  const [endPlan, setEndPlan] = useState(false);
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [record, { isLoading }] = useRecordRefundMutation();
  useEffect(() => {
    setMode("full");
    setPlanAmount("");
    setIncludeJoiningFee(false);
    setEndPlan(false);
    setRef("");
    setError(null);
  }, [payment]);
  if (!payment) return null;

  const c = payment.currency;
  const left = refundableOf(payment, payments);
  const unused = unusedOf(payment, payments, sub);
  const asked = mode === "partial" ? parseAmount(planAmount) : null;
  const preview = refundPreview(payment, payments, { mode, planAmount: asked, includeJoiningFee });
  const amountBad = mode === "partial" && planAmount.trim() !== "" && asked === null;
  const tooLarge = !preview.ok && preview.code === "REFUND_TOO_LARGE";
  const ends = mode === "full" || endPlan;
  const valid = preview.ok && ref.trim().length > 0 && !amountBad;

  return (
    <ReasonDialog
      open
      title="Record a refund"
      subtitle={`${planName ?? "Payment"} · ${money(payment.total, c)} paid ${formatDate(payment.createdAt)} by ${SOURCE_LABEL[payment.provider] ?? payment.provider}${receiptNumber ? ` · ${receiptNumber}` : ""}`}
      confirmLabel={preview.ok ? `Record refund of ${money(preview.total, c)}` : "Record refund"}
      danger
      width="max-w-xl"
      loading={isLoading}
      error={error}
      canConfirm={valid}
      placeholder="Why is this being refunded?"
      onCancel={onClose}
      onConfirm={async (reason) => {
        try {
          const r = await record({
            paymentId: payment.id,
            userId: payment.userId,
            mode,
            planAmount: mode === "partial" ? (asked ?? 0) : undefined,
            includeJoiningFee,
            endPlan: ends,
            providerReference: ref.trim(),
            reason,
          }).unwrap();
          toast.success(`Refund of ${money(r.total, r.currency)} recorded. Credit note ${r.creditNoteNumber} issued${r.endedSubscriptionId ? "; the plan has ended" : ""}.`);
          onClose();
        } catch (err) {
          setError(messageOf(err));
        }
      }}
    >
      <div className="space-y-4 text-ink">
        <Notice>Refund the money in Paystack or by bank transfer first. This only records it; nothing is sent to the provider.</Notice>

        <div className="rounded-lg bg-paper px-3.5 py-2.5 text-[13px]">
          <p className="eyebrow mb-1">Left to refund</p>
          <p className="tnum text-ink-soft">
            Plan <span className="font-semibold text-ink">{money(left.plan, c)}</span> · Joining fee <span className="font-semibold text-ink">{money(left.joiningFee, c)}</span> · VAT{" "}
            <span className="font-semibold text-ink">{money(left.vat, c)}</span>
          </p>
          {left.refunds.length > 0 && <p className="mt-0.5 text-[12px] text-ink-faint">{left.refunds.length} refund(s) already recorded on this payment.</p>}
        </div>

        <fieldset className="flex flex-wrap gap-4 text-[13.5px]">
          <legend className="sr-only">Full or partial</legend>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="radio" name="refund-mode" className="accent-brand-900" checked={mode === "full"} onChange={() => setMode("full")} /> Full plan amount
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="radio" name="refund-mode" className="accent-brand-900" checked={mode === "partial"} onChange={() => setMode("partial")} /> Part of the plan amount
          </label>
        </fieldset>

        {mode === "partial" && (
          <Field label={`Plan amount to refund (${c}, before VAT)`} htmlFor="refund-amount" error={amountBad ? "An amount, up to 2 decimals" : tooLarge ? `At most ${money(left.plan, c)}` : null} className="max-w-xs">
            <input id="refund-amount" className={`${inputCls} tnum`} inputMode="decimal" value={planAmount} onChange={(e) => setPlanAmount(e.target.value)} placeholder="0" />
            {unused && (
              <p className="tnum mt-1 text-[12px] text-ink-soft">
                Unused time: {money(unused.amount, c)} ({unused.daysLeft} of {unused.days} days left).{" "}
                <button type="button" onClick={() => setPlanAmount(String(unused.amount))} className="cursor-pointer font-semibold text-brand-900 hover:underline">
                  Use this
                </button>
              </p>
            )}
          </Field>
        )}

        {left.joiningFee > 0 && (
          <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-900" checked={includeJoiningFee} onChange={(e) => setIncludeJoiningFee(e.target.checked)} />
            <span>
              Also refund the joining fee ({money(left.joiningFee, c)})
              <span className="block text-[12px] text-ink-soft">It becomes due again on their next purchase.</span>
            </span>
          </label>
        )}

        {mode === "partial" ? (
          <fieldset className="space-y-1.5 text-[13.5px]">
            <legend className="mb-1 text-[13px] font-semibold">The plan</legend>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input type="radio" name="refund-end" className="accent-brand-900" checked={!endPlan} onChange={() => setEndPlan(false)} /> Keeps running to {payment.subscriptionId ? "its end date" : "its end"}
            </label>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input type="radio" name="refund-end" className="accent-brand-900" checked={endPlan} onChange={() => setEndPlan(true)} /> Ends now (badge and paid features stop)
            </label>
          </fieldset>
        ) : (
          <p className="text-[13px] text-ink-soft">A full refund ends the plan now: the badge and paid features stop.</p>
        )}

        <Field label="Refund reference at Paystack, Yellow Card or the bank" htmlFor="refund-ref">
          <input id="refund-ref" className={`${inputCls} font-mono`} maxLength={120} value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>

        {preview.ok ? (
          <div className="rounded-xl ring-1 ring-inset ring-rule px-3.5 py-3">
            <p className="eyebrow mb-1.5">Credit note (preview)</p>
            <table className="w-full text-[13.5px]">
              <tbody>
                {preview.plan > 0 && (
                  <tr>
                    <td className="py-0.5 text-ink-soft">Refund: {planName ?? "plan"}</td>
                    <td className="tnum py-0.5 text-right">{money(preview.plan, c)}</td>
                  </tr>
                )}
                {preview.joiningFee > 0 && (
                  <tr>
                    <td className="py-0.5 text-ink-soft">Refund: joining fee</td>
                    <td className="tnum py-0.5 text-right">{money(preview.joiningFee, c)}</td>
                  </tr>
                )}
                {preview.vat > 0 && (
                  <tr>
                    <td className="py-0.5 text-ink-soft">VAT reversed</td>
                    <td className="tnum py-0.5 text-right">{money(preview.vat, c)}</td>
                  </tr>
                )}
                <tr className="border-t border-rule">
                  <td className="pt-1 font-bold">Total refunded</td>
                  <td className="tnum pt-1 text-right font-bold">{money(preview.total, c)}</td>
                </tr>
              </tbody>
            </table>
            {ends && <p className="mt-1.5 text-[12.5px] font-medium text-danger-deep">The plan ends now.</p>}
          </div>
        ) : (
          preview.code === "NOTHING_TO_REFUND" && <p className="text-[13px] text-ink-soft">Nothing to refund yet: enter an amount or tick the joining fee.</p>
        )}
      </div>
    </ReasonDialog>
  );
}
