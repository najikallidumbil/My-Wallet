/**
 * Analytics Engine & Date Filtering for MY WALLET
 * Provides high-precision financial analytics, grouping, MoM calculations, and category breakdowns.
 */

import { Transaction, Category, CreditDebtRecord, Person } from '../types';

export type AnalyticsDateFilterType =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'last_12_months'
  | 'this_year'
  | 'custom';

export interface DateRangeResult {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
}

export interface ComparisonRangeResult {
  prevStartDate: string;
  prevEndDate: string;
  prevLabel: string;
}

/**
 * Resolves start and end ISO dates for standard analytics filter presets.
 */
export function getAnalyticsDateRange(
  filter: AnalyticsDateFilterType,
  customStart?: string,
  customEnd?: string
): DateRangeResult {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed

  const pad = (n: number) => String(n).padStart(2, '0');
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  switch (filter) {
    case 'today': {
      const todayStr = toYMD(now);
      return { startDate: todayStr, endDate: todayStr, label: 'Today' };
    }

    case 'this_week': {
      // Week starting Monday
      const day = now.getDay();
      const diffToMon = day === 0 ? -6 : 1 - day;
      const mon = new Date(now);
      mon.setDate(now.getDate() + diffToMon);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      return {
        startDate: toYMD(mon),
        endDate: toYMD(sun),
        label: 'This Week',
      };
    }

    case 'this_month': {
      const start = new Date(year, month, 1);
      const end = new Date(year, month + 1, 0);
      return {
        startDate: toYMD(start),
        endDate: toYMD(end),
        label: 'This Month',
      };
    }

    case 'last_month': {
      const start = new Date(year, month - 1, 1);
      const end = new Date(year, month, 0);
      return {
        startDate: toYMD(start),
        endDate: toYMD(end),
        label: 'Last Month',
      };
    }

    case 'last_3_months': {
      const start = new Date(year, month - 2, 1);
      const end = new Date(year, month + 1, 0);
      return {
        startDate: toYMD(start),
        endDate: toYMD(end),
        label: 'Last 3 Months',
      };
    }

    case 'last_6_months': {
      const start = new Date(year, month - 5, 1);
      const end = new Date(year, month + 1, 0);
      return {
        startDate: toYMD(start),
        endDate: toYMD(end),
        label: 'Last 6 Months',
      };
    }

    case 'last_12_months': {
      const start = new Date(year, month - 11, 1);
      const end = new Date(year, month + 1, 0);
      return {
        startDate: toYMD(start),
        endDate: toYMD(end),
        label: 'Last 12 Months',
      };
    }

    case 'this_year': {
      const start = new Date(year, 0, 1);
      const end = new Date(year, 11, 31);
      return {
        startDate: toYMD(start),
        endDate: toYMD(end),
        label: `${year}`,
      };
    }

    case 'custom': {
      const s = customStart || toYMD(new Date(year, month, 1));
      const e = customEnd || toYMD(now);
      return {
        startDate: s <= e ? s : e,
        endDate: s <= e ? e : s,
        label: 'Custom Range',
      };
    }
  }
}

/**
 * Computes previous matching period for Month-over-Month (MoM) or Period-over-Period comparisons.
 */
export function getComparisonDateRange(
  filter: AnalyticsDateFilterType,
  startDate: string,
  endDate: string
): ComparisonRangeResult {
  const s = new Date(startDate);
  const e = new Date(endDate);
  const pad = (n: number) => String(n).padStart(2, '0');
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  if (filter === 'today') {
    const yest = new Date(s);
    yest.setDate(s.getDate() - 1);
    const yStr = toYMD(yest);
    return { prevStartDate: yStr, prevEndDate: yStr, prevLabel: 'vs Yesterday' };
  }

  if (filter === 'this_week') {
    const prevMon = new Date(s);
    prevMon.setDate(s.getDate() - 7);
    const prevSun = new Date(e);
    prevSun.setDate(e.getDate() - 7);
    return {
      prevStartDate: toYMD(prevMon),
      prevEndDate: toYMD(prevSun),
      prevLabel: 'vs Last Week',
    };
  }

  if (filter === 'this_month') {
    const year = s.getFullYear();
    const month = s.getMonth();
    const prevStart = new Date(year, month - 1, 1);
    const prevEnd = new Date(year, month, 0);
    return {
      prevStartDate: toYMD(prevStart),
      prevEndDate: toYMD(prevEnd),
      prevLabel: 'vs Last Month',
    };
  }

  if (filter === 'last_month') {
    const year = s.getFullYear();
    const month = s.getMonth();
    const prevStart = new Date(year, month - 1, 1);
    const prevEnd = new Date(year, month, 0);
    return {
      prevStartDate: toYMD(prevStart),
      prevEndDate: toYMD(prevEnd),
      prevLabel: 'vs 2 Months Ago',
    };
  }

  if (filter === 'this_year') {
    const year = s.getFullYear() - 1;
    return {
      prevStartDate: `${year}-01-01`,
      prevEndDate: `${year}-12-31`,
      prevLabel: 'vs Last Year',
    };
  }

  // Duration-based fallback for 3M, 6M, and Custom
  const durationMs = e.getTime() - s.getTime();
  const prevEnd = new Date(s.getTime() - 24 * 60 * 60 * 1000);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  return {
    prevStartDate: toYMD(prevStart),
    prevEndDate: toYMD(prevEnd),
    prevLabel: 'vs Previous Period',
  };
}

