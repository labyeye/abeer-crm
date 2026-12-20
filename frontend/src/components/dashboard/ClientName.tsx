import { User } from "lucide-react";

const palette = ["#287b80", "#527d72", "#457c94", "#877457", "#557e83", "#658266"];

const ClientName = ({ name }: { name?: string }) => {
  const label = name || "Unknown";
  const hash = Array.from(label).reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
  return (
    <span className="crm-client-name" title={label}>
      <span className="crm-client-avatar" style={{ backgroundColor: palette[hash % palette.length] }}>
        <User size={14} aria-hidden="true" />
      </span>
      <span className="crm-cell-text">{label}</span>
    </span>
  );
};
export default ClientName;
