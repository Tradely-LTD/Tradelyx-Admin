import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { MessageCircle, MessageSquareText, PhoneCall, Power, PowerOff } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, Confirm, Pill } from "@/common/ui/kit";
import {
  codeOf,
  messageOf,
  useUpdateChannelMutation,
  useUpdateComplianceSettingsMutation,
  type ChannelConfig,
  type ComplianceConfig,
  type PersonRef,
} from "./compliance-api";
import { CHANNELS, DAYS, WAT, describeDays, formatWat } from "./labels";
import { useRefusal } from "./refusal";
import { COOLDOWN_MAX, settingsSchema, windowSchema, type SettingsForm, type WindowForm } from "./validation";

/**
 * The Rules tab (AC30–AC33): the global attempt limit and cooldown, and for
 * each channel its on/off switch and the days and hours it may be used, in
 * Nigerian time. Changes apply on the gate's next check (AC31) and are
 * recorded in the activity log (AC42).
 */
export default function RulesTab({ config }: { config: ComplianceConfig }) {
  return (
    <div className="space-y-5">
      <GlobalCard settings={config.settings} />
      <div className="grid gap-5 xl:grid-cols-3">
        {config.channels.map((c) => (
          <ChannelCard key={c.channel} channel={c} />
        ))}
      </div>
    </div>
  );
}

const field =
  "h-9 rounded-lg border-0 bg-white px-3 text-[13.5px] text-ink shadow-sm ring-1 ring-inset ring-rule focus:outline-none focus:ring-2 focus:ring-brand-900 aria-[invalid=true]:ring-danger/60";

export function ChangedBy({ at, by }: { at: string | null; by: PersonRef }) {
  if (!at) return <p className="mt-3 text-[12px] text-ink-faint">Never changed since it was set up.</p>;
  return (
    <p className="mt-3 text-[12px] text-ink-faint">
      Last changed {formatWat(at)} {WAT}
      {by ? ` by ${by.name}` : ""}
    </p>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">
      {message}
    </p>
  );
}

function GlobalCard({ settings }: { settings: ComplianceConfig["settings"] }) {
  const [save, { isLoading }] = useUpdateComplianceSettingsMutation();
  const refused = useRefusal();
  const defaults = { maxAttempts: settings.maxAttempts, cooldownHours: settings.cooldownHours };
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<SettingsForm>({ resolver: yupResolver(settingsSchema), defaultValues: defaults });
  useEffect(() => reset({ maxAttempts: settings.maxAttempts, cooldownHours: settings.cooldownHours }), [settings.maxAttempts, settings.cooldownHours, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      const r = await save(values).unwrap();
      reset({ maxAttempts: r.maxAttempts, cooldownHours: r.cooldownHours });
      toast.success("Saved. The next check uses the new limits.", { position: "top-right" });
    } catch (err) {
      if (refused(err)) return;
      const code = codeOf(err);
      const target = code === "COOLDOWN_INVALID" ? "cooldownHours" : code === "ATTEMPTS_INVALID" ? "maxAttempts" : "root";
      setError(target, { message: messageOf(err, "Couldn't save. Try again.") });
    }
  });

  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-bold text-ink">Limits for everyone</h2>
      <p className="mt-1 text-[13px] text-ink-soft">
        Apply to every channel and campaign. A campaign can have its own attempts limit on the Campaigns tab. Every approval counts as an attempt, even if the agent never gets
        through.
      </p>
      <form onSubmit={submit} noValidate className="mt-4 flex flex-wrap items-start gap-x-6 gap-y-4">
        <div>
          <label htmlFor="oc-max-attempts" className="block text-[13px] font-semibold text-ink">
            Maximum attempts
          </label>
          <p className="text-[12px] text-ink-soft">per person, per campaign</p>
          <input
            id="oc-max-attempts"
            inputMode="numeric"
            aria-invalid={!!errors.maxAttempts}
            aria-describedby="oc-max-attempts-error"
            className={`${field} tnum mt-1.5 w-24`}
            {...register("maxAttempts")}
          />
          <FieldError id="oc-max-attempts-error" message={errors.maxAttempts?.message} />
        </div>
        <div>
          <label htmlFor="oc-cooldown" className="block text-[13px] font-semibold text-ink">
            Cooldown, in hours
          </label>
          <p className="text-[12px] text-ink-soft">between any two automated contacts with the same person (0 to {COOLDOWN_MAX})</p>
          <input
            id="oc-cooldown"
            inputMode="numeric"
            aria-invalid={!!errors.cooldownHours}
            aria-describedby="oc-cooldown-error"
            className={`${field} tnum mt-1.5 w-24`}
            {...register("cooldownHours")}
          />
          <FieldError id="oc-cooldown-error" message={errors.cooldownHours?.message} />
        </div>
        <div className="self-end pb-px">
          <Btn type="submit" size="sm" className="h-9" loading={isLoading} disabled={!isDirty}>
            Save limits
          </Btn>
        </div>
      </form>
      <FieldError id="oc-settings-error" message={errors.root?.message} />
      <ChangedBy at={settings.updatedAt} by={settings.updatedBy} />
    </Card>
  );
}