export interface DashboardKPIs {
  totalBalance: number;
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number; // percentage 0-100%
  incomeCount: number;
  expenseCount: number;
  // Comparison vs previous period
  prevIncome: number;
  prevExpenses: number;
  prevSavings: number;
  incomeChangePct: number;
  expenseChangePct: number;
  savingsChangePct: number;
  comparisonLabel: string;
}

/**
 * Filter transactions within an inclusive date range [startDate, endDate].
 */
export function filterTransactionsByDate(
  transactions: Transaction[],
  startDate: string,
  endDate: string
): Transaction[] {
  return transactions.filter((t) => {
    const d = t.transactionDate;
    return d >= startDate && d <= endDate;
  });
}

/**
 * Calculates core financial dashboard KPIs with period-over-period percentage changes.
 */
export function calculateDashboardKPIs(
  allTransactions: Transaction[],
  currentDateRange: DateRangeResult,
  prevDateRange: ComparisonRangeResult,
  currentBalance: number
): DashboardKPIs {
  const currentTxs = filterTransactionsByDate(
    allTransactions,
    currentDateRange.startDate,
    currentDateRange.endDate
  );

  const prevTxs = filterTransactionsByDate(
    allTransactions,
    prevDateRange.prevStartDate,
    prevDateRange.prevEndDate
  );

  // Current Period
  let totalIncome = 0;
  let totalExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const t of currentTxs) {
    if (t.type === 'income') {
      totalIncome += t.amount;
      incomeCount++;
    } else if (t.type === 'expense') {
      totalExpenses += t.amount;
      expenseCount++;
    }
  }

  const netSavings = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? Math.max(0, Math.min(100, Math.round((netSavings / totalIncome) * 100))) : 0;

  // Previous Period
  let prevIncome = 0;
  let prevExpenses = 0;

  for (const t of prevTxs) {
    if (t.type === 'income') {
      prevIncome += t.amount;
    } else if (t.type === 'expense') {
      prevExpenses += t.amount;
    }
  }

  const prevSavings = prevIncome - prevExpenses;

  // Percentage Changes
  const calcPct = (curr: number, prev: number) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100 * 10) / 10;
  };

  const incomeChangePct = calcPct(totalIncome, prevIncome);
  const expenseChangePct = calcPct(totalExpenses, prevExpenses);
  const savingsChangePct = prevSavings !== 0
    ? Math.round(((netSavings - prevSavings) / Math.abs(prevSavings)) * 100 * 10) / 10
    : netSavings > 0 ? 100 : 0;

  return {
    totalBalance: currentBalance,
    totalIncome,
    totalExpenses,
    netSavings,
    savingsRate,
    incomeCount,
    expenseCount,
    prevIncome,
    prevExpenses,
    prevSavings,
    incomeChangePct,
    expenseChangePct,
    savingsChangePct,
    comparisonLabel: prevDateRange.prevLabel,
  };
}

export type ChartGrouping = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface CurveDataPoint {
  label: string;
  fullDate: string;
  income: number;
  expense: number;
  net: number;
}

/**
 * Automatically chooses optimal grouping for a given date range.
 */
export function getAutoGrouping(startDate: string, endDate: string): ChartGrouping {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));

  if (diffDays <= 7) return 'daily';
  if (diffDays <= 45) return 'daily';
  if (diffDays <= 120) return 'weekly';
  if (diffDays <= 730) return 'monthly';
  return 'yearly';
}

/**
 * Groups transactions into time buckets for the smooth Income vs Expense curved chart.
 */
