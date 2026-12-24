import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "../contexts/AuthContext";
import { clientAPI } from "../services/api";

type Photos = Record<string, string>;
const NONE: Photos = {};
const FRESH_MS = 5 * 60 * 1000;

// One copy for the whole app, so a page full of names makes one request.
let photos = NONE;
let owner = ""; // what may be seen depends on who is signed in
let loadedAt = 0;
let request = 0;
const listeners = new Set<() => void>();

const set = (next: Photos) => {
  photos = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

function load(account: string) {
  if (account === owner && Date.now() - loadedAt < FRESH_MS) return;
  if (account !== owner) set(NONE);
  owner = account;
  loadedAt = Date.now(); // also stops a failing request from repeating at once
  const mine = ++request;
  clientAPI.getPhotos()
    .then((next) => { if (mine === request) set(next); })
    .catch(() => {});
}

/** Call after a client photo was changed. */
export function refreshClientPhotos() {
  loadedAt = 0;
  if (owner) load(owner);
}

/** { clientId: photo }, shared by every page; empty until loaded. */
export function useClientPhotos(): Photos {
  const { user } = useAuth();
  const account = user && user.role !== "client" ? `${user.id}:${user.role}` : "";
  useEffect(() => { if (account) load(account); }, [account]);
  const all = useSyncExternalStore(subscribe, () => photos);
  return account && account === owner ? all : NONE;
}
