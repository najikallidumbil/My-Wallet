import { Account, AccountTransfer, Transaction } from '../types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type DefaultSlot = 'cash' | 'bank' | 'upi';

const GLOBAL_DEFAULT_IDS: Record<DefaultSlot, string> = {
  cash: 'acc-cash',
  bank: 'acc-bank',
  upi: 'acc-upi',
};

const CANONICAL_DEFAULTS: Record<DefaultSlot, { name: string; type: Account['type'] }> = {
  cash: { name: 'cash in hand', type: 'cash' },
  bank: { name: 'primary bank account', type: 'bank' },
  upi: { name: 'upi wallet', type: 'upi' },
};

function getDefaultSlot(acc: Account): DefaultSlot | null {
  if (acc.id === GLOBAL_DEFAULT_IDS.cash) return 'cash';
  if (acc.id === GLOBAL_DEFAULT_IDS.bank) return 'bank';
  if (acc.id === GLOBAL_DEFAULT_IDS.upi) return 'upi';

  const normalizedName = (acc.name || '').trim().toLowerCase();
  const isTriggerUuid = UUID_REGEX.test(acc.id);
  if (!isTriggerUuid && !acc.isDefault) {
    return null;
  }

  for (const slot of ['cash', 'bank', 'upi'] as DefaultSlot[]) {
    const spec = CANONICAL_DEFAULTS[slot];
    if (acc.type === spec.type && normalizedName === spec.name) {
      return slot;
    }
  }
  return null;
}

/**
 * Safely deduplicates unintended duplicate default accounts caused by
 * combining global SQL seed accounts (acc-cash, acc-bank, acc-upi) with
 * per-user trigger-seeded UUID accounts.
 *
 * Intentionally created custom accounts (non-UUID, non-global-seed) are
 * never merged or removed even if they share a name.
 * Any account referenced by transactions/transfers or with a non-zero
 * opening balance is preserved.
 */
export function deduplicateDefaultAccounts(
  rawAccounts: Account[],
  transactions: Transaction[] = [],
  transfers: AccountTransfer[] = []
): Account[] {
  if (!Array.isArray(rawAccounts) || rawAccounts.length === 0) {
    return [];
  }

  // First deduplicate exact ID collisions (keep the latest/first unique by id)
  const byId = new Map<string, Account>();
  for (const acc of rawAccounts) {
    if (acc?.id && !byId.has(acc.id)) {
      byId.set(acc.id, acc);
    }
  }
  const uniqueById = Array.from(byId.values());

  // Build reference set so no account with linked activity is ever hidden
  const referencedIds = new Set<string>();
  for (const tx of transactions) {
    if (tx.accountId) referencedIds.add(tx.accountId);
  }
  for (const tr of transfers) {
    if (tr.fromAccountId) referencedIds.add(tr.fromAccountId);
    if (tr.toAccountId) referencedIds.add(tr.toAccountId);
  }

  // Group system-default candidates by canonical slot (cash / bank / upi)
  const slotCandidates: Record<DefaultSlot, Account[]> = {
    cash: [],
    bank: [],
    upi: [],
  };

  for (const acc of uniqueById) {
    const slot = getDefaultSlot(acc);
    if (slot) {
      slotCandidates[slot].push(acc);
    }
  }

  const suppressedIds = new Set<string>();

  for (const slot of ['cash', 'bank', 'upi'] as DefaultSlot[]) {
    const candidates = slotCandidates[slot];
    if (candidates.length <= 1) continue;

    const globalId = GLOBAL_DEFAULT_IDS[slot];
    const hasGlobal = candidates.some((c) => c.id === globalId);
    const hasUuid = candidates.some((c) => UUID_REGEX.test(c.id));

    if (hasGlobal && hasUuid) {
      const globalAcc = candidates.find((c) => c.id === globalId)!;
      const uuidAccs = candidates.filter((c) => UUID_REGEX.test(c.id));

      const globalHasActivity =
        referencedIds.has(globalAcc.id) || (globalAcc.openingBalance || 0) !== 0;
      const anyUuidHasActivity = uuidAccs.some(
        (u) => referencedIds.has(u.id) || (u.openingBalance || 0) !== 0
      );

      if (globalHasActivity && !anyUuidHasActivity) {
        // Keep the active global acc-* account and suppress empty trigger UUID duplicates
        for (const u of uuidAccs) {
          suppressedIds.add(u.id);
        }
      } else if (!globalHasActivity) {
        // Keep the user-owned trigger account and suppress the unreferenced global seed
        suppressedIds.add(globalAcc.id);
      }
      // If BOTH have activity, keep both so no transactions or balances are lost
    }

    // If multiple unreferenced trigger UUIDs exist for the same slot, keep the first active one
    const remaining = candidates.filter((c) => !suppressedIds.has(c.id));
    if (remaining.length > 1) {
      const uuidRemaining = remaining.filter((c) => UUID_REGEX.test(c.id));
      if (uuidRemaining.length > 1) {
        const primary =
          uuidRemaining.find(
            (u) => referencedIds.has(u.id) || (u.openingBalance || 0) !== 0
          ) || uuidRemaining[0];
        for (const u of uuidRemaining) {
          if (
            u.id !== primary.id &&
            !referencedIds.has(u.id) &&
            (u.openingBalance || 0) === 0
          ) {
            suppressedIds.add(u.id);
          }
        }
      }
    }
  }

  return uniqueById.filter((acc) => !suppressedIds.has(acc.id));
}
