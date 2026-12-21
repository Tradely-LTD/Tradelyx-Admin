import { useState } from "react";
import { useDebounce } from "react-use";
import { Search, X } from "lucide-react";

import { useSearchCompliancePeopleQuery, type PersonMatch } from "./compliance-api";
import { useWatchRefusal } from "./refusal";

/**
 * Find a TradelyX account by name or email (GET /compliance/admin/people, never
 * by phone). Shows only the masked number. Used to add a do-not-contact entry
 * and to filter the decision log by person.
 */
export default function PersonPicker({
  id,
  value,
  onChange,
  placeholder = "Search by name or email",
  invalid,
  describedBy,
}: {
  id: string;
  value: PersonMatch | null;
  onChange: (p: PersonMatch | null) => void;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  useDebounce(() => setDebounced(query.trim()), 300, [query]);
  const { data: matches, isFetching, error } = useSearchCompliancePeopleQuery(debounced, { skip: value !== null || debounced.length < 2 });
  useWatchRefusal(error);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50/70 px-3 py-2 ring-1 ring-inset ring-brand-200">
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold text-ink">{value.name || value.email || "Unnamed account"}</span>
          <span className="block truncate text-[12px] text-ink-soft">{[value.email, value.phoneMasked ?? "No readable phone number"].filter(Boolean).join(" · ")}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery("");
          }}
          aria-label="Choose someone else"
          className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-white"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input
          id={id}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className="h-9 w-full rounded-lg border-0 bg-white pl-9 pr-3 text-[13.5px] text-ink shadow-sm ring-1 ring-inset ring-rule focus:outline-none focus:ring-2 focus:ring-brand-900 aria-[invalid=true]:ring-danger/60"
        />
      </div>
      {debounced.length >= 2 && (
        <ul className="mt-1.5 max-h-60 overflow-y-auto rounded-xl bg-white ring-1 ring-inset ring-rule">
          {isFetching && !matches ? (
            <li className="px-3 py-2.5 text-[13px] text-ink-faint">Searching…</li>
          ) : error ? (
            <li className="px-3 py-2.5 text-[13px] text-danger-deep">Couldn't search. Try again.</li>
          ) : !matches?.length ? (
            <li className="px-3 py-2.5 text-[13px] text-ink-faint">No account matches that name or email.</li>
          ) : (
            matches.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => onChange(m)} className="block w-full cursor-pointer px-3 py-2 text-left hover:bg-paper">
                  <span className="block truncate text-[13.5px] font-medium text-ink">{m.name || m.email || "Unnamed account"}</span>
                  <span className="block truncate text-[12px] text-ink-soft">{[m.email, m.phoneMasked].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
