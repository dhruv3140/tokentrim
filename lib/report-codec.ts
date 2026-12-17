/**
 * Stateless reports.
 *
 * A report is a pure function of its workload lines, so the workload can travel
 * in the URL itself. When the deployment has no database, the report id is the
 * encoded workload and the share link still works forever, with no storage at
 * all. With a database the id is a short random string instead.
 */
import type { WorkloadLine } from "./engine";

const PREFIX = "l.";

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeWorkload(lines: WorkloadLine[]): string {
  return PREFIX + toBase64Url(JSON.stringify(lines));
}

export function isEncodedReportId(id: string): boolean {
  return id.startsWith(PREFIX);
}

export function decodeWorkload(id: string): WorkloadLine[] | null {
  if (!isEncodedReportId(id)) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(id.slice(PREFIX.length))) as WorkloadLine[];
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 6) return null;
    return parsed;
  } catch {
    return null;
  }
}
