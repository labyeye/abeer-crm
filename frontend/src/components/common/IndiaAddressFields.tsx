import { useEffect, useId, useRef, useState } from "react";
import { SearchableSelect } from "./SearchableSelect";

type AddressValues = { city: string; state: string; pincode: string };
type PostOffice = { District?: string; State?: string; Country?: string };

const INDIA_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam",
  "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

export default function IndiaAddressFields({ value, onChange, required = false, country, onCountryChange }: {
  value: AddressValues;
  onChange: (patch: Partial<AddressValues>) => void;
  required?: boolean;
  country?: string;
  onCountryChange?: (country: string) => void;
}) {
  const id = useId();
  const callback = useRef(onChange);
  callback.current = onChange;
  const [lookupPin, setLookupPin] = useState("");
  const [lookupRevision, setLookupRevision] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "found" | "missing" | "error">("idle");
  const [places, setPlaces] = useState<PostOffice[]>([]);
  const [manualCity, setManualCity] = useState(false);
  const [cityDirectory, setCityDirectory] = useState<Record<string, string[]>>({});
  const [directoryError, setDirectoryError] = useState(false);

  useEffect(() => {
    let active = true;
    import("../../data/indiaCities").then(module => {
      if (active) setCityDirectory(module.INDIA_CITIES);
    }).catch(() => { if (active) setDirectoryError(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!/^\d{6}$/.test(lookupPin)) return;
    const controller = new AbortController();
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 12000);
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const response = await fetch(`https://api.postalpincode.in/pincode/${lookupPin}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Postal lookup failed");
        const result = await response.json();
        const offices: PostOffice[] = result?.[0]?.Status === "Success" && Array.isArray(result[0].PostOffice)
          ? result[0].PostOffice : [];
        if (controller.signal.aborted) return;
        setPlaces(offices);
        if (!offices.length) { setStatus("missing"); return; }
        const rawState = offices[0].State || "";
        const state = INDIA_STATES.find(s => s.toLowerCase() === rawState.toLowerCase()) || rawState;
        setManualCity(false);
        callback.current({ city: offices[0].District || "", state });
        setStatus("found");
      } catch {
        if (!controller.signal.aborted || timedOut) setStatus("error");
      } finally {
        window.clearTimeout(timeout);
      }
    }, 350);
    return () => { window.clearTimeout(timer); window.clearTimeout(timeout); controller.abort(); };
  }, [lookupPin, lookupRevision]);

  const updatePin = (raw: string) => {
    const pincode = raw.replace(/\D/g, "").slice(0, 6);
    setStatus("idle");
    setPlaces([]);
    setManualCity(false);
    setLookupPin(pincode);
    callback.current({ pincode });
  };
  const cities = [...new Set([
    ...(cityDirectory[value.state] || []),
    ...places.filter(p => p.State?.toLowerCase() === value.state.toLowerCase()).map(p => p.District).filter((v): v is string => !!v),
  ])].sort((a, b) => a.localeCompare(b));
  const states = [...new Set([...INDIA_STATES, ...places.map(p => p.State).filter((v): v is string => !!v)])].sort();
  const fieldClass = "w-full mt-1 px-3 py-2 border rounded-full";
  return <div className={`india-address-fields${onCountryChange ? " has-country" : ""}`}>
    <div>
      <label htmlFor={id + "-state"}>State{required ? " *" : ""}</label>
      <select id={id + "-state"} value={value.state || ""} onChange={e => {
        const state = e.target.value;
        if (state === value.state) return;
        setLookupPin(""); setPlaces([]); setStatus("idle"); setManualCity(false);
        callback.current({ state, city: "", pincode: "" });
      }}
        autoComplete="address-level1" required={required} className={fieldClass}>
        <option value="">Select state / UT</option>
        {value.state && !states.includes(value.state) && <option value={value.state}>{value.state}</option>}
        {states.map(state => <option key={state} value={state}>{state}</option>)}
      </select>
    </div>
    <div>
      <label htmlFor={id + "-city"}>City / District{required ? " *" : ""}</label>
      {value.state && cities.length > 0 && !manualCity ? (
        <SearchableSelect id={id + "-city"} name="city" value={value.city || ""} required={required}
          className={fieldClass} onChange={e => {
            if (e.target.value === "__manual__") setManualCity(true);
            else callback.current({ city: e.target.value });
          }}>
          <option value="">Select city / district</option>
          {value.city && !cities.includes(value.city) && <option value={value.city}>{value.city}</option>}
          {cities.map(city => <option key={city} value={city}>{city}</option>)}
          <option value="__manual__">Enter another city</option>
        </SearchableSelect>
      ) : (
        <>
          <input id={id + "-city"} value={value.city || ""} onChange={e => callback.current({ city: e.target.value })}
            autoComplete="address-level2" required={required} className={fieldClass}
            placeholder={value.state ? "Enter city" : "Select state first"} disabled={!value.state && !directoryError} />
          {manualCity && cities.length > 0 && <button type="button" className="india-address-retry" onClick={() => setManualCity(false)}>Choose from list</button>}
        </>
      )}
    </div>
    <div>
      <label htmlFor={id + "-pin"}>PIN Code{required ? " *" : ""}</label>
      <input id={id + "-pin"} value={value.pincode || ""} onChange={e => updatePin(e.target.value)}
        inputMode="numeric" autoComplete="postal-code" maxLength={6} required={required} placeholder="Enter 6-digit PIN" className={fieldClass} />
    </div>
    {onCountryChange && <div>
      <label htmlFor={id + "-country"}>Country</label>
      <input id={id + "-country"} value={country || ""} onChange={e => onCountryChange(e.target.value)}
        autoComplete="country-name" className={fieldClass} placeholder="Country" />
    </div>}
    <small className="india-address-status" role="status">
      {status === "loading" ? "Looking up PIN…" : status === "found" ? "District and state filled. Edit the city if needed." :
       status === "missing" ? "PIN not found. Enter the address manually." :
       status === "error" ? "Postal lookup unavailable. Enter the address manually." : "Choose a state to browse cities, or enter an Indian PIN."}
      {/^\d{6}$/.test(value.pincode || "") && status !== "loading" && (
        <button type="button" className="india-address-retry" onClick={() => {
          setLookupPin(value.pincode); setLookupRevision(n => n + 1);
        }}>Look up PIN</button>
      )}
    </small>
  </div>;
}
