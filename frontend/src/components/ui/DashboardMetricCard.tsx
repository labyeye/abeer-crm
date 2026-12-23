import type { ComponentType, ReactNode, SVGProps } from "react";

interface DashboardMetricCardProps {
  title: string;
  value: ReactNode;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  detail?: string;
  percent?: number | null;
  bars?: number[];
}

const DashboardMetricCard = ({
  title, value, icon: Icon, detail, percent, bars,
}: DashboardMetricCardProps) => {
  const maximum = Math.max(...(bars || []), 1);
  // Without a comparison the trend column would only squeeze the number.
  const hasTrend = percent != null || Boolean(bars);
  return (
    <div className={`crm-activity-card${hasTrend ? "" : " no-trend"}`}>
      <span className="crm-activity-icon"><Icon width={19} height={19} aria-hidden="true" /></span>
      <div className="crm-activity-main">
        <p>{title}</p>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
      {hasTrend && <div className="crm-activity-trend">
        <span className={percent !== null && percent !== undefined && percent < 0 ? "is-down" : ""}
          title={percent == null ? "Comparison unavailable" : "Compared with the previous 30 days"}>
          {percent == null ? "—" : `${percent > 0 ? "↗" : percent < 0 ? "↘" : "→"} ${Math.abs(percent).toFixed(1)}%`}
        </span>
        {bars && <div className="crm-mini-bars" aria-hidden="true">
          {bars.map((bar, index) => <i key={index} style={{ height: `${bar / maximum * 100}%` }} />)}
        </div>}
      </div>}
    </div>
  );
};

export default DashboardMetricCard;
