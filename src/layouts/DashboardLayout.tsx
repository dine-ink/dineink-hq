import { Outlet, Link, NavLink, useNavigate } from "react-router-dom";
import { useState } from "react";
import Logo, { LogoWordmark } from "@/components/common/Logo";
import { logoMarkClasses } from "@/components/common/logoTokens";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  Menu,
  MenuButton,
  MenuItems,
  MenuItem,
} from "@headlessui/react";
import {
  Bars3Icon,
  BellIcon,
  BuildingStorefrontIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  CreditCardIcon,
  HomeIcon,
  UsersIcon,
  XMarkIcon,
  DocumentChartBarIcon,
  CalendarDaysIcon,
  BanknotesIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowsRightLeftIcon,
  FireIcon,
  ArrowDownTrayIcon,
  TruckIcon,
  ClipboardDocumentCheckIcon,
  ScaleIcon,
  DocumentTextIcon,
  ChartBarSquareIcon,
  BeakerIcon,
  PresentationChartLineIcon,
  BuildingLibraryIcon,
  Squares2X2Icon,
  SparklesIcon,
  WrenchScrewdriverIcon,
  UserGroupIcon,
  ShieldCheckIcon,
  ChatBubbleLeftRightIcon,
  MapIcon,
} from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  GUIDE_ROLES,
  OnboardingProvider,
  TaskTracker,
  GuideDrawer,
  GuideLauncher,
  WelcomeTour,
  useOnboarding,
} from "@/components/onboarding";
import { setSelectedBranch } from "@/store/slices/branchSlice";
import { setPreset, setCustomRange } from "@/store/slices/dateRangeSlice";
import type { Preset } from "@/store/slices/dateRangeSlice";
import { clampToToday, todayISO } from "@/utils/dates";

/**
 * The sidebar, grouped.
 *
 * These twenty-eight destinations were one flat list, which meant finding
 * "Investment Analysis" was a linear scan past Attendance, Kitchen and Vendors.
 * Grouping them is the whole nav design — to move an item, move its line.
 *
 * `roles` on an item hides it from anyone whose role isn't listed, backing the
 * RequireRole route guard on the same pages (see routes/RequireRole.tsx). A
 * group whose items are all hidden disappears with them.
 */
const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: HomeIcon },
      { name: "Executive Dashboard", href: "/dashboard/executive", icon: Squares2X2Icon },
      { name: "AI Financial Advisor", href: "/dashboard/ai-advisor", icon: SparklesIcon },
    ],
  },
  {
    label: "Analytics",
    items: [
      { name: "Insights", href: "/dashboard/insights", icon: ChartBarIcon },
      { name: "Reports", href: "/dashboard/reports", icon: DocumentChartBarIcon },
      { name: "Compare", href: "/dashboard/comparison", icon: ArrowsRightLeftIcon },
    ],
  },
  {
    label: "Finance & Planning",
    items: [
      { name: "Financial Statements", href: "/dashboard/financial-statements", icon: DocumentTextIcon },
      { name: "Budget vs Actual", href: "/dashboard/budget", icon: ChartBarSquareIcon },
      { name: "Forecasting", href: "/dashboard/forecasting", icon: PresentationChartLineIcon },
      { name: "Scenario Analysis", href: "/dashboard/scenario-analysis", icon: BeakerIcon },
      { name: "Investment Analysis", href: "/dashboard/investment-analysis", icon: BuildingLibraryIcon },
      { name: "Cash Flow", href: "/dashboard/cash-flow", icon: BanknotesIcon, roles: ["OWNER", "MANAGER"] },
    ],
  },
  {
    label: "Money",
    items: [
      { name: "Bills", href: "/dashboard/bills", icon: CreditCardIcon },
      { name: "Cash", href: "/dashboard/cash", icon: BanknotesIcon },
      { name: "Dues", href: "/dashboard/dues", icon: DocumentTextIcon, roles: ["OWNER", "MANAGER"] },
      { name: "Banking", href: "/dashboard/banking", icon: BuildingLibraryIcon, roles: ["OWNER", "MANAGER"] },
    ],
  },
  {
    label: "Operations",
    items: [
      { name: "Menu & Recipes", href: "/dashboard/menu-management", icon: ClipboardDocumentListIcon },
      { name: "Kitchen", href: "/dashboard/kitchen", icon: FireIcon },
      { name: "Shops", href: "/dashboard/shops", icon: BuildingStorefrontIcon },
      { name: "Stock Audit", href: "/dashboard/daily-stock-audit", icon: ClipboardDocumentCheckIcon },
      { name: "Equipment", href: "/dashboard/equipment", icon: WrenchScrewdriverIcon, roles: ["OWNER", "MANAGER"] },
      { name: "Vendors", href: "/dashboard/vendors", icon: TruckIcon },
      { name: "Procurement Intelligence", href: "/dashboard/procurement-intelligence", icon: ScaleIcon },
    ],
  },
  {
    label: "People",
    items: [
      { name: "Customers", href: "/dashboard/customers", icon: UsersIcon },
      { name: "Attendance", href: "/dashboard/attendance", icon: CalendarDaysIcon },
      { name: "Labor & Capacity", href: "/dashboard/labor-capacity", icon: UserGroupIcon, roles: ["OWNER", "MANAGER"] },
      { name: "WhatsApp", href: "/dashboard/whatsapp", icon: ChatBubbleLeftRightIcon, roles: ["OWNER", "MANAGER"] },
    ],
  },
  {
    label: "Admin",
    items: [
      { name: "Compliance", href: "/dashboard/compliance", icon: ShieldCheckIcon, roles: ["OWNER", "MANAGER"] },
    ],
  },
];

