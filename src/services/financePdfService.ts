/**
 * MY WALLET - Finance Transaction PDF Statement Service
 * Generates A4 Income & Expense financial statements using personal Finance records only.
 * Strictly excludes Khata lending, borrowing, and repayments.
 */

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { Account, Category, Transaction } from '../types';
import { formatRupees } from '../lib/currency';
import { formatFullDate, formatTime } from '../lib/date';
import { roundToTwoDecimals } from '../lib/financialEngine';

export type FinancePdfScope =
  | 'all'
  | 'filtered'
  | 'custom_range'
  | 'income_only'
  | 'expense_only';

export interface FinancePdfOptions {
  scope: FinancePdfScope;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  includeSummary: boolean;
  includeCategoryBreakdown: boolean;
  includeSubcategoryBreakdown: boolean;
  includeAccountBreakdown: boolean;
  includeNotes: boolean;
  filteredTransactions?: Transaction[];
  appliedFilterLabels?: string[];
  userName?: string;
  userEmail?: string;
}

export interface FinancePdfBreakdownItem {
  name: string;
  parentName?: string;
  type: 'income' | 'expense';
  amount: number;
  count: number;
  percentage: number;
}

export interface FinancePdfAccountSummary {
  id: string;
  name: string;
  income: number;
  expense: number;
  net: number;
  count: number;
}

