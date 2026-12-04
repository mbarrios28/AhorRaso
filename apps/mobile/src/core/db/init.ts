import * as Crypto from 'expo-crypto';
import { sqliteDb } from './client';
import { DEV_USER_ID, DEV_USER_PROFILE } from '../dev/constants';

/**
 * Semilla de categorías iniciales obligatorias por especificación del proyecto.
 *
 * Catálogo base original del proyecto ampliado (RF-004/RF-005) con las
 * categorías esenciales del catálogo funcional. Se conservan los nombres
 * oficiales ya existentes ("Diversión" cubre Entretenimiento, "Sueldo" cubre
 * Salario) para no duplicar categorías semánticas en instalaciones previas.
 *
 * Reglas de la semilla:
 * - Idempotente por fila: se compara (user_id, type, name) contra categorías
 *   activas; re-ejecutar nunca duplica ni sobrescribe categorías personalizadas.
 * - `sort_order` estable por tipo para que el orden no salte entre versiones.
 */
export const DEFAULT_CATEGORIES = [
  // ── Gastos ──
  { name: 'Alimentación', type: 'expense' as const, icon: 'Utensils', color: '#F97316', sortOrder: 1 },
  { name: 'Transporte', type: 'expense' as const, icon: 'Bus', color: '#3B82F6', sortOrder: 2 },
  { name: 'Diversión', type: 'expense' as const, icon: 'Gamepad2', color: '#A855F7', sortOrder: 3 },
  { name: 'Servicios', type: 'expense' as const, icon: 'Lightbulb', color: '#14B8A6', sortOrder: 4 },
  { name: 'Educación', type: 'expense' as const, icon: 'GraduationCap', color: '#6366F1', sortOrder: 5 },
  { name: 'Salud', type: 'expense' as const, icon: 'Heart', color: '#EF4444', sortOrder: 6 },
  { name: 'Vivienda', type: 'expense' as const, icon: 'Home', color: '#F59E0B', sortOrder: 7 },
  { name: 'Compras', type: 'expense' as const, icon: 'ShoppingBag', color: '#EC4899', sortOrder: 8 },
  { name: 'Deudas y obligaciones', type: 'expense' as const, icon: 'CreditCard', color: '#DF6C6B', sortOrder: 9 },
  { name: 'Otros gastos', type: 'expense' as const, icon: 'Tag', color: '#64748B', sortOrder: 10 },
  // ── Ingresos ──
  { name: 'Sueldo', type: 'income' as const, icon: 'Wallet', color: '#10B981', sortOrder: 11 },
  { name: 'Propina', type: 'income' as const, icon: 'Gift', color: '#22C55E', sortOrder: 12 },
  { name: 'Otros ingresos', type: 'income' as const, icon: 'Coins', color: '#64748B', sortOrder: 13 },
] as const;

/**
 * Inicializa de forma idempotente las tablas, índices, checks y la semilla inicial en SQLite local.
 */