const navLinkCls = (isActive: boolean, collapsed: boolean) =>
  `group relative flex items-center rounded-md text-[11px] font-semibold transition-colors ${
    collapsed ? "justify-center p-2" : "gap-2.5 px-2.5 py-1.5"
  } ${isActive ? "bg-white/15 text-white" : "text-white/65 hover:bg-white/10 hover:text-white"}`;

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "7D" },
  { key: "month", label: "30D" },
  { key: "quarter", label: "90D" },
  { key: "custom", label: "Custom" },
];

/** "12 Apr" / "12 Apr 24" — the raw ISO strings read as machine output in a header. */
const fmtRangeDate = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "2-digit" }),
  });
};

/**
 * The Getting Started guide is mounted here, once, around the whole shell: its
 * launcher sits in the top bar, its coachmark above every routed page, and its
 * drawer and welcome tour portal over everything. Every dashboard page lives
 * under this layout, so one provider covers them all.
 */
export default function DashboardLayout() {
  return (
    <OnboardingProvider>
      <DashboardShell />
    </OnboardingProvider>
  );
}

function DashboardShell() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const onboarding = useOnboarding();

  // Redux state
  const { branches, selectedBranch } = useAppSelector((s) => s.branch);
  const { user, token } = useAppSelector((s) => s.auth);
  const { preset, from, to } = useAppSelector((s) => s.dateRange);

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(user?.role)),
  })).filter((group) => group.items.length > 0);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customFrom, setCustomFrom] = useState(from);
  const [customTo, setCustomTo] = useState(to);
  const [downloading, setDownloading] = useState(false);

  const handlePresetClick = (p: Preset) => {
    if (p === "custom") {
      setShowCustomPicker((v) => !v);
    } else {
      setShowCustomPicker(false);
      dispatch(setPreset(p));
    }
  };

  const handleCustomApply = () => {
    if (customFrom && customTo) {
      dispatch(setCustomRange({ from: customFrom, to: customTo }));
      setShowCustomPicker(false);
    }
  };

  const handleDownload = async () => {
    if (!user?.restaurantId || !selectedBranch?.id || !token) return;
    try {
      setDownloading(true);
      // Dynamically imported — jszip/jspdf/exceljs (pulled in transitively
      // via generateFullReport.ts) are only fetched when a download is
      // actually requested, instead of being forced into every dashboard
      // page's bundle just because this layout wraps all of them.
      const { generateAndDownloadFullReport } =
        await import("@/utils/generateFullReport");
      await generateAndDownloadFullReport({
        restaurantName: user?.name || "Restaurant",
        branchName: selectedBranch?.name || "Branch",
        from,
        to,
        restaurantId: user.restaurantId,
        branchId: selectedBranch.id,
        token,
        apiUrl: import.meta.env.VITE_API_URL,
        areaSqFt: selectedBranch?.areaSqFt,
      });
    } catch (e) {
      console.error("Report download failed", e);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* ── MOBILE SIDEBAR ─────────────────────────────────── */}
      <Dialog
        open={sidebarOpen}
        onClose={setSidebarOpen}
        className="relative z-40 lg:hidden"
      >
        <DialogBackdrop className="fixed inset-0 bg-black/50 backdrop-blur-sm" />
        <div className="fixed inset-0 flex">
          <DialogPanel className="relative flex w-72 flex-col bg-[#b10000] pt-5 pb-4">
            <div className="absolute top-3 right-3">
              <button
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="px-5 pb-4">
              <Logo
                tone="onColor"
                size="md"
                subtitle="Restaurant Intelligence"
              />
            </div>
            <nav className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-3">
              {visibleGroups.map((group) => (
                <div key={group.label}>
                  <p className="mb-1 px-2 text-[9px] font-bold uppercase tracking-[0.18em] text-white/40">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => (
                      <NavLink
                        key={item.name}
                        to={item.href}
                        end
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium transition ${
                            isActive
                              ? "bg-white/15 text-white"
                              : "text-white/75 hover:bg-white/10 hover:text-white"
                          }`
                        }
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        {item.name}
                      </NavLink>
                    ))}
                  </div>
                </div>
              ))}
            </nav>
          </DialogPanel>
        </div>
      </Dialog>

      {/* ── DESKTOP SIDEBAR ────────────────────────────────── */}
      <div
        className={`hidden transition-all duration-200 lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:flex-col ${collapsed ? "lg:w-[56px]" : "lg:w-[200px]"}`}
      >
        <div className="flex h-full flex-col overflow-hidden bg-[#b10000]">
          {/* h-11 matches the top bar exactly, so the brand block and the bar
              read as one band across the junction rather than missing by 4px. */}
          <div
            className={`flex h-11 shrink-0 items-center gap-2 border-b border-white/15 ${collapsed ? "justify-center px-2" : "px-3"}`}
          >
            <Link
              to="/dashboard"
              aria-label="Go to dashboard"
              className={`${logoMarkClasses("onColor", "sm")} shrink-0 transition hover:bg-white/30`}
            >
              D
            </Link>
            {!collapsed && (
              <div className="min-w-0 flex-1 overflow-hidden">
                <LogoWordmark tone="onColor" size="sm" subtitle="Restaurant OS" />
              </div>
            )}
          </div>

          <nav className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto px-2 pt-2.5 pb-2">
            {visibleGroups.map((group, i) => (
              <div key={group.label}>
                {collapsed ? (
                  // A rule instead of a label: the grouping still reads, and a
                  // 56px rail has no room for one.
                  i > 0 && <div className="mx-2 mb-2 border-t border-white/15" />
                ) : (
                  <p className="mb-1 px-1.5 text-[8px] font-bold uppercase tracking-[0.18em] text-white/40">
                    {group.label}
                  </p>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.name}
                      to={item.href}
                      end
                      className={({ isActive }) => navLinkCls(isActive, collapsed)}
                      title={collapsed ? item.name : undefined}
                    >
                      {({ isActive }) => (
                        <>
                          {/* The active marker reads even when the label is hidden. */}
                          {isActive && (
                            <span
                              className="absolute inset-y-1 left-0 w-0.5 bg-white"
                              aria-hidden
                            />
                          )}
                          <item.icon className="h-4 w-4 shrink-0" />
                          {!collapsed && <span className="truncate">{item.name}</span>}
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          {/* One collapse control, in one place, in both states. */}
          <button
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex shrink-0 items-center justify-center gap-1.5 border-t border-white/15 py-2 text-[10px] font-semibold text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            {collapsed ? (
              <ChevronRightIcon className="h-3.5 w-3.5" />
            ) : (
              <>
                <ChevronLeftIcon className="h-3.5 w-3.5" />
                Collapse
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── MAIN AREA ──────────────────────────────────────── */}
      <div
        className={`flex h-dvh flex-col overflow-hidden transition-all duration-200 ${collapsed ? "lg:pl-[56px]" : "lg:pl-[200px]"}`}
      >
        {/* TOP BAR */}
        <header className="z-20 shrink-0 bg-[#b10000]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 lg:h-11 lg:flex-nowrap lg:justify-between lg:px-4 lg:py-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="relative -m-1.5 shrink-0 p-1.5 text-white lg:hidden"
            >
              <Bars3Icon className="h-6 w-6" />
            </button>
            <div className="lg:hidden">
              <LogoWordmark tone="onColor" size="sm" />
            </div>

            {/* ── GLOBAL DATE FILTER ─────────────────────────── */}
            <div className="no-scrollbar relative order-last w-full min-w-0 overflow-x-auto border-t border-white/10 py-1.5 lg:order-none lg:w-auto lg:flex-1 lg:border-t-0 lg:px-4">
              <div className="flex items-center gap-2 whitespace-nowrap">
                <div className="flex items-center gap-0.5 rounded-md bg-black/15 p-0.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => handlePresetClick(p.key)}
                      aria-pressed={preset === p.key}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                        preset === p.key
                          ? "bg-white text-[#b10000]"
                          : "text-white/70 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <span className="text-[11px] tabular-nums text-white/60">
                  {fmtRangeDate(from)} – {fmtRangeDate(to)}
                </span>

                {showCustomPicker && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={customFrom}
                      max={customTo || todayISO()}
                      onChange={(e) => setCustomFrom(clampToToday(e.target.value))}
                      aria-label="Range start"
                      className="h-7 rounded-md border border-white/25 bg-white/15 px-2 text-[11px] text-white outline-none focus:border-white/50"
                    />
                    <span className="text-[11px] text-white/60">–</span>
                    <input
                      type="date"
                      value={customTo}
                      min={customFrom || undefined}
                      max={todayISO()}
                      onChange={(e) => setCustomTo(clampToToday(e.target.value))}
                      aria-label="Range end"
                      className="h-7 rounded-md border border-white/25 bg-white/15 px-2 text-[11px] text-white outline-none focus:border-white/50"
                    />
                    <button
                      onClick={handleCustomApply}
                      className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-[#b10000] transition hover:bg-white/90"
                    >
                      Apply
                    </button>
                    <button
                      onClick={() => setShowCustomPicker(false)}
                      aria-label="Close date picker"
                      className="rounded p-1 text-white/60 transition hover:bg-white/10 hover:text-white"
                    >
                      <XMarkIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {/* Branch selector */}
              {branches.length > 0 && (
                <select
                  aria-label="Branch"
                  value={selectedBranch?.id || ""}
                  onChange={(e) => {
                    const b = branches.find((b: any) => b.id === Number(e.target.value));
                    if (b) dispatch(setSelectedBranch(b));
                  }}
                  className="min-w-[90px] max-w-[140px] cursor-pointer appearance-none rounded-md border border-white/25 bg-white/10 py-1 pl-2 pr-7 text-[11px] font-semibold text-white outline-none transition hover:bg-white/20 focus:border-white/50"
                  style={{
                    backgroundImage:
                      "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='white' viewBox='0 0 20 20'%3E%3Cpath fill-rule='evenodd' d='M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z' clip-rule='evenodd'/%3E%3C/svg%3E\")",
                    backgroundRepeat: "no-repeat",
                    backgroundPosition: "right 6px center",
                    backgroundSize: "12px",
                  }}
                >
                  {branches.map((b: any) => (
                    <option key={b.id} value={b.id} className="bg-white text-gray-900">
                      {b.name}
                    </option>
                  ))}
                </select>
              )}

              {/* Download Report */}
              <button
                onClick={handleDownload}
                disabled={downloading}
                title="Download full report"
                className="flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {downloading ? (
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                ) : (
                  <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                )}
                <span className="hidden lg:inline">
                  {downloading ? "Generating…" : "Export"}
                </span>
              </button>

              {/* Guide — progress ring + opens the Getting Started drawer */}
              <GuideLauncher />

              <button
                aria-label="Notifications"
                className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white transition hover:bg-white/20"
              >
                <BellIcon className="h-4 w-4" />
              </button>

              <Menu as="div" className="relative">
                <MenuButton className="flex items-center gap-1.5 rounded-md bg-white/10 px-1.5 py-1 transition hover:bg-white/20">
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-white/30 text-[10px] font-bold text-white">
                    {user?.name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                  <ChevronDownIcon className="h-3 w-3 text-white/70" />
                </MenuButton>
                <MenuItems className="absolute right-0 top-full z-50 mt-1.5 w-56 overflow-hidden border border-gray-200 bg-white shadow-lg">
                  <div className="border-b border-gray-100 px-3 py-2">
                    <p className="text-[12px] font-bold text-gray-900">{user?.name}</p>
                    <p className="truncate text-[11px] text-gray-400">{user?.email}</p>
                  </div>
                  <div className="py-1">
                    <MenuItem>
                      <button
                        onClick={() => navigate("/dashboard/settings")}
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12px] text-gray-700 transition hover:bg-gray-50"
                      >
                        <Cog6ToothIcon className="h-4 w-4 text-gray-400" />
                        Account Settings
                      </button>
                    </MenuItem>
                    {/* The way back to the guide after "Hide guide". Only for
                        roles that get it at all — staff logins never see it. */}
                    {onboarding && GUIDE_ROLES.includes(user?.role) && (
                      <MenuItem>
                        <button
                          onClick={() => onboarding.showGuide()}
                          className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12px] text-gray-700 transition hover:bg-gray-50"
                        >
                          <MapIcon className="h-4 w-4 text-gray-400" />
                          Getting Started guide
                        </button>
                      </MenuItem>
                    )}
                    <div className="my-1 border-t border-gray-100" />
                    <MenuItem>
                      <button
                        onClick={() => {
                          localStorage.clear();
                          window.location.href = "/login";
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12px] font-semibold text-red-600 transition hover:bg-red-50"
                      >
                        <XMarkIcon className="h-4 w-4" />
                        Sign Out
                      </button>
                    </MenuItem>
                  </div>
                </MenuItems>
              </Menu>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-100 px-3 py-3 sm:px-4">
          {/* Steps for the task being followed on this page (from ?task=) */}
          <TaskTracker />
          <Outlet />
        </main>
      </div>

      {/* Portalled overlays: the guide and the first-run tutorial */}
      <GuideDrawer />
      <WelcomeTour />
    </div>
  );
}
