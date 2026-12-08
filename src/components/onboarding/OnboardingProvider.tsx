/* eslint-disable react-refresh/only-export-components -- the hook and the
   provider share one context; splitting them would need a circular import. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAppSelector } from "@/store";
import { notifySuccess } from "@/utils/notify";
import {
  GUIDE_ROLES,
  computeProgress,
  locationMatchesTask,
  type Progress,
  type Task,
  type TaskStatus,
} from "./tasks";
import {
  DEFAULT_ONBOARDING_STATE,
  readOnboardingState,
  writeOnboardingState,
  type OnboardingState,
} from "./onboardingStorage";
import { useOnboardingSignals } from "./useOnboardingSignals";

/** The URL parameter that names the task being followed on the current page. */
export const TASK_PARAM = "task";

export interface OnboardingContextValue {
  progress: Progress;
  state: OnboardingState;
  /**
   * Whether any of the guide should render: the role qualifies, the restaurant
   * has finished setup, and the person has not hidden it.
   */
  visible: boolean;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  /** The welcome tour is due: visible, and never shown to this user before. */
  showWelcome: boolean;
  finishWelcome: () => void;
  replayTour: () => void;
  hideGuide: () => void;
  showGuide: () => void;
  /** The task named by `?task=` on the current page, if any. */
  activeTask: TaskStatus | null;
  /** Navigate to a task's page with the coachmark showing its steps. */
  goToTask: (task: Task) => void;
  clearActiveTask: () => void;
  /** A lesson task's question was answered correctly. */
  completeLesson: (taskId: string) => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

/**
 * Null outside the provider — the Dashboard renders its Getting Started card
 * only when the shell has mounted the guide, and its tests render the page
 * bare, so the card must be able to stand down quietly.
 */
export function useOnboarding(): OnboardingContextValue | null {
  return useContext(OnboardingContext);
}

/** How many task toasts fire at once before they collapse into one summary. */
const MAX_INDIVIDUAL_TOASTS = 3;

/**
 * Owns the guide's state for the authenticated shell: which tasks are done
 * (derived live from the data), what has been celebrated, whether the tour is
 * due, and which task the current page is walking through.
 *
 * Mounted once by DashboardLayout so the launcher in the header, the drawer,
 * the coachmark above the page and the Dashboard's card all read one source.
 */
export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const userId: number | string | null = user?.id ?? null;
  const role: string | null = user?.role ?? null;
  const eligible = role !== null && GUIDE_ROLES.includes(role);