export function calculateCurveData(
  transactions: Transaction[],
  startDate: string,
  endDate: string,
  grouping: ChartGrouping
): CurveDataPoint[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const inRangeTxs = filterTransactionsByDate(transactions, startDate, endDate);
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (grouping === 'daily') {
    const points: CurveDataPoint[] = [];
    const curr = new Date(start);

    // Limit daily points to 31 max to keep chart readable and performant
    const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const step = totalDays > 31 ? Math.ceil(totalDays / 31) : 1;

    while (curr <= end) {
      const curStr = toYMD(curr);
      const dayLabel = curr.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

      // Gather day txs
      const dayTxs = inRangeTxs.filter((t) => t.transactionDate === curStr);
      let inc = 0;
      let exp = 0;
      for (const t of dayTxs) {
        if (t.type === 'income') inc += t.amount;
        else if (t.type === 'expense') exp += t.amount;
      }

      points.push({
        label: dayLabel,
        fullDate: curStr,
        income: inc,
        expense: exp,
        net: inc - exp,
      });

      curr.setDate(curr.getDate() + step);
    }
    return points.length > 0 ? points : [{ label: 'Today', fullDate: startDate, income: 0, expense: 0, net: 0 }];
  }

  if (grouping === 'weekly') {
    const points: CurveDataPoint[] = [];
    const curr = new Date(start);
    let weekIndex = 1;

    while (curr <= end) {
      const weekStartStr = toYMD(curr);
      const weekEndDate = new Date(curr);
      weekEndDate.setDate(curr.getDate() + 6);
      if (weekEndDate > end) weekEndDate.setTime(end.getTime());
      const weekEndStr = toYMD(weekEndDate);

      const weekLabel = `W${weekIndex} (${curr.getDate()}/${curr.getMonth() + 1})`;

      const wTxs = inRangeTxs.filter((t) => t.transactionDate >= weekStartStr && t.transactionDate <= weekEndStr);
      let inc = 0;
      let exp = 0;
      for (const t of wTxs) {
        if (t.type === 'income') inc += t.amount;
        else if (t.type === 'expense') exp += t.amount;
      }

      points.push({
        label: weekLabel,
        fullDate: `${weekStartStr} to ${weekEndStr}`,
        income: inc,
        expense: exp,
        net: inc - exp,
      });

      weekIndex++;
      curr.setDate(curr.getDate() + 7);
    }
    return points;
  }

  if (grouping === 'monthly') {
    const points: CurveDataPoint[] = [];
    const curr = new Date(start.getFullYear(), start.getMonth(), 1);
    const lastMonth = new Date(end.getFullYear(), end.getMonth(), 1);

    while (curr <= lastMonth) {
      const yr = curr.getFullYear();
      const mo = curr.getMonth();
      const monthPrefix = `${yr}-${pad(mo + 1)}`;
      const monthLabel = curr.toLocaleDateString('en-IN', { month: 'short' });

      const mTxs = inRangeTxs.filter((t) => t.transactionDate.startsWith(monthPrefix));
      let inc = 0;
      let exp = 0;
      for (const t of mTxs) {
        if (t.type === 'income') inc += t.amount;
        else if (t.type === 'expense') exp += t.amount;
      }

      points.push({
        label: monthLabel,
        fullDate: curr.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        income: inc,
        expense: exp,
        net: inc - exp,
      });

      curr.setMonth(curr.getMonth() + 1);
    }
    return points;
  }

  // Yearly grouping
  const points: CurveDataPoint[] = [];
  const startYr = start.getFullYear();
  const endYr = end.getFullYear();

  for (let yr = startYr; yr <= endYr; yr++) {
    const yrStr = String(yr);
    const yTxs = inRangeTxs.filter((t) => t.transactionDate.startsWith(yrStr));
    let inc = 0;
    let exp = 0;
    for (const t of yTxs) {
      if (t.type === 'income') inc += t.amount;
      else if (t.type === 'expense') exp += t.amount;
    }

    points.push({
      label: yrStr,
      fullDate: yrStr,
      income: inc,
      expense: exp,
      net: inc - exp,
    });
  }

  return points;
}

export interface SubcategorySpendItem {
  id?: string;
  name: string;
  amount: number;
  percentage: number; // percentage of category total
  count: number;
}

export interface CategoryAnalyticsItem {
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  totalAmount: number;
  percentage: number; // percentage of total (income or expense)
  transactionCount: number;
  subcategories: SubcategorySpendItem[];
  // MoM comparison
  prevAmount: number;
  changePct: number; // vs prev period
}

/**
 * Calculates complete category & subcategory breakdown for Income or Expense.
 */
