/**
 * Storage. Neon Postgres when DATABASE_URL is set, an in-process map otherwise
 * so local development and tests never need a database.
 */
import { neon } from "@neondatabase/serverless";
import type { Report, WorkloadLine } from "./engine";

export interface StoredReport {
  id: string;
  createdAt: string;
  lines: WorkloadLine[];
  report: Report;
  /** Active customers per month, when the visitor told us. Drives cost per customer. */
  customersPerMonth?: number;
}

export interface LeadInput {
  reportId: string | null;
  email: string;
  company?: string;
  role?: string;
  spendBand?: string;
  intent: "report" | "price-alerts" | "call";
  ipHash: string;
  /** "Alert me if my spend goes above this" in USD, when the visitor set one. */
  budgetAlertUsd?: number;
}

export interface Store {
  saveReport(input: {
    lines: WorkloadLine[];
    report: Report;
    customersPerMonth?: number;
  }): Promise<string>;
  getReport(id: string): Promise<StoredReport | null>;
  addLead(lead: LeadInput): Promise<void>;
  spendTodayUsd(): Promise<number>;
  recordSpend(usd: number): Promise<void>;
  hitRateLimit(key: string, limit: number, windowMinutes: number): Promise<boolean>;
}

export const DAILY_LLM_SPEND_CAP_USD = 5;
export const DAILY_LLM_REQUEST_CAP = 300;
export const REPORT_RATE_LIMIT = { limit: 20, windowMinutes: 60 };
export const INTAKE_RATE_LIMIT = { limit: 20, windowMinutes: 60 };
export const LEAD_RATE_LIMIT = { limit: 8, windowMinutes: 60 };

export function newId(bytes = 9): string {
  const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(raw, (byte) => alphabet[byte % alphabet.length]).join("");
}

class MemoryStore implements Store {
  private reports = new Map<string, StoredReport>();
  private leads: LeadInput[] = [];
  private spend = 0;
  private limits = new Map<string, { start: number; count: number }>();

  async saveReport(input: {
    lines: WorkloadLine[];
    report: Report;
    customersPerMonth?: number;
  }): Promise<string> {
    const id = newId();
    this.reports.set(id, {
      id,
      createdAt: new Date().toISOString(),
      lines: input.lines,
      report: input.report,
      customersPerMonth: input.customersPerMonth,
    });
    return id;
  }

  async getReport(id: string): Promise<StoredReport | null> {
    return this.reports.get(id) ?? null;
  }

  async addLead(lead: LeadInput): Promise<void> {
    this.leads.push(lead);
  }

  async spendTodayUsd(): Promise<number> {
    return this.spend;
  }

  async recordSpend(usd: number): Promise<void> {
    this.spend += usd;
  }

  async hitRateLimit(key: string, limit: number, windowMinutes: number): Promise<boolean> {
    const now = Date.now();
    const entry = this.limits.get(key);
    if (!entry || now - entry.start > windowMinutes * 60_000) {
      this.limits.set(key, { start: now, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  }
}

class NeonStore implements Store {
  private sql;
  private ready: Promise<void> | null = null;

  constructor(connectionString: string) {
    this.sql = neon(connectionString);
  }

  private async ensureSchema(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        await this.sql`create table if not exists reports (
          id text primary key,
          created_at timestamptz not null default now(),
          lines jsonb not null,
          report jsonb not null,
          customers_per_month integer
        )`;
        await this.sql`alter table reports add column if not exists customers_per_month integer`;
        await this.sql`create table if not exists leads (
          id text primary key,
          report_id text,
          email text not null,
          company text,
          role text,
          spend_band text,
          intent text not null,
          ip_hash text,
          budget_alert_usd numeric,
          created_at timestamptz not null default now()
        )`;
        await this.sql`alter table leads add column if not exists budget_alert_usd numeric`;
        await this.sql`create table if not exists llm_spend (
          day date primary key,
          requests integer not null default 0,
          estimated_usd numeric not null default 0
        )`;
        await this.sql`create table if not exists rate_limits (
          key text primary key,
          window_start timestamptz not null default now(),
          count integer not null default 0
        )`;
      })();
    }
    return this.ready;
  }

  async saveReport(input: {
    lines: WorkloadLine[];
    report: Report;
    customersPerMonth?: number;
  }): Promise<string> {
    await this.ensureSchema();
    const id = newId();
    await this.sql`insert into reports (id, lines, report, customers_per_month)
      values (${id}, ${JSON.stringify(input.lines)}::jsonb, ${JSON.stringify(input.report)}::jsonb,
      ${input.customersPerMonth ?? null})`;
    return id;
  }

  async getReport(id: string): Promise<StoredReport | null> {
    await this.ensureSchema();
    const rows = (await this.sql`select id, created_at, lines, report, customers_per_month
      from reports where id = ${id} limit 1`) as Array<{
      id: string;
      created_at: string;
      lines: WorkloadLine[];
      report: Report;
      customers_per_month: number | null;
    }>;
    if (!rows.length) return null;
    const row = rows[0];
    return {
      id: row.id,
      createdAt: new Date(row.created_at).toISOString(),
      lines: row.lines,
      report: row.report,
      customersPerMonth: row.customers_per_month ?? undefined,
    };
  }

  async addLead(lead: LeadInput): Promise<void> {
    await this.ensureSchema();
    await this.sql`insert into leads (id, report_id, email, company, role, spend_band, intent, ip_hash, budget_alert_usd)
      values (${newId()}, ${lead.reportId}, ${lead.email}, ${lead.company ?? null}, ${lead.role ?? null},
      ${lead.spendBand ?? null}, ${lead.intent}, ${lead.ipHash}, ${lead.budgetAlertUsd ?? null})`;
  }

  async spendTodayUsd(): Promise<number> {
    await this.ensureSchema();
    const rows = (await this.sql`select estimated_usd from llm_spend where day = current_date`) as Array<{
      estimated_usd: string;
    }>;
    return rows.length ? Number(rows[0].estimated_usd) : 0;
  }

  async recordSpend(usd: number): Promise<void> {
    await this.ensureSchema();
    await this.sql`insert into llm_spend (day, requests, estimated_usd) values (current_date, 1, ${usd})
      on conflict (day) do update set requests = llm_spend.requests + 1,
      estimated_usd = llm_spend.estimated_usd + ${usd}`;
  }

  async hitRateLimit(key: string, limit: number, windowMinutes: number): Promise<boolean> {
    await this.ensureSchema();
    const rows = (await this.sql`insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
      on conflict (key) do update set
        count = case when rate_limits.window_start < now() - (${windowMinutes} || ' minutes')::interval then 1 else rate_limits.count + 1 end,
        window_start = case when rate_limits.window_start < now() - (${windowMinutes} || ' minutes')::interval then now() else rate_limits.window_start end
      returning count`) as Array<{ count: number }>;
    return (rows[0]?.count ?? 1) <= limit;
  }
}

const globalForStore = globalThis as unknown as { __tokentrimStore?: Store };

export function getStore(): Store {
  if (globalForStore.__tokentrimStore) return globalForStore.__tokentrimStore;
  const url = process.env.DATABASE_URL;
  const store: Store = url ? new NeonStore(url) : new MemoryStore();
  if (process.env.NODE_ENV !== "production" || !url) globalForStore.__tokentrimStore = store;
  return store;
}

export function hashIp(ip: string): string {
  let hash = 0;
  for (let i = 0; i < ip.length; i += 1) {
    hash = (hash * 31 + ip.charCodeAt(i)) | 0;
  }
  return `h${(hash >>> 0).toString(36)}`;
}
