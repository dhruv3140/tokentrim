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

export interface EncodedReport {
  lines: WorkloadLine[];
  customersPerMonth?: number;
}

export function encodeWorkload(lines: WorkloadLine[], customersPerMonth?: number): string {
  const payload: EncodedReport = customersPerMonth ? { lines, customersPerMonth } : { lines };
  return PREFIX + toBase64Url(JSON.stringify(payload));
}

export function isEncodedReportId(id: string): boolean {
  return id.startsWith(PREFIX);
}

export function decodeWorkload(id: string): EncodedReport | null {
  if (!isEncodedReportId(id)) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(id.slice(PREFIX.length))) as EncodedReport | WorkloadLine[];
    const payload: EncodedReport = Array.isArray(parsed) ? { lines: parsed } : parsed;
    if (!Array.isArray(payload.lines) || payload.lines.length === 0 || payload.lines.length > 8) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
