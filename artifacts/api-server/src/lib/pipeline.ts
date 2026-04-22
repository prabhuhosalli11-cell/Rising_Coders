import { logger } from "./logger";

// ============================================================================
// In-memory simulation of Kafka + Redis + User Service for the
// "Midfield Data Control" enrichment pipeline.
// ============================================================================

export type RawEvent = {
  eventId: string;
  userId: string;
  action: string;
  amount?: number;
  itemId?: string;
  timestamp: number;
};

export type UserProfile = {
  id: string;
  name: string;
  tier: string;
  status: string;
};

export type EnrichedEvent = RawEvent & {
  user: { name: string | null; tier: string | null; status: string | null };
  _enrichment: {
    enrichedAt: string;
    engine: string;
    sourceTopic: string;
    version: string;
  };
};

export type RecentEventEntry = {
  id: string;
  timestamp: number;
  type:
    | "RAW_PRODUCED"
    | "DUPLICATE_BLOCKED"
    | "CACHE_HIT"
    | "CACHE_MISS"
    | "API_RETRY"
    | "API_FAIL"
    | "ENRICHED"
    | "DEAD_LETTER"
    | "INFO";
  eventId: string | null;
  userId: string | null;
  label: string;
};

export type PipelineConfig = {
  apiFailureRate: number;
  apiExtraLatencyMs: number;
  perEventProcessingDelayMs: number;
  apiMaxRetries: number;
  userCacheTtlMs: number;
};

export type HistoryPoint = {
  t: number;
  throughput: number;
  cacheHitRatio: number;
  retryRate: number;
  rawDepth: number;
};

export type TraceStage = {
  stage: string;
  t: number;
  durationMs: number;
  detail?: string | null;
};

export type EventTrace = {
  eventId: string;
  userId: string;
  action: string;
  outcome: "ENRICHED" | "DUPLICATE_BLOCKED" | "DEAD_LETTER";
  startedAt: number;
  finishedAt: number;
  totalMs: number;
  stages: TraceStage[];
};

export type TelemetrySnapshot = {
  messagesProcessed: number;
  messagesDroppedDuplicate: number;
  cacheHits: number;
  cacheMisses: number;
  apiCalls: number;
  apiRetries: number;
  apiFails: number;
  enrichedProduced: number;
  deadLetters: number;
  errorsTotal: number;
  uptimeSeconds: number;
  throughputPerSec: number;
  rawQueueDepth: number;
  enrichedQueueDepth: number;
  cacheSize: number;
  idempotencyKeys: number;
  lastEventId: string | null;
  lastUserId: string | null;
  lastAction: string | null;
  scenario: string | null;
  config: PipelineConfig;
  history: HistoryPoint[];
  recentEvents: RecentEventEntry[];
};

const STATIC = {
  idempotencyTtlMs: 60 * 60 * 1000,
  apiMinLatencyMs: 60,
  apiLatencyJitterMs: 220,
  apiBaseDelayMs: 400,
  enginedClientId: "midfield-enrichment-engine",
  topicIn: "midfield-raw",
};

const DEFAULT_CONFIG: PipelineConfig = {
  apiFailureRate: 0,
  apiExtraLatencyMs: 0,
  perEventProcessingDelayMs: 250,
  apiMaxRetries: 3,
  userCacheTtlMs: 5 * 60 * 1000,
};

let config: PipelineConfig = { ...DEFAULT_CONFIG };

// Mock User Service
const USERS: Record<string, UserProfile> = {
  user_001: { id: "user_001", name: "Alex Striker", tier: "Gold", status: "Active" },
  user_002: { id: "user_002", name: "Jordan Defender", tier: "Silver", status: "Active" },
  user_003: { id: "user_003", name: "Casey Midfielder", tier: "Bronze", status: "Inactive" },
  user_004: { id: "user_004", name: "Riley Goalie", tier: "Platinum", status: "Active" },
  user_005: { id: "user_005", name: "Sam Winger", tier: "Gold", status: "Active" },
  user_006: { id: "user_006", name: "Morgan Sweeper", tier: "Silver", status: "Active" },
  user_007: { id: "user_007", name: "Taylor Playmaker", tier: "Platinum", status: "Active" },
  user_008: { id: "user_008", name: "Jamie Captain", tier: "Gold", status: "Active" },
};