export function calculateCategoryAnalytics(
  allTransactions: Transaction[],
  categories: Category[],
  type: 'expense' | 'income',
  currentDateRange: DateRangeResult,
  prevDateRange: ComparisonRangeResult
): {
  items: CategoryAnalyticsItem[];
  totalAmount: number;
  highestCategory: CategoryAnalyticsItem | null;
} {
  const currentTxs = filterTransactionsByDate(
    allTransactions,
    currentDateRange.startDate,
    currentDateRange.endDate
  ).filter((t) => t.type === type);

  const prevTxs = filterTransactionsByDate(
    allTransactions,
    prevDateRange.prevStartDate,
    prevDateRange.prevEndDate
  ).filter((t) => t.type === type);

  const totalAmount = currentTxs.reduce((sum, t) => sum + t.amount, 0);

  // Group current by category
  const catMap = new Map<
    string,
    {
      amount: number;
      count: number;
      subsMap: Map<string, { id?: string; amount: number; count: number }>;
    }
  >();

  for (const t of currentTxs) {
    const catId = t.categoryId || 'uncategorized';
    let entry = catMap.get(catId);
    if (!entry) {
      entry = { amount: 0, count: 0, subsMap: new Map() };
      catMap.set(catId, entry);
    }
    entry.amount += t.amount;
    entry.count++;

    // Subcategory grouping
    const subKey = t.subcategoryName || 'General / Unspecified';
    let subEntry = entry.subsMap.get(subKey);
    if (!subEntry) {
      subEntry = { id: t.subcategoryId, amount: 0, count: 0 };
      entry.subsMap.set(subKey, subEntry);
    }
    subEntry.amount += t.amount;
    subEntry.count++;
  }

  // Previous period category sums for MoM
  const prevCatMap = new Map<string, number>();
  for (const t of prevTxs) {
    const catId = t.categoryId || 'uncategorized';
    prevCatMap.set(catId, (prevCatMap.get(catId) || 0) + t.amount);
  }

  const items: CategoryAnalyticsItem[] = [];

  catMap.forEach((entry, catId) => {
    const cat = categories.find((c) => c.id === catId);
    const prevAmt = prevCatMap.get(catId) || 0;
    const changePct =
      prevAmt > 0
        ? Math.round(((entry.amount - prevAmt) / prevAmt) * 100 * 10) / 10
        : entry.amount > 0
        ? 100
        : 0;

    // Build subcategories
    const subcategories: SubcategorySpendItem[] = [];
    entry.subsMap.forEach((sub, name) => {
      subcategories.push({
        id: sub.id,
        name,
        amount: sub.amount,
        percentage: entry.amount > 0 ? Math.round((sub.amount / entry.amount) * 100) : 0,
        count: sub.count,
      });
    });

    subcategories.sort((a, b) => b.amount - a.amount);

    items.push({
      categoryId: catId,
      categoryName: cat?.name || (catId === 'uncategorized' ? 'Uncategorized' : 'Other'),
      categoryIcon: cat?.icon || 'Tag',
      categoryColor: cat?.color || '#94a3b8',
      totalAmount: entry.amount,
      percentage: totalAmount > 0 ? Math.round((entry.amount / totalAmount) * 100) : 0,
      transactionCount: entry.count,
      subcategories,
      prevAmount: prevAmt,
      changePct,
    });
  });

  items.sort((a, b) => b.totalAmount - a.totalAmount);

  return {
    items,
    totalAmount,
    highestCategory: items[0] || null,
  };
}

export interface MonthlyTrendBarItem {
  monthKey: string; // YYYY-MM
  label: string; // 'Jan'
  year: number;
  income: number;
  expense: number;
  savings: number;
  isCurrentMonth: boolean;
}

/**
 * Calculates monthly Income vs Expense vs Net Savings for the last 6 or 12 calendar months.
 */
