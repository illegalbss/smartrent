// Database client (cloudflare branch: Prisma 6 + "pg" driver adapter).
//
// Plain Node (local runs): one shared client, as before.
// Cloudflare Workers: a database connection opened during one request can't
// be reused by the next, so each request gets its own client, kept in
// AsyncLocalStorage. Hyperdrive (Cloudflare's connection pooler in front of
// Supabase) makes these per-request connections cheap. The rest of the code
// keeps using `prisma.tenant.findMany(...)` unchanged — the export below
// forwards every call to the right client.
const { AsyncLocalStorage } = require("node:async_hooks");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

const onWorkers = process.env.RUNTIME === "cloudflare";

function connectionString() {
  if (onWorkers) {
    try {
      // The Hyperdrive binding (wrangler.jsonc) when configured.
      const { env } = require("cloudflare:workers");
      if (env?.HYPERDRIVE?.connectionString) return env.HYPERDRIVE.connectionString;
    } catch {
      // not available — fall back below
    }
  }
  return process.env.DATABASE_URL;
}

function createClient() {
  const adapter = new PrismaPg({ connectionString: connectionString(), ...(onWorkers && { max: 1 }) });
  return new PrismaClient({ adapter });
}

const requestStore = new AsyncLocalStorage();
let shared = null;

function current() {
  if (onWorkers) {
    const scoped = requestStore.getStore();
    if (scoped) {
      if (!scoped.client) scoped.client = createClient();
      return scoped.client;
    }
  }
  if (!shared) shared = createClient();
  return shared;
}

// Express middleware: on Workers, gives each request its own client.
function requestScope(req, res, next) {
  if (!onWorkers) return next();
  requestStore.run({ client: null }, next);
}

const prisma = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === "requestScope") return requestScope;
      const client = current();
      const value = client[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
  }
);

module.exports = prisma;
