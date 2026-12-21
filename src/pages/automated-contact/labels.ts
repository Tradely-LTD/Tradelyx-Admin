import type { Tone } from "@/common/ui/kit";
import type { ChannelKey, DncKind, DncSource } from "./compliance-api";

/**
 * Words for the gate's fixed codes, for staff who aren't technical. The codes
 * themselves (TradelyBackend outreach-compliance/labels.ts) never show on
 * screen; an unknown one falls back to a readable version of itself.
 */

export const WAT = "Nigerian time (WAT)";

export const CHANNELS: { key: ChannelKey; label: string; verb: string }[] = [
  { key: "call", label: "Calls", verb: "call" },
  { key: "whatsapp", label: "WhatsApp", verb: "WhatsApp" },
  { key: "sms", label: "SMS", verb: "text" },
];
export const channelLabel = (c: string | null | undefined) => CHANNELS.find((x) => x.key === c)?.label ?? (c ? humanise(c) : "—");

/** ISO weekdays: 1 = Monday … 7 = Sunday */
export const DAYS: { value: number; short: string; long: string }[] = [
  { value: 1, short: "Mon", long: "Monday" },
  { value: 2, short: "Tue", long: "Tuesday" },
  { value: 3, short: "Wed", long: "Wednesday" },
  { value: 4, short: "Thu", long: "Thursday" },
  { value: 5, short: "Fri", long: "Friday" },
  { value: 6, short: "Sat", long: "Saturday" },
  { value: 7, short: "Sun", long: "Sunday" },
];

/** "Mon–Sat", "Mon, Wed, Fri", "every day" */
export const describeDays = (days: number[]) => {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return "every day";
  if (!sorted.length) return "no days";
  const short = (d: number) => DAYS[d - 1]?.short ?? String(d);
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  return consecutive && sorted.length > 2 ? `${short(sorted[0])}–${short(sorted[sorted.length - 1])}` : sorted.map(short).join(", ");
};

/** Check reasons and redeem (token) reasons, in plain English */
export const REASON_LABEL: Record<string, string> = {
  invalid_request: "The request wasn't valid",
  campaign_unknown: "Unknown campaign",
  opted_out: "The person asked not to be contacted",
  do_not_contact: "On the do-not-contact list",
  not_on_test_allowlist: "Test environment: not on the test list",
  channel_disabled: "This channel is switched off",
  campaign_disabled: "This campaign is switched off",
  max_attempts_reached: "Already tried the most times allowed",
  cooldown_active: "Contacted too recently (cooldown)",
  outside_window: "Outside the allowed days or hours",
  internal_error: "Something went wrong on our side, so nobody was contacted",
  token_invalid: "The approval wasn't recognised",
  token_mismatch: "The approval was for a different person, channel or campaign",
  token_used: "The approval had already been used",
  token_revoked: "The approval was cancelled (opt-out, block or a failed re-check)",
  token_expired: "The approval had run out of time",
};
export const reasonLabel = (r: string | null | undefined) => (r ? REASON_LABEL[r] ?? humanise(r) : "—");

/** The reasons the log can be filtered by, in the gate's order */
export const REASON_OPTIONS = Object.keys(REASON_LABEL);

/** Why a request was invalid or failed (decision `detail`) */
export const DETAIL_LABEL: Record<string, string> = {
  body_invalid: "The request couldn't be read",
  subject_missing: "No person was named",
  subject_ambiguous: "Both an account and a signup were named",
  user_id_invalid: "The account id wasn't valid",
  pending_id_invalid: "The signup id wasn't valid",
  phone_invalid: "The phone number couldn't be read",
  channel_missing: "No channel was given",
  channel_invalid: "Unknown channel",
  campaign_missing: "No campaign was given",
  campaign_invalid: "The campaign name wasn't valid",
  context_ref_invalid: "The reference (quote or order) wasn't valid",
  request_id_invalid: "The automation's run id wasn't valid",
  subject_not_found: "Person not found, or the signup was finished or removed",
  phone_mismatch: "The number didn't match the person's record",
  phone_unusable: "The person's number can't be read, so they can never be contacted",
  subject_out_of_scope: "A number with no account is never approved",
  subject_id_required: "An account or signup is needed to use an approval",
  token_missing: "No approval was sent",
  db_unavailable: "The database couldn't be reached",
  lock_timeout: "Too busy, try later",
  statement_timeout: "Too slow, try later",
  config_missing: "The gate isn't set up on the server",
  unexpected: "An unexpected error",
};
export const detailLabel = (d: string | null | undefined) => (d ? DETAIL_LABEL[d] ?? humanise(d) : null);

export const KIND_LABEL: Record<DncKind, { label: string; tone: Tone }> = {
  opt_out: { label: "Opted out", tone: "orange" },
  block: { label: "Blocked", tone: "red" },
};

export const SOURCE_LABEL: Record<DncSource, string> = {
  call: "Said so on a call",
  sms: "Replied to an SMS",
  whatsapp: "Replied on WhatsApp",
  staff: "Added by staff",
};

export const LANGUAGE_LABEL: Record<string, string> = {
  en: "English",
  pcm: "Pidgin",
  ha: "Hausa",
  yo: "Yoruba",
  ig: "Igbo",
  fr: "French",
  ar: "Arabic",
};

/** "max_attempts_reached" → "Max attempts reached" */
export const humanise = (code: string) => {
  const s = code.replace(/_/g, " ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : code;
};

/**
 * A WAT timestamp from the server ("2026-12-22T10:03:12+01:00") shown in WAT
 * whatever the browser's own zone, with the label staff expect.
 */
export const formatWat = (value?: string | null, withTime = true) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
};

/** Today in WAT as YYYY-MM-DD, for the date filters' upper bound */
export const watToday = () => new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
