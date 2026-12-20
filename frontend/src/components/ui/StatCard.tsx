import React, { ComponentType, SVGProps } from "react";
import AnimatedNumber from "./AnimatedNumber";
import DashboardMetricCard from "./DashboardMetricCard";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: "increase" | "decrease" | "neutral";
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  color?: string;
  iconColor?: string;
  iconBg?: string;
  gradient?: boolean;
  dashboard?: boolean;
  detail?: string;
  percent?: number | null;
  bars?: number[];
}

const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  change,
  changeType = "neutral",
  icon: Icon,
  color,
  iconColor = "text-white",
  iconBg,
  dashboard = true,
  detail: metricDetail,
  percent,
  bars,
}) => {
  const numericValue =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.replace(/[^0-9.-]+/g, "") !== ""
        ? Number(value.replace(/[^0-9.-]+/g, ""))
        : NaN;

  const renderValue = () => {
    if (!Number.isNaN(numericValue)) {
      const hasRupee =
        typeof value === "string" && value.trim().startsWith("₹");
      const prefix = hasRupee ? "₹" : "";
      return (
        <AnimatedNumber value={numericValue} duration={900} prefix={prefix} />
      );
    }
    return <>{value}</>;
  };

  if (dashboard) {
    const detail = metricDetail || change || (/month/i.test(title) ? "This month" : undefined);
    return <DashboardMetricCard title={title} value={renderValue()} icon={Icon} detail={detail} percent={percent} bars={bars} />;
  }

  const iconBgClass = iconBg || color || "bg-primary";
  const iconColorClass = iconColor;

  const changeColors = {
    increase: "text-green-600 bg-green-50",
    decrease: "text-red-600 bg-red-50",
    neutral: "text-gray-600 bg-gray-50",
  };

  return (
    <div className="stat-card-in relative bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden group hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
      {}
      {color && <div className="h-1" style={{ backgroundColor: color }}></div>}

      <div className="px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
              {title}
            </p>
            <p className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight leading-tight">
              {renderValue()}
            </p>
          </div>
          <div
            className={`shrink-0 ${iconBgClass} rounded-lg p-2.5 shadow-sm group-hover:scale-110 transition-transform duration-300 flex items-center justify-center`}
            style={!iconBg && color ? { backgroundColor: color } : {}}
          >
            <Icon className={`w-5 h-5 ${iconColorClass}`} strokeWidth={2.5} />
          </div>
        </div>

        {change && (
          <p
            className={`mt-2 inline-block text-xs font-medium px-2 py-0.5 rounded-md ${changeColors[changeType]}`}
          >
            {change}
          </p>
        )}
      </div>

      {}
      <div className="absolute inset-0 bg-gradient-to-br from-transparent via-transparent to-gray-50/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"></div>
    </div>
  );
};

export default StatCard;
