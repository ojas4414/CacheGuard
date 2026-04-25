// filepath: frontend/src/hooks/useRelativeTime.ts
// Updates a relative timestamp string every second
import { useEffect, useState } from "react";

function toRelative(iso: string | null): string {
  if (!iso) return "never";
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 5)   return "just now";
  if (diff < 60)  return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

export function useRelativeTime(iso: string | null): string {
  const [label, setLabel] = useState(() => toRelative(iso));
  useEffect(() => {
    setLabel(toRelative(iso));
    const id = setInterval(() => setLabel(toRelative(iso)), 1000);
    return () => clearInterval(id);
  }, [iso]);
  return label;
}
