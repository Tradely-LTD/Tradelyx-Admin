import { useState } from "react";
import Pagination from "rc-pagination";
import {
  Award,
  BadgeCheck,
  Banknote,
  Bell,
  ClipboardCheck,
  Contact,
  Edit3,
  Eye,
  EyeOff,
  FileX,
  Gavel,
  History,
  KeyRound,
  ListMinus,
  ListPlus,
  MapPin,
  Megaphone,
  MessageSquare,
  Package,
  PhoneOff,
  Power,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldBan,
  ShieldX,
  Store,
  Trash2,
  SearchX,
  SlidersHorizontal,
  Undo2,
  UserCog,
  XCircle,
} from "lucide-react";

import { StaffAction, useGetActivityQuery } from "./activity-api";
import { useUserSlice } from "@/pages/auth/authSlice";
import { canManageOutreach, canReviewConversations, useGetMyAccessQuery } from "@/pages/staff/staff-api";
import { useGetConversationReviewSummaryQuery } from "@/pages/conversations/conversations-api";
import { reasonLabel as leadRejectReason } from "@/pages/lead-review/labels";
import { Card, EmptyState, PageHeader, Skeleton, formatDate, initials } from "@/common/ui/kit";

/**
 * Everything staff have done, newest first: what, to whom, by whom, when.
 * Filled by the backend at the moment each action succeeds, so it can't
 * drift from what actually happened.
 */

const FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Everything" },
  { value: "product.", label: "Products" },
  { value: "sell_offer.", label: "Sell offers" },
  { value: "kyc.", label: "ID verification" },
  { value: "certification.", label: "Certificates" },
  { value: "user.", label: "User edits" },
  { value: "seller_profile.", label: "Seller profiles" },
  { value: "campaign.", label: "Outreach" },
  { value: "notification.", label: "Push notifications" },
  { value: "request.", label: "Buyer requests" },
  { value: "agent.", label: "Agents" },
  { value: "dispute.", label: "Disputes" },
  { value: "lead_review.", label: "Lead review" },
];

/**
 * Automated contact (the outreach compliance gate). The backend hides every
 * outreach. row from staff who can't manage it, so the filter (and its icons)
 * are offered only to those who can: anyone else would get an empty page.
 */
const OUTREACH_FILTER = { value: "outreach.", label: "Automated contact" };

/**
 * Prefix match: conversation.viewed / .view_refused / .contact_revealed and
 * conversation_item.reviewed. Offered only while conversation review answers
 * (its summary loads), so with the feature switched off there is no trace.
 */
const CONVERSATION_FILTER = { value: "conversation", label: "Conversation review" };

