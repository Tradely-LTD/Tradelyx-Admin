import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import Pagination from "rc-pagination";
import { Ban, PhoneOff, Plus, SearchCheck, ShieldBan, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, Drawer, EmptyState, Pill, Skeleton } from "@/common/ui/kit";
import {
  codeOf,
  messageOf,
  useAddDncMutation,
  useGetDncQuery,
  useRemoveDncMutation,
  useSearchDncMutation,
  type Campaign,
  type DncEntry,
  type DncFilters,
  type DncKind,
  type DncSearchResult,
  type DncSource,
  type PersonMatch,
} from "./compliance-api";
import { KIND_LABEL, SOURCE_LABEL, WAT, formatWat } from "./labels";
import PersonPicker from "./person-picker";
import { useRefusal, useWatchRefusal } from "./refusal";
import { NOTE_MAX, REASON_MAX, addDncSchema, phoneSearchSchema, removeDncSchema, type AddDncForm, type PhoneSearchForm, type RemoveDncForm } from "./validation";

/**
 * The do-not-contact list (AC35–AC38, Q6): everyone the agents must never
 * reach. Opt-outs come from the person (a STOP reply, or asking on a call);
 * blocks are added by staff. Only the last four digits of any number are
 * ever shown (AC40), and entries are never deleted: removing one keeps it,
 * marked removed, with who removed it and why.
 */
const PAGE_SIZE = 25;

const ACTIVE_FILTERS: { value: NonNullable<DncFilters["active"]>; label: string }[] = [
  { value: "true", label: "On the list" },
  { value: "false", label: "Removed" },
  { value: "all", label: "Everything" },
];
const KIND_FILTERS: { value: DncKind | ""; label: string }[] = [
  { value: "", label: "Any kind" },
  { value: "opt_out", label: "Opted out" },
  { value: "block", label: "Blocked" },
];
const SOURCE_FILTERS: { value: DncSource | ""; label: string }[] = [
  { value: "", label: "Any source" },
  { value: "call", label: "Calls" },
  { value: "sms", label: "SMS" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "staff", label: "Staff" },
];

const field =
  "w-full rounded-lg border-0 bg-white px-3 text-[13.5px] text-ink shadow-sm ring-1 ring-inset ring-rule focus:outline-none focus:ring-2 focus:ring-brand-900 aria-[invalid=true]:ring-danger/60";

