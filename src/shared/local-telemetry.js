/**
 * Drop-in zero-dep local weekly feature counter (dragon.telemetry.v1) for Max Subtitles.
 * Stores aggregate weekly counts strictly in chrome.storage.local (zero network calls,
 * zero PII, 26-week rolling cap).
 */

export const TELEMETRY_SCHEMA = 'dragon.telemetry.v1';
export const TELEMETRY_REPO = 'max-subtitles';
export const TELEMETRY_SOURCE = 'local_counters';
export const TELEMETRY_STORAGE_KEY = 'max_subtitles_telemetry_v1';
export const MAX_WEEKS = 26;
export const MAX_FEATURE_KEYS = 200;

const FEATURE_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const ISO_WEEK_RE = /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/;
const SAFE_VERSION_RE = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/;
const VALID_KINDS = new Set(['uses', 'errors', 'timeouts', 'aborts', 'exposures']);

// Serialize read-modify-write operations per storage backend to prevent lost updates
const writeQueues = new WeakMap();

/**
 * Returns the UTC ISO-8601 week key (e.g. "2026-W52") for a Date.
 * @param {Date} [date]
 * @returns {string}
 */
export function isoWeekKey(date = new Date()) {
  const safe = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const d = new Date(Date.UTC(safe.getUTCFullYear(), safe.getUTCMonth(), safe.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function sanitizeVersion(raw, fallback = 'dev') {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return SAFE_VERSION_RE.test(trimmed) ? trimmed : fallback;
}

function nonNegInt(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

/**
 * Pure weekly counter reducer implementing dragon.telemetry.v1.
 * Enforces allowlisted feature IDs, valid event kinds, and a 26-week rolling cap.
 *
 * @param {object|null|undefined} state
 * @param {{ repo?: string, featureId: string, kind?: string, version?: string, now?: Date }} event
 * @returns {object|null|undefined}
 */
export function applyFeatureEvent(
  state,
  { repo = TELEMETRY_REPO, featureId, kind = 'uses', version = 'dev', now = new Date() }
) {
  if (
    !VALID_KINDS.has(kind) ||
    typeof repo !== 'string' ||
    !FEATURE_ID_RE.test(repo) ||
    typeof featureId !== 'string' ||
    !FEATURE_ID_RE.test(featureId)
  ) {
    return state;
  }

  const ts = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const safeVer = sanitizeVersion(version, 'dev');
  const next = state && typeof state === 'object' ? structuredClone(state) : {};
  const weeks = next.weeks && typeof next.weeks === 'object' ? next.weeks : {};
  const wkKey = isoWeekKey(ts);
  const wk = weeks[wkKey] && typeof weeks[wkKey] === 'object'
    ? weeks[wkKey]
    : { version: safeVer, active_users: 1, features: {} };

  wk.version = safeVer;
  wk.active_users = 1;
  if (!wk.features || typeof wk.features !== 'object') {
    wk.features = {};
  }

  const rec =
    wk.features[featureId] && typeof wk.features[featureId] === 'object'
      ? wk.features[featureId]
      : { uses: 0, errors: 0, timeouts: 0, aborts: 0, distinct_users: 1 };

  rec[kind] = nonNegInt(rec[kind]) + 1;
  rec.distinct_users = 1;
  rec.last_used_at = ts.toISOString();
  wk.features[featureId] = rec;
  weeks[wkKey] = wk;

  const sortedKeys = Object.keys(weeks).sort();
  for (const oldKey of sortedKeys.slice(0, Math.max(0, sortedKeys.length - MAX_WEEKS))) {
    delete weeks[oldKey];
  }

  return {
    schema: TELEMETRY_SCHEMA,
    repo,
    source: TELEMETRY_SOURCE,
    updated_at: rec.last_used_at,
    weeks
  };
}

/**
 * Produces a compact, sanitized dragon.telemetry.v1 object stripped of any invalid keys or
 * non-counter fields so it is safe to inspect or pass directly to `dragon prune --telemetry`.
 *
 * @param {object|null|undefined} state
 * @param {{ repo?: string, fallbackVersion?: string }} [options]
 * @returns {object}
 */
export function sanitizeTelemetryState(state, { repo = TELEMETRY_REPO, fallbackVersion = '' } = {}) {
  const safeRepo = typeof repo === 'string' && FEATURE_ID_RE.test(repo) ? repo : TELEMETRY_REPO;
  const rawWeeks = state && typeof state === 'object' && state.weeks && typeof state.weeks === 'object'
    ? state.weeks
    : {};

  const validWeekKeys = Object.keys(rawWeeks)
    .filter((k) => ISO_WEEK_RE.test(k))
    .sort()
    .slice(-MAX_WEEKS);

  const cleanWeeks = {};
  let latestUpdatedAt = '';

  for (const wkKey of validWeekKeys) {
    const rawWk = rawWeeks[wkKey];
    if (!rawWk || typeof rawWk !== 'object') continue;
    const rawFeats = rawWk.features && typeof rawWk.features === 'object' ? rawWk.features : {};
    const cleanFeats = {};
    let featCount = 0;

    for (const [fid, rawRec] of Object.entries(rawFeats)) {
      if (featCount >= MAX_FEATURE_KEYS) break;
      if (!FEATURE_ID_RE.test(fid) || !rawRec || typeof rawRec !== 'object') continue;

      const cleanRec = {
        uses: nonNegInt(rawRec.uses),
        errors: nonNegInt(rawRec.errors),
        timeouts: nonNegInt(rawRec.timeouts),
        aborts: nonNegInt(rawRec.aborts),
        distinct_users: 1
      };
      if (rawRec.exposures !== undefined && rawRec.exposures !== null) {
        cleanRec.exposures = nonNegInt(rawRec.exposures);
      }
      if (typeof rawRec.last_used_at === 'string' && !Number.isNaN(Date.parse(rawRec.last_used_at))) {
        cleanRec.last_used_at = rawRec.last_used_at;
        if (!latestUpdatedAt || rawRec.last_used_at > latestUpdatedAt) {
          latestUpdatedAt = rawRec.last_used_at;
        }
      }
      cleanFeats[fid] = cleanRec;
      featCount++;
    }

    cleanWeeks[wkKey] = {
      version: sanitizeVersion(rawWk.version, sanitizeVersion(fallbackVersion, 'dev')),
      active_users: 1,
      features: cleanFeats
    };
  }

  const out = {
    schema: TELEMETRY_SCHEMA,
    repo: safeRepo,
    source: TELEMETRY_SOURCE
  };
  if (latestUpdatedAt) {
    out.updated_at = latestUpdatedAt;
  }
  out.weeks = cleanWeeks;
  return out;
}

/**
 * Merges the privacy-safe diagnostics snapshot with the sanitized dragon.telemetry.v1 summary
 * so the clipboard payload is both human-inspectable and directly usable with
 * `dragon prune max-subtitles --reactivated --telemetry <file>`.
 *
 * @param {object} snapshot
 * @param {object|null|undefined} telemetryState
 * @returns {object}
 */
export function buildDiagnosticsPayload(snapshot = {}, telemetryState = null) {
  const base = snapshot && typeof snapshot === 'object' ? { ...snapshot } : {};
  const cleanTel = sanitizeTelemetryState(telemetryState, {
    repo: TELEMETRY_REPO,
    fallbackVersion: typeof base.version === 'string' ? base.version : 'dev'
  });

  const payload = {
    schema: cleanTel.schema,
    repo: cleanTel.repo,
    source: cleanTel.source,
    ...base
  };
  if (cleanTel.updated_at) {
    payload.updated_at = cleanTel.updated_at;
  }
  payload.weeks = cleanTel.weeks;
  return payload;
}

function storageGet(storage, key) {
  if (!storage || typeof storage.get !== 'function') return Promise.resolve({});
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val && typeof val === 'object' ? val : {});
    };
    try {
      if (storage.get.length >= 2) {
        const ret = storage.get([key], done);
        if (ret && typeof ret.then === 'function') ret.then(done, () => done({}));
      } else {
        const ret = storage.get([key]);
        if (ret && typeof ret.then === 'function') ret.then(done, () => done({}));
        else done(ret);
      }
    } catch (_) {
      done({});
    }
  });
}