const ICON: Record<string, { icon: typeof History; tone: string }> = {
  "product.verified": { icon: BadgeCheck, tone: "bg-brand-50 text-brand-900" },
  "product.unverified": { icon: ShieldX, tone: "bg-attention-soft text-attention-deep" },
  "product.edited": { icon: Edit3, tone: "bg-paper-deep text-ink-soft" },
  "product.deleted": { icon: Trash2, tone: "bg-danger-soft text-danger-deep" },
  "product.created_for_seller": { icon: Package, tone: "bg-brand-50 text-brand-900" },
  "sell_offer.edited": { icon: Edit3, tone: "bg-paper-deep text-ink-soft" },
  "sell_offer.deleted": { icon: Trash2, tone: "bg-danger-soft text-danger-deep" },
  "kyc.approved": { icon: ShieldCheck, tone: "bg-brand-50 text-brand-900" },
  "kyc.rejected": { icon: ShieldX, tone: "bg-danger-soft text-danger-deep" },
  "certification.verified": { icon: Award, tone: "bg-brand-50 text-brand-900" },
  "certification.unverified": { icon: Award, tone: "bg-attention-soft text-attention-deep" },
  "user.edited": { icon: UserCog, tone: "bg-sky-50 text-sky-800" },
  "seller_profile.edited": { icon: Store, tone: "bg-sky-50 text-sky-800" },
  "campaign.sent": { icon: Megaphone, tone: "bg-brand-50 text-brand-900" },
  "notification.broadcast": { icon: Bell, tone: "bg-brand-50 text-brand-900" },
  "chat.reminded": { icon: Bell, tone: "bg-sky-50 text-sky-800" },
  "bank_account.reminded": { icon: Bell, tone: "bg-sky-50 text-sky-800" },
  "request.closed": { icon: FileX, tone: "bg-danger-soft text-danger-deep" },
  "agent.approved": { icon: ShieldCheck, tone: "bg-brand-50 text-brand-900" },
  "agent.paid": { icon: Bell, tone: "bg-brand-50 text-brand-900" },
  "agent.suspended": { icon: ShieldX, tone: "bg-attention-soft text-attention-deep" },
  "agent.rejected": { icon: ShieldX, tone: "bg-paper-deep text-ink-soft" },
  "agent.commission_reversed": { icon: Trash2, tone: "bg-danger-soft text-danger-deep" },
  "agent.person_linked": { icon: UserCog, tone: "bg-sky-50 text-sky-800" },
  "agent.rate_changed": { icon: Edit3, tone: "bg-paper-deep text-ink-soft" },
  "dispute.review_started": { icon: PlayCircle, tone: "bg-sky-50 text-sky-800" },
  "dispute.decided": { icon: Gavel, tone: "bg-brand-50 text-brand-900" },
  "dispute.decision_changed": { icon: RotateCcw, tone: "bg-attention-soft text-attention-deep" },
  "dispute.payout_started": { icon: Banknote, tone: "bg-brand-50 text-brand-900" },
  "dispute.payout_retried": { icon: RefreshCw, tone: "bg-attention-soft text-attention-deep" },
  "dispute.refund_completed": { icon: Undo2, tone: "bg-brand-50 text-brand-900" },
  "dispute.note_added": { icon: MessageSquare, tone: "bg-paper-deep text-ink-soft" },
  "conversation.viewed": { icon: Eye, tone: "bg-sky-50 text-sky-800" },
  "conversation.view_refused": { icon: EyeOff, tone: "bg-danger-soft text-danger-deep" },
  "conversation.contact_revealed": { icon: Contact, tone: "bg-attention-soft text-attention-deep" },
  "conversation_item.reviewed": { icon: ClipboardCheck, tone: "bg-brand-50 text-brand-900" },
  "lead_review.access_granted": { icon: KeyRound, tone: "bg-brand-50 text-brand-900" },
  "lead_review.access_removed": { icon: KeyRound, tone: "bg-danger-soft text-danger-deep" },
  "lead_review.fetch_started": { icon: MapPin, tone: "bg-sky-50 text-sky-800" },
  "lead_review.fetch_finished": { icon: MapPin, tone: "bg-brand-50 text-brand-900" },
  "lead_review.fetch_blocked": { icon: SearchX, tone: "bg-attention-soft text-attention-deep" },
  "lead_review.approved": { icon: BadgeCheck, tone: "bg-brand-50 text-brand-900" },
  "lead_review.rejected": { icon: XCircle, tone: "bg-danger-soft text-danger-deep" },
  "lead_review.undone": { icon: Undo2, tone: "bg-attention-soft text-attention-deep" },
  "lead_review.restored": { icon: RotateCcw, tone: "bg-sky-50 text-sky-800" },
  "lead_review.rule_added": { icon: ListPlus, tone: "bg-paper-deep text-ink-soft" },
  "lead_review.rule_removed": { icon: ListMinus, tone: "bg-paper-deep text-ink-soft" },
  "lead_review.threshold_changed": { icon: SlidersHorizontal, tone: "bg-paper-deep text-ink-soft" },
};

/** Icons for outreach. rows, used only for staff who can manage automated contact */
const OUTREACH_ICON: Record<string, { icon: typeof History; tone: string }> = {
  "outreach.settings_changed": { icon: SlidersHorizontal, tone: "bg-paper-deep text-ink-soft" },
  "outreach.channel_changed": { icon: Power, tone: "bg-attention-soft text-attention-deep" },
  "outreach.campaign_changed": { icon: Megaphone, tone: "bg-sky-50 text-sky-800" },
  "outreach.dnc_added": { icon: ShieldBan, tone: "bg-danger-soft text-danger-deep" },
  "outreach.dnc_removed": { icon: PhoneOff, tone: "bg-brand-50 text-brand-900" },
};

