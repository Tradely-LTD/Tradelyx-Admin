import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Lock } from "lucide-react";

import { Btn, Card, EmptyState, Modal, Skeleton } from "@/common/ui/kit";
import { REASON_MAX, isNoAccess, messageOf, reasonOk, statusOf } from "./format";

/** Small form pieces shared by the Pricing, Memberships and Membership payments pages. */

export const inputCls =
  "h-10 w-full rounded-lg border-0 bg-white px-3 text-sm text-ink ring-1 ring-inset ring-rule placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-900 disabled:bg-paper disabled:text-ink-soft";
export const textareaCls =
  "w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-ink ring-1 ring-inset ring-rule placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-900 disabled:bg-paper";

export function Field({ label, hint, error, htmlFor, children, className }: { label: ReactNode; hint?: ReactNode; error?: string | null; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-ink">
        {label}
      </label>
      {hint && <p className="mt-0.5 text-[12px] text-ink-soft">{hint}</p>}
      <div className="mt-1.5">{children}</div>
      {error && (
        <p role="alert" className="mt-1 text-[12.5px] font-medium text-danger-deep">
          {error}
        </p>
      )}
    </div>
  );
}

/** An on/off switch with its label beside it */
export function Switch({ checked, onChange, label, hint, disabled, id }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean; id?: string }) {
  const auto = useId();
  const labelId = `${id ?? auto}-label`;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p id={labelId} className="text-[13.5px] font-semibold text-ink">
          {label}
        </p>
        {hint && <p className="mt-0.5 text-[12.5px] text-ink-soft">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-brand-900" : "bg-ink-faint/50"}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

export function Notice({ tone = "attention", children, className = "" }: { tone?: "attention" | "danger" | "info"; children: ReactNode; className?: string }) {
  const tones = {
    attention: "bg-attention-soft text-attention-deep ring-attention/25",
    danger: "bg-danger-soft text-danger-deep ring-danger/20",
    info: "bg-paper text-ink-soft ring-rule",
  };
  return (
    <div className={`flex gap-2.5 rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed ring-1 ring-inset ${tones[tone]} ${className}`}>
      {tone !== "info" && <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/**
 * The required-reason dialog every membership write goes through (criterion
 * 11: who, when, before, after and why are recorded together). The body
 * shows what will change; the reason is kept in the audit log. The server
 * error, if any, shows inside the dialog so the reason isn't lost.
 */
export function ReasonDialog({
  open,
  title,
  subtitle,
  children,
  confirmLabel,
  danger,
  loading,
  error,
  canConfirm = true,
  blockedHint,
  placeholder = "Why are you making this change?",
  onConfirm,
  onCancel,
  width = "max-w-lg",
}: {
  open: boolean;
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  error?: string | null;
  /** Other fields in the dialog are valid */
  canConfirm?: boolean;
  /** Shown under the buttons when canConfirm is false: what is still missing */
  blockedHint?: string | null;
  placeholder?: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
  width?: string;
}) {
  const [reason, setReason] = useState("");
  // Set when the confirm button is pressed without a usable reason. The
  // button used to be disabled instead, and a disabled button that gives no
  // reason reads as "saved" on a phone: staff tapped it, nothing was sent,
  // nothing said so (founder, Dec 2026). Now it always answers.
  const [missing, setMissing] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => {
    if (open) {
      setReason("");
      setMissing(false);
    }
  }, [open]);
  const ok = reasonOk(reason);
  const confirm = () => {
    if (loading || !canConfirm) return;
    if (!ok) {
      setMissing(true);
      reasonRef.current?.focus();
      return;
    }
    onConfirm(reason.trim());
  };
  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onCancel}
      title={title}
      subtitle={subtitle}
      width={width}
      footer={
        <div className="space-y-2">
          <div className="flex justify-end gap-2">
            <Btn variant="secondary" onClick={onCancel} disabled={loading}>
              Cancel
            </Btn>
            <Btn variant={danger ? "attention" : "primary"} loading={loading} disabled={!canConfirm} onClick={confirm}>
              {confirmLabel}
            </Btn>
          </div>
          {!canConfirm && !loading && (
            <p className="text-right text-[12.5px] text-ink-soft">{blockedHint || "Fill in the details above to continue."}</p>
          )}
        </div>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          confirm();
        }}
        className="space-y-4"
      >
        {children && <div className="text-sm leading-relaxed text-ink-soft">{children}</div>}
        <Field label="Reason" hint="Required. Kept in the audit log with who made the change and when." htmlFor={`${id}-reason`}>
          <textarea
            id={`${id}-reason`}
            ref={reasonRef}
            value={reason}
            aria-invalid={missing && !ok}
            aria-describedby={missing && !ok ? `${id}-reason-missing` : undefined}
            onChange={(e) => {
              setReason(e.target.value);
              if (missing) setMissing(false);
            }}
            maxLength={REASON_MAX}
            rows={3}
            placeholder={placeholder}
            className={textareaCls}
          />
          <p className="mt-1 text-right text-[11.5px] text-ink-faint tnum">
            {reason.trim().length}/{REASON_MAX}
          </p>
          {missing && !ok && (
            <p id={`${id}-reason-missing`} role="alert" className="mt-1 text-[13px] font-medium text-danger-deep">
              Type a reason to save. Nothing has been saved yet.
            </p>
          )}
        </Field>
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-deep">
            {error}
          </p>
        )}
        {/* Enter in a single-line input above submits */}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function NoAccess({ what, need }: { what: string; need: string }) {
  return (
    <Card>
      <EmptyState icon={<Lock size={20} />} title={`${what} needs the ${need} section`}>
        Ask an admin who manages staff to add it to your account.
      </EmptyState>
    </Card>
  );
}

export function LoadingCard({ rows = 3 }: { rows?: number }) {
  return (
    <Card className="space-y-3 p-5" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </Card>
  );
}

/** A load error: 403 is "no access", 404 "not found", anything else a retry. */
export function LoadError({ error, onRetry, what, need = "Finance" }: { error: unknown; onRetry: () => void; what: string; need?: string }) {
  if (isNoAccess(error)) return <NoAccess what={what} need={need} />;
  const notFound = statusOf(error) === 404;
  return (
    <Card>
      <EmptyState title={notFound ? "Not found" : `Couldn't load ${what.toLowerCase()}`}>
        {messageOf(error, "Check your connection and try again.")}
        {!notFound && (
          <button onClick={onRetry} className="mt-3 block w-full cursor-pointer font-semibold text-brand-900 hover:underline">
            Try again
          </button>
        )}
      </EmptyState>
    </Card>
  );
}

/** A label/value row for detail panels */
export function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[13.5px]">
      <span className="text-ink-soft">{label}</span>
      <span className="text-right font-medium text-ink">{children}</span>
    </div>
  );
}