// In-memory "Redis"
type CacheEntry<T> = { value: T; expiresAt: number };
const idempotency: Map<string, CacheEntry<true>> = new Map();
const userCache: Map<string, CacheEntry<UserProfile>> = new Map();

// In-memory "Kafka topics"
const enrichedTopic: EnrichedEvent[] = [];
const rawQueue: RawEvent[] = [];

// Per-event traces (ring buffer keyed by eventId, capped to 200)
const traces: Map<string, EventTrace> = new Map();
const traceOrder: string[] = [];

// Telemetry
const telemetry: TelemetrySnapshot = {
  messagesProcessed: 0,
  messagesDroppedDuplicate: 0,
  cacheHits: 0,
  cacheMisses: 0,
  apiCalls: 0,
  apiRetries: 0,
  apiFails: 0,
  enrichedProduced: 0,
  deadLetters: 0,
  errorsTotal: 0,
  uptimeSeconds: 0,
  throughputPerSec: 0,
  rawQueueDepth: 0,
  enrichedQueueDepth: 0,
  cacheSize: 0,
  idempotencyKeys: 0,
  lastEventId: null,
  lastUserId: null,
  lastAction: null,
  scenario: null,
  config,
  history: [],
  recentEvents: [],
};

const startedAt = Date.now();

// Rolling window for throughput / hit ratio
type WindowSample = {
  t: number;
  processed: number;
  hits: number;
  misses: number;
  retries: number;
  apiCalls: number;
};
let lastSample: WindowSample = {
  t: Date.now(),
  processed: 0,
  hits: 0,
  misses: 0,
  retries: 0,
  apiCalls: 0,
};

function pruneCache<T>(map: Map<string, CacheEntry<T>>) {
  const now = Date.now();
  for (const [k, v] of map) {
    if (v.expiresAt <= now) map.delete(k);
  }
}

function pushRecent(entry: Omit<RecentEventEntry, "id" | "timestamp">) {
  const e: RecentEventEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    ...entry,
  };
  telemetry.recentEvents.unshift(e);
  if (telemetry.recentEvents.length > 80) telemetry.recentEvents.length = 80;
}

