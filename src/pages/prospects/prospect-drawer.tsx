import { useEffect, useRef, useState } from "react";
import { Ban, Instagram, Mail, MessageCircle, MessageSquareReply, StickyNote, Send, Undo2 } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Drawer, EmptyState, Pill, Skeleton, formatDate } from "@/common/ui/kit";
import ExpleeConversation, { NotInterestedNotice, TradelyxEmail } from "./explee-conversation";
import { emailSubject, firstMessage, waNumber } from "./messages";
import { BUSINESS_TYPES, COUNTRIES, REPLY_KIND, countryName, errorText } from "./options";
import {
  Channel,
  EmailReply,
  MANUAL_SOURCES,
  ProspectDetail,
  ProspectEvent,
  SOURCES,
  useAddProspectEventMutation,
  useEditProspectMutation,
  useGetProspectQuery,
  useMarkContactedMutation,
  useMarkRepliesSeenMutation,
  useSendBackReplyMutation,
  useUpdateProspectMutation,
} from "./prospects-api";
import { ReplyAttachments, ReplyLabels, ReplyText } from "./reply-entry";
import { useProspectAccess } from "./use-prospect-access";

/**
 * One prospect: fix their details, send a message you can edit first, log
 * what they reply (and who answered), and see everything that happened.
 * Email replies arrive in the history on their own; opening a prospect as
 * someone who can edit it clears its "New reply" marker.
 * Hot leads from Explee show their email conversation instead of the
 * prepared first message: they've already been written to.
 */

const field = "w-full rounded-lg border-0 bg-white px-3 text-[13.5px] text-ink shadow-sm ring-1 ring-inset ring-rule focus:outline-none focus:ring-2 focus:ring-brand-900";
const CHANNEL_LABEL: Record<string, string> = { instagram: "Instagram", whatsapp: "WhatsApp", email: "Email", call: "Call", explee: "Explee email" };

export default function ProspectDrawer({ id, initialChannel, onClose }: { id: string; initialChannel?: Channel; onClose: () => void }) {
  const { data: p, isLoading, isError, error, refetch, fulfilledTimeStamp } = useGetProspectQuery(id);
  const newReplies = useMarkSeen(id, p, fulfilledTimeStamp);
  const status = (error as { status?: number } | undefined)?.status;
  return (
    <Drawer open onClose={onClose} title={p ? <span className="flex flex-wrap items-center gap-2"><bdi>{p.businessName}</bdi>{newReplies.length > 0 && <Pill tone="orange" dot className="leading-[18px]">New reply</Pill>}</span> : "Prospect"} subtitle={p ? [p.country && countryName(p.country), p.city, p.kind === "buyer" ? "Buyer" : "Seller", p.assigneeName && `with ${p.assigneeName}`].filter(Boolean).join(" · ") : undefined} width="max-w-[600px]">
      {isError && !p ? (
        // Opened from elsewhere (e.g. Lead review): it may be gone or assigned to someone else
        <EmptyState title={status === 404 || status === 403 ? "This prospect isn't available" : "Couldn't load this prospect"}>
          {status === 404 || status === 403 ? (
            "It was removed, or it's assigned to someone else."
          ) : (
            <button type="button" onClick={() => refetch()} className="cursor-pointer font-semibold text-brand-900 hover:underline">
              Try again
            </button>
          )}
        </EmptyState>
      ) : isLoading || !p ? (
        <Skeleton className="h-64" />
      ) : (
        <Body key={p.id} p={p} initialChannel={initialChannel} newReplies={newReplies} />
      )}
    </Drawer>
  );
}

/**
 * Tell the server the new replies were seen: once per opening, and only for
 * someone who can edit. It waits for an answer fetched after opening, because
 * a cached one may not know the latest reply. Returns the replies to mark as
 * new, which stay marked until the panel closes.
 */
function useMarkSeen(id: string, p: ProspectDetail | undefined, fetchedAt: number | undefined) {
  const { canEdit } = useProspectAccess();
  const [openedAt] = useState(() => Date.now());
  const [cleared, setCleared] = useState<string[]>([]);
  const done = useRef(false);
  const [markSeen] = useMarkRepliesSeenMutation();
  const unseen = p?.unseenReplyIds;

  useEffect(() => {
    if (done.current || !canEdit || !unseen || !fetchedAt || fetchedAt < openedAt) return;
    done.current = true;
    if (!unseen.length) return;
    setCleared(unseen);
    markSeen({ id, replyIds: unseen })
      .unwrap()
      .catch((err) => toast.error(errorText(err, "This prospect will keep its New reply marker: it couldn't be cleared."), { position: "top-right" }));
  }, [id, canEdit, unseen, fetchedAt, openedAt, markSeen]);

  // One sent back to Unmatched is no longer theirs
  const here = cleared.filter((replyId) => p?.events.some((e) => e.reply?.id === replyId));
  return [...new Set([...here, ...(unseen ?? [])])];
}