export function calculateMonthlyTrends(
  transactions: Transaction[],
  monthsCount: 6 | 12
): MonthlyTrendBarItem[] {
  const now = new Date();
  const currentYr = now.getFullYear();
  const currentMo = now.getMonth();
  const pad = (n: number) => String(n).padStart(2, '0');

  const items: MonthlyTrendBarItem[] = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(currentYr, currentMo - i, 1);
    const yr = d.getFullYear();
    const mo = d.getMonth();
    const monthKey = `${yr}-${pad(mo + 1)}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short' });
    const isCurrent = yr === currentYr && mo === currentMo;

    const mTxs = transactions.filter((t) => t.transactionDate.startsWith(monthKey));
    let inc = 0;
    let exp = 0;
    for (const t of mTxs) {
      if (t.type === 'income') inc += t.amount;
      else if (t.type === 'expense') exp += t.amount;
    }

    items.push({
      monthKey,
      label,
      year: yr,
      income: inc,
      expense: exp,
      savings: inc - exp,
      isCurrentMonth: isCurrent,
    });
  }

  return items;
}

export interface BalanceGrowthPoint {
  label: string;
  fullDate: string;
  balance: number;
  cumulativeSavings: number;
}

/**
 * Calculates balance and savings growth over time with smooth area progression.
 */
export function calculateBalanceGrowth(
  transactions: Transaction[],
  currentBalance: number,
  startDate: string,
  endDate: string,
  grouping: 'daily' | 'monthly' | 'yearly'
): BalanceGrowthPoint[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  // Sort all transactions ascending
  const sorted = [...transactions].sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));

  const start = new Date(startDate);
  const end = new Date(endDate);

  const points: BalanceGrowthPoint[] = [];

  if (grouping === 'daily') {
    const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const step = totalDays > 31 ? Math.ceil(totalDays / 31) : 1;

    let runningSavings = 0;
    const curr = new Date(start);

    while (curr <= end) {
      const curStr = toYMD(curr);
      const label = curr.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

      // Transactions up to this day
      const upToDayTxs = sorted.filter((t) => t.transactionDate <= curStr);
      let dayIncome = 0;
      let dayExpense = 0;
      for (const t of upToDayTxs) {
        if (t.type === 'income') dayIncome += t.amount;
        else if (t.type === 'expense') dayExpense += t.amount;
      }

      // In-range savings up to this day
      const inRangeUpToDay = sorted.filter(
        (t) => t.transactionDate >= startDate && t.transactionDate <= curStr
      );
      runningSavings = inRangeUpToDay.reduce(
        (sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount),
        0
      );

      const bal = currentBalance - (sorted.filter((t) => t.transactionDate > curStr).reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0));

      points.push({
        label,
        fullDate: curStr,
        balance: Math.max(0, bal),
        cumulativeSavings: runningSavings,
      });

      curr.setDate(curr.getDate() + step);
    }
  } else if (grouping === 'monthly') {
    const curr = new Date(start.getFullYear(), start.getMonth(), 1);
    const lastMonth = new Date(end.getFullYear(), end.getMonth(), 1);

    while (curr <= lastMonth) {
      const yr = curr.getFullYear();
      const mo = curr.getMonth();
      const label = curr.toLocaleDateString('en-IN', { month: 'short' });

      // Transactions up to end of this month
      const monthEnd = new Date(yr, mo + 1, 0);
      const monthEndStr = toYMD(monthEnd);

      const inRangeUpToMonth = sorted.filter(
        (t) => t.transactionDate >= startDate && t.transactionDate <= monthEndStr
      );
      const runningSavings = inRangeUpToMonth.reduce(
        (sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount),
        0
      );

      const bal = currentBalance - (sorted.filter((t) => t.transactionDate > monthEndStr).reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0));

      points.push({
        label,
        fullDate: curr.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        balance: Math.max(0, bal),
        cumulativeSavings: runningSavings,
      });

      curr.setMonth(curr.getMonth() + 1);
    }
  } else {
    // Yearly
    const startYr = start.getFullYear();
    const endYr = end.getFullYear();

    for (let yr = startYr; yr <= endYr; yr++) {
      const yrEndStr = `${yr}-12-31`;
      const inRangeUpToYear = sorted.filter(
        (t) => t.transactionDate >= startDate && t.transactionDate <= yrEndStr
      );
      const runningSavings = inRangeUpToYear.reduce(
        (sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount),
        0
      );

      const bal = currentBalance - (sorted.filter((t) => t.transactionDate > yrEndStr).reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0));

      points.push({
        label: String(yr),
        fullDate: String(yr),
        balance: Math.max(0, bal),
        cumulativeSavings: runningSavings,
      });
    }
  }

  return points.length > 0
    ? points
    : [
        {
          label: 'Today',
          fullDate: startDate,
          balance: currentBalance,
          cumulativeSavings: 0,
        },
      ];
}

// ============================================================================
// KHATA ANALYTICS ENGINE & HELPERS
// ============================================================================

/**
 * Filter Khata credit/debt records by date range [startDate, endDate].
 */
export function filterCreditDebtByDate(
  records: CreditDebtRecord[],
  startDate: string,
  endDate: string
): CreditDebtRecord[] {
  return records.filter((r) => {
    const d = r.transactionDate || (r.createdAt ? r.createdAt.slice(0, 10) : '');
    return d >= startDate && d <= endDate;
  });
}

export interface KhataPersonBreakdownItem {
  id: string;
  name: string;
  phone?: string;
  amount: number;
  percentage: number;
  recordsCount: number;
  lastDate?: string;
}

export interface KhataOverdueItem {
  id: string;
  counterpartName: string;
  type: 'credit' | 'debt';
  amount: number;
  dueDate: string;
  daysPastDue: number;
}

export interface KhataAnalyticsData {
  totalLent: number;
  totalReceived: number;
  pendingReceivable: number;
  recoveryRate: number; // 0 - 100%
  totalBorrowed: number;
  totalRepaid: number;
  pendingPayable: number;
  repaymentRate: number; // 0 - 100%
  totalOutstanding: number;
  netPosition: number; // positive = net receivable (asset), negative = net payable (liability)
  totalSettledVolume: number;
  settlementRate: number; // 0 - 100%
  overdueCount: number;
  overdueReceivable: number;
  overduePayable: number;
  totalOverdue: number;
  overdueItems: KhataOverdueItem[];
  topReceivables: KhataPersonBreakdownItem[];
  topPayables: KhataPersonBreakdownItem[];
}

/**
 * Calculates comprehensive Khata analytics across a selected date range.
 */
export function calculateKhataAnalytics(
  allRecords: CreditDebtRecord[],
  people?: Person[],
  startDate?: string,
  endDate?: string
): KhataAnalyticsData {
  const filtered = startDate && endDate
    ? filterCreditDebtByDate(allRecords, startDate, endDate)
    : allRecords;

  const todayStr = new Date().toISOString().split('T')[0];
  const today = new Date(todayStr);

  let totalLent = 0;
  let totalReceived = 0;
  let totalBorrowed = 0;
  let totalRepaid = 0;

  let overdueReceivable = 0;
  let overduePayable = 0;
  let overdueCount = 0;
  const overdueItems: KhataOverdueItem[] = [];

  const receivablePersonMap = new Map<string, { name: string; phone?: string; amount: number; count: number; lastDate?: string }>();
  const payablePersonMap = new Map<string, { name: string; phone?: string; amount: number; count: number; lastDate?: string }>();

  for (const r of filtered) {
    const settled = r.settledAmount || 0;
    const remaining = Math.max(0, r.originalAmount - settled);
    const personKey = r.personId || r.counterpartName;
    const matchedPerson = people && r.personId ? people.find((p) => p.id === r.personId) : undefined;
    const pName = r.counterpartName || matchedPerson?.name || 'Unknown Contact';
    const pPhone = r.counterpartPhone || matchedPerson?.phone;
    const txDate = r.transactionDate || (r.createdAt ? r.createdAt.slice(0, 10) : '');

    if (r.type === 'credit') {
      totalLent += r.originalAmount;
      totalReceived += settled;

      if (remaining > 0) {
        const existing = receivablePersonMap.get(personKey) || { name: pName, phone: pPhone, amount: 0, count: 0, lastDate: txDate };
        existing.amount += remaining;
        existing.count += 1;
        if (txDate > (existing.lastDate || '')) existing.lastDate = txDate;
        receivablePersonMap.set(personKey, existing);
      }
    } else {
      totalBorrowed += r.originalAmount;
      totalRepaid += settled;

      if (remaining > 0) {
        const existing = payablePersonMap.get(personKey) || { name: pName, phone: pPhone, amount: 0, count: 0, lastDate: txDate };
        existing.amount += remaining;
        existing.count += 1;
        if (txDate > (existing.lastDate || '')) existing.lastDate = txDate;
        payablePersonMap.set(personKey, existing);
      }
    }

    // Check overdue
    if (remaining > 0 && r.dueDate && r.dueDate < todayStr && r.status !== 'settled') {
      overdueCount++;
      const daysPast = Math.max(1, Math.round((today.getTime() - new Date(r.dueDate).getTime()) / (1000 * 60 * 60 * 24)));
      if (r.type === 'credit') overdueReceivable += remaining;
      else overduePayable += remaining;

      overdueItems.push({
        id: r.id,
        counterpartName: pName,
        type: r.type,
        amount: remaining,
        dueDate: r.dueDate,
        daysPastDue: daysPast,
      });
    }
  }

  const pendingReceivable = Math.max(0, totalLent - totalReceived);
  const pendingPayable = Math.max(0, totalBorrowed - totalRepaid);
  const totalOutstanding = pendingReceivable + pendingPayable;
  const netPosition = pendingReceivable - pendingPayable;

  const recoveryRate = totalLent > 0 ? Math.round((totalReceived / totalLent) * 100) : 0;
  const repaymentRate = totalBorrowed > 0 ? Math.round((totalRepaid / totalBorrowed) * 100) : 0;

  const totalSettledVolume = totalReceived + totalRepaid;
  const totalVolume = totalLent + totalBorrowed;
  const settlementRate = totalVolume > 0 ? Math.round((totalSettledVolume / totalVolume) * 100) : 0;

  // Build top 5 receivables
  const topReceivables: KhataPersonBreakdownItem[] = [];
  receivablePersonMap.forEach((val, id) => {
    topReceivables.push({
      id,
      name: val.name,
      phone: val.phone,
      amount: val.amount,
      percentage: pendingReceivable > 0 ? Math.round((val.amount / pendingReceivable) * 100) : 0,
      recordsCount: val.count,
      lastDate: val.lastDate,
    });
  });
  topReceivables.sort((a, b) => b.amount - a.amount);

  // Build top 5 payables
  const topPayables: KhataPersonBreakdownItem[] = [];
  payablePersonMap.forEach((val, id) => {
    topPayables.push({
      id,
      name: val.name,
      phone: val.phone,
      amount: val.amount,
      percentage: pendingPayable > 0 ? Math.round((val.amount / pendingPayable) * 100) : 0,
      recordsCount: val.count,
      lastDate: val.lastDate,
    });
  });
  topPayables.sort((a, b) => b.amount - a.amount);

  overdueItems.sort((a, b) => b.daysPastDue - a.daysPastDue);

  return {
    totalLent,
    totalReceived,
    pendingReceivable,
    recoveryRate,
    totalBorrowed,
    totalRepaid,
    pendingPayable,
    repaymentRate,
    totalOutstanding,
    netPosition,
    totalSettledVolume,
    settlementRate,
    overdueCount,
    overdueReceivable,
    overduePayable,
    totalOverdue: overdueReceivable + overduePayable,
    overdueItems,
    topReceivables: topReceivables.slice(0, 5),
    topPayables: topPayables.slice(0, 5),
  };
}

export interface KhataMonthlyTrendItem {
  monthKey: string;
  label: string;
  creditLent: number;
  creditReceived: number;
  debtBorrowed: number;
  debtRepaid: number;
  netCredit: number; // Lent - Received
  netDebt: number; // Borrowed - Repaid
}

/**
 * Computes monthly Khata trends for the last 6 or 12 calendar months.
 */
export function calculateKhataMonthlyTrends(
  records: CreditDebtRecord[],
  monthsCount: 6 | 12
): KhataMonthlyTrendItem[] {
  const now = new Date();
  const currentYr = now.getFullYear();
  const currentMo = now.getMonth();
  const pad = (n: number) => String(n).padStart(2, '0');

  const items: KhataMonthlyTrendItem[] = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(currentYr, currentMo - i, 1);
    const yr = d.getFullYear();
    const mo = d.getMonth();
    const monthKey = `${yr}-${pad(mo + 1)}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short' });

    let creditLent = 0;
    let creditReceived = 0;
    let debtBorrowed = 0;
    let debtRepaid = 0;

    for (const r of records) {
      const txDate = r.transactionDate || (r.createdAt ? r.createdAt.slice(0, 10) : '');
      if (txDate.startsWith(monthKey)) {
        if (r.type === 'credit') {
          creditLent += r.originalAmount;
          creditReceived += r.settledAmount || 0;
        } else {
          debtBorrowed += r.originalAmount;
          debtRepaid += r.settledAmount || 0;
        }
      }
    }

    items.push({
      monthKey,
      label,
      creditLent,
      creditReceived,
      debtBorrowed,
      debtRepaid,
      netCredit: creditLent - creditReceived,
      netDebt: debtBorrowed - debtRepaid,
    });
  }

  return items;
}

