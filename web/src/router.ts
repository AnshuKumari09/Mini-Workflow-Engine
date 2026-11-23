import { useEffect, useState } from "react";

export type Route =
  | { name: "list" }
  | { name: "new" }
  | { name: "detail"; id: number }
  | { name: "edit"; id: number }
  | { name: "notfound" };

function parse(hash: string): Route {
  const path = hash.replace(/^#/, "") || "/";
  if (path === "/") return { name: "list" };
  if (path === "/tasks/new") return { name: "new" };
  let m = path.match(/^\/tasks\/(\d+)$/);
  if (m) return { name: "detail", id: Number(m[1]) };
  m = path.match(/^\/tasks\/(\d+)\/edit$/);
  if (m) return { name: "edit", id: Number(m[1]) };
  return { name: "notfound" };
}

export const navigate = (path: string) => {
  window.location.hash = path;
};

export function useRoute(): Route {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return parse(hash);
}