function storageSet(storage, items) {
  if (!storage || typeof storage.set !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      if (storage.set.length >= 2) {
        const ret = storage.set(items, done);
        if (ret && typeof ret.then === 'function') ret.then(done, done);
      } else {
        const ret = storage.set(items);
        if (ret && typeof ret.then === 'function') ret.then(done, done);
        else done();
      }
    } catch (_) {
      done();
    }
  });
}

function storageRemove(storage, key) {
  if (!storage || typeof storage.remove !== 'function') return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    try {
      if (storage.remove.length >= 2) {
        const ret = storage.remove([key], () => done(true));
        if (ret && typeof ret.then === 'function') ret.then(() => done(true), () => done(false));
      } else {
        const ret = storage.remove([key]);
        if (ret && typeof ret.then === 'function') ret.then(() => done(true), () => done(false));
        else done(true);
      }
    } catch (_) {
      done(false);
    }
  });
}

/**
 * Reads and sanitizes the local weekly counter state from chrome.storage.local.
 * @param {object|null|undefined} storageLocal
 * @param {{ repo?: string, fallbackVersion?: string }} [options]
 * @returns {Promise<object>}
 */
export async function readLocalTelemetry(storageLocal, options = {}) {
  if (!storageLocal) return sanitizeTelemetryState(null, options);
  const pending = writeQueues.get(storageLocal);
  if (pending) {
    await pending;
  }
  const data = await storageGet(storageLocal, TELEMETRY_STORAGE_KEY);
  return sanitizeTelemetryState(data[TELEMETRY_STORAGE_KEY], options);
}

