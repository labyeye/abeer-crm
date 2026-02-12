import React, { ComponentType, SVGProps } from "react";
import AnimatedNumber from "./AnimatedNumber";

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
}

const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  change,
  changeType = "neutral",
  icon: Icon,
  color,
  iconColor = "text-white", // Default to white if not provided
  iconBg,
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

  // Use the directly passed colors
  const iconBgClass = iconBg || color || "bg-primary";
  const iconColorClass = iconColor; // This should be "text-white"

  const changeColors = {
    increase: "text-green-600 bg-green-50",
    decrease: "text-red-600 bg-red-50",
    neutral: "text-gray-600 bg-gray-50",
  };

  return (
    <div className="relative bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden group hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
      {/* Accent bar on top */}
      <div
        className="h-1"
        style={{ backgroundColor: color || "#3b82f6" }}
      ></div>

      <div className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-3 sm:mb-4">
          <div className="flex-1 order-2 sm:order-1">
            <p className="text-[11px] sm:text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
              {title}
            </p>
            <p className="text-xl sm:text-3xl font-bold text-gray-900 tracking-tight leading-none">
              {renderValue()}
            </p>
          </div>
          <div
            className={`self-start sm:self-auto ${iconBgClass} rounded-xl p-2.5 sm:p-3 shadow-sm group-hover:scale-110 transition-transform duration-300 flex items-center justify-center order-1 sm:order-2`}
            style={!iconBg && color ? { backgroundColor: color } : {}}
          >
            <Icon
              className={`w-5 h-5 sm:w-6 sm:h-6 ${iconColorClass}`}
              strokeWidth={2.5}
            />
          </div>
        </div>

        {change && (
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-full ${changeColors[changeType]}`}
            >
              {change}
            </span>
          </div>
        )}
      </div>

      {/* Gradient overlay on hover */}
      <div className="absolute inset-0 bg-gradient-to-br from-transparent via-transparent to-gray-50/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"></div>
    </div>
  );
};

export default StatCard;
