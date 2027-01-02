import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { Skeleton } from "@/common/ui/kit";
import { type Currency, codeOf, failureOf, messageOf, money, parseAmount } from "@/pages/pricing/format";
import { AUDIENCE_LABEL, GRANT_REASONS, type GrantReason, periodLabel } from "@/pages/pricing/labels";
import { type BillingPeriod, type PlanRow, useGetMembershipCatalogQuery } from "@/pages/pricing/pricing-api";
import { priceOf, sortPlans } from "@/pages/pricing/catalog";
import { Field, Notice, ReasonDialog, inputCls, textareaCls } from "@/pages/pricing/ui";
import { type MemberDetail, useGetGrantQuoteQuery, useGrantPlanMutation } from "./memberships-api";
import { joiningFeeDue } from "./refunds";
import { LinesTable } from "./receipt-view";

/**
 * Manual grant (criterion 45): activate a plan by hand, for 1 year or
 * 3 months from now. A bank-transfer grant records the payment and issues a receipt, so
 * the amount received must equal the quote (plan + joining fee if due +
 * VAT); the other reasons record no money and no receipt.
 */
export default function GrantDialog({ open, detail, onClose }: { open: boolean; detail: MemberDetail; onClose: () => void }) {
  const { data: catalog, isLoading: loadingCatalog } = useGetMembershipCatalogQuery(undefined, { skip: !open });
  const member = detail.member;
  // Members hold either the code or the full name of their country
  const defaultCurrency: Currency = ["NG", "NIGERIA"].includes(member.country?.trim().toUpperCase() ?? "") ? "NGN" : "USD";
  const [planId, setPlanId] = useState("");
  const [period, setPeriod] = useState<BillingPeriod>("year");
  const [grantReason, setGrantReason] = useState<GrantReason>("bank_transfer");
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [reference, setReference] = useState("");
  const [received, setReceived] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [grant, { isLoading }] = useGrantPlanMutation();

  useEffect(() => {
    if (!open) return;
    setPlanId("");
    setPeriod("year");
    setGrantReason("bank_transfer");
    setCurrency(defaultCurrency);
    setReference("");
    setReceived("");
    setNote("");
    setError(null);
  }, [open, defaultCurrency]);

  // One active plan per side (criterion 42): a side already held can't be granted again
  const heldSides = new Set(detail.subscriptions.filter((s) => s.status === "active").map((s) => s.audience));
  const plans = useMemo(() => sortPlans((catalog?.plans ?? []).filter((p) => !p.isFree)), [catalog]);
  const plan: PlanRow | undefined = plans.find((p) => p.id === planId);
  const sideTaken = plan ? heldSides.has(plan.audience) : false;

  // "On request" lengths can be granted too; only a length with no price can't
  const sold = (p: BillingPeriod) => !!catalog && !!plan && priceOf(catalog, plan.id, currency, p) !== null;
  const noPrice = !!plan && !sold(period);

  const { data: quote, isFetching: quoting, error: quoteError } = useGetGrantQuoteQuery({ userId: member.id, planId, period, currency }, { skip: !open || !planId || sideTaken || noPrice });
  const bank = grantReason === "bank_transfer";
  const amount = parseAmount(received);
  const mismatch = bank && quote && amount !== null && Math.abs(amount - quote.total) > 0.005;
  const valid = !!plan && !sideTaken && !noPrice && (!bank || (reference.trim().length > 0 && amount !== null && !!quote && !mismatch));
  // Say what is still missing, so a greyed-out button never looks like a save
  const blockedHint = !plan
    ? "Choose a plan."
    : sideTaken
      ? "They already hold a plan of this type."
      : noPrice
        ? `${plan.name} has no ${periodLabel(period)} price in ${currency}.`
      : bank && !quote
        ? quoteError ? "The total could not be worked out. Close and try again." : "Working out the total…"
        : bank && !reference.trim()
          ? "Enter the bank transfer reference."
          : bank && amount === null
            ? `Enter the amount received: ${money(quote!.total, quote!.currency)}.`
            : mismatch
              ? `The amount received must be ${money(quote!.total, quote!.currency)}.`
              : null;

  return (
    <ReasonDialog
      open={open}
      title={`Grant a plan to ${member.name || member.email || "this member"}`}
      subtitle={`Starts now and runs for ${periodLabel(period)}. The member is emailed.`}
      confirmLabel={bank && quote ? `Grant and issue receipt for ${money(quote.total, quote.currency)}` : "Grant plan"}
      width="max-w-2xl"
      loading={isLoading}
      error={error}
      canConfirm={valid}
      blockedHint={blockedHint}
      onCancel={onClose}
      onConfirm={async (reason) => {
        if (!plan) return;
        try {
          const r = await grant({
            userId: member.id,
            planId: plan.id,
            period,
            grantReason,
            currency,
            ...(bank ? { reference: reference.trim(), amountReceived: amount as number } : {}),
            ...(note.trim() ? { note: note.trim() } : {}),
            reason,
          }).unwrap();
          toast.success(r.receiptNumber ? `${plan.name} granted. Receipt ${r.receiptNumber} issued.` : `${plan.name} granted`);
          onClose();
        } catch (err) {
          if (codeOf(err) === "GRANT_AMOUNT_MISMATCH") {
            const d = failureOf(err)?.data?.data;
            setError(`${messageOf(err)} Expected ${money(d?.expected ?? 0, (d?.currency as string) ?? currency)}.`);
          } else setError(messageOf(err));
        }
      }}
    >
      {loadingCatalog ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="space-y-4 text-ink">
          <Field label="Plan" htmlFor="grant-plan" error={sideTaken ? `They already hold an active ${plan?.audience} plan. Extend or cancel it first.` : null}>
            <select id="grant-plan" className={inputCls} value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">Choose a plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {AUDIENCE_LABEL[p.audience]}: {p.name}
                  {!p.visible ? " (hidden)" : ""}
                  {catalog ? ` · ${money(priceOf(catalog, p.id, currency) ?? 0, currency)} a year` : ""}
                  {heldSides.has(p.audience) ? " · side already held" : ""}
                </option>
              ))}
            </select>
          </Field>

          <fieldset>
            <legend className="text-[13px] font-semibold text-ink">Length</legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {(["year", "quarter"] as const).map((p) => {
                const off = !!plan && !sold(p);
                const amountOf = catalog && plan ? priceOf(catalog, plan.id, currency, p) : null;
                return (
                  <label key={p} className={`flex gap-2.5 rounded-lg px-3 py-2.5 ring-1 ring-inset ${off ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${period === p ? "bg-brand-50 ring-brand-900" : "ring-rule hover:bg-paper"}`}>
                    <input type="radio" name="grant-period" className="mt-1 accent-brand-900" checked={period === p} disabled={off} onChange={() => setPeriod(p)} />
                    <span>
                      <span className="block text-[13.5px] font-semibold text-ink">{periodLabel(p)}</span>
                      <span className="tnum block text-[12px] text-ink-soft">{off ? `No price in ${currency}` : amountOf !== null ? `${money(amountOf, currency)} before VAT` : "Choose a plan first"}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[13px] font-semibold text-ink">Why</legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {GRANT_REASONS.map((g) => (
                <label key={g.value} className={`flex cursor-pointer gap-2.5 rounded-lg px-3 py-2.5 ring-1 ring-inset ${grantReason === g.value ? "bg-brand-50 ring-brand-900" : "ring-rule hover:bg-paper"}`}>
                  <input type="radio" name="grant-reason" className="mt-1 accent-brand-900" checked={grantReason === g.value} onChange={() => setGrantReason(g.value)} />
                  <span>
                    <span className="block text-[13.5px] font-semibold text-ink">{g.label}</span>
                    <span className="block text-[12px] text-ink-soft">{g.detail}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <Field label="Currency" hint={`Their country is ${member.country ?? "not set"}: ${defaultCurrency} by default.`} htmlFor="grant-currency" className="max-w-xs">
            <select id="grant-currency" className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
              <option value="NGN">NGN (₦)</option>
              <option value="USD">USD (US$)</option>
            </select>
          </Field>

          {plan && !sideTaken && !noPrice && (
            <div className="rounded-xl bg-paper p-3.5">
              <p className="eyebrow mb-2">{bank ? "They must have paid" : "What a paid purchase would cost (not charged)"}</p>
              {quoting ? (
                <Skeleton className="h-20" />
              ) : quoteError ? (
                <p className="text-[13px] text-danger-deep">{messageOf(quoteError, "Couldn't work out the amount.")}</p>
              ) : quote ? (
                <>
                  <LinesTable lines={quote.lines} vat={quote.vat} total={quote.total} currency={quote.currency} />
                  {joiningFeeDue(detail.account) && !bank && <p className="mt-2 text-[12px] text-ink-soft">The joining fee stays due: a free grant doesn't count as paying it.</p>}
                </>
              ) : null}
            </div>
          )}

          {bank && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Bank transfer reference" htmlFor="grant-ref">
                <input id="grant-ref" className={`${inputCls} font-mono`} maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
              </Field>
              <Field label={`Amount received (${currency})`} htmlFor="grant-amount" error={received && amount === null ? "An amount, up to 2 decimals" : mismatch ? `Must equal ${money(quote!.total, quote!.currency)}` : null}>
                <input id="grant-amount" className={`${inputCls} tnum`} inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} />
              </Field>
            </div>
          )}
          {bank && mismatch && <Notice>Grant only what was paid in full. If they paid a different amount, sort it out with them first.</Notice>}

          <Field label="Note (optional)" hint="Kept on the plan record" htmlFor="grant-note">
            <textarea id="grant-note" className={textareaCls} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      )}
    </ReasonDialog>
  );
}