export interface KhataBalanceTrendPoint {
  label: string;
  fullDate: string;
  receivable: number;
  payable: number;
  netBalance: number;
}

/**
 * Computes chronological balance trajectory points for Khata.
 */
export function calculateKhataBalanceTrend(
  records: CreditDebtRecord[],
  startDate: string,
  endDate: string
): KhataBalanceTrendPoint[] {
  const sorted = [...records].sort((a, b) => {
    const dateA = a.transactionDate || (a.createdAt ? a.createdAt.slice(0, 10) : '');
    const dateB = b.transactionDate || (b.createdAt ? b.createdAt.slice(0, 10) : '');
    return dateA.localeCompare(dateB);
  });

  if (sorted.length === 0) {
    return [
      { label: 'Start', fullDate: startDate, receivable: 0, payable: 0, netBalance: 0 },
      { label: 'Now', fullDate: endDate, receivable: 0, payable: 0, netBalance: 0 },
    ];
  }

  const inRange = filterCreditDebtByDate(sorted, startDate, endDate);
  const targetRecords = inRange.length > 0 ? inRange : sorted;

  const points: KhataBalanceTrendPoint[] = [];
  let runningRec = 0;
  let runningPay = 0;

  const step = Math.max(1, Math.floor(targetRecords.length / 8));
  for (let i = 0; i < targetRecords.length; i += step) {
    const r = targetRecords[i];
    const rem = Math.max(0, r.originalAmount - (r.settledAmount || 0));
    if (r.type === 'credit') runningRec += rem;
    else runningPay += rem;

    const d = r.transactionDate || (r.createdAt ? r.createdAt.slice(0, 10) : '');
    points.push({
      label: d.slice(5),
      fullDate: d,
      receivable: runningRec,
      payable: runningPay,
      netBalance: runningRec - runningPay,
    });
  }

  // Include final overall point
  let finalRec = 0;
  let finalPay = 0;
  for (const r of sorted) {
    const rem = Math.max(0, r.originalAmount - (r.settledAmount || 0));
    if (r.type === 'credit') finalRec += rem;
    else finalPay += rem;
  }
  points.push({
    label: 'Current',
    fullDate: endDate,
    receivable: finalRec,
    payable: finalPay,
    netBalance: finalRec - finalPay,
  });

  return points;
}