export function initDatabase(): void {
  // 1. DDL: Creación de tablas
  sqliteDb.execSync(`
    PRAGMA foreign_keys = ON;

    -- Tabla: profile
    CREATE TABLE IF NOT EXISTS profile (
      id TEXT PRIMARY KEY,
      display_name TEXT,
      currency TEXT DEFAULT 'PEN' NOT NULL,
      locale TEXT DEFAULT 'es-PE' NOT NULL,
      timezone TEXT DEFAULT 'America/Lima' NOT NULL,
      initial_balance_cents INTEGER DEFAULT 0 NOT NULL,
      onboarding_done INTEGER DEFAULT 0 NOT NULL,
      created_at TEXT NOT NULL,
      client_updated_at TEXT NOT NULL,
      updated_at TEXT,
      password_hash TEXT,
      pin_hash TEXT
    );

    -- Tabla: categories
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      is_default INTEGER DEFAULT 0 NOT NULL,
      sort_order INTEGER DEFAULT 0 NOT NULL,
      created_at TEXT NOT NULL,
      client_updated_at TEXT NOT NULL,
      updated_at TEXT,
      deleted_at TEXT
    );

    -- Índice único para categorías activas (evita duplicados de nombre por usuario y tipo)
    CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_unique_name 
      ON categories (user_id, type, lower(trim(name))) 
      WHERE deleted_at IS NULL;

    -- Tabla: merchants
    CREATE TABLE IF NOT EXISTS merchants (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      default_category_id TEXT,
      created_at TEXT NOT NULL,
      client_updated_at TEXT NOT NULL,
      updated_at TEXT,
      deleted_at TEXT
    );

    -- Índice único para establecimientos activos
    CREATE UNIQUE INDEX IF NOT EXISTS idx_merchants_unique_name 
      ON merchants (user_id, lower(trim(name))) 
      WHERE deleted_at IS NULL;

    -- Tabla: transactions
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      occurred_on TEXT NOT NULL,
      category_id TEXT NOT NULL,
      merchant_id TEXT,
      payment_method TEXT,
      source TEXT,
      note TEXT,
      entry_method TEXT DEFAULT 'manual' NOT NULL,
      created_at TEXT NOT NULL,
      client_updated_at TEXT NOT NULL,
      updated_at TEXT,
      deleted_at TEXT,
      CHECK (type != 'expense' OR payment_method IS NOT NULL),
      CHECK (type != 'income' OR source IS NOT NULL)
    );

    -- Índices para transacciones
    CREATE INDEX IF NOT EXISTS idx_tx_user_date ON transactions (user_id, occurred_on DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_user_cat ON transactions (user_id, category_id, occurred_on DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_user_merchant ON transactions (user_id, merchant_id);
    CREATE INDEX IF NOT EXISTS idx_tx_user_updated ON transactions (user_id, updated_at);

    -- Tabla: budgets (RF-006: Presupuestos por Categoría)
    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      period_type TEXT NOT NULL CHECK (period_type IN ('weekly', 'biweekly', 'monthly')),
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      created_at TEXT NOT NULL,
      client_updated_at TEXT NOT NULL,
      updated_at TEXT,
      deleted_at TEXT,
      CHECK (period_end >= period_start)
    );

    CREATE INDEX IF NOT EXISTS idx_budgets_user_period ON budgets (user_id, period_start DESC);
    CREATE INDEX IF NOT EXISTS idx_budgets_user_cat ON budgets (user_id, category_id);

    -- Índice único parcial para evitar presupuestos duplicados en el mismo periodo (RNF-009)
    CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_unique_period 
      ON budgets (user_id, category_id, period_start, period_type) 
      WHERE deleted_at IS NULL;

    -- Tabla: outbox
    CREATE TABLE IF NOT EXISTS outbox (
      id TEXT PRIMARY KEY,
      entity TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
      payload TEXT NOT NULL,
      retries INTEGER DEFAULT 0 NOT NULL,
      last_error TEXT,
      next_attempt_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_outbox_queue ON outbox (next_attempt_at, created_at);

    -- Tabla: voice_learning (RF-003: Autoaprendizaje adaptativo de voz)
    CREATE TABLE IF NOT EXISTS voice_learning (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      phrase TEXT NOT NULL,
      category_id TEXT NOT NULL,
      merchant_name TEXT,
      hit_count INTEGER DEFAULT 1 NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_voice_learning_user_phrase ON voice_learning (user_id, phrase);

    -- Tabla: notification_prefs (RF-010: Preferencias de Alertas)
    CREATE TABLE IF NOT EXISTS notification_prefs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      enabled INTEGER DEFAULT 1 NOT NULL,
      thresholds TEXT DEFAULT '[50,80,100]' NOT NULL,
      channel_in_app INTEGER DEFAULT 1 NOT NULL,
      channel_push INTEGER DEFAULT 0 NOT NULL,
      created_at TEXT NOT NULL,
      client_updated_at TEXT NOT NULL,
      updated_at TEXT,
      deleted_at TEXT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_prefs_user ON notification_prefs (user_id);

    -- Tabla: budget_alerts_history (RF-011 / RNF-010: Historial Anti-Spam)
    CREATE TABLE IF NOT EXISTS budget_alerts_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      budget_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      threshold_percent INTEGER NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      spent_cents INTEGER NOT NULL,
      budget_amount_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_budget_alerts_user_date ON budget_alerts_history (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_budget_alerts_budget ON budget_alerts_history (budget_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_budget_alerts_history_unique 
      ON budget_alerts_history (user_id, budget_id, period_start, threshold_percent);

    -- Tabla: savings_goals (RF-007 / RF-014: Metas de Ahorro y Simulación)
    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      target_amount_cents INTEGER NOT NULL CHECK (target_amount_cents > 0),
      current_amount_cents INTEGER DEFAULT 0 NOT NULL CHECK (current_amount_cents >= 0),
      periodic_savings_cents INTEGER NOT NULL CHECK (periodic_savings_cents > 0),
      frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'biweekly', 'monthly')),
      target_date TEXT NOT NULL,
      status TEXT DEFAULT 'active' NOT NULL CHECK (status IN ('active', 'completed', 'cancelled')),
      created_at TEXT NOT NULL,
      updated_at TEXT,
      deleted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_savings_goals_user_status ON savings_goals (user_id, status);
    CREATE INDEX IF NOT EXISTS idx_savings_goals_user_date ON savings_goals (user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS debts (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
      outstanding_balance_cents INTEGER NOT NULL
        CHECK (typeof(outstanding_balance_cents) = 'integer' AND outstanding_balance_cents BETWEEN 1 AND 9007199254740991),
      annual_interest_rate_bps INTEGER NOT NULL
        CHECK (typeof(annual_interest_rate_bps) = 'integer' AND annual_interest_rate_bps BETWEEN 0 AND 9007199254740991),
      minimum_payment_cents INTEGER NOT NULL
        CHECK (typeof(minimum_payment_cents) = 'integer' AND minimum_payment_cents BETWEEN 0 AND outstanding_balance_cents),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_debts_user ON debts (user_id);

    -- Tabla: ai_cache (RF-012 / RF-013: Caché Local de Analítica de Consumo y Recomendaciones)
    CREATE TABLE IF NOT EXISTS ai_cache (
      cache_key TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      data_hash TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ai_cache_user ON ai_cache (user_id);

    -- Tabla: user_achievements (HU-12 / RF-019: Insignias y Micro-recompensas)
    CREATE TABLE IF NOT EXISTS user_achievements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      badge_code TEXT NOT NULL,
      unlocked_at TEXT NOT NULL,
      notified INTEGER DEFAULT 0 NOT NULL CHECK (notified IN (0, 1)),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_user_achievements_user ON user_achievements (user_id, unlocked_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_user_achievements_unique ON user_achievements (user_id, badge_code);

    -- Tabla: education_progress (HU-11 / RF-016: Progreso de Educación Financiera)
    CREATE TABLE IF NOT EXISTS education_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tip_id TEXT NOT NULL,
      read_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_education_progress_user ON education_progress (user_id, read_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_education_progress_unique ON education_progress (user_id, tip_id);
  `);

  // Existing installations may predate the nullable columns in the Drizzle schema.
  // Access credentials are provisioned separately in SecureStore.
  const profileColumns = sqliteDb.getAllSync<{ name: string }>('PRAGMA table_info(profile)');
  if (!profileColumns.some(({ name }) => name === 'password_hash')) {
    sqliteDb.execSync('ALTER TABLE profile ADD COLUMN password_hash TEXT');
  }
  if (!profileColumns.some(({ name }) => name === 'pin_hash')) {
    sqliteDb.execSync('ALTER TABLE profile ADD COLUMN pin_hash TEXT');
  }

  // 2. Sembrado de Profile inicial (DEV_USER_ID)
  const now = new Date().toISOString();
  const existingProfile = sqliteDb.getFirstSync<any>(
    'SELECT id FROM profile WHERE id = ?',
    [DEV_USER_ID]
  );

  if (!existingProfile) {
    sqliteDb.runSync(
      `INSERT INTO profile (
        id, display_name, currency, locale, timezone, initial_balance_cents, onboarding_done, created_at, client_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        DEV_USER_PROFILE.id,
        DEV_USER_PROFILE.displayName,
        DEV_USER_PROFILE.currency,
        DEV_USER_PROFILE.locale,
        DEV_USER_PROFILE.timezone,
        DEV_USER_PROFILE.initialBalanceCents,
        DEV_USER_PROFILE.onboardingDone,
        now,
        now,
      ]
    );
  }

  // 3. Sembrado de Categorías iniciales por defecto (idempotente por fila).
  const existingActive = sqliteDb.getAllSync<{ name: string; type: string }>(
    'SELECT name, type FROM categories WHERE user_id = ? AND deleted_at IS NULL',
    [DEV_USER_ID]
  );
  const activeKeys = new Set(
    existingActive.map((c) => `${c.type}::${c.name.trim().toLowerCase()}`)
  );

  let inserted = 0;
  for (const cat of DEFAULT_CATEGORIES) {
    const key = `${cat.type}::${cat.name.trim().toLowerCase()}`;
    if (activeKeys.has(key)) continue;

    const catId = Crypto.randomUUID();
    sqliteDb.runSync(
      `INSERT INTO categories (
        id, user_id, name, type, icon, color, is_default, sort_order, created_at, client_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [catId, DEV_USER_ID, cat.name, cat.type, cat.icon, cat.color, cat.sortOrder, now, now]
    );
    inserted += 1;
  }

  if (inserted > 0) {
    console.info(`[initDatabase] Semilla de categorías: ${inserted} categorías por defecto añadidas.`);
  }

  // 4. Sembrado de Preferencias de Alertas (DEV_USER_ID)
  const existingPrefs = sqliteDb.getFirstSync<any>(
    'SELECT id FROM notification_prefs WHERE user_id = ?',
    [DEV_USER_ID]
  );
  if (!existingPrefs) {
    const prefsId = Crypto.randomUUID();
    sqliteDb.runSync(
      `INSERT INTO notification_prefs (
        id, user_id, enabled, thresholds, channel_in_app, channel_push, created_at, client_updated_at
      ) VALUES (?, ?, 1, ?, 1, 0, ?, ?)`,
      [prefsId, DEV_USER_ID, '[50,80,100]', now, now]
    );
  }
}
