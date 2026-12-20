interface PageSkeletonProps {
  variant?: "page" | "table" | "charts";
}

const PageSkeleton = ({ variant = "page" }: PageSkeletonProps) => (
  <div className="crm-page-skeleton" role="status" aria-label="Loading page" aria-busy="true">
    <span className="sr-only">Loading</span>
    {variant !== "table" && (
      <div className="crm-placeholder-cards">
        {Array.from({ length: 4 }, (_, i) => (
          <div className="crm-placeholder-card" key={i}>
            <i className="crm-placeholder-shape" />
            <div><b className="crm-placeholder-shape" /><b className="crm-placeholder-shape" /></div>
          </div>
        ))}
      </div>
    )}
    {variant === "charts" ? (
      <div className="crm-placeholder-charts">
        {Array.from({ length: 2 }, (_, i) => (
          <div className="crm-placeholder-panel" key={i}>
            <b className="crm-placeholder-shape crm-placeholder-heading" />
            <div className="crm-placeholder-shape crm-placeholder-plot" />
          </div>
        ))}
      </div>
    ) : (
      <div className="crm-placeholder-panel">
        <b className="crm-placeholder-shape crm-placeholder-heading" />
        {Array.from({ length: 5 }, (_, i) => (
          <div className="crm-placeholder-row" key={i}>
            {Array.from({ length: 4 }, (_, j) => <b className="crm-placeholder-shape" key={j} />)}
          </div>
        ))}
      </div>
    )}
  </div>
);

export default PageSkeleton;