// ============================================================================
// FINANCE SAVINGS & CASH FLOW TREND HELPERS
// ============================================================================

export interface SavingsTrendPoint {
  label: string;
  fullDate: string;
  income: number;
  expense: number;
  savings: number; // Income - Expense
  isDeficit: boolean;
  savingsRate: number; // 0 - 100%
}

/**
 * Calculates savings trend (Income minus Expense) over a date range.
 */
export function calculateSavingsTrend(
  transactions: Transaction[],
  startDate: string,
  endDate: string,
  grouping: 'daily' | 'weekly' | 'monthly' = 'daily'
): SavingsTrendPoint[] {
  const curvePoints = calculateCurveData(transactions, startDate, endDate, grouping);
  return curvePoints.map((p) => {
    const savings = p.income - p.expense;
    const savingsRate = p.income > 0 ? Math.max(0, Math.min(100, Math.round((savings / p.income) * 100))) : 0;
    return {
      label: p.label,
      fullDate: p.fullDate,
      income: p.income,
      expense: p.expense,
      savings,
      isDeficit: savings < 0,
      savingsRate,
    };
  });
}

export interface CashFlowTrendPoint {
  label: string;
  fullDate: string;
  inflow: number;
  outflow: number;
  netFlow: number;
  runningBalance: number;
}

/**
 * Calculates continuous daily cash flow and running cash balance.
 */
export function calculateDailyCashFlow(
  transactions: Transaction[],
  currentCashBalance: number,
  startDate: string,
  endDate: string
): CashFlowTrendPoint[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const sorted = [...transactions].sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));
  const inRange = filterTransactionsByDate(sorted, startDate, endDate);

  const start = new Date(startDate);
  const end = new Date(endDate);
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
  const step = totalDays > 31 ? Math.ceil(totalDays / 31) : 1;

  const points: CashFlowTrendPoint[] = [];
  const curr = new Date(start);

  while (curr <= end) {
    const curStr = toYMD(curr);
    const label = curr.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    const dayTxs = inRange.filter((t) => t.transactionDate === curStr);
    let inflow = 0;
    let outflow = 0;
    for (const t of dayTxs) {
      if (t.type === 'income') inflow += t.amount;
      else if (t.type === 'expense') outflow += t.amount;
    }

    // Balance at end of this day
    const postDateTxs = sorted.filter((t) => t.transactionDate > curStr);
    const postNet = postDateTxs.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
    const bal = currentCashBalance - postNet;

    points.push({
      label,
      fullDate: curStr,
      inflow,
      outflow,
      netFlow: inflow - outflow,
      runningBalance: Math.max(0, bal),
    });

    curr.setDate(curr.getDate() + step);
  }

  return points.length > 0
    ? points
    : [{ label: 'Today', fullDate: startDate, inflow: 0, outflow: 0, netFlow: 0, runningBalance: currentCashBalance }];
}

