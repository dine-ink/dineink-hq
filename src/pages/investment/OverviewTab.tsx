import { useAppSelector } from "@/store";
import { useGetInvestmentPortfolioQuery } from "@/store/api/investmentApi";
import { fmtCategoryValue, riskLevelFor, signedText } from "./investmentCategories";
import { Metric, MetricStrip, RiskLabel } from "./investmentUi";
import InvestmentCharts from "./InvestmentCharts";
import { EmptyState, Panel, Skeleton, Tally } from "@/components/common/dashboardUi";
import { ExclamationTriangleIcon, TrophyIcon } from "@heroicons/react/24/outline";

/** One project as a row: name and scope on the left, the four figures on the right. */
function ProjectRow({ item }: { item: any }) {
  const { project, metrics } = item;
  const risk = riskLevelFor(metrics.npv, metrics.paybackPeriodYears, project.projectLifeYears);

  const figures = [
    {
      label: "ROI",
      value: metrics.roiPercentage != null ? `${metrics.roiPercentage.toFixed(1)}%` : "—",
      className: signedText(metrics.roiPercentage),
    },
    {
      label: "NPV",
      value: fmtCategoryValue(metrics.npv, "currency"),
      className: signedText(metrics.npv),
    },
    {
      label: "IRR",
      value: metrics.irrPercentage != null ? `${metrics.irrPercentage.toFixed(1)}%` : "—",
      className: "text-gray-900",
    },
    {
      label: "Payback",
      value:
        metrics.paybackPeriodYears != null ? `${metrics.paybackPeriodYears.toFixed(1)}y` : "Never",
      className: metrics.paybackPeriodYears != null ? "text-gray-900" : "text-red-700",
    },
  ];

  return (
    <div className="px-3 py-2 transition-colors hover:bg-gray-50/70">
      <div className="flex items-baseline justify-between gap-3">
        <p className="truncate text-[12px] font-semibold text-gray-900">{project.name}</p>
        <RiskLabel risk={risk} />
      </div>
      <p className="text-[10px] text-gray-500">{project.branch?.name || "Restaurant-wide"}</p>

      <dl className="mt-1.5 grid grid-cols-4 gap-2">
        {figures.map((f) => (
          <div key={f.label}>
            <dt className="text-[9px] font-semibold uppercase tracking-wide text-gray-400">
              {f.label}
            </dt>
            <dd className={`text-[12px] font-bold tabular-nums ${f.className}`}>{f.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function OverviewTab() {
  const { user } = useAppSelector((s) => s.auth);

  // Refreshes itself after a project is created, edited or deleted on the
  // Projects tab — the old code left this stale until the tab was revisited.
  const { data: portfolio, isFetching: loading } = useGetInvestmentPortfolioQuery(
    user?.restaurantId as number,
    { skip: !user?.restaurantId },
  );

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-16 w-full " />
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
          <Skeleton className="h-40 " />
          <Skeleton className="h-40 " />
        </div>
      </div>
    );
  }

  if (!portfolio || portfolio.projectCount === 0) {
    return (
      <Panel title="Investment Portfolio">
        <EmptyState title="No investment projects yet — add one under the Projects tab to see portfolio analysis here." />
      </Panel>
    );
  }

  return (
    <div className="space-y-2">
      <MetricStrip>
        <Metric
          label="Capital Deployed"
          value={fmtCategoryValue(portfolio.totalCapitalDeployed, "currency")}
          hint={`${portfolio.projectCount} active project${portfolio.projectCount === 1 ? "" : "s"}`}
        />
        <Metric
          label="Average ROI"
          value={portfolio.averageROI != null ? `${portfolio.averageROI.toFixed(1)}%` : "—"}
          valueClass={signedText(portfolio.averageROI)}
        />
        <Metric
          label="Total NPV"
          value={fmtCategoryValue(portfolio.totalNPV, "currency")}
          valueClass={signedText(portfolio.totalNPV)}
        />
        <Metric
          label="Expected Annual Return"
          value={fmtCategoryValue(portfolio.expectedAnnualReturn, "currency")}
          hint="Year 1, across all projects"
        />
      </MetricStrip>

      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        <Panel
          title="Top Performing"
          icon={TrophyIcon}
          iconClass="text-amber-500"
          trailing={
            portfolio.topPerforming.length > 0 ? (
              <Tally>{portfolio.topPerforming.length}</Tally>
            ) : undefined
          }
        >
          {portfolio.topPerforming.length === 0 ? (
            <EmptyState title="No positive-NPV projects yet." />
          ) : (
            <div className="divide-y divide-gray-100">
              {portfolio.topPerforming.map((item: any) => (
                <ProjectRow key={item.project.id} item={item} />
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title="Requiring Attention"
          icon={ExclamationTriangleIcon}
          iconClass="text-red-600"
          trailing={
            portfolio.needsAttention.length > 0 ? (
              <Tally>{portfolio.needsAttention.length}</Tally>
            ) : undefined
          }
        >
          {portfolio.needsAttention.length === 0 ? (
            <EmptyState title="Every project has a positive NPV and a viable payback." />
          ) : (
            <div className="divide-y divide-gray-100">
              {portfolio.needsAttention.map((item: any) => (
                <ProjectRow key={item.project.id} item={item} />
              ))}
            </div>
          )}
        </Panel>
      </div>

      <InvestmentCharts projects={portfolio.projects} />
    </div>
  );
}
