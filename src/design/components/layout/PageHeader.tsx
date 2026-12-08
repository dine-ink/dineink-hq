import type { ReactNode } from "react";

export interface PageHeaderProps {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned content — date range picker, action buttons, KPI chips. */
  actions?: ReactNode;
}

// The header card at the top of every page (icon square + title + subtitle,
// with a soft decorative blur accent) — the exact same markup was
// previously copy-pasted into Kitchen, Bills, and most other pages with
// only the icon/copy changed. One implementation now; the brand color and
// card radius/shadow both come from the design system, so retuning either
// updates every page's header at once.
export function PageHeader({ icon, title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="border border-surface-border bg-surface-card px-3 py-2.5">
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-2.5">
          {icon && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-primary-600">
              {icon}
            </div>
          )}
          <div>
            <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">{title}</h1>
            {subtitle && <p className="text-[11px] leading-tight text-gray-500">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
    </div>
  );
}

export default PageHeader;
