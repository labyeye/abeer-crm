import { useState } from "react";
import { User } from "lucide-react";

interface CrewMember { name: string; avatarUrl?: string }

const CrewPerson = ({ name, photo }: { name: string; photo?: string }) => {
  const [failed, setFailed] = useState(false);
  return (
    <span className="crm-crew-person">
      <span className="crm-crew-avatar">
        {photo && !failed
          ? <img src={photo} alt="" loading="lazy" onError={() => setFailed(true)} />
          : <User size={14} aria-hidden="true" />}
      </span>
      <span>{name}</span>
    </span>
  );
};

const CrewNames = ({ names, staff, photos = {} }: { names: string[]; staff: CrewMember[]; photos?: Record<string, string> }) => (
  <span className="crm-crew-list">
    {names.map((name, index) => {
      const matches = staff.filter((person) => person.name?.trim().toLowerCase() === name.trim().toLowerCase());
      return <CrewPerson key={`${name}-${index}`} name={name} photo={photos[name] || (matches.length === 1 ? matches[0].avatarUrl : undefined)} />;
    })}
  </span>
);

export default CrewNames;