function Body({ p, initialChannel, newReplies }: { p: ProspectDetail; initialChannel?: Channel; newReplies: string[] }) {
  const { features } = useProspectAccess();
  const historyRef = useRef<HTMLElement>(null);
  const channels = (["instagram", "whatsapp", "email"] as Channel[]).filter((c) => (c === "instagram" ? p.instagram : c === "whatsapp" ? p.phone : p.email));
  const [channel, setChannel] = useState<Channel | null>(initialChannel && channels.includes(initialChannel) ? initialChannel : channels[0] ?? null);
  const [message, setMessage] = useState(() => (channel ? firstMessage(p, channel) : ""));
  // Only a channel switch replaces the text; saving a reply or details keeps what was typed
  const pickChannel = (c: Channel) => {
    setChannel(c);
    setMessage(firstMessage(p, c));
  };

  const [markContacted] = useMarkContactedMutation();
  const send = async () => {
    if (!channel) return;
    const record = () => markContacted({ id: p.id, via: channel, message }).unwrap();
    try {
      if (channel === "email" && features) {
        // Asked first: the answer may be that they were just marked Not interested
        await record();
        window.location.href = mailto();
        return;
      }
      if (channel === "instagram") {
        await navigator.clipboard.writeText(message).catch(() => undefined);
        toast.success("Message copied. Paste it in the Instagram chat that just opened.", { position: "top-right" });
        window.open(`https://ig.me/m/${p.instagram}`, "_blank", "noopener");
      } else if (channel === "whatsapp") {
        window.open(`https://wa.me/${waNumber(p.phone!)}?text=${encodeURIComponent(message)}`, "_blank", "noopener");
      } else {
        window.location.href = mailto();
      }
      await record();
    } catch (err) {
      toast.error(errorText(err, "This contact wasn't saved in the history."), { position: "top-right" });
    }
  };
  const mailto = () => `mailto:${p.email}?subject=${encodeURIComponent(emailSubject(p))}&body=${encodeURIComponent(message)}`;

  const done = p.status === "signed_up" || p.status === "already_user";

  return (
    <div className="space-y-7">
      {newReplies.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-attention-soft px-3 py-2.5 text-[13px] text-attention-deep">
          <span className="font-semibold">{newReplies.length === 1 ? "They sent a new email reply." : `They sent ${newReplies.length} new email replies.`}</span>
          <button
            type="button"
            onClick={() => {
              historyRef.current?.scrollIntoView({ block: "start" });
              historyRef.current?.focus({ preventScroll: true });
            }}
            className="cursor-pointer font-semibold underline underline-offset-2"
          >
            {newReplies.length === 1 ? "Read it in History" : "Read them in History"}
          </button>
        </div>
      )}
      {/* Re-mounts when saved details change, so the form shows what's stored */}
      <Details key={[p.businessName, p.contactName, p.instagram, p.phone, p.email, p.product, p.location, p.kind, p.source, p.country, p.countrySource, p.city, p.businessType].join("|")} p={p} />

      {p.explee && <ExpleeConversation p={p} />}

      {!done && !p.explee && (
        <section>
          <h3 className="mb-2 text-[14px] font-bold text-ink">Send a message</h3>
          {!channels.length ? (
            <p className="text-[13px] text-ink-faint">Add their Instagram, phone or email above to contact them.</p>
          ) : (
            <>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {channels.map((c) => (
                  <button key={c} type="button" onClick={() => pickChannel(c)} aria-pressed={channel === c} className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${channel === c ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"}`}>
                    {CHANNEL_LABEL[c]}
                  </button>
                ))}
              </div>
              {channel === "email" && features && p.status === "not_interested" ? (
                <NotInterestedNotice />
              ) : channel === "email" ? (
                <>
                  <TradelyxEmail key={p.id} p={p} defaultSubject={emailSubject(p)} defaultBody={firstMessage(p, "email")} />
                  <p className="mt-2 text-right text-[12.5px] text-ink-soft">
                    Or{" "}
                    <button type="button" onClick={send} className="cursor-pointer font-semibold text-brand-900 underline-offset-2 hover:underline">
                      open the prepared message in your own email app
                    </button>
                  </p>
                </>
              ) : (
              <>
              <label htmlFor="prospect-message" className="sr-only">Message</label>
              <textarea id="prospect-message" value={message} onChange={(e) => setMessage(e.target.value)} rows={9} className={`${field} py-2.5 leading-relaxed`} />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => channel && setMessage(firstMessage(p, channel))} className="cursor-pointer text-[12.5px] text-ink-soft underline-offset-2 hover:underline">Reset to the prepared message</button>
                <Btn icon={channel === "instagram" ? <Instagram size={15} /> : channel === "whatsapp" ? <MessageCircle size={15} /> : <Mail size={15} />} onClick={send} disabled={!message.trim()}>
                  {channel === "instagram" ? "Copy and open Instagram" : channel === "whatsapp" ? "Open WhatsApp" : "Open email"}
                </Btn>
              </div>
              <p className="mt-1.5 text-[12px] text-ink-faint">Edit anything before sending. What you send is saved in the history below.</p>
              </>
              )}
            </>
          )}
        </section>
      )}

      <LogReply p={p} channels={channels} />
      <History p={p} newReplies={newReplies} sectionRef={historyRef} />
    </div>
  );
}

