import { Mail, MessageCircle, Phone } from "lucide-react";

import { money as fullMoney } from "@/pages/orders/labels";
import { whatsappNumber } from "@/pages/products/components/whatsapp-nudge";
import { formatDate } from "@/common/ui/kit";
import type { Person } from "./attention-api";

/** Round amounts drop the dead ".00". */
export const money = (amount: number | null, currency: string | null) => fullMoney(amount, currency).replace(/[.,]00(?=\D*$)/, "");

/** "today", "1 day ago", "3 months ago" */
export function waited(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days < 60) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return `${Math.floor(days / 30)} months ago`;
}

const ROLE: Record<string, string> = { buyer: "Buyer", seller: "Seller", agent: "Agent", admin: "TradelyX staff", country_admin: "TradelyX staff" };
export const isStaff = (p: Person) => ["admin", "country_admin", "agent"].includes(p.role ?? "");

const link =
  "inline-flex h-8 min-w-0 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[12.5px] font-semibold text-ink ring-1 ring-inset ring-rule transition-colors hover:bg-paper hover:ring-ink-faint/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-900";

/** The API left the details out: this staff account isn't cleared to see them */
export const CONTACT_HIDDEN = "Contact details hidden. Ask an admin who manages staff for access.";

/** One person: what part they play, who they are, and every way to reach them. */
export function PersonBlock({ label, person, whatsapp }: { label: string; person: Person; whatsapp?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] text-ink-soft">{label}</p>
      <p className="mt-0.5 break-words text-[13.5px] font-semibold text-ink">{person.company || person.name}</p>
      <p className="break-words text-[12.5px] text-ink-soft">{[person.company ? person.name : null, ROLE[person.role ?? ""]].filter(Boolean).join(" · ")}</p>
      {isStaff(person) ? null : person.contactHidden ? (
        <p className="mt-2 text-[12.5px] text-ink-soft">{CONTACT_HIDDEN}</p>
      ) : person.phone || person.email ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {person.phone && (
            <>
              <a href={`tel:${person.phone}`} className={link}>
                <Phone size={13} className="shrink-0" aria-hidden /> <span className="tnum">{person.phone}</span>
              </a>
              <a href={`https://wa.me/${whatsappNumber(person.phone)}${whatsapp ? `?text=${encodeURIComponent(whatsapp)}` : ""}`} target="_blank" rel="noreferrer" className={link} aria-label={`WhatsApp ${person.name}`}>
                <MessageCircle size={13} className="shrink-0" aria-hidden /> WhatsApp
              </a>
            </>
          )}
          {person.email && (
            <a href={`mailto:${person.email}`} title={person.email} className={link} aria-label={`Email ${person.name}`}>
              <Mail size={13} className="shrink-0" aria-hidden /> Email
            </a>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] text-ink-faint">No phone or email on file</p>
      )}
    </div>
  );
}

export const remindedText = (iso: string | null) => (iso ? `Reminded ${formatDate(iso, true)}` : null);
/** Same windows as the API: one chat reminder a day, one about bank details a week */
export const remindedWithin = (iso: string | null, days: number) => Boolean(iso) && Date.now() - new Date(iso as string).getTime() < days * 86_400_000;