/** Why a conversation view was refused (details.reason), in words */
const REFUSAL_REASON: Record<string, string> = {
  no_basis: "No dispute, report or flag links this conversation",
  participant: "The staff member is in this conversation",
};

/** Conversation entries carry ids and reasons only (never message text); show the reason in words. */
const reasonOf = (a: StaffAction) => {
  // Removing a do-not-contact entry carries a note (masked by the server), not a reason
  if (a.action === "outreach.dnc_removed") return typeof a.details?.note === "string" ? `"${a.details.note}"` : null;
  const reason = typeof a.details?.reason === "string" ? a.details.reason : null;
  if (!reason) return null;
  // Lead review rejections carry a reason key (and the note for "Other")
  if (a.action.startsWith("lead_review.")) {
    const note = typeof a.details?.note === "string" ? ` · "${a.details.note}"` : "";
    return `${leadRejectReason(reason)}${a.details?.auto === true ? " (found at approval)" : ""}${note}`;
  }
  return a.action === "conversation.view_refused" ? REFUSAL_REASON[reason] ?? reason : `"${reason}"`;
};

export default function ActivityPage() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const { loginResponse } = useUserSlice();
  const role = loginResponse?.user?.roles ?? null;
  const { data: access } = useGetMyAccessQuery(undefined, { skip: role !== "admin" });
  const { isSuccess: reviewOn } = useGetConversationReviewSummaryQuery(undefined, { skip: !canReviewConversations(role, access) });
  const outreach = canManageOutreach(role, access);
  const filters = [...FILTERS, ...(outreach ? [OUTREACH_FILTER] : []), ...(reviewOn ? [CONVERSATION_FILTER] : [])];
  // Losing the section (or access still loading) mustn't leave a hidden filter selected
  const activeAction = action === OUTREACH_FILTER.value && !outreach ? "" : action;
  const { data, isLoading, isFetching } = useGetActivityQuery({ page, limit: 25, action: activeAction || undefined });

  return (
    <>
      <PageHeader
        title="Activity"
        description="What staff have done, to whom and when: verifications, approvals, edits, removals and messages sent. Recorded automatically; nobody can edit it."
      />

      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter by kind">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => {
              setAction(f.value);
              setPage(1);
            }}
            aria-pressed={activeAction === f.value}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
              activeAction === f.value ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card className={`overflow-hidden transition-opacity ${isFetching && !isLoading ? "opacity-60" : ""}`}>
        {isLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : !data?.data.length ? (
          <EmptyState icon={<History size={20} />} title="Nothing recorded yet">
            Actions appear here as staff verify, approve, edit or send things.
          </EmptyState>
        ) : (
          <ol className="divide-y divide-rule">
            {data.data.map((a) => (
              <ActivityRow key={a.id} a={a} outreach={outreach} />
            ))}
          </ol>
        )}
        {(data?.pagination.totalPages ?? 0) > 1 && (
          <div className="flex justify-end border-t border-rule px-5 py-3">
            <Pagination current={page} total={data!.pagination.total} pageSize={25} onChange={setPage} />
          </div>
        )}
      </Card>
    </>
  );
}

/** `summary` is shown as the server wrote it (outreach summaries are already masked, never uuids); nothing re-formats it. */
export function ActivityRow({ a, compact, outreach = false }: { a: StaffAction; compact?: boolean; outreach?: boolean }) {
  const meta = ICON[a.action] ?? (outreach ? OUTREACH_ICON[a.action] : undefined) ?? { icon: History, tone: "bg-paper-deep text-ink-soft" };
  const reason = reasonOf(a);
  return (
    <li className={`flex items-start gap-3.5 ${compact ? "py-2.5" : "px-5 py-3.5"}`}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${meta.tone}`}>
        <meta.icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium text-ink">{a.summary}</p>
        {reason && <p className={`mt-0.5 text-[12.5px] ${a.action === "conversation.view_refused" ? "text-danger-deep" : "text-ink-soft"}`}>{reason}</p>}
        <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-faint">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-paper-deep text-[8px] font-bold text-ink-soft">
            {initials(a.actorName?.split(" ")[0], a.actorName?.split(" ")[1])}
          </span>
          {a.actorName ?? "Staff"} · {formatDate(a.createdAt, true)}
        </p>
      </div>
    </li>
  );
}