function Details({ p }: { p: ProspectDetail }) {
  const [f, setF] = useState({
    businessName: p.businessName,
    contactName: p.contactName ?? "",
    instagram: p.instagram ? `@${p.instagram}` : "",
    phone: p.phone ?? "",
    email: p.email ?? "",
    product: p.product ?? "",
    location: p.location ?? "",
    kind: p.kind,
    source: p.source,
    country: p.country ?? "",
    city: p.city ?? "",
    businessType: p.businessType ?? "",
  });
  const { features, canEdit } = useProspectAccess();
  const [problem, setProblem] = useState<string | null>(null);
  const [save, { isLoading }] = useEditProspectMutation();
  const changed =
    f.businessName !== p.businessName || f.contactName !== (p.contactName ?? "") || f.instagram !== (p.instagram ? `@${p.instagram}` : "") ||
    f.phone !== (p.phone ?? "") || f.email !== (p.email ?? "") || f.product !== (p.product ?? "") || f.location !== (p.location ?? "") || f.kind !== p.kind || f.source !== p.source ||
    f.country !== (p.country ?? "") || f.city !== (p.city ?? "") || f.businessType !== (p.businessType ?? "");

  const submit = async () => {
    setProblem(null);
    const { country, city, businessType, ...rest } = f;
    // Only what changed: any country sent counts as chosen by a person from then on
    const fresh = {
      ...(country !== (p.country ?? "") && { country: country || null }),
      ...(city !== (p.city ?? "") && { city: city || null }),
      ...(businessType !== (p.businessType ?? "") && { businessType: businessType || null }),
    };
    try {
      // Older rows may hold a free-text source the backend no longer accepts; leave those untouched.
      await save({ id: p.id, ...rest, ...fresh, source: f.source in SOURCES ? f.source : undefined, instagram: f.instagram || null, phone: f.phone || null, email: f.email || null }).unwrap();
      toast.success("Saved", { position: "top-right" });
    } catch (err) {
      setProblem(errorText(err, "Could not save"));
    }
  };

  const input = (key: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-[12.5px] font-semibold text-ink">
      {label}
      <input value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} className={`${field} mt-1 h-9 font-normal`} {...props} />
    </label>
  );

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[14px] font-bold text-ink">Details</h3>
        <Pill tone={p.status === "signed_up" ? "green" : p.status === "replied" ? "orange" : p.status === "contacted" ? "blue" : "gray"} dot>
          {p.status.replace(/_/g, " ")}
        </Pill>
      </div>
      {problem && <p role="alert" className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger-deep">{problem}</p>}
      <div className="grid grid-cols-2 items-end gap-3">
        {input("businessName", "Business")}
        {input("contactName", "Person who answers", { placeholder: "e.g. Emmanuella" })}
        {features?.countryAndType && (
          <label className="block text-[12.5px] font-semibold text-ink">
            Country
            {p.countrySource === "phone" && p.country && f.country === p.country && <span className="ml-1 font-normal text-ink-soft">from phone number</span>}
            <select value={f.country} disabled={!canEdit} onChange={(e) => setF({ ...f, country: e.target.value })} className={`${field} mt-1 h-9 cursor-pointer font-normal disabled:cursor-not-allowed disabled:bg-paper`}>
              <option value="">Not set</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </label>
        )}
        {features?.city && input("city", "City", { placeholder: "e.g. Leeds", maxLength: 120, disabled: !canEdit })}
        {features?.countryAndType && (
          <label className="block text-[12.5px] font-semibold text-ink">
            Business type
            <select value={f.businessType} disabled={!canEdit} onChange={(e) => setF({ ...f, businessType: e.target.value as typeof f.businessType })} className={`${field} mt-1 h-9 cursor-pointer font-normal disabled:cursor-not-allowed disabled:bg-paper`}>
              <option value="">Not set</option>
              {Object.entries(BUSINESS_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        )}
        {input("instagram", "Instagram", { placeholder: "@handle" })}
        {input("phone", "Phone / WhatsApp", { inputMode: "tel", placeholder: "0803 123 4567" })}
        {input("email", "Email", { type: "email", placeholder: "name@business.com" })}
        {input("product", "Product", { placeholder: "e.g. sesame" })}
        {input("location", "Location", { placeholder: "e.g. Kano" })}
        <label className="block text-[12.5px] font-semibold text-ink">
          They are
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as "seller" | "buyer" })} className={`${field} mt-1 h-9 cursor-pointer font-normal`}>
            <option value="seller">A seller</option>
            <option value="buyer">A buyer</option>
          </select>
        </label>
        <label className="block text-[12.5px] font-semibold text-ink">
          Found on
          <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} className={`${field} mt-1 h-9 cursor-pointer font-normal`}>
            {/* Hand edits can't pick Google Maps; a prospect that came from it keeps showing it */}
            {Object.entries(MANUAL_SOURCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            {!(f.source in MANUAL_SOURCES) && <option value={f.source}>{SOURCES[f.source as keyof typeof SOURCES] ?? f.source}</option>}
          </select>
        </label>
      </div>
      {changed && (
        <div className="mt-3 flex justify-end">
          <Btn size="sm" onClick={submit} loading={isLoading}>Save details</Btn>
        </div>
      )}
    </section>
  );
}