export interface FinancePdfResult {
  uri: string;
  filename: string;
  html: string;
  recordCount: number;
  totalIncome: number;
  totalExpense: number;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function buildFinancePdfFilename(
  scope: FinancePdfScope,
  startDate?: string,
  endDate?: string
): string {
  const now = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthYear = `${months[now.getMonth()]}_${now.getFullYear()}`;

  if (scope === 'custom_range' && startDate && endDate) {
    return `MyWallet_Finance_${startDate.replace(/-/g, '')}_${endDate.replace(/-/g, '')}.pdf`;
  }
  if (scope === 'income_only') {
    return `MyWallet_Finance_Income_${monthYear}.pdf`;
  }
  if (scope === 'expense_only') {
    return `MyWallet_Finance_Expense_${monthYear}.pdf`;
  }
  if (scope === 'filtered') {
    return `MyWallet_Finance_Filtered_${monthYear}.pdf`;
  }
  return `MyWallet_Finance_${monthYear}.pdf`;
}

/**
 * Computes actual Finance Opening & Closing balances for the selected reporting period
 * using ALL personal Finance income & expense transactions (never Khata).
 */
export function computeFinanceStatementData(
  allTransactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  baseOpeningBalance: number,
  options: FinancePdfOptions
) {
  const financeOnly = allTransactions.filter(
    (tx) => tx.type === 'income' || tx.type === 'expense'
  );

  // Determine effective period bounds
  let periodStart = '';
  let periodEnd = '';
  if (options.scope === 'custom_range' || options.scope === 'filtered') {
    periodStart = options.startDate || '';
    periodEnd = options.endDate || '';
  }

  // 1. Actual Finance Opening Balance (before periodStart) & Closing Balance (up to periodEnd)
  let priorIncome = 0;
  let priorExpense = 0;
  let uptoEndIncome = 0;
  let uptoEndExpense = 0;

  for (const tx of financeOnly) {
    const d = tx.transactionDate || '';
    const isBeforeStart = Boolean(periodStart && d < periodStart);
    const isWithinOrBeforeEnd = !periodEnd || d <= periodEnd;

    if (tx.type === 'income') {
      if (isBeforeStart) priorIncome += tx.amount;
      if (isWithinOrBeforeEnd) uptoEndIncome += tx.amount;
    } else {
      if (isBeforeStart) priorExpense += tx.amount;
      if (isWithinOrBeforeEnd) uptoEndExpense += tx.amount;
    }
  }

  const openingBalance = roundToTwoDecimals(
    baseOpeningBalance + priorIncome - priorExpense
  );
  const closingBalance = roundToTwoDecimals(
    baseOpeningBalance + uptoEndIncome - uptoEndExpense
  );

  // 2. Select transactions for the statement table according to chosen scope
  let exportedTransactions: Transaction[];
  if (options.scope === 'filtered' && options.filteredTransactions) {
    exportedTransactions = options.filteredTransactions.filter(
      (tx) => tx.type === 'income' || tx.type === 'expense'
    );
  } else {
    exportedTransactions = financeOnly.filter((tx) => {
      if (options.scope === 'income_only' && tx.type !== 'income') return false;
      if (options.scope === 'expense_only' && tx.type !== 'expense') return false;
      if (periodStart && tx.transactionDate < periodStart) return false;
      if (periodEnd && tx.transactionDate > periodEnd) return false;
      return true;
    });
  }

  // Sort chronologically (oldest -> newest) for statement reading
  exportedTransactions = [...exportedTransactions].sort((a, b) => {
    const dCmp = (a.transactionDate || '').localeCompare(b.transactionDate || '');
    if (dCmp !== 0) return dCmp;
    return (a.transactionTime || '00:00').localeCompare(b.transactionTime || '00:00');
  });

  // 3. Exported totals & breakdowns
  let totalIncome = 0;
  let totalExpense = 0;
  const catMap = new Map<string, FinancePdfBreakdownItem>();
  const subMap = new Map<string, FinancePdfBreakdownItem>();
  const accMap = new Map<string, FinancePdfAccountSummary>();

  for (const tx of exportedTransactions) {
    const isInc = tx.type === 'income';
    if (isInc) totalIncome += tx.amount;
    else totalExpense += tx.amount;

    const cat = categories.find((c) => c.id === tx.categoryId);
    const catName = cat?.name || 'Uncategorized';
    const catKey = `${tx.type}:${cat?.id || 'uncat'}`;
    const existingCat = catMap.get(catKey);
    if (existingCat) {
      existingCat.amount += tx.amount;
      existingCat.count += 1;
    } else {
      catMap.set(catKey, {
        name: catName,
        type: isInc ? 'income' : 'expense',
        amount: tx.amount,
        count: 1,
        percentage: 0,
      });
    }

    const subName =
      tx.subcategoryName ||
      cat?.subcategories?.find((s) => s.id === tx.subcategoryId)?.name;
    if (subName) {
      const subKey = `${tx.type}:${catName}:${subName}`;
      const existingSub = subMap.get(subKey);
      if (existingSub) {
        existingSub.amount += tx.amount;
        existingSub.count += 1;
      } else {
        subMap.set(subKey, {
          name: subName,
          parentName: catName,
          type: isInc ? 'income' : 'expense',
          amount: tx.amount,
          count: 1,
          percentage: 0,
        });
      }
    }

    const acc = accounts.find((a) => a.id === tx.accountId);
    const accId = acc?.id || 'unknown';
    const accName = acc?.name || 'Primary Account';
    const existingAcc = accMap.get(accId);
    if (existingAcc) {
      if (isInc) existingAcc.income += tx.amount;
      else existingAcc.expense += tx.amount;
      existingAcc.net = roundToTwoDecimals(existingAcc.income - existingAcc.expense);
      existingAcc.count += 1;
    } else {
      accMap.set(accId, {
        id: accId,
        name: accName,
        income: isInc ? tx.amount : 0,
        expense: isInc ? 0 : tx.amount,
        net: isInc ? tx.amount : -tx.amount,
        count: 1,
      });
    }
  }

  totalIncome = roundToTwoDecimals(totalIncome);
  totalExpense = roundToTwoDecimals(totalExpense);
  const netSavings = roundToTwoDecimals(totalIncome - totalExpense);
  const savingsRate =
    totalIncome > 0
      ? Math.max(0, Math.min(100, Math.round((netSavings / totalIncome) * 100)))
      : 0;

  const categoryBreakdown = Array.from(catMap.values())
    .map((item) => {
      const denom = item.type === 'income' ? totalIncome : totalExpense;
      return {
        ...item,
        amount: roundToTwoDecimals(item.amount),
        percentage: denom > 0 ? Math.round((item.amount / denom) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const subcategoryBreakdown = Array.from(subMap.values())
    .map((item) => {
      const denom = item.type === 'income' ? totalIncome : totalExpense;
      return {
        ...item,
        amount: roundToTwoDecimals(item.amount),
        percentage: denom > 0 ? Math.round((item.amount / denom) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const accountBreakdown = Array.from(accMap.values())
    .map((a) => ({
      ...a,
      income: roundToTwoDecimals(a.income),
      expense: roundToTwoDecimals(a.expense),
      net: roundToTwoDecimals(a.income - a.expense),
    }))
    .sort((a, b) => b.count - a.count);

  const isSubsetFilter =
    options.scope === 'filtered' ||
    options.scope === 'income_only' ||
    options.scope === 'expense_only';

  return {
    exportedTransactions,
    openingBalance,
    closingBalance,
    totalIncome,
    totalExpense,
    netSavings,
    savingsRate,
    categoryBreakdown,
    subcategoryBreakdown,
    accountBreakdown,
    periodStart,
    periodEnd,
    isSubsetFilter,
  };
}

export function buildFinanceStatementHtml(
  allTransactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  baseOpeningBalance: number,
  options: FinancePdfOptions
): { html: string; data: ReturnType<typeof computeFinanceStatementData> } {
  const data = computeFinanceStatementData(
    allTransactions,
    categories,
    accounts,
    baseOpeningBalance,
    options
  );

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const generatedDate = formatFullDate(todayIso);
  const generatedTime = formatTime(`${pad(now.getHours())}:${pad(now.getMinutes())}`);

  const periodLabel =
    data.periodStart && data.periodEnd
      ? `${formatFullDate(data.periodStart)} – ${formatFullDate(data.periodEnd)}`
      : data.periodStart
      ? `From ${formatFullDate(data.periodStart)}`
      : data.periodEnd
      ? `Up to ${formatFullDate(data.periodEnd)}`
      : 'All Time';

  const scopeLabelMap: Record<FinancePdfScope, string> = {
    all: 'All Transactions',
    filtered: 'Filtered Transactions',
    custom_range: 'Custom Date Range',
    income_only: 'Income Only',
    expense_only: 'Expense Only',
  };

  const txRowsHtml =
    data.exportedTransactions.length === 0
      ? `<tr><td colspan="7" class="empty-cell">No personal Finance transactions match the selected criteria.</td></tr>`
      : data.exportedTransactions
          .map((tx, idx) => {
            const isInc = tx.type === 'income';
            const cat = categories.find((c) => c.id === tx.categoryId);
            const subName =
              tx.subcategoryName ||
              cat?.subcategories?.find((s) => s.id === tx.subcategoryId)?.name;
            const acc = accounts.find((a) => a.id === tx.accountId);
            const dateDisplay = formatFullDate(tx.transactionDate);
            const timeDisplay = formatTime(tx.transactionTime);
            const noteHtml =
              options.includeNotes && tx.description?.trim()
                ? `<div class="tx-note">${escapeHtml(tx.description.trim())}</div>`
                : '';

            return `
              <tr>
                <td class="col-num">${idx + 1}</td>
                <td class="col-date">
                  <div class="tx-date">${escapeHtml(dateDisplay)}</div>
                  ${timeDisplay ? `<div class="tx-time">${escapeHtml(timeDisplay)}</div>` : ''}
                </td>
                <td class="col-title">
                  <div class="tx-title">${escapeHtml(tx.title)}</div>
                  ${noteHtml}
                </td>
                <td class="col-cat">
                  <div class="cat-name">${escapeHtml(cat?.name || 'Uncategorized')}</div>
                  ${subName ? `<div class="sub-name">${escapeHtml(subName)}</div>` : ''}
                </td>
                <td class="col-acc">${escapeHtml(acc?.name || 'Primary')}</td>
                <td class="col-amt inc-text">${isInc ? `+ ${formatRupees(tx.amount, { showDecimals: true })}` : '—'}</td>
                <td class="col-amt exp-text">${!isInc ? `- ${formatRupees(tx.amount, { showDecimals: true })}` : '—'}</td>
              </tr>
            `;
          })
          .join('');

  const summaryHtml = options.includeSummary
    ? `
      <div class="section">
        <div class="section-title">Financial Summary</div>
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Opening Balance</div>
            <div class="kpi-val">${formatRupees(data.openingBalance, { showDecimals: true })}</div>
          </div>
          <div class="kpi-card kpi-inc">
            <div class="kpi-label">Total Income</div>
            <div class="kpi-val inc-text">+ ${formatRupees(data.totalIncome, { showDecimals: true })}</div>
          </div>
          <div class="kpi-card kpi-exp">
            <div class="kpi-label">Total Expenses</div>
            <div class="kpi-val exp-text">- ${formatRupees(data.totalExpense, { showDecimals: true })}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Net Savings</div>
            <div class="kpi-val ${data.netSavings >= 0 ? 'inc-text' : 'exp-text'}">${data.netSavings >= 0 ? '+' : ''}${formatRupees(data.netSavings, { showDecimals: true })}</div>
          </div>
          <div class="kpi-card kpi-brand">
            <div class="kpi-label">Closing Balance</div>
            <div class="kpi-val brand-text">${formatRupees(data.closingBalance, { showDecimals: true })}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Savings Rate</div>
            <div class="kpi-val brand-text">${data.savingsRate}%</div>
          </div>
        </div>
        ${
          data.isSubsetFilter
            ? `<div class="balance-note">Note: Opening and Closing Balances reflect actual personal Finance balances for the reporting period, while Total Income, Total Expenses, and Net Savings reflect the exported selection.</div>`
            : ''
        }
      </div>
    `
    : '';

  const categorySectionHtml =
    options.includeCategoryBreakdown && data.categoryBreakdown.length > 0
      ? `
      <div class="section break-avoid">
        <div class="section-title">Category Breakdown</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Type</th>
              <th class="right">Txns</th>
              <th class="right">Share</th>
              <th class="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${data.categoryBreakdown
              .map(
                (c) => `
              <tr>
                <td><strong>${escapeHtml(c.name)}</strong></td>
                <td><span class="pill ${c.type === 'income' ? 'pill-inc' : 'pill-exp'}">${c.type === 'income' ? 'Income' : 'Expense'}</span></td>
                <td class="right">${c.count}</td>
                <td class="right">${c.percentage}%</td>
                <td class="right ${c.type === 'income' ? 'inc-text' : 'exp-text'}"><strong>${formatRupees(c.amount, { showDecimals: true })}</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
      : '';

  const subcategorySectionHtml =
    options.includeSubcategoryBreakdown && data.subcategoryBreakdown.length > 0
      ? `
      <div class="section break-avoid">
        <div class="section-title">Subcategory Breakdown</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Subcategory</th>
              <th>Category</th>
              <th>Type</th>
              <th class="right">Txns</th>
              <th class="right">Share</th>
              <th class="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${data.subcategoryBreakdown
              .map(
                (s) => `
              <tr>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td>${escapeHtml(s.parentName || '')}</td>
                <td><span class="pill ${s.type === 'income' ? 'pill-inc' : 'pill-exp'}">${s.type === 'income' ? 'Income' : 'Expense'}</span></td>
                <td class="right">${s.count}</td>
                <td class="right">${s.percentage}%</td>
                <td class="right ${s.type === 'income' ? 'inc-text' : 'exp-text'}"><strong>${formatRupees(s.amount, { showDecimals: true })}</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
      : '';

  const accountSectionHtml =
    options.includeAccountBreakdown && data.accountBreakdown.length > 0
      ? `
      <div class="section break-avoid">
        <div class="section-title">Account Breakdown</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Account / Wallet</th>
              <th class="right">Txns</th>
              <th class="right">Income</th>
              <th class="right">Expense</th>
              <th class="right">Net Flow</th>
            </tr>
          </thead>
          <tbody>
            ${data.accountBreakdown
              .map(
                (a) => `
              <tr>
                <td><strong>${escapeHtml(a.name)}</strong></td>
                <td class="right">${a.count}</td>
                <td class="right inc-text">${formatRupees(a.income, { showDecimals: true })}</td>
                <td class="right exp-text">${formatRupees(a.expense, { showDecimals: true })}</td>
                <td class="right ${a.net >= 0 ? 'inc-text' : 'exp-text'}"><strong>${a.net >= 0 ? '+' : ''}${formatRupees(a.net, { showDecimals: true })}</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
      : '';

  const appliedFiltersHtml =
    options.appliedFilterLabels && options.appliedFilterLabels.length > 0
      ? `<div class="filter-banner"><strong>Applied Filters:</strong> ${options.appliedFilterLabels.map(escapeHtml).join(' &bull; ')}</div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MY WALLET - Income &amp; Expense Statement</title>
  <style>
    @page {
      size: A4;
      margin: 14mm 12mm 16mm 12mm;
      @bottom-left {
        content: "MY WALLET • Income & Expense Statement";
        font-size: 9px;
        color: #64748B;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-size: 9px;
        color: #64748B;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      background: #FFFFFF;
      color: #0F172A;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif;
      font-size: 11px;
      line-height: 1.45;
    }
    .header-box {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0284C7;
      padding-bottom: 12px;
      margin-bottom: 14px;
      gap: 12px;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 6px;
    }
    .brand-icon {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      background: #0284C7;
      color: #FFFFFF;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 16px;
      letter-spacing: -0.5px;
    }
    .brand-name {
      font-size: 16px;
      font-weight: 900;
      color: #0F172A;
      letter-spacing: 0.4px;
    }
    .statement-title {
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      color: #0369A1;
    }
    .header-meta {
      text-align: right;
      font-size: 10px;
      color: #475569;
    }
    .period-pill {
      display: inline-block;
      background: #E0F2FE;
      color: #0369A1;
      font-weight: 800;
      font-size: 10.5px;
      padding: 4px 10px;
      border-radius: 999px;
      margin-bottom: 5px;
    }
    .meta-line { margin: 2px 0; }
    .profile-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 8px 12px;
      margin-bottom: 12px;
    }
    .profile-name { font-size: 12px; font-weight: 800; color: #0F172A; }
    .profile-sub { font-size: 10px; color: #64748B; }
    .filter-banner {
      background: #EFF6FF;
      border: 1px solid #BAE6FD;
      border-radius: 8px;
      padding: 7px 11px;
      margin-bottom: 12px;
      font-size: 10px;
      color: #0369A1;
    }
    .section { margin-bottom: 16px; }
    .break-avoid { page-break-inside: avoid; break-inside: avoid; }
    .section-title {
      font-size: 12px;
      font-weight: 800;
      color: #0F172A;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin-bottom: 8px;
      border-left: 3px solid #0284C7;
      padding-left: 8px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .kpi-card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 8px 10px;
    }
    .kpi-inc { background: #ECFDF5; border-color: #D1FAE5; }
    .kpi-exp { background: #FFF1F2; border-color: #FECDD3; }
    .kpi-brand { background: #EFF6FF; border-color: #BAE6FD; }
    .kpi-label {
      font-size: 9px;
      font-weight: 700;
      color: #64748B;
      text-transform: uppercase;
      margin-bottom: 3px;
    }
    .kpi-val { font-size: 13px; font-weight: 900; color: #0F172A; }
    .inc-text { color: #047857; }
    .exp-text { color: #BE123C; }
    .brand-text { color: #0369A1; }
    .balance-note {
      margin-top: 6px;
      font-size: 9.5px;
      color: #64748B;
      font-style: italic;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #E2E8F0;
    }
    table.data-table thead { display: table-header-group; }
    table.data-table tfoot { display: table-footer-group; }
    table.data-table tr { page-break-inside: avoid; break-inside: avoid; }
    table.data-table th {
      background: #F1F5F9;
      color: #334155;
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      text-align: left;
      padding: 7px 6px;
      border-bottom: 1px solid #CBD5E1;
    }
    table.data-table td {
      padding: 6px;
      border-bottom: 1px solid #E2E8F0;
      vertical-align: top;
      font-size: 10px;
      color: #0F172A;
    }
    table.data-table tfoot td {
      background: #F8FAFC;
      font-weight: 800;
      border-top: 2px solid #CBD5E1;
      padding: 8px 6px;
    }
    .right, .col-amt { text-align: right; white-space: nowrap; }
    .col-num { width: 26px; color: #64748B; text-align: center; }
    .col-date { width: 78px; white-space: nowrap; }
    .tx-date { font-weight: 700; color: #0F172A; }
    .tx-time { font-size: 9px; color: #64748B; }
    .tx-title { font-weight: 700; color: #0F172A; word-break: break-word; }
    .tx-note { font-size: 9px; color: #64748B; margin-top: 2px; word-break: break-word; }
    .cat-name { font-weight: 600; }
    .sub-name { font-size: 9px; color: #64748B; }
    .pill {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 700;
    }
    .pill-inc { background: #ECFDF5; color: #047857; }
    .pill-exp { background: #FFF1F2; color: #BE123C; }
    .empty-cell { text-align: center; padding: 18px; color: #64748B; }
    .footer-note {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #E2E8F0;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #64748B;
    }
  </style>
</head>
<body>
  <div class="header-box">
    <div>
      <div class="brand-row">
        <span class="brand-icon">MW</span>
        <span class="brand-name">MY WALLET</span>
      </div>
      <h1 class="statement-title">Income &amp; Expense Statement</h1>
    </div>
    <div class="header-meta">
      <div class="period-pill">${escapeHtml(periodLabel)}</div>
      <div class="meta-line"><strong>Scope:</strong> ${escapeHtml(scopeLabelMap[options.scope])}</div>
      <div class="meta-line"><strong>Generated:</strong> ${escapeHtml(generatedDate)} • ${escapeHtml(generatedTime)}</div>
      <div class="meta-line"><strong>Currency:</strong> INR (₹)</div>
    </div>
  </div>

  <div class="profile-bar">
    <div>
      <div class="profile-name">${escapeHtml(options.userName || 'MY WALLET User')}</div>
      ${options.userEmail ? `<div class="profile-sub">${escapeHtml(options.userEmail)}</div>` : ''}
    </div>
    <div style="text-align: right;">
      <div class="profile-sub">Exported Records</div>
      <div class="profile-name brand-text">${data.exportedTransactions.length} Transactions</div>
    </div>
  </div>

  ${appliedFiltersHtml}
  ${summaryHtml}

  <div class="section">
    <div class="section-title">Transaction Ledger (${data.exportedTransactions.length})</div>
    <table class="data-table">
      <thead>
        <tr>
          <th class="col-num">#</th>
          <th>Date &amp; Time</th>
          <th>Title</th>
          <th>Category</th>
          <th>Account</th>
          <th class="right">Income (₹)</th>
          <th class="right">Expense (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${txRowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="5">Total (${data.exportedTransactions.length} Records)</td>
          <td class="right inc-text">+ ${formatRupees(data.totalIncome, { showDecimals: true })}</td>
          <td class="right exp-text">- ${formatRupees(data.totalExpense, { showDecimals: true })}</td>
        </tr>
      </tfoot>
    </table>
  </div>

  ${categorySectionHtml}
  ${subcategorySectionHtml}
  ${accountSectionHtml}

  <div class="footer-note">
    <span>MY WALLET • Personal Finance Statement</span>
    <span>Generated on ${escapeHtml(generatedDate)} at ${escapeHtml(generatedTime)}</span>
  </div>
</body>
</html>`;

  return { html, data };
}

export async function previewFinancePdf(html: string): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      return;
    }
  }
  await Print.printAsync({ html });
}

export async function downloadFinancePdf(
  allTransactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  baseOpeningBalance: number,
  options: FinancePdfOptions
): Promise<FinancePdfResult> {
  const { html, data } = buildFinanceStatementHtml(
    allTransactions,
    categories,
    accounts,
    baseOpeningBalance,
    options
  );
  const filename = buildFinancePdfFilename(
    options.scope,
    data.periodStart,
    data.periodEnd
  );

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      setTimeout(() => {
        win.focus();
        win.print();
      }, 250);
    } else {
      await Print.printAsync({ html });
    }
    return {
      uri: '',
      filename,
      html,
      recordCount: data.exportedTransactions.length,
      totalIncome: data.totalIncome,
      totalExpense: data.totalExpense,
    };
  }

  const printResult = await Print.printToFileAsync({
    html,
    base64: false,
  });

  let finalUri = printResult.uri;
  if (FileSystem.documentDirectory) {
    const destinationUri = `${FileSystem.documentDirectory}${filename}`;
    try {
      await FileSystem.copyAsync({
        from: printResult.uri,
        to: destinationUri,
      });
      finalUri = destinationUri;
    } catch {
      finalUri = printResult.uri;
    }
  }

  if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
    try {
      const permissions =
        await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (permissions.granted) {
        const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(
          permissions.directoryUri,
          filename,
          'application/pdf'
        );
        const base64Content = await FileSystem.readAsStringAsync(finalUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        await FileSystem.writeAsStringAsync(fileUri, base64Content, {
          encoding: FileSystem.EncodingType.Base64,
        });
        return {
          uri: fileUri,
          filename,
          html,
          recordCount: data.exportedTransactions.length,
          totalIncome: data.totalIncome,
          totalExpense: data.totalExpense,
        };
      }
    } catch {
      // Fall through to Sharing sheet
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(finalUri, {
      mimeType: 'application/pdf',
      dialogTitle: `Save ${filename}`,
      UTI: 'com.adobe.pdf',
    });
  }

  return {
    uri: finalUri,
    filename,
    html,
    recordCount: data.exportedTransactions.length,
    totalIncome: data.totalIncome,
    totalExpense: data.totalExpense,
  };
}
