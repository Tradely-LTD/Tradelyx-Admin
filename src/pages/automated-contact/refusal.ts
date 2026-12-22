import { createContext, useCallback, useContext, useEffect } from "react";

import { isRefusal } from "./compliance-api";

/**
 * How a tab tells the gate the server said no (403). The gate provides
 * `refuse`, which swaps the whole page for the no-access card.
 */
export const RefuseContext = createContext<() => void>(() => {});

/** Call with a caught mutation error: a 403 switches the page to no-access. Returns true if it did. */
export function useRefusal() {
  const refuse = useContext(RefuseContext);
  return useCallback(
    (err: unknown) => {
      if (!isRefusal(err)) return false;
      refuse();
      return true;
    },
    [refuse]
  );
}

/** The same, for a query's `error`, as soon as it arrives */
export function useWatchRefusal(error: unknown) {
  const check = useRefusal();
  useEffect(() => {
    if (error) check(error);
  }, [error, check]);
}
