import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * A page's active tab, kept in the URL as `?tab=` — a drop-in for the
 * `useState` the tabbed pages used to hold it in.
 *
 *   const [activeTab, setActiveTab] = useTabParam(TABS, "Overview");
 *
 * Three things fall out of the tab living in the URL rather than in state:
 *
 *   - The Getting Started guide can send someone straight to Insights Setup or
 *     the UPI tab, and can tell that "Forecasting → Accuracy" has been opened.
 *   - Reload and the back button keep the tab, which they never did before.
 *   - A link to a tab can be pasted to a colleague.
 *
 * On mount the current tab is written into the URL (with `replace`, so it adds
 * no history entry), so the URL always says which tab is showing — a page
 * opened on its default tab reads `?tab=Overview`, not nothing. Other query
 * parameters (`task=`, filters) are left alone. An unknown value in the URL
 * is ignored and the fallback shows.
 */
export function useTabParam<T extends string>(
  tabs: readonly T[],
  fallback: T,
): [T, (tab: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab = raw !== null && (tabs as readonly string[]).includes(raw) ? (raw as T) : fallback;

  const setTab = useCallback(
    (next: T) => {
      setParams(
        (prev) => {
          const copy = new URLSearchParams(prev);
          copy.set("tab", next);
          return copy;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Make the URL truthful on arrival, so the visible tab is always the one it
  // names — the guide's visit tracking and any copied link depend on it.
  useEffect(() => {
    if (raw !== tab) setTab(tab);
  }, [raw, tab, setTab]);

  return [tab, setTab];
}

export default useTabParam;
