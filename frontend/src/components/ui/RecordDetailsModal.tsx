import { useEffect } from "react";
import { Calendar, User, X } from "lucide-react";

interface Props {
  title: string;
  name: string;
  createdBy?: { name?: string } | string | null;
  createdAt?: string;
  onClose: () => void;
  children?: React.ReactNode;
}

export default function RecordDetailsModal({ title, name, createdBy, createdAt, onClose, children }: Props) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);
  const date = createdAt ? new Date(createdAt) : null;
  return (
    <div className="crm-record-overlay" onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" aria-label={title} className="crm-record-modal" onMouseDown={e => e.stopPropagation()}>
        <header><div><small>Record details</small><h2>{title}</h2></div>
          <button type="button" onClick={onClose} aria-label="Close"><X size={18}/></button>
        </header>
        <div className="crm-record-content">
          <strong>{name}</strong>
          {children}
          <div className="crm-record-meta"><User size={16}/><div><small>Added by</small><div>{typeof createdBy === "object" ? createdBy?.name || "Not recorded" : "Not recorded"}</div></div></div>
          <div className="crm-record-meta"><Calendar size={16}/><div><small>Added on</small><div>{date && !isNaN(date.getTime()) ? date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Not recorded"}</div></div></div>
        </div>
      </section>
    </div>
  );
}