// ============================================================================
// OVERVIEW COMBINED NET WORTH & COMBINED PERFORMANCE HELPERS
// ============================================================================

export interface NetWorthTrendPoint {
  monthKey: string;
  label: string;
  cashBalance: number;
  receivable: number;
  payable: number;
  netWorth: number; // Cash + Receivable - Payable
}

/**
 * Calculates historical combined Net Worth trajectory (Finance Cash + Khata Position).
 */
export function calculateNetWorthTrend(
  transactions: Transaction[],
  creditDebtRecords: CreditDebtRecord[],
  currentCashBalance: number,
  monthsCount: 6 | 12 = 6
): NetWorthTrendPoint[] {
  const now = new Date();
  const currentYr = now.getFullYear();
  const currentMo = now.getMonth();
  const pad = (n: number) => String(n).padStart(2, '0');
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const points: NetWorthTrendPoint[] = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(currentYr, currentMo - i, 1);
    const yr = d.getFullYear();
    const mo = d.getMonth();
    const monthEnd = new Date(yr, mo + 1, 0);
    const monthEndStr = toYMD(monthEnd);
    const label = d.toLocaleDateString('en-IN', { month: 'short' });
    const monthKey = `${yr}-${pad(mo + 1)}`;

    // Cash up to this month
    const postDateTxs = transactions.filter((t) => t.transactionDate > monthEndStr);
    const postNet = postDateTxs.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
    const cash = Math.max(0, currentCashBalance - postNet);

    // Khata records created on or before this month, using actual historical repayments up to monthEndStr
    let rec = 0;
    let pay = 0;
    for (const r of creditDebtRecords) {
      const txDate = r.transactionDate || (r.createdAt ? r.createdAt.slice(0, 10) : '');
      if (txDate <= monthEndStr) {
        let settledUpToMonth = 0;
        if (r.repayments && r.repayments.length > 0) {
          for (const rep of r.repayments) {
            const repDate = rep.paymentDate || (rep.createdAt ? rep.createdAt.slice(0, 10) : '');
            if (repDate <= monthEndStr) {
              settledUpToMonth += rep.amount || 0;
            }
          }
        } else if ((r.settledAmount || 0) > 0) {
          const settledDate = r.updatedAt ? r.updatedAt.slice(0, 10) : txDate;
          if (settledDate <= monthEndStr) {
            settledUpToMonth = r.settledAmount || 0;
          }
        }
        const rem = Math.max(0, r.originalAmount - settledUpToMonth);
        if (r.type === 'credit') rec += rem;
        else pay += rem;
      }
    }

    const netWorth = cash + rec - pay;

    points.push({
      monthKey,
      label,
      cashBalance: cash,
      receivable: rec,
      payable: pay,
      netWorth,
    });
  }

  return points;
}

export interface FinancialPositionRatios {
  cashBalance: number;
  totalReceivable: number;
  totalPayable: number;
  totalAssets: number; // cash + receivable
  totalLiabilities: number; // payable
  netWorth: number;
  cashSharePct: number;
  receivableSharePct: number;
  payableSharePct: number;
  liquidityRatio: number; // Cash / Payable
}

/**
 * Calculates asset allocation and liquidity ratios between Cash, Receivable, and Payable.
 */
export function calculateFinancialPositionRatios(
  cashBalance: number,
  totalReceivable: number,
  totalPayable: number
): FinancialPositionRatios {
  const safeCash = Math.max(0, cashBalance);
  const safeRec = Math.max(0, totalReceivable);
  const safePay = Math.max(0, totalPayable);
  const totalBar = safeCash + safeRec + safePay;

  const cashSharePct = totalBar > 0 ? Math.round((safeCash / totalBar) * 1000) / 10 : 0;
  const receivableSharePct = totalBar > 0 ? Math.round((safeRec / totalBar) * 1000) / 10 : 0;
  const payableSharePct = totalBar > 0 ? Math.round((safePay / totalBar) * 1000) / 10 : 0;

  const totalAssets = safeCash + totalReceivable;
  const totalLiabilities = totalPayable;
  const netWorth = safeCash + totalReceivable - totalPayable;
  const liquidityRatio = totalPayable > 0 ? Math.round((safeCash / totalPayable) * 100) / 100 : 999;

  return {
    cashBalance,
    totalReceivable,
    totalPayable,
    totalAssets,
    totalLiabilities,
    netWorth,
    cashSharePct,
    receivableSharePct,
    payableSharePct,
    liquidityRatio,
  };
}
