import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { formatDate } from "@/common/ui/kit";
import { endOfDayWAT, messageOf, toDateInput } from "@/pages/pricing/format";
import { Field, ReasonDialog, inputCls } from "@/pages/pricing/ui";
import { type SubscriptionRow, useExtendSubscriptionMutation } from "./memberships-api";

/**
 * Extend a plan (criterion 45) by a number of days or to a date. A renewal
 * already scheduled after it moves along with it.
 */
export default function ExtendDialog({ sub, onClose }: { sub: SubscriptionRow | null; onClose: () => void }) {
  const [mode, setMode] = useState<"days" | "date">("days");
  const [days, setDays] = useState("30");
  const [day, setDay] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [extend, { isLoading }] = useExtendSubscriptionMutation();
  useEffect(() => {
    if (!sub) return;
    setMode("days");
    setDays("30");
    setDay(toDateInput(sub.endsAt));
    setError(null);
  }, [sub]);
  if (!sub) return null;

  const n = /^\d+$/.test(days.trim()) ? Number(days) : NaN;
  const daysOk = Number.isInteger(n) && n >= 1 && n <= 3660;
  const endsAt = mode === "days" ? (daysOk ? new Date(new Date(sub.endsAt).getTime() + n * 86_400_000).toISOString() : null) : endOfDayWAT(day);
  const later = !!endsAt && new Date(endsAt).getTime() > Date.now();
  const valid = mode === "days" ? daysOk : later;

  return (
    <ReasonDialog
      open
      title={`Extend ${sub.planName}`}
      subtitle={`Ends ${formatDate(sub.endsAt, true)} now`}
      confirmLabel={endsAt ? `Extend to ${formatDate(endsAt)}` : "Extend"}
      loading={isLoading}
      error={error}
      canConfirm={valid}
      onCancel={onClose}
      onConfirm={async (reason) => {
        try {
          const r = await extend({ id: sub.id, userId: sub.userId, ...(mode === "days" ? { days: n } : { endsAt: endsAt as string }), reason }).unwrap();
          toast.success(`${sub.planName} now ends ${formatDate(r.endsAt)}`);
          onClose();
        } catch (err) {
          setError(messageOf(err));
        }
      }}
    >
      <div className="space-y-3 text-ink">
        <div className="flex gap-4 text-[13.5px]">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="radio" name="extend-mode" className="accent-brand-900" checked={mode === "days"} onChange={() => setMode("days")} /> By days
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="radio" name="extend-mode" className="accent-brand-900" checked={mode === "date"} onChange={() => setMode("date")} /> To a date
          </label>
        </div>
        {mode === "days" ? (
          <Field label="Days to add" hint="1 to 3,660, added to the current end" htmlFor="extend-days" error={days && !daysOk ? "Whole days from 1 to 3,660" : null} className="max-w-xs">
            <input id="extend-days" className={`${inputCls} tnum`} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        ) : (
          <Field label="New end date" hint="Ends at the end of that day (WAT)" htmlFor="extend-date" error={day && !later ? "Pick a date in the future" : null} className="max-w-xs">
            <input id="extend-date" type="date" className={inputCls} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
        )}
      </div>
    </ReasonDialog>
  );
}
