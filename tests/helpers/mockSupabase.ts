import { vi } from "vitest";

export const mockUser = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "mock-user@example.test",
};

export const mockSession = {
  user: mockUser,
  access_token: "mock-access-token",
};

export const mockPassword = "mock-password";

export interface BarRow {
  id: string;
  user_id: string;
  name: string;
  normalized_name: string;
  created_at: string;
}

export interface MarkRow {
  user_id: string;
  recipe_id: string;
  tried: boolean;
  favorite: boolean;
}

export interface MockSupabaseOptions {
  session?: typeof mockSession | null;
  rows?: BarRow[];
  listError?: string;
  insertError?: string;
  deleteError?: string;
  marks?: MarkRow[];
  marksListError?: string;
  marksSaveError?: string;
}

interface MockState {
  session: typeof mockSession | null;
  rows: BarRow[];
  marks: MarkRow[];
  listeners: Set<(event: string, session: typeof mockSession | null) => void>;
}

export function makeBarRow(overrides: Partial<BarRow> = {}): BarRow {
  return {
    id: "mock-row-1",
    user_id: mockUser.id,
    name: "lime juice",
    normalized_name: "lime juice",
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

class FakeBarQuery {
  private operation: "select" | "insert" | "delete" = "select";
  private payload: Partial<BarRow> | null = null;
  private id: string | null = null;

  constructor(
    private state: MockState,
    private options: MockSupabaseOptions,
  ) {}

  select(_columns: string) {
    return this;
  }

  order(_column: string, _options?: { ascending?: boolean }) {
    return this;
  }

  insert(payload: Partial<BarRow>) {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }

  delete() {
    this.operation = "delete";
    return this;
  }

  eq(column: string, value: string) {
    if (column === "id") this.id = value;
    return this;
  }

  single() {
    return this;
  }

  then(
    onfulfilled?: (value: unknown) => unknown,
    onrejected?: (reason: unknown) => unknown,
  ) {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private execute() {
    if (this.operation === "select") {
      if (this.options.listError) {
        return { data: null, error: { message: this.options.listError } };
      }
      const rows = this.state.rows
        .filter((row) => row.user_id === this.state.session?.user.id)
        .sort((a, b) => a.name.localeCompare(b.name));
      return { data: rows, error: null };
    }

    if (this.operation === "insert") {
      if (this.options.insertError) {
        return { data: null, error: { message: this.options.insertError } };
      }
      const payload = this.payload;
      if (!payload || payload.user_id !== this.state.session?.user.id) {
        return { data: null, error: { message: "Insert denied for another user" } };
      }
      const userId = payload.user_id;
      const name = payload.name;
      const normalizedName = payload.normalized_name;
      if (!userId || !name || !normalizedName) {
        return { data: null, error: { message: "Ingredient name is required" } };
      }
      const row: BarRow = {
        id: `mock-row-${this.state.rows.length + 1}`,
        user_id: userId,
        name,
        normalized_name: normalizedName,
        created_at: "2026-01-02T00:00:00.000Z",
      };
      this.state.rows.push(row);
      return { data: row, error: null };
    }

    if (this.options.deleteError) {
      return { error: { message: this.options.deleteError } };
    }
    this.state.rows = this.state.rows.filter(
      (row) => !(row.id === this.id && row.user_id === this.state.session?.user.id),
    );
    return { error: null };
  }
}

function fakeMarksTable(state: MockState, options: MockSupabaseOptions) {
  const userId = state.session?.user.id;
  return {
    select: async (_columns: string) =>
      options.marksListError
        ? { data: null, error: { message: options.marksListError } }
        : { data: state.marks.filter((row) => row.user_id === userId), error: null },
    // Like the real API, an upsert leaves columns it was not given unchanged.
    upsert: async (payload: Partial<MarkRow>, _options: { onConflict: string }) => {
      if (options.marksSaveError) return { error: { message: options.marksSaveError } };
      const { recipe_id: recipeId } = payload;
      if (!recipeId || !userId || payload.user_id !== userId) {
        return { error: { message: "Upsert denied" } };
      }
      const existing = state.marks.find(
        (row) => row.user_id === userId && row.recipe_id === recipeId,
      );
      if (existing) {
        Object.assign(existing, payload);
      } else {
        state.marks.push({
          tried: false,
          favorite: false,
          ...payload,
          user_id: userId,
          recipe_id: recipeId,
        });
      }
      return { error: null };
    },
  };
}

export function createMockSupabase(options: MockSupabaseOptions = {}) {
  const state: MockState = {
    session: options.session === undefined ? mockSession : options.session,
    rows: [...(options.rows ?? [])],
    marks: [...(options.marks ?? [])],
    listeners: new Set(),
  };

  const emit = (event: string, session: typeof mockSession | null) => {
    for (const listener of state.listeners) listener(event, session);
  };

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: state.session }, error: null })),
      onAuthStateChange: vi.fn(
        (callback: (event: string, session: typeof mockSession | null) => void) => {
          state.listeners.add(callback);
          return {
            data: {
              subscription: {
                unsubscribe: vi.fn(() => state.listeners.delete(callback)),
              },
            },
          };
        },
      ),
      signInWithPassword: vi.fn(async ({ email, password }: { email: string; password: string }) => {
        if (email !== mockUser.email || password !== mockPassword) {
          return {
            data: { user: null, session: null },
            error: new Error("Invalid login credentials"),
          };
        }
        state.session = mockSession;
        emit("SIGNED_IN", mockSession);
        return { data: { user: mockUser, session: mockSession }, error: null };
      }),
      signInWithOAuth: vi.fn(
        async (_options: { provider: string; options?: { redirectTo?: string } }) => ({
          data: { provider: "google", url: "https://accounts.example.test" },
          error: null as Error | null,
        }),
      ),
      signOut: vi.fn(async () => {
        state.session = null;
        emit("SIGNED_OUT", null);
        return { error: null };
      }),
    },
    from: vi.fn((table: string) => {
      if (table === "recipe_marks") return fakeMarksTable(state, options);
      if (table !== "bar_ingredients") throw new Error(`Unexpected table: ${table}`);
      return new FakeBarQuery(state, options);
    }),
  };

  return { client, state };
}

let currentClient: ReturnType<typeof createMockSupabase>["client"] | null = null;

export function setMockClient(client: ReturnType<typeof createMockSupabase>["client"]) {
  currentClient = client;
}

export const mockSupabase = {
  get auth() {
    return currentClient?.auth;
  },
  get from() {
    return currentClient?.from;
  },
};
