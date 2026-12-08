import { Fragment, useEffect, useState } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  LockClosedIcon,
  TrophyIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { CheckCircleIcon } from "@heroicons/react/24/solid";
import { Button } from "@/design/components/buttons";
import { IconButton } from "@/design/components/buttons/IconButton";
import { useOnboarding } from "./OnboardingProvider";
import type { ChapterProgress, TaskKind, TaskStatus } from "./tasks";

/** How each kind of task is labelled in the list — Do, Discover, Learn. */
const KIND_CHIP: Record<TaskKind, { label: string; className: string }> = {
  data: { label: "Setup", className: "bg-primary-50 text-primary-700" },
  visit: { label: "Explore", className: "bg-info-50 text-info-700" },
  lesson: { label: "Learn", className: "bg-secondary-50 text-secondary-700" },
};

const GO_LABEL: Record<TaskKind, string> = {
  data: "Start task",
  visit: "Take me there",
  lesson: "Open the lesson",
};

/**
 * The guide: every chapter and every task, with what each is for, how to
 * do it, and a Go button that opens the page with the steps pinned at the top.
 *
 * A slide-over rather than a page so it can be opened from anywhere and closed
 * without losing your place. The chapter you are working on starts expanded;
 * the others fold to a header so the list reads as a path, not a wall.
 */
export function GuideDrawer() {
  const ctx = useOnboarding();
  if (!ctx || !ctx.visible) return null;
  return <GuideDrawerPanel />;
}