/**
 * Records a single local-only feature event in chrome.storage.local using a serialized
 * per-storage queue so concurrent calls never lose increments.
 *
 * @param {object|null|undefined} storageLocal
 * @param {{ repo?: string, featureId: string, kind?: string, version?: string, now?: Date }} event
 * @returns {Promise<object|null>}
 */
export function recordLocalTelemetryEvent(storageLocal, event) {
  if (!storageLocal || !event || typeof event.featureId !== 'string') {
    return Promise.resolve(null);
  }
  const prev = writeQueues.get(storageLocal) || Promise.resolve();
  const nextOp = prev.then(async () => {
    const data = await storageGet(storageLocal, TELEMETRY_STORAGE_KEY);
    const current = data[TELEMETRY_STORAGE_KEY];
    const updated = applyFeatureEvent(current, {
      repo: event.repo || TELEMETRY_REPO,
      featureId: event.featureId,
      kind: event.kind || 'uses',
      version: event.version || 'dev',
      now: event.now || new Date()
    });
    if (updated === current || !updated) {
      return null;
    }
    const clean = sanitizeTelemetryState(updated, {
      repo: event.repo || TELEMETRY_REPO,
      fallbackVersion: event.version || 'dev'
    });
    await storageSet(storageLocal, { [TELEMETRY_STORAGE_KEY]: clean });
    return clean;
  });

  writeQueues.set(
    storageLocal,
    nextOp.catch(() => {})
  );
  return nextOp.catch(() => null);
}

/**
 * Clears local telemetry counters from chrome.storage.local.
 * @param {object|null|undefined} storageLocal
 * @returns {Promise<boolean>}
 */
export function clearLocalTelemetry(storageLocal) {
  if (!storageLocal) return Promise.resolve(false);
  const prev = writeQueues.get(storageLocal) || Promise.resolve();
  const nextOp = prev.then(() => storageRemove(storageLocal, TELEMETRY_STORAGE_KEY));
  writeQueues.set(
    storageLocal,
    nextOp.catch(() => {})
  );
  return nextOp.catch(() => false);
}