export default function DncTab({ campaigns }: { campaigns: Campaign[] }) {
  const [active, setActive] = useState<NonNullable<DncFilters["active"]>>("true");
  const [kind, setKind] = useState<DncKind | "">("");
  const [source, setSource] = useState<DncSource | "">("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<DncEntry | null>(null);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetDncQuery({
    active,
    kind: kind || undefined,
    source: source || undefined,
    page,
    limit: PAGE_SIZE,
  });
  useWatchRefusal(error);
  const campaignName = (key: string | null) => (key ? campaigns.find((c) => c.key === key)?.name ?? key : null);

  return (
    <div className="space-y-5">
      <CheckNumber />

      <Card className={`overflow-hidden transition-opacity ${isFetching && !isLoading ? "opacity-60" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Chips value={active} options={ACTIVE_FILTERS} label="Show" onChange={(v) => { setActive(v); setPage(1); }} />
            <select
              aria-label="Kind"
              value={kind}
              onChange={(e) => { setKind(e.target.value as DncKind | ""); setPage(1); }}
              className="h-8 cursor-pointer rounded-full border-0 bg-white px-3 text-[12.5px] font-semibold text-ink-soft ring-1 ring-inset ring-rule"
            >
              {KIND_FILTERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select
              aria-label="Source"
              value={source}
              onChange={(e) => { setSource(e.target.value as DncSource | ""); setPage(1); }}
              className="h-8 cursor-pointer rounded-full border-0 bg-white px-3 text-[12.5px] font-semibold text-ink-soft ring-1 ring-inset ring-rule"
            >
              {SOURCE_FILTERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <Btn size="sm" icon={<Plus size={15} />} onClick={() => setAdding(true)}>
            Add to the list
          </Btn>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-5">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : isError ? (
          <EmptyState icon={<ShieldBan size={20} />} title="Couldn't load the list">
            {messageOf(error, "Something went wrong.")}
            <button onClick={() => refetch()} className="mt-2 block w-full cursor-pointer font-semibold text-brand-900 hover:underline">Try again</button>
          </EmptyState>
        ) : !data?.data.length ? (
          <EmptyState icon={<ShieldCheck size={20} />} title={active === "false" ? "Nothing has been removed" : "Nobody matches"}>
            {active === "true" && !kind && !source ? "Nobody has opted out or been blocked yet." : "Try other filters."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                  <th className="px-5 py-3">Person</th>
                  <th className="px-3 py-3">Kind</th>
                  <th className="px-3 py-3">How</th>
                  <th className="px-3 py-3">Reason</th>
                  <th className="px-3 py-3">Added ({WAT})</th>
                  <th className="px-3 py-3"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.data.map((e) => (
                  <tr key={e.id} className={`align-top ${e.removedAt ? "bg-paper/60" : ""}`}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{personLabel(e)}</p>
                      <p className="tnum text-[12.5px] text-ink-soft">{e.phoneMasked ?? "No number"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <Pill tone={KIND_LABEL[e.kind]?.tone ?? "gray"}>{KIND_LABEL[e.kind]?.label ?? e.kind}</Pill>
                      {e.removedAt && <Pill tone="gray" className="ml-1.5">Removed</Pill>}
                    </td>
                    <td className="px-3 py-3 text-ink-soft">
                      {SOURCE_LABEL[e.source] ?? e.source}
                      {e.campaign && <span className="block text-[12px] text-ink-faint">Campaign: {campaignName(e.campaign)}</span>}
                    </td>
                    <td className="max-w-[260px] px-3 py-3 text-ink-soft">
                      <span className="break-words">{e.reason || <span className="text-ink-faint">—</span>}</span>
                      {e.removedAt && (
                        <span className="mt-1 block text-[12px] text-ink-faint">
                          Removed {formatWat(e.removedAt)}{e.removedBy ? ` by ${e.removedBy.name}` : ""}{e.removedNote ? `: "${e.removedNote}"` : ""}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink-soft">
                      {formatWat(e.createdAt)}
                      <span className="block text-[12px] text-ink-faint">{e.createdBy ? e.createdBy.name : "The automation"}</span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {!e.removedAt && (
                        <Btn size="sm" variant="ghost" onClick={() => setRemoving(e)}>
                          Remove
                        </Btn>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(data?.pagination.totalPages ?? 0) > 1 && (
          <div className="flex justify-end border-t border-rule px-5 py-3">
            <Pagination current={page} total={data!.pagination.total} pageSize={PAGE_SIZE} onChange={setPage} />
          </div>
        )}
      </Card>

      <AddDrawer open={adding} campaigns={campaigns} onClose={() => setAdding(false)} />
      <RemoveDrawer entry={removing} onClose={() => setRemoving(null)} />
    </div>
  );
}

const personLabel = (e: DncEntry) =>
  e.person.type === "user" ? e.person.name || "TradelyX account" : e.person.type === "pending_registration" ? "Unfinished signup" : "Number only";

function Chips<T extends string>({ value, options, label, onChange }: { value: T; options: { value: T; label: string }[]; label: string; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`h-8 cursor-pointer rounded-full px-3 text-[12.5px] font-semibold transition-colors ${
            value === o.value ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * "Check a number" (AC37): a POST, so the number never sits in a URL. The
 * field is cleared once the answer is in, and the answer shows only blocked
 * or not and the last four digits. The mutation is reset at once, so the
 * typed number doesn't stay in the store either.
 */
function CheckNumber() {
  const [search, { isLoading, reset: resetMutation }] = useSearchDncMutation();
  const [result, setResult] = useState<DncSearchResult | null>(null);
  const refused = useRefusal();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PhoneSearchForm>({ resolver: yupResolver(phoneSearchSchema), defaultValues: { phone: "" } });

  const submit = handleSubmit(async ({ phone }) => {
    setResult(null);
    try {
      const r = await search({ phone }).unwrap();
      setResult(r);
      reset({ phone: "" });
    } catch (err) {
      if (!refused(err)) setError("phone", { message: messageOf(err, "Couldn't check. Try again.") });
    } finally {
      resetMutation();
    }
  });

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
        <SearchCheck size={17} className="text-brand-900" /> Check a number
      </h2>
      <p className="mt-1 text-[13px] text-ink-soft">Type the full number in any format. You'll only see whether it is on the list; the number is cleared once you have the answer.</p>
      <form onSubmit={submit} noValidate className="mt-3 flex flex-wrap items-start gap-2">
        <div className="min-w-[240px] flex-1 sm:max-w-sm">
          <label htmlFor="oc-check-phone" className="sr-only">Phone number to check</label>
          <input
            id="oc-check-phone"
            type="tel"
            autoComplete="off"
            placeholder="e.g. 0803 123 4567 or +234 803 123 4567"
            aria-invalid={!!errors.phone}
            aria-describedby="oc-check-phone-error"
            className={`${field} h-9`}
            {...register("phone")}
          />
          {errors.phone?.message && <p id="oc-check-phone-error" role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">{errors.phone.message}</p>}
        </div>
        <Btn type="submit" size="sm" variant="secondary" className="h-9" loading={isLoading}>
          Check
        </Btn>
      </form>
      {result && (
        <p
          role="status"
          className={`mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13.5px] font-semibold ${result.blocked ? "bg-danger-soft text-danger-deep" : "bg-brand-50 text-brand-950"}`}
        >
          {result.blocked ? <Ban size={16} /> : <ShieldCheck size={16} />}
          <span>
            {result.blocked ? "Blocked" : "Not blocked"} <span className="tnum">{result.phoneMasked ?? ""}</span>
          </span>
        </p>
      )}
    </Card>
  );
}

function AddDrawer({ open, campaigns, onClose }: { open: boolean; campaigns: Campaign[]; onClose: () => void }) {
  const [add, { isLoading, reset: resetMutation }] = useAddDncMutation();
  const [person, setPerson] = useState<PersonMatch | null>(null);
  const [campaign, setCampaign] = useState("");
  const refused = useRefusal();
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<AddDncForm>({ resolver: yupResolver(addDncSchema), defaultValues: { by: "person", userId: "", phone: "", kind: "block", reason: "" } });
  const by = watch("by");

  useEffect(() => {
    if (!open) return;
    reset({ by: "person", userId: "", phone: "", kind: "block", reason: "" });
    setPerson(null);
    setCampaign("");
  }, [open, reset]);

  const submit = handleSubmit(async (v) => {
    const subject = v.by === "person" ? { userId: v.userId as string } : { phone: (v.phone as string).trim() };
    try {
      const r = await add({ ...subject, kind: v.kind, reason: v.reason.trim(), ...(campaign ? { campaign } : {}) }).unwrap();
      toast.success(r.changed ? `${r.kind === "block" ? "Blocked" : "Opt-out recorded"}: ${r.phoneMasked ?? "added"}` : "Already on the list. Nothing changed.", { position: "top-right" });
      onClose();
    } catch (err) {
      if (refused(err)) return;
      const code = codeOf(err);
      const target = code === "REASON_REQUIRED" ? "reason" : code === "KIND_INVALID" ? "kind" : code === "PHONE_INVALID" || code === "USER_NOT_FOUND" || code === "SUBJECT_REQUIRED" ? (v.by === "person" ? "userId" : "phone") : "root";
      setError(target, { message: messageOf(err, "Couldn't add it. Try again.") });
    } finally {
      // The typed number shouldn't stay in the store
      resetMutation();
    }
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add to the do-not-contact list"
      subtitle="The agents will never call, WhatsApp or text this person again until someone removes the entry."
      footer={
        <div className="flex justify-end gap-2">
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={submit} loading={isLoading}>Add to the list</Btn>
        </div>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {errors.root?.message && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger-deep">{errors.root.message}</p>}

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-ink">Who</legend>
          <div className="mb-2.5 flex gap-1.5">
            {(["person", "phone"] as const).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={by === b}
                onClick={() => setValue("by", b, { shouldValidate: false })}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${by === b ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule"}`}
              >
                {b === "person" ? "A TradelyX account" : "A phone number"}
              </button>
            ))}
          </div>
          {by === "person" ? (
            <Controller
              control={control}
              name="userId"
              render={({ field: { onChange } }) => (
                <PersonPicker
                  id="oc-add-person"
                  accountsOnly
                  value={person}
                  invalid={!!errors.userId}
                  describedBy="oc-add-person-error"
                  onChange={(p) => {
                    setPerson(p);
                    onChange(p?.id ?? "");
                  }}
                />
              )}
            />
          ) : (
            <>
              <label htmlFor="oc-add-phone" className="sr-only">Phone number</label>
              <input
                id="oc-add-phone"
                type="tel"
                autoComplete="off"
                placeholder="e.g. +234 803 123 4567"
                aria-invalid={!!errors.phone}
                aria-describedby="oc-add-phone-error"
                className={`${field} h-9`}
                {...register("phone")}
              />
              <p className="mt-1 text-[12px] text-ink-faint">Any format. Only the last four digits are shown afterwards.</p>
            </>
          )}
          {errors.userId?.message && <p id="oc-add-person-error" role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">{errors.userId.message}</p>}
          {errors.phone?.message && <p id="oc-add-phone-error" role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">{errors.phone.message}</p>}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-ink">Kind</legend>
          <div className="space-y-1.5">
            {(
              [
                { value: "block", title: "Block", detail: "A staff decision: a wrong number, a complaint, someone we must not contact." },
                { value: "opt_out", title: "Opt-out", detail: "The person told us, some other way, that they don't want automated contact." },
              ] as const
            ).map((k) => (
              <label key={k.value} className="flex cursor-pointer gap-3 rounded-xl px-3 py-2.5 ring-1 ring-inset ring-rule has-[:checked]:bg-brand-50/70 has-[:checked]:ring-brand-200">
                <input type="radio" value={k.value} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand-900" {...register("kind")} />
                <span>
                  <span className="block text-[13.5px] font-semibold text-ink">{k.title}</span>
                  <span className="block text-[12px] text-ink-soft">{k.detail}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.kind?.message && <p role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">{errors.kind.message}</p>}
        </fieldset>

        <div>
          <label htmlFor="oc-add-campaign" className="mb-1.5 block text-[13px] font-semibold text-ink">
            Campaign <span className="font-normal text-ink-faint">(optional, for the record)</span>
          </label>
          <select id="oc-add-campaign" value={campaign} onChange={(e) => setCampaign(e.target.value)} className={`${field} h-9 cursor-pointer`}>
            <option value="">None</option>
            {campaigns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
          <p className="mt-1 text-[12px] text-ink-faint">The entry stops every campaign and every channel either way.</p>
        </div>

        <div>
          <label htmlFor="oc-add-reason" className="mb-1.5 block text-[13px] font-semibold text-ink">Reason</label>
          <textarea
            id="oc-add-reason"
            rows={3}
            maxLength={REASON_MAX}
            aria-invalid={!!errors.reason}
            aria-describedby="oc-add-reason-error"
            className={`${field} py-2`}
            placeholder="e.g. Asked us on the phone to stop calling"
            {...register("reason")}
          />
          <p className="mt-1 text-[12px] text-ink-faint">Don't type phone numbers here: any long run of digits is saved masked.</p>
          {errors.reason?.message && <p id="oc-add-reason-error" role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">{errors.reason.message}</p>}
        </div>
      </form>
    </Drawer>
  );
}

/**
 * Remove an entry (Q6): a soft-remove, kept with a note. An opt-out came from
 * the person, so removing it also needs confirmation that they asked to be
 * contacted again. Audited.
 */
function RemoveDrawer({ entry, onClose }: { entry: DncEntry | null; onClose: () => void }) {
  const [remove, { isLoading }] = useRemoveDncMutation();
  const refused = useRefusal();
  const optOut = entry?.kind === "opt_out";
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<RemoveDncForm>({ resolver: yupResolver(removeDncSchema), defaultValues: { mustConfirm: optOut, note: "", confirmPersonAsked: false } });

  useEffect(() => {
    if (entry) reset({ mustConfirm: entry.kind === "opt_out", note: "", confirmPersonAsked: false });
  }, [entry, reset]);

  if (!entry) return null;

  const submit = handleSubmit(async (v) => {
    try {
      await remove({ id: entry.id, note: v.note.trim(), confirmPersonAsked: optOut ? v.confirmPersonAsked === true : false }).unwrap();
      // Other entries (an opt-out and a block, or one by account and one by number) may still cover this person, so don't promise contact
      toast.success("Entry removed. Other entries may still block this person.", { position: "top-right" });
      onClose();
    } catch (err) {
      if (refused(err)) return;
      const code = codeOf(err);
      const target = code === "NOTE_REQUIRED" ? "note" : code === "CONFIRM_REQUIRED" ? "confirmPersonAsked" : "root";
      setError(target, { message: messageOf(err, "Couldn't remove it. Try again.") });
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      title={optOut ? "Remove an opt-out" : "Remove a block"}
      subtitle={`${personLabel(entry)} · ${entry.phoneMasked ?? "no number"}`}
      footer={
        <div className="flex justify-end gap-2">
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn variant="danger" icon={<PhoneOff size={15} />} onClick={submit} loading={isLoading}>Remove from the list</Btn>
        </div>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {errors.root?.message && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger-deep">{errors.root.message}</p>}
        <div className="rounded-xl bg-paper px-4 py-3 text-[13px] text-ink-soft">
          <p>
            <Pill tone={KIND_LABEL[entry.kind].tone}>{KIND_LABEL[entry.kind].label}</Pill>{" "}
            <span className="ml-1">{SOURCE_LABEL[entry.source]} · {formatWat(entry.createdAt)} {WAT}</span>
          </p>
          {entry.reason && <p className="mt-1.5 break-words">"{entry.reason}"</p>}
        </div>
        <p className="text-[13px] text-ink-soft">
          Once removed, this entry no longer stops the agents, though another entry may still cover this person. The entry is kept, marked removed, with your note, and the removal is recorded in the activity log.
        </p>

        <div>
          <label htmlFor="oc-remove-note" className="mb-1.5 block text-[13px] font-semibold text-ink">Note</label>
          <textarea
            id="oc-remove-note"
            rows={3}
            maxLength={NOTE_MAX}
            aria-invalid={!!errors.note}
            aria-describedby="oc-remove-note-error"
            className={`${field} py-2`}
            placeholder={optOut ? "e.g. Called support on 3 Jan and asked to hear about offers again" : "e.g. Blocked by mistake, it's the right number"}
            {...register("note")}
          />
          <p className="mt-1 text-[12px] text-ink-faint">10 to 500 characters. Say why, and when the person asked.</p>
          {errors.note?.message && <p id="oc-remove-note-error" role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">{errors.note.message}</p>}
        </div>

        {optOut && (
          <div>
            <label className="flex cursor-pointer gap-3 rounded-xl px-3 py-2.5 ring-1 ring-inset ring-rule has-[:checked]:bg-attention-soft/70 has-[:checked]:ring-attention/30">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand-900" aria-describedby="oc-remove-confirm-error" {...register("confirmPersonAsked")} />
              <span className="text-[13.5px] font-semibold text-ink">The person asked to be contacted again</span>
            </label>
            {errors.confirmPersonAsked?.message && (
              <p id="oc-remove-confirm-error" role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">{errors.confirmPersonAsked.message}</p>
            )}
          </div>
        )}
      </form>
    </Drawer>
  );
}
