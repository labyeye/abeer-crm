import { useState } from "react";

export default function CrewOptionDetails({ staff }: { staff: any }) {
  const [failedUrl, setFailedUrl] = useState("");
  const name = staff?.name || staff?.user?.name || "Unnamed crew";
  const photo = staff?.avatarUrl || "";
  const branch = typeof staff?.branch === "object"
    ? staff.branch?.name || staff.branch?.code : "";
  const details = [staff?.designation, staff?.department, branch]
    .filter((value, index, all) => value && all.indexOf(value) === index);
  return (
    <span className="salary-crew-details">
      <span className="salary-crew-avatar">
        {photo && failedUrl !== photo
          ? <img src={photo} alt="" onError={() => setFailedUrl(photo)} />
          : <span aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>}
      </span>
      <span className="salary-crew-text">
        <strong>{name}</strong>
        {details.length > 0 && <small>{details.join(" · ")}</small>}
        {staff?.isActive === false && <small className="salary-crew-inactive">Inactive</small>}
      </span>
    </span>
  );
}
