import { useEffect, useState } from "react";
import { User } from "lucide-react";
import { useClientPhotos } from "../../hooks/useClientPhotos";

const palette = ["#287b80", "#527d72", "#457c94", "#877457", "#557e83", "#658266"];

const ClientName = ({ name, id }: { name?: string; id?: string }) => {
  const photo = useClientPhotos()[id || ""];
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo]);
  const label = name || "Unknown";
  const hash = Array.from(label).reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
  return (
    <span className="crm-client-name" title={label}>
      <span className="crm-client-avatar" style={{ backgroundColor: palette[hash % palette.length] }}>
        {photo && !failed
          ? <img src={photo} alt="" className="w-full h-full rounded-full object-cover" onError={() => setFailed(true)} />
          : <User size={14} aria-hidden="true" />}
      </span>
      <span className="crm-cell-text">{label}</span>
    </span>
  );
};
export default ClientName;
