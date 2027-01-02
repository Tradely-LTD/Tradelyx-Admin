import type { Attention } from "./attention-api";

export type TabKey = keyof Attention;
export const ATTENTION_TABS: { key: TabKey; label: string; hint: string; clear: string }[] = [
  { key: "chats", label: "Unanswered messages", hint: "Someone wrote and hasn't had a reply. Remind the person they wrote to, or call and connect the two yourself. You can't see what was said.", clear: "Every message has been answered" },
  { key: "payments", label: "Payments", hint: "Order and plan payments that failed or were never finished in the last 90 days, and payouts that are stuck.", clear: "No payment problems" },
  { key: "banks", label: "No bank account", hint: "Sellers we couldn't pay if a buyer paid them today. Those with money or a live quote waiting come first.", clear: "Every active seller can be paid" },
  { key: "quotes", label: "Quotes running out", hint: "Unpaid quotes that expire within 7 days. Call the buyer, or ask the seller to extend.", clear: "No quotes about to expire" },
];
