import { AlertCircle, Mail, MessageCircle, Phone, Receipt } from "lucide-react";

import { Btn, Card, Drawer, EmptyState, Pill, Skeleton, Tone, formatDate, formatNumber } from "@/common/ui/kit";
import { money as fullMoney } from "@/pages/orders/labels";
import { CONTACT_HIDDEN } from "@/pages/attention/parts";
import { whatsappNumber } from "@/pages/products/components/whatsapp-nudge";
import { QuoteStatus, StaffQuote, StaffQuoteVersion, StaffRequest, useGetRequestQuotesQuery } from "./requests-api";

/**
 * Every quote on a buyer's request, for staff: the same figures and status
 * the buyer sees, anything that stops the buyer paying, and the seller's
 * phone and email to sort it out. Read-only.
 *
 * Each quote reads in the order staff work: who sent it, the price, what is
 * wrong, how to reach them, then the terms.
 */

/** Round amounts drop the dead ".00", as on the buyer's page. */
const money = (amount: number | null, currency: string | null) => fullMoney(amount, currency).replace(/[.,]00(?=\D*$)/, "");

const STATUS: Record<QuoteStatus, { label: string; tone: Tone }> = {
  payable: { label: "Waiting for the buyer", tone: "blue" },
  locked: { label: "Payment started", tone: "blue" },
  awarded: { label: "Paid", tone: "green" },
  expired: { label: "Expired", tone: "orange" },
  needs_revision: { label: "Needs revision", tone: "orange" },
  unpriced: { label: "No usable price", tone: "red" },
  closed: { label: "Request closed", tone: "gray" },
};

/** What is wrong with a quote, in words staff can repeat to the seller. */
function problemsWith(q: StaffQuote): string[] {
  // Paid, being paid or closed: nothing left for the seller to fix
  if (["awarded", "locked", "closed"].includes(q.status)) return [];
  const out: string[] = [];
  if (q.status === "unpriced") out.push("The price can't be read as an amount, so the buyer can't pay it.");
  if (q.status === "needs_revision") out.push("The quantity or unit doesn't match the request. The seller needs to revise the quote.");
  if (q.status === "expired") out.push(`The quote expired on ${formatDate(q.current.validUntil)}. The seller needs to send a new version.`);
  if (q.status === "payable" && !q.fitsRemaining) out.push("The quantity is more than what is left on the request.");
  if (!q.paymentAvailable) out.push(q.paymentUnavailableMessage ? `The buyer can't pay this quote yet. They are told: “${q.paymentUnavailableMessage}”` : "The buyer has no way to pay this quote.");
  if (q.current.differsFromRequest) out.push("The Incoterm is not the one the buyer asked for.");
  if (q.deliveryUnspecified) out.push("The quote doesn't say who pays for delivery.");
  return out;
}

/** Payment terms are saved as codes; "72" means full payment, not 72 days (same table as tradely-web lib/status.ts). */
const PAYMENT_TERMS: Record<string, string> = {
  "72": "Full payment, escrow protected",
  full_payment: "Full payment, escrow protected",
  "Full Payment": "Full payment, escrow protected",
  quote_only: "Quote only",
  partial_payment: "Partial payment",
  installment: "Installment",
};
const paymentTermsOf = (terms: string | null) => (terms ? PAYMENT_TERMS[terms] ?? terms : "Not given");

const quantityOf = (v: StaffQuoteVersion) =>
  v.quantity != null ? `${formatNumber(v.quantity)} ${v.unit ?? ""}`.trim() : [v.legacyQuantity, v.unit].filter(Boolean).join(" ") || "Not given";

const deliveryOf = (v: StaffQuoteVersion) =>
  v.incoterm ??
  (v.deliveryTerm === "included"
    ? "Included in the price"
    : v.deliveryTerm === "excluded"
      ? "Not included"
      : v.deliveryTerm === "separate_fee"
        ? `${money(v.deliveryFee, v.currency)} extra`
        : "Not given");

const NOTE_PREVIEW = 160;

