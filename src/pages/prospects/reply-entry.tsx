import { useState } from "react";
import { Paperclip } from "lucide-react";

import { Pill } from "@/common/ui/kit";
import { errorText } from "./options";
import { AttachmentsAt, EmailReply, TextStatus, UnmatchedReply, useGetReplyTextQuery } from "./prospects-api";

/**
 * The parts of a received email, shared by a prospect's History and Unmatched
 * replies. Strangers wrote all of it, so it is only ever put on the page as
 * React text: no HTML and no links. dir="auto" lets Arabic run right to left.
 */

const box = "rounded-lg bg-paper px-3 py-2 text-[13px] text-ink-soft";

export function ReplyLabels({ reply }: { reply: EmailReply | UnmatchedReply }) {
  const byAddress = "matchedBy" in reply && reply.matchedBy === "address";
  // Forwarding often breaks the check, so in Unmatched only a clear failure is worth a label
  const unconfirmed = byAddress ? reply.senderCheck !== "pass" : !("matchedBy" in reply) && reply.senderCheck === "fail";
  const labels = (
    <>
      {byAddress && <Pill tone="gray">Matched by address</Pill>}
      {unconfirmed && <Pill tone="red">Sender not confirmed</Pill>}
      {reply.mayWantStop && <Pill tone="orange">May want to stop</Pill>}
    </>
  );
  return byAddress || unconfirmed || reply.mayWantStop ? <div className="mt-1.5 flex flex-wrap gap-1.5">{labels}</div> : null;
}

/** The text with the quoted conversation trimmed, and the whole of it on request */
export function ReplyText({ replyId, prospectId, text, status, hasMore }: { replyId: string; prospectId?: string; text: string | null; status: TextStatus; hasMore: boolean }) {
  const [full, setFull] = useState(false);
  const { data, error, isFetching, refetch } = useGetReplyTextQuery({ replyId, prospectId }, { skip: !full });
  const failed = full && !isFetching && !!error;
  const loaded = full && !error && data ? data : null;
  const shown = loaded ? loaded.fullText : text;

  return (
    <div className="mt-1.5">
      {shown ? (
        <p dir="auto" tabIndex={full ? 0 : undefined} className={`max-h-[420px] overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere] ${box}`}>
          {shown}
        </p>
      ) : (
        <p className={`italic ${box}`}>{status === "unavailable" || loaded ? "Text could not be loaded" : "No text in this email"}</p>
      )}
      {loaded?.truncated && <p className="mt-1 text-[12px] text-ink-faint">This email was longer than we keep, so the end is missing.</p>}
      {failed && (
        <p role="alert" className="mt-1 text-[12.5px] text-danger-deep">
          {errorText(error, "Couldn't load the full text.")}{" "}
          <button type="button" onClick={() => refetch()} className="cursor-pointer font-semibold underline underline-offset-2">Try again</button>
        </p>
      )}
      {hasMore && (
        <button type="button" onClick={() => setFull((f) => !f)} aria-expanded={full} className="mt-1 cursor-pointer text-[12.5px] font-semibold text-brand-900 underline-offset-2 hover:underline">
          {full ? (isFetching && !loaded ? "Loading the full text…" : "Show less") : "Show full text"}
        </button>
      )}
    </div>
  );
}

const WHERE: Record<NonNullable<AttachmentsAt>, string> = {
  support: "Open them in the support inbox.",
  mailbox: "Open them in the mailbox we send first emails from.",
  not_included: "We don't have the files. Ask for them again.",
};

export function ReplyAttachments({ names, at }: { names: string[]; at: AttachmentsAt }) {
  if (!names.length) return null;
  return (
    <div className="mt-1.5 flex items-start gap-1.5 text-[12.5px] text-ink-soft">
      <Paperclip size={13} className="mt-0.5 shrink-0" aria-hidden />
      <p className="min-w-0 [overflow-wrap:anywhere]">
        <span className="sr-only">Attached: </span>
        {names.map((n, i) => (
          <span key={i}>{i > 0 && ", "}<bdi className="font-semibold">{n}</bdi></span>
        ))}
        . {at ? WHERE[at] : "A copy is on its way to the support inbox, with the files if they can be loaded."}
      </p>
    </div>
  );
}
