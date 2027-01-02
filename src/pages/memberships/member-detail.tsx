import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, CalendarPlus, Gift, Receipt, RotateCcw, XCircle } from "lucide-react";

import { Btn, Card, EmptyState, PageHeader, Pill, formatDate, formatNumber } from "@/common/ui/kit";
import { useMembershipAccess } from "@/pages/pricing/access";
import AuditLog from "@/pages/pricing/audit";
import { money } from "@/pages/pricing/format";
import { AUDIENCE_LABEL, CHECKOUT_STATUS_LABEL, END_REASON_LABEL, GRANT_REASONS, LIMIT_LABELS, SOURCE_LABEL, SUB_STATUS_TONE, countryName, limitName, periodLabel } from "@/pages/pricing/labels";
import { useGetMembershipCatalogQuery } from "@/pages/pricing/pricing-api";
import { LoadError, LoadingCard, NoAccess } from "@/pages/pricing/ui";
import CancelDialog from "./cancel-dialog";
import ExtendDialog from "./extend-dialog";
import GrantDialog from "./grant-dialog";
import { type MemberDetail, type PaymentRow, type SubscriptionRow, useGetMemberDetailQuery } from "./memberships-api";
import { joiningFeeDue, refundableOf } from "./refunds";
import { ReceiptModal } from "./receipt-view";
import RefundDialog from "./refund-dialog";
import WaiveFeeDialog from "./waive-fee-dialog";

/**
 * One member's plans (brief §7): current plans and history, payments and
 * refunds, receipts and credit notes, this month's usage and recent
 * checkouts. Finance staff grant, extend, cancel, waive the joining fee and
 * record refunds; view-only staff see it all and change nothing.
 */

const BADGE_LABEL: Record<string, string> = { verified_seller: "Verified Seller", verified_buyer: "Verified Buyer" };
const grantLabel = (g: string | null) => GRANT_REASONS.find((x) => x.value === g)?.label ?? null;

export default function MemberDetailPage() {
  const { userId = "" } = useParams();
  const access = useMembershipAccess();
  const { data, isLoading, error, refetch } = useGetMemberDetailQuery(userId, { skip: !access.seeMoney || !userId });

  if (access.loading) return <LoadingCard />;
  if (!access.seeMoney) return <NoAccess what="Memberships" need="Finance" />;
  return (
    <>
      <Link to="/memberships" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-ink-soft hover:text-ink">
        <ArrowLeft size={14} /> Memberships
      </Link>
      {isLoading ? <LoadingCard rows={5} /> : error || !data ? <LoadError error={error} onRetry={refetch} what="This member" /> : <Detail detail={data} canEdit={access.finance} />}
    </>
  );
}

