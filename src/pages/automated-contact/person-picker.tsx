import { useState } from "react";
import { useDebounce } from "react-use";
import { Search, X } from "lucide-react";

import { useSearchCompliancePeopleQuery, type PersonMatch } from "./compliance-api";
import { useWatchRefusal } from "./refusal";

/** Small tag that sets an unfinished signup apart from an account */
function SignupTag() {
  return <span className="ml-1.5 inline-flex shrink-0 items-center rounded-full bg-attention-soft px-1.5 py-px align-middle text-[10.5px] font-semibold text-attention-deep">Unfinished signup</span>;
}

const nameOf = (p: PersonMatch) => p.name || p.email || (p.type === "pending_registration" ? "Unnamed signup" : "Unnamed account");

/**
 * Find a person by name or email (GET /compliance/admin/people, never by
 * phone): accounts and unfinished signups, accounts first. Shows only the
 * masked number. Used to filter the decision log by person and, with
 * `accountsOnly`, to add a do-not-contact entry (that endpoint takes a user id
 * or a phone, never a signup id, so signups are left out and staff are told to
 * type the number instead).
 */
export default function PersonPicker({
  id,
  value,
  onChange,
  placeholder = "Search by name or email",
  invalid,
  describedBy,
  accountsOnly = false,
}: {
  id: string;
  value: PersonMatch | null;
  onChange: (p: PersonMatch | null) => void;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  accountsOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  useDebounce(() => setDebounced(query.trim()), 300, [query]);
  const { data: matches, isFetching, error } = useSearchCompliancePeopleQuery(debounced, { skip: value !== null || debounced.length < 2 });
  useWatchRefusal(error);
  const shown = accountsOnly ? matches?.filter((m) => m.type === "user") : matches;
  const hiddenSignups = (matches?.length ?? 0) - (shown?.length ?? 0);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50/70 px-3 py-2 ring-1 ring-inset ring-brand-200">
        <span className="min-w-0">
          <span className="flex min-w-0 items-center">
            <span className="truncate text-[13.5px] font-semibold text-ink">{nameOf(value)}</span>
            {value.type === "pending_registration" && <SignupTag />}
          </span>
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
          ) : (
            <>
              {!shown?.length && (
                <li className="px-3 py-2.5 text-[13px] text-ink-faint">{accountsOnly ? "No account matches that name or email." : "No account or signup matches that name or email."}</li>
              )}
              {shown?.map((m) => (
                <li key={`${m.type}:${m.id}`}>
                  <button type="button" onClick={() => onChange(m)} className="block w-full cursor-pointer px-3 py-2 text-left hover:bg-paper">
                    <span className="flex min-w-0 items-center">
                      <span className="truncate text-[13.5px] font-medium text-ink">{nameOf(m)}</span>
                      {m.type === "pending_registration" && <SignupTag />}
                    </span>
                    <span className="block truncate text-[12px] text-ink-soft">{[m.email, m.phoneMasked].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>
              ))}
              {hiddenSignups > 0 && (
                <li className="border-t border-rule px-3 py-2.5 text-[12px] text-ink-soft">
                  {hiddenSignups === 1 ? "1 unfinished signup also matches." : `${hiddenSignups} unfinished signups also match.`} To add a signup, choose "A phone number" and type their number.
                </li>
              )}
            </>
          )}
        </ul>
      )}
    </div>
  );
}