/** The seller's own words; a long sign-off folds away. */
function Note({ label, text }: { label: string; text: string }) {
  const clean = text.trim();
  const body = "whitespace-pre-line break-words text-[13px] leading-relaxed text-ink-soft";
  const cut = clean.lastIndexOf(" ", NOTE_PREVIEW);
  return (
    <div>
      <p className="mb-1 text-[12px] text-ink-soft">{label}</p>
      {clean.length <= NOTE_PREVIEW + 50 ? (
        <p className={body}>{clean}</p>
      ) : (
        <details className="group">
          <summary className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${body}`}>
            <span className="group-open:hidden">
              {clean.slice(0, cut > 0 ? cut : NOTE_PREVIEW)}… <span className="whitespace-nowrap font-semibold text-brand-900">Read more</span>
            </span>
            <span className="hidden font-semibold text-brand-900 group-open:inline">Show less</span>
          </summary>
          <p className={`mt-1.5 ${body}`}>{clean}</p>
        </details>
      )}
    </div>
  );
}

/** A contact action: a real link the size of a button, never a button inside a link. */
const contactLink =
  "inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-[13px] font-semibold text-ink ring-1 ring-inset ring-rule transition-colors hover:bg-paper hover:ring-ink-faint/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-900";

/** What the drawer needs to know about the request; any page with a quote can open it */
export type QuotedRequest = Pick<StaffRequest, "id" | "title" | "quantity" | "unit"> & Partial<Pick<StaffRequest, "productName" | "buyerName" | "buyerEmail">>;

function QuoteCard({ quote: q, request }: { quote: StaffQuote; request: QuotedRequest }) {
  const v = q.current;
  const problems = problemsWith(q);
  const status = STATUS[q.status] ?? { label: q.status, tone: "gray" as Tone };
  const product = request.title || request.productName || "a buyer's request";
  const greeting = `Hello ${q.seller.name}, this is the TradelyX team about your quote on "${product}".`;
  const { phone, email } = q.seller;
  const facts: { label: string; value: string }[] = [
    { label: "Quantity", value: quantityOf(v) },
    { label: "Delivery", value: deliveryOf(v) },
    { label: "Valid until", value: v.validUntil ? formatDate(v.validUntil) : "No end date" },
    { label: "Payment terms", value: paymentTermsOf(v.paymentTerms) },
    { label: "Inspection", value: v.inspectionWindowDays != null ? `${v.inspectionWindowDays} ${v.inspectionWindowDays === 1 ? "day" : "days"}` : v.legacyInspectionPeriod || "Not given" },
    { label: "Price of the goods", value: v.goodsPrice != null ? money(v.goodsPrice, v.currency) : "Not readable" },
  ];

  return (
    <Card className="overflow-hidden">
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words text-[15px] font-bold leading-snug text-ink">{q.seller.companyName || q.seller.name}</p>
            <p className="mt-0.5 break-words text-[12.5px] leading-relaxed text-ink-soft">
              {[
                q.seller.companyName ? q.seller.name : null,
                q.seller.location,
                q.seller.rating.average != null ? `Rated ${q.seller.rating.average} (${q.seller.rating.count})` : null,
              ].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Pill tone={q.seller.verified ? "green" : "orange"} className="shrink-0">{q.seller.verified ? "Verified" : "Not verified"}</Pill>
        </div>

        <div className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="min-w-0">
            <p className="text-[12px] text-ink-soft">Buyer pays</p>
            <p className="tnum mt-0.5 break-words text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">
              {v.money ? money(v.money.amountCharged, v.currency) : "No usable price"}
            </p>
            {v.money && (
              <p className="tnum mt-1 text-[12.5px] leading-relaxed text-ink-soft">
                Seller receives {money(v.money.sellerReceives, v.currency)}
                {v.money.platformFee > 0 ? ` · fee ${money(v.money.platformFee, v.currency)}, paid by the ${v.feePayer}` : ""}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 sm:justify-end sm:pb-0.5">
            {q.lowestInCurrency && <Pill tone="green">Lowest price</Pill>}
            <Pill tone={status.tone}>{status.label}</Pill>
          </div>
        </div>

        {problems.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-attention-soft px-3 py-2.5 text-[13px] leading-relaxed text-attention-deep">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
            <ul className="min-w-0 space-y-1">{problems.map((p) => <li key={p} className="break-words">{p}</li>)}</ul>
          </div>
        )}

        {phone || email ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
            {phone && (
              <>
                <a href={`tel:${phone}`} className={`${contactLink} col-span-2 sm:col-span-1`}>
                  <Phone size={15} className="shrink-0" aria-hidden /> <span className="tnum truncate">{phone}</span>
                </a>
                <a href={`https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(greeting)}`} target="_blank" rel="noreferrer" className={`${contactLink} ${email ? "" : "col-span-2 sm:col-span-1"}`}>
                  <MessageCircle size={15} className="shrink-0" aria-hidden /> WhatsApp
                </a>
              </>
            )}
            {email && (
              <a
                href={`mailto:${email}?subject=${encodeURIComponent(`Your quote on "${product}"`)}&body=${encodeURIComponent(`${greeting}\n\n`)}`}
                title={email}
                className={`${contactLink} ${phone ? "" : "col-span-2 sm:col-span-3"}`}
              >
                <Mail size={15} className="shrink-0" aria-hidden /> <span className="truncate">{phone ? "Email" : email}</span>
              </a>
            )}
          </div>
        ) : (
          <p className="mt-4 text-[13px] text-ink-soft">{q.seller.contactHidden ? CONTACT_HIDDEN : "This seller has no phone or email on file."}</p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-rule px-5 py-4 sm:grid-cols-3">
        {facts.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-[12px] text-ink-soft">{label}</dt>
            <dd className="tnum mt-0.5 break-words text-[13.5px] font-semibold leading-snug text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      {(v.note || v.paymentNotes) && (
        <div className="space-y-3 border-t border-rule px-5 py-4">
          {v.note && <Note label="Seller's note" text={v.note} />}
          {v.paymentNotes && <Note label="Payment notes" text={v.paymentNotes} />}
        </div>
      )}

      <div className="border-t border-rule bg-paper px-5 py-3 text-[12.5px] text-ink-soft">
        <p>{q.revised ? `Version ${v.versionNumber}, sent` : "Sent"} {formatDate(v.createdAt, true)}</p>
        {q.versions.length > 1 && (
          <details className="mt-1.5">
            <summary className="cursor-pointer font-semibold text-ink">Earlier versions</summary>
            <ul className="mt-2 space-y-2">
              {q.versions.slice(1).map((old) => (
                <li key={old.id} className="tnum flex items-baseline justify-between gap-4">
                  <span className="min-w-0">Version {old.versionNumber} · {formatDate(old.createdAt)} · {quantityOf(old)}</span>
                  <span className="shrink-0 font-semibold text-ink">{old.money ? money(old.money.amountCharged, old.currency) : "No usable price"}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Card>
  );
}

export default function QuotesDrawer({ request, onClose }: { request: QuotedRequest | null; onClose: () => void }) {
  const { currentData, isError, isFetching, refetch } = useGetRequestQuotesQuery({ id: request?.id ?? "" }, { skip: !request, refetchOnMountOrArgChange: true });
  const quotes = currentData?.data.quotes;
  if (!request) return null;

  const wanted = request.quantity ? `${formatNumber(Number(request.quantity))} ${request.unit ?? ""}`.trim() : null;
  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-[640px]"
      title="Quotes received"
      subtitle={
        <>
          <span className="block break-words font-semibold text-ink">{request.title || request.productName || "Untitled request"}</span>
          <span className="block break-words">{[wanted ? `${wanted} wanted` : null, request.buyerName || request.buyerEmail].filter(Boolean).join(" · ")}</span>
        </>
      }
    >
      {isError ? (
        <EmptyState icon={<Receipt size={20} />} title="Could not load the quotes">
          <div className="mt-3"><Btn size="sm" variant="secondary" loading={isFetching} onClick={() => refetch()}>Try again</Btn></div>
        </EmptyState>
      ) : !quotes ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-72" />)}</div>
      ) : !quotes.length ? (
        <EmptyState icon={<Receipt size={20} />} title="No quotes yet" />
      ) : (
        <div className="space-y-4">{quotes.map((q) => <QuoteCard key={q.replyId} quote={q} request={request} />)}</div>
      )}
    </Drawer>
  );
}