function Detail({ detail, canEdit }: { detail: MemberDetail; canEdit: boolean }) {
  const { member, account } = detail;
  const name = member.name || member.email || "Member";
  const [granting, setGranting] = useState(false);
  const [waiving, setWaiving] = useState(false);
  const [extending, setExtending] = useState<SubscriptionRow | null>(null);
  const [cancelling, setCancelling] = useState<SubscriptionRow | null>(null);
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const { data: catalog } = useGetMembershipCatalogQuery();

  const current = detail.subscriptions.filter((s) => s.status !== "ended");
  const history = detail.subscriptions.filter((s) => s.status === "ended");
  const receiptFor = (paymentId: string) => detail.receipts.find((r) => r.paymentId === paymentId)?.number ?? null;
  const subFor = (p: PaymentRow) => detail.subscriptions.find((s) => s.id === p.subscriptionId) ?? null;
  const planNameFor = (p: PaymentRow) => {
    const s = subFor(p);
    return s ? `${s.planName} (${periodLabel(s.billingPeriod)})` : null;
  };
  const feeDue = joiningFeeDue(account);

  return (
    <>
      <PageHeader
        eyebrow="Memberships"
        title={name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {[member.company, member.email, countryName(member.country)].filter(Boolean).join(" · ")}
            {member.kycApproved ? <Pill tone="green" dot>KYC approved</Pill> : <Pill tone="orange" dot>KYC not approved</Pill>}
            {member.planBadges.map((b) => (
              <Pill key={b} tone="blue">
                <BadgeCheck size={12} /> {BADGE_LABEL[b] ?? b}
              </Pill>
            ))}
          </span>
        }
        actions={
          canEdit && (
            <Btn icon={<Gift size={15} />} onClick={() => setGranting(true)}>
              Grant a plan
            </Btn>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-[15px] font-bold text-ink">Plans</h2>
          {!current.length ? (
            <p className="mt-2 text-[13.5px] text-ink-soft">On the free plans. No paid plan now or scheduled.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {current.map((s) => (
                <li key={s.id} className="rounded-xl px-4 py-3 ring-1 ring-inset ring-rule">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                        {s.planName}
                        <Pill tone={SUB_STATUS_TONE[s.status]} dot>
                          {s.status === "active" ? "Active" : "Starts later"}
                        </Pill>
                        <span className="text-[12px] font-normal text-ink-faint">{AUDIENCE_LABEL[s.audience]} · {periodLabel(s.billingPeriod)} · term {s.termNumber}</span>
                      </p>
                      <p className="tnum mt-0.5 text-[13px] text-ink-soft">
                        {formatDate(s.startsAt)} – {formatDate(s.endsAt)} · {SOURCE_LABEL[s.source] ?? s.source}
                        {s.grantReason ? ` (${grantLabel(s.grantReason)})` : ""}
                        {Number(s.planAmountPaid) > 0 && s.currency ? ` · ${money(s.planAmountPaid, s.currency)} paid` : ""}
                      </p>
                      {s.note && <p className="mt-1 text-[12.5px] text-ink-soft">Note: {s.note}</p>}
                    </div>
                    {canEdit && (
                      <div className="flex gap-2">
                        <Btn size="sm" variant="secondary" icon={<CalendarPlus size={13} />} onClick={() => setExtending(s)}>
                          Extend
                        </Btn>
                        <Btn size="sm" variant="danger" icon={<XCircle size={13} />} onClick={() => setCancelling(s)}>
                          Cancel
                        </Btn>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {history.length > 0 && (
            <>
              <h3 className="eyebrow mb-2 mt-5">History</h3>
              <ul className="divide-y divide-rule text-[13px]">
                {history.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <span className="font-semibold text-ink">
                      {s.planName} <span className="font-normal text-ink-faint">· {AUDIENCE_LABEL[s.audience]} · {periodLabel(s.billingPeriod)}</span>
                    </span>
                    <span className="tnum text-ink-soft">
                      {formatDate(s.startsAt)} – {formatDate(s.endedAt ?? s.endsAt)} · {s.endReason ? END_REASON_LABEL[s.endReason] : "Ended"} · {SOURCE_LABEL[s.source] ?? s.source}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[15px] font-bold text-ink">Joining fee</h2>
            <p className="mt-1.5 text-[13.5px] text-ink-soft">
              {account?.joiningFeeWaivedAt
                ? `Waived ${formatDate(account.joiningFeeWaivedAt)}${account.joiningFeeWaiveReason ? `: ${account.joiningFeeWaiveReason}` : ""}`
                : account?.joiningFeePaidAt && !account.joiningFeeRefundedAt
                  ? `Paid ${formatDate(account.joiningFeePaidAt)}`
                  : account?.joiningFeeRefundedAt
                    ? `Refunded ${formatDate(account.joiningFeeRefundedAt)}; due again with the next plan`
                    : "Not paid yet; due with their first paid plan"}
            </p>
            {canEdit && feeDue && (
              <Btn size="sm" variant="secondary" className="mt-3" onClick={() => setWaiving(true)}>
                Waive joining fee
              </Btn>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="text-[15px] font-bold text-ink">Usage this month</h2>
            {!Object.keys(detail.usageThisMonth).length ? (
              <p className="mt-1.5 text-[13.5px] text-ink-soft">Nothing counted this month.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-[13px]">
                {Object.entries(detail.usageThisMonth).map(([k, u]) => (
                  <li key={k} className="flex justify-between gap-3">
                    <span className="text-ink-soft">{LIMIT_LABELS[k as keyof typeof LIMIT_LABELS] ? limitName(k) : k}</span>
                    <span className="tnum font-semibold text-ink">
                      {formatNumber(u.counted)}
                      {u.exempt > 0 && <span className="font-normal text-ink-faint"> +{formatNumber(u.exempt)} not counted</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[11.5px] text-ink-faint">Requests and quotes only; listings are counted live.</p>
          </Card>
        </div>
      </div>

      <h2 className="mb-2 mt-8 text-[15px] font-bold text-ink">Payments and refunds</h2>
      {!detail.payments.length ? (
        <Card>
          <EmptyState icon={<Receipt size={20} />} title="No payments">Payments, bank-transfer grants and refunds appear here.</EmptyState>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-3 py-3">What</th>
                  <th className="px-3 py-3">Via</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3">Receipt</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {detail.payments.map((p) => {
                  const refund = p.kind === "refund";
                  const number = receiptFor(p.id);
                  const left = refund ? null : refundableOf(p, detail.payments);
                  const refundable = !!left && left.plan + left.joiningFee > 0;
                  return (
                    <tr key={p.id} className="align-top">
                      <td className="tnum px-5 py-3 text-ink-soft">{formatDate(p.createdAt, true)}</td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-ink">{refund ? `Refund${planNameFor(p) ? `: ${planNameFor(p)}` : ""}` : planNameFor(p) ?? "Payment"}</p>
                        <p className="tnum text-[12px] text-ink-soft">
                          {[
                            Number(p.planAmount) ? `Plan ${money(p.planAmount, p.currency)}` : null,
                            Number(p.creditAmount) ? `Credit −${money(p.creditAmount, p.currency)}` : null,
                            Number(p.joiningFeeAmount) ? `Joining fee ${money(p.joiningFeeAmount, p.currency)}` : null,
                            Number(p.vatAmount) ? `VAT ${money(p.vatAmount, p.currency)}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {p.statusNote === "duplicate_joining_fee" && <Pill tone="orange" className="mt-1">Joining fee paid twice{p.flagResolvedAt ? " · dealt with" : ""}</Pill>}
                        {!refund && left && left.refunds.length > 0 && <p className="mt-0.5 text-[12px] text-attention-deep">Partly refunded; {money(left.total, p.currency)} left</p>}
                      </td>
                      <td className="px-3 py-3 text-ink-soft">
                        {SOURCE_LABEL[p.provider] ?? p.provider}
                        {p.providerReference && <span className="block max-w-[180px] truncate font-mono text-[11.5px] text-ink-faint" title={p.providerReference}>{p.providerReference}</span>}
                      </td>
                      <td className={`tnum px-3 py-3 text-right font-semibold ${refund ? "text-danger-deep" : "text-ink"}`}>
                        {refund ? "−" : ""}
                        {money(p.total, p.currency)}
                      </td>
                      <td className="px-3 py-3">
                        {number ? (
                          <button type="button" onClick={() => setReceipt(number)} className="cursor-pointer font-mono text-[12.5px] font-semibold text-brand-900 hover:underline">
                            {number}
                          </button>
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {canEdit && refundable && (
                          <Btn size="sm" variant="secondary" icon={<RotateCcw size={13} />} onClick={() => setRefunding(p)}>
                            Refund
                          </Btn>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {detail.checkouts.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 text-[15px] font-bold text-ink">Recent checkouts</h2>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                    <th className="px-5 py-2.5">Started</th>
                    <th className="px-3 py-2.5">Reference</th>
                    <th className="px-3 py-2.5">Kind</th>
                    <th className="px-3 py-2.5">Via</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {detail.checkouts.map((c) => (
                    <tr key={c.id}>
                      <td className="tnum px-5 py-2.5 text-ink-soft">{formatDate(c.createdAt, true)}</td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-ink-soft">{c.reference}</td>
                      <td className="px-3 py-2.5 text-ink-soft"><span className="capitalize">{c.kind}</span> · {periodLabel(c.billingPeriod)}</td>
                      <td className="px-3 py-2.5 text-ink-soft">{SOURCE_LABEL[c.provider] ?? c.provider}{c.payCurrency !== c.currency ? ` (${c.payCurrency})` : ""}</td>
                      <td className="tnum px-3 py-2.5 text-right text-ink">{money(c.total, c.currency)}</td>
                      <td className="px-3 py-2.5">
                        <Pill tone={c.status === "paid" ? "green" : ["mismatch", "blocked", "review"].includes(c.status) ? "red" : "gray"}>{CHECKOUT_STATUS_LABEL[c.status] ?? c.status}</Pill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <h2 className="mb-2 mt-8 text-[15px] font-bold text-ink">Staff changes for this member</h2>
      <AuditLog plans={catalog?.plans ?? []} memberId={member.id} compact />

      <GrantDialog open={granting} detail={detail} onClose={() => setGranting(false)} />
      <WaiveFeeDialog open={waiving} userId={member.id} name={name} onClose={() => setWaiving(false)} />
      <ExtendDialog sub={extending} onClose={() => setExtending(null)} />
      <CancelDialog sub={cancelling} onClose={() => setCancelling(null)} />
      <RefundDialog
        payment={refunding}
        payments={detail.payments}
        sub={refunding ? subFor(refunding) : null}
        planName={refunding ? planNameFor(refunding) : null}
        receiptNumber={refunding ? receiptFor(refunding.id) : null}
        onClose={() => setRefunding(null)}
      />
      <ReceiptModal number={receipt} onClose={() => setReceipt(null)} />
    </>
  );
}
