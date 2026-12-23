import { ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

/**
 * Reports are laid out at A4 width. On phones, scale them down so the whole
 * page is visible, with a button to switch to full size (scroll sideways).
 */
const FitToWidth = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(true);

  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content) return;
    const update = () => {
      if (content.dataset.capturing) return; // being exported at full size
      content.style.zoom = "";
      if (!fit || !window.matchMedia("(max-width: 767px)").matches) return;
      const scale = content.clientWidth / content.scrollWidth;
      if (scale < 1) content.style.zoom = String(scale);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, [fit, children]);

  return (
    <>
      <button
        type="button"
        onClick={() => setFit((value) => !value)}
        className="report-zoom-toggle mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-gray-300"
      >
        {fit ? <ZoomIn className="w-4 h-4" /> : <ZoomOut className="w-4 h-4" />}
        {fit ? "Zoom in" : "Fit to screen"}
      </button>
      <div ref={outer} data-no-cards className={className}>
        <div ref={inner} data-fit-width>
          {children}
        </div>
      </div>
    </>
  );
};

export default FitToWidth;