function GuideDrawerPanel() {
  const ctx = useOnboarding()!;
  const { progress, drawerOpen, closeDrawer, goToTask, hideGuide, replayTour } = ctx;
  const done = progress.tasks.filter((q) => q.done === true).length;

  return (
    <Transition show={drawerOpen} as={Fragment}>
      <Dialog onClose={closeDrawer} className="relative z-50">
        <TransitionChild
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <DialogBackdrop className="fixed inset-0 bg-black/40 backdrop-blur-sm" />
        </TransitionChild>
        <div className="fixed inset-0 flex justify-end">
          <TransitionChild
            as={Fragment}
            enter="transform transition ease-out duration-250"
            enterFrom="translate-x-full"
            enterTo="translate-x-0"
            leave="transform transition ease-in duration-200"
            leaveFrom="translate-x-0"
            leaveTo="translate-x-full"
          >
            <DialogPanel className="flex h-full w-full max-w-md flex-col bg-white shadow-drawer">
              {/* Header */}
              <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#b10000] to-[#7a0000] px-5 pb-5 pt-4 text-white">
                <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-red-200">
                      Guide
                    </p>
                    <DialogTitle className="mt-0.5 text-[18px] font-black tracking-tight">
                      {progress.allComplete ? "All tasks complete" : "Getting started"}
                    </DialogTitle>
                    <p className="mt-0.5 text-[12px] text-red-100">
                      Badge: <span className="font-bold text-white">{progress.badge}</span>
                      {progress.currentChapter && (
                        <>
                          {" · "}Chapter {progress.currentChapter.id} of {progress.chapters.length}
                        </>
                      )}
                    </p>
                  </div>
                  <IconButton
                    icon={<XMarkIcon className="h-4 w-4" />}
                    aria-label="Close guide"
                    onClick={closeDrawer}
                    variant="ghost"
                    className="!text-white hover:!bg-white/15"
                  />
                </div>
                <div className="relative mt-4">
                  <div className="flex items-baseline justify-between text-[11px]">
                    <span className="font-semibold text-red-100">
                      {done} of {progress.tasks.length} tasks
                    </span>
                    <span className="font-bold">
                      {progress.pointsEarned} / {progress.pointsTotal} pts
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-2 overflow-hidden bg-white/20"
                    role="progressbar"
                    aria-valuenow={progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Setup progress"
                  >
                    <div
                      className="h-full bg-white transition-all duration-500"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Chapters */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                {progress.allComplete && (
                  <div className="mb-4 flex items-start gap-3 rounded-xl border border-success-200 bg-success-50 p-4">
                    <TrophyIcon className="mt-0.5 h-5 w-5 shrink-0 text-success-600" aria-hidden="true" />
                    <div className="text-[12px] text-success-700">
                      <p className="font-bold">You have set up everything DineInk can use.</p>
                      <p className="mt-0.5">
                        The numbers on every screen are now built on your real costs. You can
                        hide this guide below; it stays available from the account menu.
                      </p>
                    </div>
                  </div>
                )}
                <div className="space-y-3">
                  {progress.chapters.map((chapter) => (
                    <ChapterSection
                      key={chapter.id}
                      chapter={chapter}
                      defaultOpen={progress.currentChapter?.id === chapter.id}
                      onGo={goToTask}
                    />
                  ))}
                </div>
              </div>

              {/* Footer */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-surface-border px-4 py-3">
                <Button variant="ghost" size="sm" onClick={replayTour}>
                  Replay tutorial
                </Button>
                <Button variant="ghost" size="sm" onClick={hideGuide} className="text-gray-500">
                  Hide guide
                </Button>
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  );
}

function ChapterSection({
  chapter,
  defaultOpen,
  onGo,
}: {
  chapter: ChapterProgress;
  defaultOpen: boolean;
  onGo: (task: TaskStatus) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // Follow the current chapter as it moves: finishing Chapter 1 opens Chapter 2.
  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  const badge = chapter.complete ? (
    <CheckCircleIcon className="h-6 w-6 text-success-600" aria-hidden="true" />
  ) : (
    <span
      className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black ${
        chapter.unlocked ? "bg-primary-600 text-white" : "bg-gray-200 text-gray-500"
      }`}
    >
      {chapter.unlocked ? chapter.id : <LockClosedIcon className="h-3 w-3" aria-hidden="true" />}
    </span>
  );

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-gray-50"
      >
        {badge}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold text-gray-900">
            Chapter {chapter.id}: {chapter.name}
          </p>
          <p className="truncate text-[11px] text-gray-500">
            {chapter.complete
              ? `Complete — badge earned: ${chapter.badge}`
              : chapter.unlocked
                ? `${chapter.doneCount} of ${chapter.total} done · earns ${chapter.badge}`
                : `Finish Chapter ${chapter.id - 1} to unlock · earns ${chapter.badge}`}
          </p>
        </div>
        <ChevronDownIcon
          className={`h-4 w-4 shrink-0 text-gray-400 transition ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="border-t border-gray-100">
          <p className="px-3 pt-2.5 text-[11px] leading-5 text-gray-500">{chapter.blurb}</p>
          <ul className="divide-y divide-gray-100">
            {chapter.tasks.map((task) => (
              <TaskRow key={task.id} task={task} onGo={onGo} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function TaskRow({ task, onGo }: { task: TaskStatus; onGo: (q: TaskStatus) => void }) {
  const [expanded, setExpanded] = useState(false);
  const done = task.done === true;

  return (
    <li className={done ? "bg-success-50/40" : ""}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
      >
        {done ? (
          <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-success-600" aria-hidden="true" />
        ) : (
          <span
            className="mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 border-gray-300"
            aria-hidden="true"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p
              className={`flex min-w-0 items-center gap-1.5 text-[13px] font-semibold ${done ? "text-gray-500 line-through decoration-gray-300" : "text-gray-900"}`}
            >
              <span
                className={`shrink-0 rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide no-underline ${KIND_CHIP[task.kind].className}`}
              >
                {KIND_CHIP[task.kind].label}
              </span>
              <span className="truncate">{task.title}</span>
            </p>
            <span
              className={`shrink-0 px-2 py-0.5 text-[10px] font-bold ${
                done ? "bg-success-100 text-success-700" : "bg-primary-50 text-primary-700"
              }`}
            >
              +{task.points} pts
            </span>
          </div>
          {!expanded && <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-500">{task.summary}</p>}
          {!done && task.tally && task.tally.current > 0 && (
            <p className="mt-1 text-[10px] font-bold text-warning-700">
              {task.tally.current} of {task.tally.target} {task.tally.noun}
            </p>
          )}
        </div>
      </button>
      {expanded && (
        <div className="px-3 pb-3 pl-11">
          <p className="text-[11px] leading-5 text-gray-600">{task.summary}</p>
          <ol className="mt-2 space-y-1">
            {task.steps.map((step, i) => (
              <li key={i} className="flex gap-2 text-[11px] leading-5 text-gray-700">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[9px] font-bold text-gray-600">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <Button
            size="sm"
            variant={done ? "outline" : "primary"}
            className="mt-3"
            rightIcon={<ArrowRightIcon className="h-3.5 w-3.5" />}
            onClick={() => onGo(task)}
          >
            {done ? "Open page" : GO_LABEL[task.kind]}
          </Button>
        </div>
      )}
    </li>
  );
}

export default GuideDrawer;