  const [state, setState] = useState<OnboardingState>(() => readOnboardingState(userId));
  const [loadedFor, setLoadedFor] = useState(userId);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tourReplay, setTourReplay] = useState(false);

  // A different person signed in on the same browser: their record, not ours.
  useEffect(() => {
    if (loadedFor !== userId) {
      setState(readOnboardingState(userId));
      setLoadedFor(userId);
    }
  }, [userId, loadedFor]);

  // Persist every change. Cheap, and it keeps the record honest if the tab is
  // closed mid-way through a task.
  useEffect(() => {
    if (loadedFor === userId) writeOnboardingState(userId, state);
  }, [state, userId, loadedFor]);

  const enabled = eligible && !state.hidden;
  const signals = useOnboardingSignals({
    restaurantId: user?.restaurantId,
    branchId: selectedBranch?.id,
    role,
    enabled,
  });

  const progress = useMemo(
    () => computeProgress(signals, { visited: state.visited, learned: state.learned }, role),
    [signals, state.visited, state.learned, role],
  );

  const hasRestaurant = signals.branchCount !== null && signals.branchCount > 0;
  const visible = enabled && hasRestaurant;

  // ── Visit tasks tick when their page (and tab, if named) is opened ─────
  const currentTab = searchParams.get("tab");
  useEffect(() => {
    if (!visible) return;
    const hits = progress.tasks.filter(
      (q) => q.kind === "visit" && !q.done && locationMatchesTask(q, location.pathname, currentTab),
    );
    if (hits.length === 0) return;
    setState((prev) => {
      const fresh = hits.map((q) => q.id).filter((id) => !prev.visited.includes(id));
      return fresh.length ? { ...prev, visited: [...prev.visited, ...fresh] } : prev;
    });
  }, [location.pathname, currentTab, progress.tasks, visible]);

  // ── Celebrations ────────────────────────────────────────────────────────
  // Keyed on the *set* of done tasks and complete chapters, so this runs when
  // something changes and not on every render that rebuilds the arrays.
  const doneIds = progress.tasks.filter((q) => q.done === true).map((q) => q.id);
  const doneKey = doneIds.join("|");
  const completeChapterIds = progress.chapters.filter((l) => l.complete).map((l) => l.id);
  const chapterKey = completeChapterIds.join("|");

  useEffect(() => {
    if (!visible || !progress.ready) return;

    if (!state.seeded) {
      // First fully-loaded look at this account: record what is already done
      // without fanfare. See OnboardingState.seeded.
      setState((prev) => ({
        ...prev,
        seeded: true,
        celebrated: Array.from(new Set([...prev.celebrated, ...doneIds])),
        celebratedChapters: Array.from(new Set([...prev.celebratedChapters, ...completeChapterIds])),
      }));
      return;
    }

    const newTasks = progress.tasks.filter(
      (q) => q.done === true && !state.celebrated.includes(q.id),
    );
    const newChapters = progress.chapters.filter(
      (l) => l.complete && !state.celebratedChapters.includes(l.id),
    );
    if (newTasks.length === 0 && newChapters.length === 0) return;

    if (newTasks.length > MAX_INDIVIDUAL_TOASTS) {
      const points = newTasks.reduce((sum, q) => sum + q.points, 0);
      notifySuccess(`${newTasks.length} tasks complete — +${points} pts`);
    } else {
      newTasks.forEach((q) => notifySuccess(`Task complete: ${q.title} — +${q.points} pts`));
    }
    newChapters.forEach((l) =>
      notifySuccess(
        progress.allComplete
          ? `Every task done — final badge: ${progress.badge}`
          : `Chapter ${l.id} complete — new badge: ${l.badge}`,
      ),
    );

    setState((prev) => ({
      ...prev,
      celebrated: Array.from(new Set([...prev.celebrated, ...newTasks.map((q) => q.id)])),
      celebratedChapters: Array.from(
        new Set([...prev.celebratedChapters, ...newChapters.map((l) => l.id)]),
      ),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- doneKey/chapterKey stand in for the arrays they summarise
  }, [visible, progress.ready, doneKey, chapterKey, state.seeded]);

  // ── Actions ─────────────────────────────────────────────────────────────
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const finishWelcome = useCallback(() => {
    setTourReplay(false);
    setState((prev) => (prev.welcomed ? prev : { ...prev, welcomed: true }));
  }, []);

  const replayTour = useCallback(() => {
    setDrawerOpen(false);
    setTourReplay(true);
  }, []);

  const hideGuide = useCallback(() => {
    setDrawerOpen(false);
    setState((prev) => ({ ...prev, hidden: true }));
  }, []);

  const showGuide = useCallback(() => {
    setState((prev) => ({ ...prev, hidden: false }));
    setDrawerOpen(true);
  }, []);

  const goToTask = useCallback(
    (task: Task) => {
      setDrawerOpen(false);
      const joiner = task.href.includes("?") ? "&" : "?";
      navigate(`${task.href}${joiner}${TASK_PARAM}=${encodeURIComponent(task.id)}`);
    },
    [navigate],
  );

  const completeLesson = useCallback((taskId: string) => {
    setState((prev) =>
      prev.learned.includes(taskId) ? prev : { ...prev, learned: [...prev.learned, taskId] },
    );
  }, []);

  const clearActiveTask = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete(TASK_PARAM);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const activeTaskId = searchParams.get(TASK_PARAM);
  const activeTask = useMemo(
    () => (visible ? (progress.tasks.find((q) => q.id === activeTaskId) ?? null) : null),
    [visible, progress.tasks, activeTaskId],
  );

  const showWelcome = visible && (!state.welcomed || tourReplay);

  const value = useMemo<OnboardingContextValue>(
    () => ({
      progress,
      state,
      visible,
      drawerOpen,
      openDrawer,
      closeDrawer,
      showWelcome,
      finishWelcome,
      replayTour,
      hideGuide,
      showGuide,
      activeTask,
      goToTask,
      clearActiveTask,
      completeLesson,
    }),
    [
      progress,
      state,
      visible,
      drawerOpen,
      openDrawer,
      closeDrawer,
      showWelcome,
      finishWelcome,
      replayTour,
      hideGuide,
      showGuide,
      activeTask,
      goToTask,
      clearActiveTask,
      completeLesson,
    ],
  );

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export { DEFAULT_ONBOARDING_STATE };