function LogReply({ p, channels }: { p: ProspectDetail; channels: Channel[] }) {
  const [kind, setKind] = useState<"reply" | "note">("reply");
  const [body, setBody] = useState("");
  const [who, setWho] = useState(p.contactName ?? "");
  const [channel, setChannel] = useState<string>(p.contactedVia ?? channels[0] ?? "whatsapp");
  const [save, { isLoading }] = useAddProspectEventMutation();

  const submit = async () => {
    try {
      await save({ id: p.id, kind, body, channel: kind === "reply" ? channel : null, contactName: kind === "reply" ? who || null : null }).unwrap();
      setBody("");
      toast.success(kind === "reply" ? "Reply saved" : "Note saved", { position: "top-right" });
    } catch (err) {
      toast.error(errorText(err, "Could not save"), { position: "top-right" });
    }
  };

  return (
    <section>
      <div className="mb-2 flex gap-1.5">
        {([["reply", "They replied", MessageSquareReply], ["note", "Add a note", StickyNote]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${kind === k ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"}`}>
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>
      {kind === "reply" && (
        <div className="mb-2 grid grid-cols-2 gap-3">
          <label className="block text-[12.5px] font-semibold text-ink">
            Who answered
            <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="e.g. Emmanuella" className={`${field} mt-1 h-9 font-normal`} />
          </label>
          <label className="block text-[12.5px] font-semibold text-ink">
            On
            <select value={channel} onChange={(e) => setChannel(e.target.value)} className={`${field} mt-1 h-9 cursor-pointer font-normal`}>
              {["whatsapp", "instagram", "email", "call"].map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
            </select>
          </label>
        </div>
      )}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        placeholder={kind === "reply" ? "What they said, e.g. \"Please hold while we get back to you shortly\"" : "e.g. Call back on Monday; they export to Ghana"}
        className={`${field} py-2.5`}
      />
      <div className="mt-2 flex justify-end">
        <Btn size="sm" icon={<Send size={13} />} onClick={submit} loading={isLoading} disabled={!body.trim()}>
          {kind === "reply" ? "Save reply" : "Save note"}
        </Btn>
      </div>
    </section>
  );
}

const DOT = { sent: "bg-sky-500", reply: "bg-attention", note: "bg-ink-faint" } as const;

function History({ p, newReplies, sectionRef }: { p: ProspectDetail; newReplies: string[]; sectionRef: React.RefObject<HTMLElement> }) {
  const label = (e: ProspectEvent) => {
    if (e.reply?.purged) return "A reply was received";
    if (e.reply) return REPLY_KIND[e.reply.kind] ?? "They replied by email";
    const on = e.channel ? ` on ${CHANNEL_LABEL[e.channel] ?? e.channel}` : "";
    return e.kind === "sent" ? `Message sent${on}` : e.kind === "reply" ? `They replied${on}` : "Note";
  };
  return (
    <section ref={sectionRef} tabIndex={-1} className="scroll-mt-2 outline-none">
      <h3 className="mb-3 text-[14px] font-bold text-ink">History</h3>
      {!p.events.length ? (
        <p className="text-[13px] text-ink-faint">Nothing yet. Added {formatDate(p.createdAt)}.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-rule pl-4">
          {p.events.map((e) => (
            <li key={e.id} className="relative text-[13px]">
              <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${e.reply && e.reply.kind !== "genuine" ? DOT.note : DOT[e.kind]}`} />
              <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                {label(e)}
                {e.reply && newReplies.includes(e.reply.id) && <Pill tone="orange" dot>New</Pill>}
              </p>
              <p className="text-[12px] text-ink-faint">{formatDate(e.at, true)}{e.author ? ` · ${e.author}` : ""}</p>
              {e.reply ? (
                !e.reply.purged && <ReceivedEmail p={p} reply={e.reply} text={e.body} />
              ) : (
                e.body && <p dir="auto" className="mt-1 whitespace-pre-line rounded-lg bg-paper px-3 py-2 text-ink-soft [overflow-wrap:anywhere]">{e.body}</p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ReceivedEmail({ p, reply, text }: { p: ProspectDetail; reply: EmailReply; text: string | null }) {
  const { isStaff, canEdit } = useProspectAccess();
  const [update, { isLoading: closing }] = useUpdateProspectMutation();
  const [sendBack, { isLoading: sending }] = useSendBackReplyMutation();
  const closed = p.status === "not_interested" || p.status === "signed_up" || p.status === "already_user";

  const notInterested = async () => {
    try {
      const result = await update({ id: p.id, status: "not_interested" }).unwrap();
      toast.success("Marked as not interested", { position: "top-right" });
      if (result?.data?.warning) toast.warn(result.data.warning, { position: "top-right", autoClose: false });
    } catch (err) {
      toast.error(errorText(err, "The status wasn't saved. Try again."), { position: "top-right" });
    }
  };
  const toUnmatched = async () => {
    try {
      await sendBack({ replyId: reply.id, prospectId: p.id }).unwrap();
      toast.success("Sent back to Unmatched replies. This prospect's status stays as it is.", { position: "top-right" });
    } catch (err) {
      toast.error(errorText(err, "The reply wasn't sent back. Try again."), { position: "top-right" });
    }
  };

  return (
    <>
      <p className="text-[12.5px] text-ink-soft [overflow-wrap:anywhere]">From <bdi>{reply.from ?? "an unknown sender"}</bdi></p>
      {reply.subject && <p dir="auto" className="mt-1 font-semibold text-ink [overflow-wrap:anywhere]">{reply.subject}</p>}
      <ReplyLabels reply={reply} />
      <ReplyText replyId={reply.id} prospectId={p.id} text={text} status={reply.textStatus} hasMore={reply.hasMore} />
      <ReplyAttachments names={reply.attachments} at={reply.attachmentsAt} />
      {reply.attachedBy && <p className="mt-1 text-[12px] text-ink-faint">Attached by {reply.attachedBy}</p>}
      {canEdit && ((reply.mayWantStop && !closed) || isStaff) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {reply.mayWantStop && !closed && (
            <Btn size="sm" variant="danger" icon={<Ban size={13} />} onClick={notInterested} loading={closing}>Not interested</Btn>
          )}
          {isStaff && (
            <Btn size="sm" variant="ghost" icon={<Undo2 size={13} />} onClick={toUnmatched} loading={sending}>Send back to Unmatched</Btn>
          )}
        </div>
      )}
    </>
  );
}
