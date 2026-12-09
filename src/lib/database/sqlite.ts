import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import {
  Transaction,
  CreditDebtRecord,
  Person,
  Account,
  AccountTransfer,
} from '../../types';

export interface SyncQueueItem {
  id: string;
  userId: string;
  tableName: string;
  recordId: string;
  operation: 'UPSERT' | 'DELETE';
  payload: any;
  status: 'PENDING' | 'SYNCING' | 'SYNCED' | 'FAILED';
  retryCount: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

let dbInstance: SQLite.SQLiteDatabase | null = null;
let isInitialized = false;

/**
 * Get or open the persistent SQLite database instance.
 */
export function getDatabase(): SQLite.SQLiteDatabase | null {
  if (Platform.OS === 'web') {
    return null; // Web fallback uses AsyncStorage / state
  }

  if (!dbInstance) {
    try {
      dbInstance = SQLite.openDatabaseSync('my_wallet_offline_v1.db');
    } catch (e) {
      console.warn('[SQLite] Failed to openDatabaseSync:', e);
      return null;
    }
  }
  return dbInstance;
}

/**
 * Initializes all required tables, indexes, and sync queues in Expo SQLite.
 */
export async function initDatabase(): Promise<void> {
  const db = getDatabase();
  if (!db || isInitialized) return;

  try {
    // 1. Transactions Table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS local_transactions (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        account_id TEXT,
        category_id TEXT,
        subcategory_id TEXT,
        subcategory_name TEXT,
        amount REAL NOT NULL,
        type TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        transaction_date TEXT NOT NULL,
        transaction_time TEXT NOT NULL,
        is_recurring INTEGER DEFAULT 0,
        recurring_id TEXT,
        attachments TEXT DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      CREATE INDEX IF NOT EXISTS idx_lt_user ON local_transactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_lt_date ON local_transactions(transaction_date);

      -- 2. Khata (Credit & Debt) Table
      CREATE TABLE IF NOT EXISTS local_credit_debt (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        person_id TEXT,
        type TEXT NOT NULL,
        counterpart_name TEXT NOT NULL,
        counterpart_phone TEXT,
        counterpart_email TEXT,
        original_amount REAL NOT NULL,
        settled_amount REAL DEFAULT 0,
        remaining_amount REAL NOT NULL,
        status TEXT NOT NULL,
        transaction_date TEXT NOT NULL,
        transaction_time TEXT NOT NULL,
        due_date TEXT,
        notes TEXT,
        attachments TEXT DEFAULT '[]',
        repayments TEXT DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      CREATE INDEX IF NOT EXISTS idx_lcd_user ON local_credit_debt(user_id);
      CREATE INDEX IF NOT EXISTS idx_lcd_person ON local_credit_debt(person_id);

      -- 3. People Table
      CREATE TABLE IF NOT EXISTS local_people (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        name TEXT NOT NULL,
        phone TEXT,
        email TEXT,
        notes TEXT,
        is_archived INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      CREATE INDEX IF NOT EXISTS idx_lp_user ON local_people(user_id);

      -- 4. Accounts Table
      CREATE TABLE IF NOT EXISTS local_accounts (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        opening_balance REAL DEFAULT 0,
        current_balance REAL DEFAULT 0,
        account_number TEXT,
        color TEXT DEFAULT '#10b981',
        icon TEXT DEFAULT 'Building2',
        is_default INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      -- 5. Account Transfers Table
      CREATE TABLE IF NOT EXISTS local_account_transfers (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        from_account_id TEXT,
        to_account_id TEXT,
        amount REAL NOT NULL,
        transfer_date TEXT NOT NULL,
        transfer_time TEXT DEFAULT '12:00',
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      -- 6. Categories Table
      CREATE TABLE IF NOT EXISTS local_categories (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        is_default INTEGER DEFAULT 0,
        budget REAL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      -- 7. Subcategories Table
      CREATE TABLE IF NOT EXISTS local_subcategories (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        category_id TEXT NOT NULL,
        name TEXT NOT NULL,
        budget REAL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      -- 8. Budgets Table
      CREATE TABLE IF NOT EXISTS local_budgets (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        category_id TEXT NOT NULL,
        amount REAL NOT NULL,
        month TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'PENDING'
      );

      -- 9. Sync Queue Table (Guarantees reliable background cloud synchronization)
      CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        retry_count INTEGER DEFAULT 0,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sq_status ON sync_queue(status);
      CREATE INDEX IF NOT EXISTS idx_sq_user ON sync_queue(user_id);
    `);

    isInitialized = true;
    console.log('[SQLite] Local database initialized successfully');
  } catch (err) {
    console.error('[SQLite] Error initializing database tables:', err);
  }
}

// ============================================================================
// TRANSACTIONS CRUD
// ============================================================================

export async function saveLocalTransaction(
  tx: Transaction,
  userId: string = '',
  syncStatus: 'PENDING' | 'SYNCED' = 'PENDING'
): Promise<void> {
  const db = getDatabase();
  if (!db) return;

  await initDatabase();

  const attachmentsJson = JSON.stringify(tx.attachments || []);
  const isRec = tx.isRecurring ? 1 : 0;

  await db.runAsync(
    `INSERT INTO local_transactions (
      id, user_id, account_id, category_id, subcategory_id, subcategory_name,
      amount, type, payment_method, title, description, transaction_date,
      transaction_time, is_recurring, recurring_id, attachments, created_at,
      updated_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      user_id = excluded.user_id,
      account_id = excluded.account_id,
      category_id = excluded.category_id,
      subcategory_id = excluded.subcategory_id,
      subcategory_name = excluded.subcategory_name,
      amount = excluded.amount,
      type = excluded.type,
      payment_method = excluded.payment_method,
      title = excluded.title,
      description = excluded.description,
      transaction_date = excluded.transaction_date,
      transaction_time = excluded.transaction_time,
      is_recurring = excluded.is_recurring,
      recurring_id = excluded.recurring_id,
      attachments = excluded.attachments,
      updated_at = excluded.updated_at,
      sync_status = excluded.sync_status;`,
    [
      tx.id,
      userId,
      tx.accountId || null,
      tx.categoryId || null,
      tx.subcategoryId || null,
      tx.subcategoryName || null,
      tx.amount,
      tx.type,
      tx.paymentMethod,
      tx.title,
      tx.description || null,
      tx.transactionDate,
      tx.transactionTime,
      isRec,
      tx.recurringId || null,
      attachmentsJson,
      tx.createdAt || new Date().toISOString(),
      tx.updatedAt || new Date().toISOString(),
      syncStatus,
    ]
  );
}

export async function getLocalTransactions(userId?: string): Promise<Transaction[]> {
  const db = getDatabase();
  if (!db) return [];

  await initDatabase();

  const query = userId
    ? `SELECT * FROM local_transactions WHERE user_id = ? OR user_id = '' ORDER BY transaction_date DESC, transaction_time DESC`
    : `SELECT * FROM local_transactions ORDER BY transaction_date DESC, transaction_time DESC`;

  const rows = userId
    ? await db.getAllAsync<any>(query, [userId])
    : await db.getAllAsync<any>(query);

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    accountId: r.account_id,
    categoryId: r.category_id,
    subcategoryId: r.subcategory_id,
    subcategoryName: r.subcategory_name,
    amount: Number(r.amount),
    type: r.type,
    paymentMethod: r.payment_method,
    title: r.title,
    description: r.description || undefined,
    transactionDate: r.transaction_date,
    transactionTime: r.transaction_time,
    isRecurring: r.is_recurring === 1,
    recurringId: r.recurring_id || undefined,
    attachments: r.attachments ? JSON.parse(r.attachments) : [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function deleteLocalTransaction(id: string): Promise<void> {
  const db = getDatabase();
  if (!db) return;
  await initDatabase();
  await db.runAsync(`DELETE FROM local_transactions WHERE id = ?;`, [id]);
}

// ============================================================================
// KHATA (CREDIT / DEBT) CRUD
// ============================================================================

export async function saveLocalKhataRecord(
  rec: CreditDebtRecord,
  userId: string = '',
  syncStatus: 'PENDING' | 'SYNCED' = 'PENDING'
): Promise<void> {
  const db = getDatabase();
  if (!db) return;

  await initDatabase();

  const attachmentsJson = JSON.stringify(rec.attachments || []);
  const repaymentsJson = JSON.stringify(rec.repayments || []);

  await db.runAsync(
    `INSERT INTO local_credit_debt (
      id, user_id, person_id, type, counterpart_name, counterpart_phone,
      counterpart_email, original_amount, settled_amount, remaining_amount,
      status, transaction_date, transaction_time, due_date, notes,
      attachments, repayments, created_at, updated_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      user_id = excluded.user_id,
      person_id = excluded.person_id,
      type = excluded.type,
      counterpart_name = excluded.counterpart_name,
      counterpart_phone = excluded.counterpart_phone,
      counterpart_email = excluded.counterpart_email,
      original_amount = excluded.original_amount,
      settled_amount = excluded.settled_amount,
      remaining_amount = excluded.remaining_amount,
      status = excluded.status,
      transaction_date = excluded.transaction_date,
      transaction_time = excluded.transaction_time,
      due_date = excluded.due_date,
      notes = excluded.notes,
      attachments = excluded.attachments,
      repayments = excluded.repayments,
      updated_at = excluded.updated_at,
      sync_status = excluded.sync_status;`,
    [
      rec.id,
      userId,
      rec.personId || null,
      rec.type,
      rec.counterpartName,
      rec.counterpartPhone || null,
      rec.counterpartEmail || null,
      rec.originalAmount,
      rec.settledAmount || 0,
      rec.remainingAmount,
      rec.status,
      rec.transactionDate,
      rec.transactionTime,
      rec.dueDate || null,
      rec.notes || null,
      attachmentsJson,
      repaymentsJson,
      rec.createdAt || new Date().toISOString(),
      rec.updatedAt || new Date().toISOString(),
      syncStatus,
    ]
  );
}

export async function getLocalKhataRecords(userId?: string): Promise<CreditDebtRecord[]> {
  const db = getDatabase();
  if (!db) return [];

  await initDatabase();

  const query = userId
    ? `SELECT * FROM local_credit_debt WHERE user_id = ? OR user_id = '' ORDER BY transaction_date DESC, transaction_time DESC`
    : `SELECT * FROM local_credit_debt ORDER BY transaction_date DESC, transaction_time DESC`;

  const rows = userId
    ? await db.getAllAsync<any>(query, [userId])
    : await db.getAllAsync<any>(query);

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    personId: r.person_id || undefined,
    type: r.type,
    counterpartName: r.counterpart_name,
    counterpartPhone: r.counterpart_phone || undefined,
    counterpartEmail: r.counterpart_email || undefined,
    originalAmount: Number(r.original_amount),
    settledAmount: Number(r.settled_amount || 0),
    remainingAmount: Number(r.remaining_amount),
    status: r.status,
    transactionDate: r.transaction_date,
    transactionTime: r.transaction_time,
    dueDate: r.due_date || undefined,
    notes: r.notes || undefined,
    attachments: r.attachments ? JSON.parse(r.attachments) : [],
    repayments: r.repayments ? JSON.parse(r.repayments) : [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function deleteLocalKhataRecord(id: string): Promise<void> {
  const db = getDatabase();
  if (!db) return;
  await initDatabase();
  await db.runAsync(`DELETE FROM local_credit_debt WHERE id = ?;`, [id]);
}

// ============================================================================
// PEOPLE CRUD
// ============================================================================

export async function saveLocalPerson(
  p: Person,
  userId: string = '',
  syncStatus: 'PENDING' | 'SYNCED' = 'PENDING'
): Promise<void> {
  const db = getDatabase();
  if (!db) return;

  await initDatabase();

  await db.runAsync(
    `INSERT INTO local_people (
      id, user_id, name, phone, email, notes, is_archived, created_at, updated_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      user_id = excluded.user_id,
      name = excluded.name,
      phone = excluded.phone,
      email = excluded.email,
      notes = excluded.notes,
      is_archived = excluded.is_archived,
      updated_at = excluded.updated_at,
      sync_status = excluded.sync_status;`,
    [
      p.id,
      userId,
      p.name,
      p.phone || null,
      p.email || null,
      p.notes || null,
      p.isArchived ? 1 : 0,
      p.createdAt || new Date().toISOString(),
      new Date().toISOString(),
      syncStatus,
    ]
  );
}

export async function getLocalPeople(userId?: string): Promise<Person[]> {
  const db = getDatabase();
  if (!db) return [];

  await initDatabase();

  const query = userId
    ? `SELECT * FROM local_people WHERE user_id = ? OR user_id = '' ORDER BY name ASC`
    : `SELECT * FROM local_people ORDER BY name ASC`;

  const rows = userId
    ? await db.getAllAsync<any>(query, [userId])
    : await db.getAllAsync<any>(query);

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.name,
    phone: r.phone || undefined,
    email: r.email || undefined,
    notes: r.notes || undefined,
    isArchived: r.is_archived === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function deleteLocalPerson(id: string): Promise<void> {
  const db = getDatabase();
  if (!db) return;
  await initDatabase();
  await db.runAsync(`DELETE FROM local_people WHERE id = ?;`, [id]);
}

// ============================================================================
// ACCOUNTS & TRANSFERS CRUD
// ============================================================================

export async function saveLocalAccount(
  acc: Account,
  userId: string = '',
  syncStatus: 'PENDING' | 'SYNCED' = 'PENDING'
): Promise<void> {
  const db = getDatabase();
  if (!db) return;
  await initDatabase();

  await db.runAsync(
    `INSERT INTO local_accounts (
      id, user_id, name, type, opening_balance, current_balance, account_number, color, icon, is_default, created_at, updated_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      type = excluded.type,
      current_balance = excluded.current_balance,
      color = excluded.color,
      icon = excluded.icon,
      is_default = excluded.is_default,
      updated_at = excluded.updated_at,
      sync_status = excluded.sync_status;`,
    [
      acc.id,
      userId,
      acc.name,
      acc.type,
      acc.openingBalance || 0,
      acc.currentBalance || 0,
      acc.accountNumber || null,
      acc.color || '#10b981',
      acc.icon || 'Building2',
      acc.isDefault ? 1 : 0,
      acc.createdAt || new Date().toISOString(),
      new Date().toISOString(),
      syncStatus,
    ]
  );
}

export async function getLocalAccounts(userId?: string): Promise<Account[]> {
  const db = getDatabase();
  if (!db) return [];
  await initDatabase();

  const query = userId
    ? `SELECT * FROM local_accounts WHERE user_id = ? OR user_id = '' OR is_default = 1 ORDER BY is_default DESC, name ASC`
    : `SELECT * FROM local_accounts ORDER BY is_default DESC, name ASC`;

  const rows = userId
    ? await db.getAllAsync<any>(query, [userId])
    : await db.getAllAsync<any>(query);

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.name,
    type: r.type,
    openingBalance: Number(r.opening_balance || 0),
    currentBalance: Number(r.current_balance || 0),
    accountNumber: r.account_number || undefined,
    color: r.color || '#10b981',
    icon: r.icon || 'Building2',
    isDefault: r.is_default === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function deleteLocalAccount(id: string): Promise<void> {
  const db = getDatabase();
  if (!db) return;
  await initDatabase();
  await db.runAsync(`DELETE FROM local_accounts WHERE id = ?;`, [id]);
}

export async function saveLocalTransfer(
  tr: AccountTransfer,
  userId: string = '',
  syncStatus: 'PENDING' | 'SYNCED' = 'PENDING'
): Promise<void> {
  const db = getDatabase();
  if (!db) return;
  await initDatabase();

  await db.runAsync(
    `INSERT INTO local_account_transfers (
      id, user_id, from_account_id, to_account_id, amount, transfer_date, transfer_time, notes, created_at, updated_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      from_account_id = excluded.from_account_id,
      to_account_id = excluded.to_account_id,
      amount = excluded.amount,
      transfer_date = excluded.transfer_date,
      transfer_time = excluded.transfer_time,
      notes = excluded.notes,
      updated_at = excluded.updated_at,
      sync_status = excluded.sync_status;`,
    [
      tr.id,
      userId,
      tr.fromAccountId,
      tr.toAccountId,
      tr.amount,
      tr.date,
      tr.time || '12:00',
      tr.notes || null,
      tr.createdAt || new Date().toISOString(),
      new Date().toISOString(),
      syncStatus,
    ]
  );
}

export async function getLocalTransfers(userId?: string): Promise<AccountTransfer[]> {
  const db = getDatabase();
  if (!db) return [];
  await initDatabase();

  const query = userId
    ? `SELECT * FROM local_account_transfers WHERE user_id = ? OR user_id = '' ORDER BY transfer_date DESC, transfer_time DESC`
    : `SELECT * FROM local_account_transfers ORDER BY transfer_date DESC, transfer_time DESC`;

  const rows = userId
    ? await db.getAllAsync<any>(query, [userId])
    : await db.getAllAsync<any>(query);

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    fromAccountId: r.from_account_id,
    toAccountId: r.to_account_id,
    amount: Number(r.amount),
    date: r.transfer_date,
    time: r.transfer_time,
    notes: r.notes || undefined,
    createdAt: r.created_at,
  }));
}

// ============================================================================
// SYNC QUEUE MANAGEMENT
// ============================================================================

/**
 * Enqueue an operation into the SQLite-backed persistent sync queue.
 */
export async function enqueueSync(item: {
  userId: string;
  tableName: string;
  recordId: string;
  operation: 'UPSERT' | 'DELETE';
  payload: any;
}): Promise<void> {
  const db = getDatabase();
  if (!db) return;

  await initDatabase();

  const queueId = `sq-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
  const now = new Date().toISOString();
  const payloadStr = JSON.stringify(item.payload || {});

  await db.runAsync(
    `INSERT INTO sync_queue (
      id, user_id, table_name, record_id, operation, payload, status, retry_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?);`,
    [
      queueId,
      item.userId,
      item.tableName,
      item.recordId,
      item.operation,
      payloadStr,
      now,
      now,
    ]
  );
}

/**
 * Fetch all pending or retryable sync items from SQLite.
 */
export async function getPendingSyncQueue(userId?: string): Promise<SyncQueueItem[]> {
  const db = getDatabase();
  if (!db) return [];

  await initDatabase();

  const query = userId
    ? `SELECT * FROM sync_queue WHERE (user_id = ? OR user_id = '') AND status IN ('PENDING', 'FAILED') ORDER BY created_at ASC`
    : `SELECT * FROM sync_queue WHERE status IN ('PENDING', 'FAILED') ORDER BY created_at ASC`;

  const rows = userId
    ? await db.getAllAsync<any>(query, [userId])
    : await db.getAllAsync<any>(query);

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    tableName: r.table_name,
    recordId: r.record_id,
    operation: r.operation,
    payload: JSON.parse(r.payload),
    status: r.status,
    retryCount: r.retry_count,
    lastError: r.last_error || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

/**
 * Mark a sync queue item as SYNCED, FAILED, or SYNCING.
 */
export async function updateSyncQueueStatus(
  id: string,
  status: 'PENDING' | 'SYNCING' | 'SYNCED' | 'FAILED',
  lastError?: string
): Promise<void> {
  const db = getDatabase();
  if (!db) return;

  await initDatabase();
  const now = new Date().toISOString();

  if (status === 'SYNCED') {
    // Successfully synced to cloud: remove from queue
    await db.runAsync(`DELETE FROM sync_queue WHERE id = ?;`, [id]);
  } else if (status === 'FAILED') {
    await db.runAsync(
      `UPDATE sync_queue SET status = ?, retry_count = retry_count + 1, last_error = ?, updated_at = ? WHERE id = ?;`,
      [status, lastError || null, now, id]
    );
  } else {
    await db.runAsync(
      `UPDATE sync_queue SET status = ?, updated_at = ? WHERE id = ?;`,
      [status, now, id]
    );
  }
}

/**
 * Get total pending sync queue count for UI badge in Header.
 */
export async function getPendingSyncCount(userId?: string): Promise<number> {
  const db = getDatabase();
  if (!db) return 0;

  await initDatabase();

  const query = userId
    ? `SELECT COUNT(*) as cnt FROM sync_queue WHERE (user_id = ? OR user_id = '') AND status IN ('PENDING', 'FAILED');`
    : `SELECT COUNT(*) as cnt FROM sync_queue WHERE status IN ('PENDING', 'FAILED');`;

  const res = userId
    ? await db.getFirstAsync<{ cnt: number }>(query, [userId])
    : await db.getFirstAsync<{ cnt: number }>(query);

  return res?.cnt || 0;
}

/**
 * Clear local SQLite tables and sync queue (used during account reset).
 */
export async function clearLocalDatabase(userId?: string): Promise<void> {
  const db = getDatabase();
  if (!db) return;
  await initDatabase();
  if (userId) {
    await db.runAsync(`DELETE FROM local_transactions WHERE user_id = ?;`, [userId]);
    await db.runAsync(`DELETE FROM local_credit_debt WHERE user_id = ?;`, [userId]);
    await db.runAsync(`DELETE FROM local_people WHERE user_id = ?;`, [userId]);
    await db.runAsync(`DELETE FROM local_account_transfers WHERE user_id = ?;`, [userId]);
    await db.runAsync(`DELETE FROM sync_queue WHERE user_id = ?;`, [userId]);
  } else {
    await db.runAsync(`DELETE FROM local_transactions;`);
    await db.runAsync(`DELETE FROM local_credit_debt;`);
    await db.runAsync(`DELETE FROM local_people;`);
    await db.runAsync(`DELETE FROM local_accounts WHERE is_default = 0;`);
    await db.runAsync(`DELETE FROM local_account_transfers;`);
    await db.runAsync(`DELETE FROM sync_queue;`);
  }
}