function recordTrace(trace: EventTrace) {
  traces.set(trace.eventId, trace);
  traceOrder.push(trace.eventId);
  while (traceOrder.length > 200) {
    const old = traceOrder.shift();
    if (old) traces.delete(old);
  }
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

// ─── Idempotency ──────────────────────────────────────────────────────────
function isDuplicate(eventId: string): boolean {
  pruneCache(idempotency);
  if (idempotency.has(eventId)) {
    telemetry.messagesDroppedDuplicate++;
    pushRecent({
      type: "DUPLICATE_BLOCKED",
      eventId,
      userId: null,
      label: `Duplicate blocked: ${eventId}`,
    });
    return true;
  }
  idempotency.set(eventId, {
    value: true,
    expiresAt: Date.now() + STATIC.idempotencyTtlMs,
  });
  return false;
}

// ─── User profile fetch (cache-first with retry) ──────────────────────────
async function fetchUserFromApi(userId: string): Promise<UserProfile> {
  const latency =
    STATIC.apiMinLatencyMs +
    Math.floor(Math.random() * STATIC.apiLatencyJitterMs) +
    config.apiExtraLatencyMs;
  await sleep(latency);

  // Failure injection — random faults independent of user existence
  if (config.apiFailureRate > 0 && Math.random() < config.apiFailureRate) {
    const err = new Error(`HTTP 503: simulated upstream failure`);
    (err as { status?: number }).status = 503;
    throw err;
  }

  const user = USERS[userId];
  if (!user) {
    const err = new Error(`HTTP 404: user ${userId} not found`);
    (err as { status?: number }).status = 404;
    throw err;
  }
  return user;
}

type UserFetchResult = {
  user: UserProfile;
  cacheHit: boolean;
  attempts: Array<{ ok: boolean; latencyMs: number; error?: string }>;
};

async function getUserProfile(
  userId: string,
  parentEventId: string | null = null,
): Promise<UserFetchResult> {
  pruneCache(userCache);
  const cached = userCache.get(userId);
  if (cached) {
    telemetry.cacheHits++;
    pushRecent({
      type: "CACHE_HIT",
      eventId: parentEventId,
      userId,
      label: `Cache hit: ${userId}`,
    });
    return { user: cached.value, cacheHit: true, attempts: [] };
  }
  telemetry.cacheMisses++;
  pushRecent({
    type: "CACHE_MISS",
    eventId: parentEventId,
    userId,
    label: `Cache miss → API: ${userId}`,
  });

  const attempts: UserFetchResult["attempts"] = [];
  let lastErr: unknown;
  for (let attempt = 1; attempt <= config.apiMaxRetries; attempt++) {
    const t0 = Date.now();
    try {
      telemetry.apiCalls++;
      const user = await fetchUserFromApi(userId);
      attempts.push({ ok: true, latencyMs: Date.now() - t0 });
      userCache.set(userId, {
        value: user,
        expiresAt: Date.now() + config.userCacheTtlMs,
      });
      return { user, cacheHit: false, attempts };
    } catch (err) {
      lastErr = err;
      attempts.push({
        ok: false,
        latencyMs: Date.now() - t0,
        error: err instanceof Error ? err.message : "unknown",
      });
      if (attempt < config.apiMaxRetries) {
        telemetry.apiRetries++;
        const delay = STATIC.apiBaseDelayMs * Math.pow(2, attempt - 1);
        pushRecent({
          type: "API_RETRY",
          eventId: parentEventId,
          userId,
          label: `Retry ${attempt}/${config.apiMaxRetries} for ${userId}`,
        });
        await sleep(delay);
      }
    }
  }
  telemetry.apiFails++;
  pushRecent({
    type: "API_FAIL",
    eventId: parentEventId,
    userId,
    label: `API failed for ${userId} after ${config.apiMaxRetries} attempts`,
  });
  const error = lastErr instanceof Error ? lastErr : new Error("Unknown API failure");
  (error as { attempts?: typeof attempts }).attempts = attempts;
  throw error;
}

function mergeEvent(raw: RawEvent, profile: UserProfile): EnrichedEvent {
  return {
    ...raw,
    user: { name: profile.name, tier: profile.tier, status: profile.status },
    _enrichment: {
      enrichedAt: new Date().toISOString(),
      engine: STATIC.enginedClientId,
      sourceTopic: STATIC.topicIn,
      version: "1.0.0",
    },
  };
}

// ─── Worker loop ──────────────────────────────────────────────────────────
let workerRunning = false;
async function runWorker() {
  if (workerRunning) return;
  workerRunning = true;
  try {
    while (rawQueue.length > 0) {
      const raw = rawQueue.shift()!;
      telemetry.rawQueueDepth = rawQueue.length;
      telemetry.lastEventId = raw.eventId;
      telemetry.lastUserId = raw.userId;
      telemetry.lastAction = raw.action;

      const startedAtMs = Date.now();
      const stages: TraceStage[] = [];
      let stageStart = startedAtMs;

      if (config.perEventProcessingDelayMs > 0) {
        await sleep(config.perEventProcessingDelayMs);
      }
      stages.push({
        stage: "consumed",
        t: stageStart,
        durationMs: Date.now() - stageStart,
        detail: "Pulled from midfield-raw",
      });

      // Idempotency stage
      stageStart = Date.now();
      if (isDuplicate(raw.eventId)) {
        stages.push({
          stage: "idempotency",
          t: stageStart,
          durationMs: Date.now() - stageStart,
          detail: "Duplicate detected (Redis SETNX miss)",
        });
        recordTrace({
          eventId: raw.eventId,
          userId: raw.userId,
          action: raw.action,
          outcome: "DUPLICATE_BLOCKED",
          startedAt: startedAtMs,
          finishedAt: Date.now(),
          totalMs: Date.now() - startedAtMs,
          stages,
        });
        continue;
      }
      stages.push({
        stage: "idempotency",
        t: stageStart,
        durationMs: Date.now() - stageStart,
        detail: "First-seen — SETNX OK",
      });

      try {
        // User lookup stage
        stageStart = Date.now();
        const result = await getUserProfile(raw.userId, raw.eventId);
        stages.push({
          stage: result.cacheHit ? "cache" : "user_service",
          t: stageStart,
          durationMs: Date.now() - stageStart,
          detail: result.cacheHit
            ? "Served from Redis user_cache"
            : `${result.attempts.length} API attempt(s); last status: ${
                result.attempts[result.attempts.length - 1]?.ok ? "200 OK" : "fail"
              }`,
        });

        // Enrichment + produce
        stageStart = Date.now();
        const enriched = mergeEvent(raw, result.user);
        enrichedTopic.unshift(enriched);
        if (enrichedTopic.length > 200) enrichedTopic.length = 200;
        telemetry.enrichedProduced++;
        telemetry.enrichedQueueDepth = enrichedTopic.length;
        telemetry.messagesProcessed++;
        stages.push({
          stage: "produced",
          t: stageStart,
          durationMs: Date.now() - stageStart,
          detail: "Sent to midfield-enriched",
        });

        pushRecent({
          type: "ENRICHED",
          eventId: raw.eventId,
          userId: raw.userId,
          label: `Enriched: ${raw.action} → ${result.user.name}`,
        });
        recordTrace({
          eventId: raw.eventId,
          userId: raw.userId,
          action: raw.action,
          outcome: "ENRICHED",
          startedAt: startedAtMs,
          finishedAt: Date.now(),
          totalMs: Date.now() - startedAtMs,
          stages,
        });
      } catch (err) {
        telemetry.errorsTotal++;
        telemetry.deadLetters++;
        stageStart = Date.now();
        stages.push({
          stage: "dead_letter",
          t: stageStart,
          durationMs: Date.now() - stageStart,
          detail: err instanceof Error ? err.message : "unknown error",
        });
        pushRecent({
          type: "DEAD_LETTER",
          eventId: raw.eventId,
          userId: raw.userId,
          label: `Dead-lettered: ${raw.eventId}`,
        });
        recordTrace({
          eventId: raw.eventId,
          userId: raw.userId,
          action: raw.action,
          outcome: "DEAD_LETTER",
          startedAt: startedAtMs,
          finishedAt: Date.now(),
          totalMs: Date.now() - startedAtMs,
          stages,
        });
        logger.warn({ err, eventId: raw.eventId }, "Event sent to DLQ");
      }
    }
  } finally {
    workerRunning = false;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────
export function listUsers(): UserProfile[] {
  return Object.values(USERS);
}

export function produceEvent(
  input: Omit<RawEvent, "timestamp"> & { timestamp?: number },
): void {
  const event: RawEvent = {
    ...input,
    timestamp: input.timestamp ?? Date.now(),
  };
  rawQueue.push(event);
  telemetry.rawQueueDepth = rawQueue.length;
  pushRecent({
    type: "RAW_PRODUCED",
    eventId: event.eventId,
    userId: event.userId,
    label: `Produced: ${event.action} (${event.userId})`,
  });
  void runWorker();
}

export function runDemoBatch(): void {
  const now = Date.now();
  const demo: Array<Omit<RawEvent, "timestamp">> = [
    { eventId: `evt_${now}_1`, userId: "user_001", action: "login" },
    { eventId: `evt_${now}_2`, userId: "user_002", action: "purchase", amount: 50 },
    { eventId: `evt_${now}_3`, userId: "user_999", action: "logout" },
    { eventId: `evt_${now}_4`, userId: "user_004", action: "view_item", itemId: "item_xyz" },
    { eventId: `evt_${now}_2`, userId: "user_002", action: "purchase", amount: 50 },
    { eventId: `evt_${now}_5`, userId: "user_001", action: "purchase", amount: 120 },
    { eventId: `evt_${now}_6`, userId: "user_005", action: "signup" },
    { eventId: `evt_${now}_7`, userId: "user_003", action: "view_item", itemId: "item_42" },
  ];
  demo.forEach((e) => produceEvent(e));
}

const ACTIONS = ["login", "purchase", "logout", "view_item", "signup", "click", "share"];
const KNOWN_USER_IDS = Object.keys(USERS);
const UNKNOWN_USER_IDS = ["user_404", "user_999", "user_ghost", "user_xxx"];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

export function runStorm(opts: {
  count: number;
  ratePerSec?: number;
  duplicateRate?: number;
  unknownUserRate?: number;
}): void {
  const count = Math.max(1, Math.min(5000, Math.floor(opts.count)));
  const ratePerSec = Math.max(1, Math.min(2000, Math.floor(opts.ratePerSec ?? 50)));
  const dupRate = Math.max(0, Math.min(1, opts.duplicateRate ?? 0.05));
  const unknownRate = Math.max(0, Math.min(1, opts.unknownUserRate ?? 0.05));
  const intervalMs = 1000 / ratePerSec;
  const seenIds: string[] = [];

  let dispatched = 0;
  const tick = () => {
    if (dispatched >= count) return;
    const batchSize = Math.max(1, Math.floor(ratePerSec / 20));
    for (let i = 0; i < batchSize && dispatched < count; i++, dispatched++) {
      let eventId: string;
      if (seenIds.length > 0 && Math.random() < dupRate) {
        eventId = pick(seenIds);
      } else {
        eventId = `storm_${Date.now()}_${dispatched}_${Math.random().toString(36).slice(2, 6)}`;
        seenIds.push(eventId);
        if (seenIds.length > 200) seenIds.shift();
      }
      const userId =
        Math.random() < unknownRate ? pick(UNKNOWN_USER_IDS) : pick(KNOWN_USER_IDS);
      produceEvent({ eventId, userId, action: pick(ACTIONS) });
    }
    if (dispatched < count) {
      setTimeout(tick, Math.max(1, intervalMs * batchSize));
    }
  };
  tick();
}

export function runScenario(name: string): { ok: boolean; message: string } {
  switch (name) {
    case "happy_path": {
      telemetry.scenario = "Happy Path";
      config = { ...DEFAULT_CONFIG, perEventProcessingDelayMs: 200 };
      telemetry.config = config;
      runStorm({ count: 60, ratePerSec: 20, duplicateRate: 0, unknownUserRate: 0 });
      return { ok: true, message: "Happy path scenario started" };
    }
    case "cache_stampede": {
      telemetry.scenario = "Cache Stampede";
      config = {
        ...DEFAULT_CONFIG,
        userCacheTtlMs: 5_000,
        apiExtraLatencyMs: 250,
        perEventProcessingDelayMs: 60,
      };
      telemetry.config = config;
      // Many events targeting the same small set so cache TTL expiry is visible
      const ids: string[] = [];
      const now = Date.now();
      for (let i = 0; i < 120; i++) {
        ids.push(`stamp_${now}_${i}`);
      }
      const targets = ["user_001", "user_002", "user_004"];
      ids.forEach((eventId, i) => {
        produceEvent({
          eventId,
          userId: targets[i % targets.length]!,
          action: pick(ACTIONS),
        });
      });
      return { ok: true, message: "Cache stampede scenario started" };
    }
    case "api_outage": {
      telemetry.scenario = "API Outage";
      config = {
        ...DEFAULT_CONFIG,
        apiFailureRate: 0.85,
        apiExtraLatencyMs: 200,
        perEventProcessingDelayMs: 100,
      };
      telemetry.config = config;
      runStorm({ count: 50, ratePerSec: 10, duplicateRate: 0, unknownUserRate: 0 });
      // Auto-recover after 12s so the demo "heals"
      setTimeout(() => {
        config = { ...DEFAULT_CONFIG };
        telemetry.config = config;
        telemetry.scenario = "Recovered";
        pushRecent({
          type: "INFO",
          eventId: null,
          userId: null,
          label: "Upstream recovered — failure rate back to 0%",
        });
      }, 12_000);
      return { ok: true, message: "API outage scenario started (auto-recovers in 12s)" };
    }
    case "duplicate_storm": {
      telemetry.scenario = "Duplicate Storm";
      config = { ...DEFAULT_CONFIG, perEventProcessingDelayMs: 60 };
      telemetry.config = config;
      runStorm({
        count: 150,
        ratePerSec: 40,
        duplicateRate: 0.6,
        unknownUserRate: 0,
      });
      return { ok: true, message: "Duplicate storm scenario started" };
    }
    default:
      return { ok: false, message: `Unknown scenario: ${name}` };
  }
}

export function getConfig(): PipelineConfig {
  return { ...config };
}

export function updateConfig(patch: Partial<PipelineConfig>): PipelineConfig {
  const merged: PipelineConfig = { ...config, ...patch };
  // Clamp values
  merged.apiFailureRate = Math.max(0, Math.min(1, merged.apiFailureRate));
  merged.apiExtraLatencyMs = Math.max(0, Math.min(5000, Math.floor(merged.apiExtraLatencyMs)));
  merged.perEventProcessingDelayMs = Math.max(
    0,
    Math.min(2000, Math.floor(merged.perEventProcessingDelayMs)),
  );
  merged.apiMaxRetries = Math.max(1, Math.min(10, Math.floor(merged.apiMaxRetries)));
  merged.userCacheTtlMs = Math.max(
    1000,
    Math.min(3_600_000, Math.floor(merged.userCacheTtlMs)),
  );
  config = merged;
  telemetry.config = config;
  return { ...config };
}

export function getTrace(eventId: string): EventTrace | null {
  return traces.get(eventId) ?? null;
}

export function resetPipeline(): void {
  idempotency.clear();
  userCache.clear();
  enrichedTopic.length = 0;
  rawQueue.length = 0;
  traces.clear();
  traceOrder.length = 0;
  telemetry.messagesProcessed = 0;
  telemetry.messagesDroppedDuplicate = 0;
  telemetry.cacheHits = 0;
  telemetry.cacheMisses = 0;
  telemetry.apiCalls = 0;
  telemetry.apiRetries = 0;
  telemetry.apiFails = 0;
  telemetry.enrichedProduced = 0;
  telemetry.deadLetters = 0;
  telemetry.errorsTotal = 0;
  telemetry.throughputPerSec = 0;
  telemetry.rawQueueDepth = 0;
  telemetry.enrichedQueueDepth = 0;
  telemetry.cacheSize = 0;
  telemetry.idempotencyKeys = 0;
  telemetry.lastEventId = null;
  telemetry.lastUserId = null;
  telemetry.lastAction = null;
  telemetry.scenario = null;
  telemetry.history = [];
  telemetry.recentEvents = [];
  config = { ...DEFAULT_CONFIG };
  telemetry.config = config;
  lastSample = {
    t: Date.now(),
    processed: 0,
    hits: 0,
    misses: 0,
    retries: 0,
    apiCalls: 0,
  };
}

export function getTelemetry(): TelemetrySnapshot {
  pruneCache(idempotency);
  pruneCache(userCache);
  telemetry.uptimeSeconds = Math.floor((Date.now() - startedAt) / 1000);
  telemetry.cacheSize = userCache.size;
  telemetry.idempotencyKeys = idempotency.size;
  telemetry.rawQueueDepth = rawQueue.length;
  telemetry.enrichedQueueDepth = enrichedTopic.length;
  telemetry.config = config;
  return {
    ...telemetry,
    history: [...telemetry.history],
    recentEvents: [...telemetry.recentEvents],
  };
}

// Sample history every 1s
setInterval(() => {
  const now = Date.now();
  const elapsed = (now - lastSample.t) / 1000;
  if (elapsed <= 0) return;
  const dProcessed = telemetry.messagesProcessed - lastSample.processed;
  const dHits = telemetry.cacheHits - lastSample.hits;
  const dMisses = telemetry.cacheMisses - lastSample.misses;
  const dRetries = telemetry.apiRetries - lastSample.retries;
  const dApiCalls = telemetry.apiCalls - lastSample.apiCalls;
  const total = dHits + dMisses;
  const point: HistoryPoint = {
    t: now,
    throughput: Number((dProcessed / elapsed).toFixed(2)),
    cacheHitRatio: total > 0 ? Number((dHits / total).toFixed(3)) : 0,
    retryRate: dApiCalls > 0 ? Number((dRetries / dApiCalls).toFixed(3)) : 0,
    rawDepth: rawQueue.length,
  };
  telemetry.throughputPerSec = point.throughput;
  telemetry.history.push(point);
  if (telemetry.history.length > 60) telemetry.history.shift();
  lastSample = {
    t: now,
    processed: telemetry.messagesProcessed,
    hits: telemetry.cacheHits,
    misses: telemetry.cacheMisses,
    retries: telemetry.apiRetries,
    apiCalls: telemetry.apiCalls,
  };
}, 1000);

// Seed a small starter batch
runDemoBatch();
