export interface QueryResult<R = Record<string, unknown>> {
  rows: R[];
  rowCount?: number | null;
}

/** Minimal query surface shared by node-postgres and PGlite. */
export interface Executor {
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<R>>;
}

export interface Db {
  migrate(): Promise<void>;
  /** Run inside a tenant-scoped transaction (RLS enforced). */
  withTenant<T>(tenantId: string, fn: (x: Executor) => Promise<T>): Promise<T>;
  /** Run a privileged transaction (provisioning, migrations). RLS bypassed. */
  withAdmin<T>(fn: (x: Executor) => Promise<T>): Promise<T>;
  /** Public, auth-free proposal lookup by token hash. Returns the leak-free payload or null. */
  getPublicProposal(tokenHash: string): Promise<unknown | null>;
  /** Cross-tenant login lookup (via SECURITY DEFINER fn). Returns the user or null. */
  findUserForLogin(email: string): Promise<LoginUser | null>;
  close(): Promise<void>;
}

export type AppUserRole = 'admin' | 'agent';

export interface NewUser {
  tenantId: string;
  email: string;
  role: AppUserRole;
  passwordHash: string;
}

export interface LoginUser {
  id: string;
  tenantId: string;
  role: AppUserRole;
  email: string;
  passwordHash: string | null;
}

export interface Party {
  adults: number;
  children: number;
  infants: number;
  childAges?: number[];
}

export type ItemType = 'transport' | 'accommodation' | 'activity';

export interface NewItineraryItem {
  dayIndex: number;
  type: ItemType;
  title: string;
  subtitle?: string | null;
  netCostAmount: number;
  netCostCurrency: string;
  priceLockAmount?: number | null;
}

export interface NewItinerary {
  tenantId: string;
  title: string;
  currency: string;
  party: Party;
  dateFrom?: string | null;
  dateTo?: string | null;
  items: NewItineraryItem[];
}

export interface ItineraryRow {
  id: string;
  tenantId: string;
  title: string;
  status: 'draft' | 'proposed' | 'confirmed';
  currency: string;
  party: Party;
  dateFrom: string | null;
  dateTo: string | null;
  version: number;
}

export interface ItineraryItemRow {
  id: string;
  itineraryId: string;
  dayIndex: number;
  type: ItemType;
  title: string;
  subtitle: string | null;
  netCostAmount: number;
  netCostCurrency: string;
  priceLockAmount: number | null;
}

export interface ItineraryWithItems extends ItineraryRow {
  items: ItineraryItemRow[];
}

export interface NewProposal {
  tenantId: string;
  itineraryId: string;
  payload: unknown;
  ttlDays?: number;
}

export interface CreatedProposal {
  id: string;
  /** Raw token — goes in the public URL. Only its hash is stored. */
  token: string;
  expiresAt: string;
}

export class ConcurrencyError extends Error {
  constructor(message = 'Itinerary was modified by someone else (version conflict)') {
    super(message);
    this.name = 'ConcurrencyError';
  }
}