const CHANNEL_ICON = { call: PhoneCall, whatsapp: MessageCircle, sms: MessageSquareText } as const;

function ChannelCard({ channel }: { channel: ChannelConfig }) {
  const meta = CHANNELS.find((c) => c.key === channel.channel) ?? { key: channel.channel, label: channel.channel, verb: "contact" };
  const Icon = CHANNEL_ICON[channel.channel] ?? PhoneCall;
  const on = !channel.killSwitchOn;
  const [update, { isLoading: saving }] = useUpdateChannelMutation();
  const [toggling, setToggling] = useState(false);
  const [confirmOn, setConfirmOn] = useState(false);
  const [switchProblem, setSwitchProblem] = useState<string | null>(null);
  const refused = useRefusal();

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<WindowForm>({ resolver: yupResolver(windowSchema), defaultValues: { days: channel.days, start: channel.start, end: channel.end } });
  const savedKey = `${channel.days.join(",")}|${channel.start}|${channel.end}`;
  useEffect(() => {
    reset({ days: channel.days, start: channel.start, end: channel.end });
    // savedKey stands for the three saved values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey, reset]);

  const setSwitch = async (killSwitchOn: boolean) => {
    setSwitchProblem(null);
    setToggling(true);
    try {
      await update({ channel: channel.channel, killSwitchOn }).unwrap();
      setConfirmOn(false);
      toast.success(killSwitchOn ? `${meta.label} switched OFF. Nothing more goes out on it.` : `${meta.label} switched ON.`, { position: "top-right" });
    } catch (err) {
      setConfirmOn(false);
      if (refused(err)) return;
      setSwitchProblem(messageOf(err, "Couldn't change it. Try again."));
    } finally {
      setToggling(false);
    }
  };

  const submit = handleSubmit(async (values) => {
    try {
      await update({ channel: channel.channel, days: [...values.days].sort((a, b) => a - b), start: values.start, end: values.end }).unwrap();
      toast.success(`${meta.label} window saved`, { position: "top-right" });
    } catch (err) {
      if (refused(err)) return;
      const code = codeOf(err);
      const target = code === "DAYS_REQUIRED" || code === "DAYS_INVALID" ? "days" : code === "WINDOW_INVALID" ? "end" : code === "TIME_INVALID" ? "start" : "root";
      setError(target, { message: messageOf(err, "Couldn't save. Try again.") });
    }
  });

  const id = `oc-${channel.channel}`;
  const windowText = `${describeDays(channel.days)} ${channel.start}–${channel.end} WAT`;

  return (
    <Card className={`flex flex-col p-5 ring-1 ring-inset ${on ? "ring-brand-200" : "ring-transparent"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${on ? "bg-brand-50 text-brand-900" : "bg-paper-deep text-ink-soft"}`}>
            <Icon size={17} />
          </span>
          <div className="min-w-0">
            <h3 id={`${id}-label`} className="text-[15px] font-bold text-ink">
              {meta.label}
            </h3>
            <Pill tone={on ? "green" : "gray"} dot>
              {on ? "ON: agents may use it" : "OFF: nothing goes out"}
            </Pill>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={`${id}-label`}
          disabled={toggling}
          onClick={() => (on ? setSwitch(true) : setConfirmOn(true))}
          className={`relative mt-1 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-brand-900" : "bg-ink-faint/50"}`}
        >
          <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-[22px]" : "translate-x-0.5"}`} />
        </button>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-ink-faint">
        {on ? <PowerOff size={13} /> : <Power size={13} />}
        {on ? "Switching it off stops it at once, no questions asked." : "Switching it on asks you to confirm first."}
      </p>
      {switchProblem && (
        <p role="alert" className="mt-2 text-[12.5px] font-medium text-danger-deep">
          {switchProblem}
        </p>
      )}

      <form onSubmit={submit} noValidate className="mt-5 flex flex-1 flex-col border-t border-rule pt-4">
        <fieldset>
          <legend className="text-[13px] font-semibold text-ink">Days</legend>
          <Controller
            control={control}
            name="days"
            render={({ field: { value, onChange } }) => (
              <div className="mt-1.5 flex flex-wrap gap-1.5" aria-describedby={`${id}-days-error`}>
                {DAYS.map((d) => {
                  const picked = value?.includes(d.value) ?? false;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      aria-pressed={picked}
                      aria-label={d.long}
                      onClick={() => onChange(picked ? value.filter((v) => v !== d.value) : [...(value ?? []), d.value])}
                      className={`h-8 min-w-[44px] cursor-pointer rounded-full px-2.5 text-[12.5px] font-semibold transition-colors ${
                        picked ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"
                      }`}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            )}
          />
          <FieldError id={`${id}-days-error`} message={errors.days?.message ?? errors.days?.root?.message} />
        </fieldset>

        <p className="mt-4 text-[13px] font-semibold text-ink">Hours</p>
        <p className="text-[12px] text-ink-soft">{WAT}. 24:00 means midnight.</p>
        <div className="mt-1.5 flex flex-wrap items-start gap-3">
          <div>
            <label htmlFor={`${id}-start`} className="block text-[12px] font-medium text-ink-soft">
              From
            </label>
            <input
              id={`${id}-start`}
              placeholder="09:00"
              inputMode="numeric"
              maxLength={5}
              aria-invalid={!!errors.start}
              aria-describedby={`${id}-start-error`}
              className={`${field} tnum mt-0.5 w-24`}
              {...register("start")}
            />
          </div>
          <div>
            <label htmlFor={`${id}-end`} className="block text-[12px] font-medium text-ink-soft">
              Until
            </label>
            <input
              id={`${id}-end`}
              placeholder="18:00"
              inputMode="numeric"
              maxLength={5}
              aria-invalid={!!errors.end}
              aria-describedby={`${id}-end-error`}
              className={`${field} tnum mt-0.5 w-24`}
              {...register("end")}
            />
          </div>
        </div>
        <FieldError id={`${id}-start-error`} message={errors.start?.message} />
        <FieldError id={`${id}-end-error`} message={errors.end?.message} />
        <FieldError id={`${id}-root-error`} message={errors.root?.message} />

        <div className="mt-4 flex items-center gap-2">
          <Btn type="submit" size="sm" variant="secondary" loading={saving && !toggling} disabled={!isDirty}>
            Save {meta.label} hours
          </Btn>
          {isDirty && (
            <Btn size="sm" variant="ghost" onClick={() => reset()}>
              Undo
            </Btn>
          )}
        </div>
        <div className="mt-auto">
          <ChangedBy at={channel.updatedAt} by={channel.updatedBy} />
        </div>
      </form>

      <Confirm
        open={confirmOn}
        title={`Switch ${meta.label} ON?`}
        confirmLabel={`Switch ${meta.label} ON`}
        loading={toggling}
        onConfirm={() => setSwitch(false)}
        onCancel={() => setConfirmOn(false)}
      >
        <span className="flex gap-2.5">
          <Power size={18} className="mt-0.5 shrink-0 text-brand-900" />
          <span>
            Automated agents will be able to {meta.verb} people {windowText}, for every campaign that is also switched on.
            {isDirty && <span className="mt-2 block text-attention-deep">Your unsaved changes to the hours aren't included. Save them first if you want them to apply.</span>}
          </span>
        </span>
      </Confirm>
    </Card>
  );
}
