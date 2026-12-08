import { useState } from "react";
import {
  AcademicCapIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MapIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { CheckCircleIcon, CheckIcon, XCircleIcon } from "@heroicons/react/24/solid";
import { Button } from "@/design/components/buttons";
import { useOnboarding } from "./OnboardingProvider";
import type { TaskStatus } from "./tasks";

/**
 * The in-page objective tracker — the strip a game pins to the top of the
 * screen while you are on a task: which objective you are on, what to do
 * right now, and how many are left. One step at a time, with Back/Next to
 * walk through them; "All steps" unfolds the full list for people who prefer
 * to read ahead.
 *
 * A lesson task uses the same strip differently: its row says where to look,
 * and the panel underneath holds the teaching and the one question. Answer
 * correctly and the task completes; answer wrongly and the explanation is
 * offered as a hint before trying again.
 *
 * It is deliberately one row tall when folded. The page underneath is where
 * the work happens, so the tracker must not push it out of view.
 *
 * Rendered once by DashboardLayout above the routed page, driven by `?task=`
 * in the URL, so no page needs to know about the guide. When the data behind
 * the task lands, it flips to the completed state and offers the next task.
 */
export function TaskTracker() {
  const ctx = useOnboarding();
  if (!ctx || !ctx.activeTask) return null;
  // Keyed on the task so the step counter starts over for a new task.
  return <Tracker key={ctx.activeTask.id} />;
}

const KIND_LABEL = { data: "Task", visit: "Explore", lesson: "Lesson" } as const;

function Tracker() {
  const ctx = useOnboarding()!;
  const { activeTask: task, progress, clearActiveTask, goToTask, openDrawer } = ctx;
  const [step, setStep] = useState(0);
  // Lessons open unfolded: the teaching is the point of the visit.
  const [expanded, setExpanded] = useState(task?.kind === "lesson");

  if (!task) return null;
  const done = task.done === true;
  const isLesson = task.kind === "lesson";
  const chapter = progress.chapters.find((l) => l.id === task.chapter);
  const next = progress.nextTask && progress.nextTask.id !== task.id ? progress.nextTask : null;
  const total = task.steps.length;
  const last = step >= total - 1;

  const overline = [
    chapter ? `Chapter ${chapter.id}` : null,
    chapter ? `${KIND_LABEL[task.kind]} ${chapter.tasks.findIndex((q) => q.id === task.id) + 1} of ${chapter.total}` : null,
    `+${task.points} pts`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      role="region"
      aria-label={`Task: ${task.title}`}
      className={`mb-3 overflow-hidden rounded-xl border shadow-sm ${
        done ? "border-success-300 bg-success-50" : "border-gray-200 bg-white"
      }`}
    >
      <div className="flex items-stretch">
        {/* Accent rail */}
        <div
          className={`w-1 shrink-0 ${done ? "bg-success-500" : isLesson ? "bg-secondary-600" : "bg-primary-600"}`}
          aria-hidden="true"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-2 px-3 py-2.5 lg:flex-row lg:items-center lg:gap-4">
          {/* Identity: icon + overline + title */}
          <div className="flex min-w-0 items-center gap-3 lg:w-[300px] lg:shrink-0">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white ${
                done ? "bg-success-600" : isLesson ? "bg-secondary-600" : "bg-primary-600"
              }`}
            >
              {done ? (
                <CheckIcon className="h-5 w-5" aria-hidden="true" />
              ) : isLesson ? (
                <AcademicCapIcon className="h-4.5 w-4.5" aria-hidden="true" />
              ) : (
                <MapIcon className="h-4.5 w-4.5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p
                className={`truncate text-[10px] font-bold uppercase tracking-[0.14em] ${
                  done ? "text-success-700" : isLesson ? "text-secondary-700" : "text-primary-700"
                }`}
              >
                {done ? `${KIND_LABEL[task.kind]} complete` : overline}
              </p>
              <h2 className="truncate text-[14px] font-black leading-5 tracking-tight text-gray-900">
                {task.title}
              </h2>
            </div>
          </div>

          {/* Middle: current objective, or the completion line */}
          <div className="min-w-0 flex-1">
            {done ? (
              <p className="flex items-center gap-1.5 text-[12px] text-success-800">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-success-600" aria-hidden="true" />
                <span>
                  <span className="font-bold">Done</span> — +{task.points} pts earned.{" "}
                  {next ? "Ready for the next one?" : "Open the guide to see what is left."}
                </span>
              </p>
            ) : isLesson ? (
              <p className="text-[12px] text-gray-700 lg:line-clamp-1">
                <span className="font-bold text-gray-900">Where to look:</span> {task.steps[0]}
              </p>
            ) : (
              <div className="flex items-center gap-3">
                <Stepper total={total} current={step} onSelect={setStep} />
                <p className="min-w-0 flex-1 truncate text-[12px] text-gray-700 lg:whitespace-normal lg:line-clamp-1">
                  <span className="font-bold text-gray-900">Step {step + 1}:</span>{" "}
                  {task.steps[step]}
                </p>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex shrink-0 items-center gap-1.5 self-end lg:self-auto">
            {done ? (
              next ? (
                <Button
                  size="sm"
                  onClick={() => goToTask(next)}
                  rightIcon={<ArrowRightIcon className="h-3.5 w-3.5" />}
                >
                  Next task: {next.title}
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={openDrawer}>
                  Open the guide
                </Button>
              )
            ) : isLesson ? (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                aria-label={expanded ? "Hide the lesson" : "Show the lesson"}
                className="flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-100"
              >
                {expanded ? "Hide lesson" : "Show lesson"}
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 transition ${expanded ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
            ) : (
              <>
                <TallyChip task={task} />
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  disabled={step === 0}
                  aria-label="Previous step"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(total - 1, s + 1))}
                  disabled={last}
                  aria-label="Next step"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRightIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-expanded={expanded}
                  aria-label={expanded ? "Hide all steps" : "Show all steps"}
                  className="flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-100"
                >
                  All steps
                  <ChevronDownIcon
                    className={`h-3.5 w-3.5 transition ${expanded ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={clearActiveTask}
              aria-label="Dismiss task guide"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-black/5 hover:text-gray-700"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Lesson panel */}
      {!done && isLesson && expanded && task.lesson && <LessonPanel task={task} />}

      {/* Full step list */}
      {!done && !isLesson && expanded && (
        <div className="border-t border-gray-100 bg-gray-50/70 px-4 py-3 pl-5">
          <p className="mb-2 text-[11px] leading-5 text-gray-600">{task.summary}</p>
          <ol className="space-y-0">
            {task.steps.map((text, i) => {
              const state = i < step ? "past" : i === step ? "current" : "todo";
              return (
                <li key={i} className="relative flex gap-3 pb-2.5 last:pb-0">
                  {i < total - 1 && (
                    <span
                      className="absolute left-[9px] top-5 h-[calc(100%-14px)] w-px bg-gray-200"
                      aria-hidden="true"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setStep(i)}
                    aria-label={`Go to step ${i + 1}`}
                    className={`relative z-10 mt-px flex h-[19px] w-[19px] shrink-0 items-center justify-center text-[10px] font-bold transition ${
                      state === "current"
                        ? "bg-primary-600 text-white ring-4 ring-primary-100"
                        : state === "past"
                          ? "bg-success-600 text-white"
                          : "border border-gray-300 bg-white text-gray-500 hover:border-gray-400"
                    }`}
                  >
                    {state === "past" ? <CheckIcon className="h-3 w-3" aria-hidden="true" /> : i + 1}
                  </button>
                  <p
                    className={`text-[12px] leading-5 ${
                      state === "current"
                        ? "font-semibold text-gray-900"
                        : state === "past"
                          ? "text-gray-400"
                          : "text-gray-600"
                    }`}
                  >
                    {text}
                  </p>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-[11px] text-gray-500">
            {task.kind === "visit"
              ? "Opening this screen is the task — it is already ticking off."
              : task.tally
                ? `Completes on its own at ${task.tally.target} ${task.tally.noun} — you have ${task.tally.current} so far.`
                : "Completes on its own once you save — nothing to tick."}
          </p>
        </div>
      )}
    </section>
  );
}

/**
 * The teaching and its one question. The wrong answer is not a dead end: the
 * explanation appears as a hint and the options stay live, because the goal is
 * that the person leaves knowing the thing, not that they were scored on it.
 */
function LessonPanel({ task }: { task: TaskStatus }) {
  const ctx = useOnboarding()!;
  const lesson = task.lesson!;
  const [picked, setPicked] = useState<number | null>(null);
  const wrong = picked !== null && picked !== lesson.answer;

  const choose = (i: number) => {
    setPicked(i);
    if (i === lesson.answer) ctx.completeLesson(task.id);
  };

  return (
    <div className="border-t border-gray-100 bg-secondary-50/40 px-4 py-3 pl-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-secondary-700">
            The idea
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {lesson.points.map((point, i) => (
              <li key={i} className="flex gap-2 text-[12px] leading-5 text-gray-700">
                <span
                  className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-secondary-400"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-secondary-100 bg-white p-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-secondary-700">
            Check yourself · +{task.points} pts
          </p>
          <p className="mt-1 text-[12px] font-semibold leading-5 text-gray-900">{lesson.question}</p>
          <div role="group" aria-label="Answers" className="mt-2 space-y-1.5">
            {lesson.options.map((option, i) => {
              const isPicked = picked === i;
              const isWrongPick = isPicked && i !== lesson.answer;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => choose(i)}
                  aria-pressed={isPicked}
                  className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12px] leading-5 transition ${
                    isWrongPick
                      ? "border-danger-300 bg-danger-50 text-danger-800"
                      : "border-gray-200 bg-white text-gray-700 hover:border-secondary-300 hover:bg-secondary-50"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                      isWrongPick ? "bg-danger-600 text-white" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {isWrongPick ? <XCircleIcon className="h-4 w-4" aria-hidden="true" /> : String.fromCharCode(65 + i)}
                  </span>
                  <span>{option}</span>
                </button>
              );
            })}
          </div>
          {wrong && (
            <p role="status" className="mt-2 text-[11px] leading-4 text-danger-700">
              <span className="font-bold">Not quite.</span> {lesson.explanation} Try again.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The live count for a counted task — "2 / 5 dishes" with a sliver of a bar —
 * or, for a yes/no task, a quiet note that saving is what finishes it. This
 * is the answer to "I added two dishes, why is it not done?"
 */
function TallyChip({ task }: { task: TaskStatus }) {
  const t = task.tally;
  if (!t) {
    return (
      <span className="hidden whitespace-nowrap rounded-lg bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-500 md:inline">
        {task.kind === "visit" ? "Ticks on arrival" : "Completes on save"}
      </span>
    );
  }
  const pct = t.target === 0 ? 0 : Math.round((t.current / t.target) * 100);
  return (
    <span
      className="flex flex-col gap-1 rounded-lg border border-warning-200 bg-warning-50 px-2.5 py-1"
      aria-label={`${t.current} of ${t.target} ${t.noun}`}
    >
      <span className="whitespace-nowrap text-[11px] font-bold leading-none text-warning-800">
        {t.current} / {t.target} <span className="font-semibold text-warning-700">{t.noun}</span>
      </span>
      <span className="h-1 w-full overflow-hidden bg-warning-200/70" aria-hidden="true">
        <span className="block h-full bg-warning-500 transition-all" style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

/** Numbered dots with connectors; the current one is filled, earlier ones ticked. */
function Stepper({
  total,
  current,
  onSelect,
}: {
  total: number;
  current: number;
  onSelect: (i: number) => void;
}) {
  return (
    <ol className="hidden shrink-0 items-center sm:flex" aria-label="Steps">
      {Array.from({ length: total }, (_, i) => {
        const past = i < current;
        const active = i === current;
        return (
          <li key={i} className="flex items-center">
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-label={`Step ${i + 1}`}
              aria-current={active ? "step" : undefined}
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold transition ${
                active
                  ? "bg-primary-600 text-white ring-4 ring-primary-100"
                  : past
                    ? "bg-success-600 text-white"
                    : "border border-gray-300 bg-white text-gray-500 hover:border-gray-400"
              }`}
            >
              {past ? <CheckIcon className="h-3 w-3" aria-hidden="true" /> : i + 1}
            </button>
            {i < total - 1 && (
              <span
                className={`h-px w-4 ${past ? "bg-success-400" : "bg-gray-200"}`}
                aria-hidden="true"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default TaskTracker;
