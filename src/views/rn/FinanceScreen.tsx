import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
} from 'react-native';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  PlusCircle,
  MinusCircle,
  Paperclip,
  Search,
  Target,
  AlertTriangle,
  AlertCircle,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Download,
  SlidersHorizontal,
  X,
  RotateCcw,
} from 'lucide-react-native';
import { useWallet } from '../../context/WalletContext';
import { colors } from '../../theme/colors';
import { formatRupees } from '../../lib/currency';
import { formatDate } from '../../lib/date';
import { MetricCard } from '../../components/rn/MetricCard';
import { CategoryIcon } from '../../components/rn/CategoryIcon';
import { Transaction } from '../../types';
import { useResponsive } from '../../lib/useResponsive';
import { FinanceAnalyticsSection } from '../../components/rn/analytics/FinanceAnalyticsSection';
import { BudgetModal } from '../../components/rn/BudgetModal';
import { FinancePdfExportModal } from '../../components/rn/reports/FinancePdfExportModal';
import {
  TransactionFilterModal,
  TransactionFilterState,
  DEFAULT_TRANSACTION_FILTERS,
  getDateRangeBounds,
  getDatePresetLabel,
  getSortOptionLabel,
} from '../../components/rn/TransactionFilterModal';

interface FinanceScreenProps {
  onAddIncome: () => void;
  onAddExpense: () => void;
  onSelectTransaction: (tx: Transaction) => void;
}

export const FinanceScreen: React.FC<FinanceScreenProps> = ({
  onAddIncome,
  onAddExpense,
  onSelectTransaction,
}) => {
  const {
    transactions,
    categories,
    accounts,
    incomeExpenseSummary,
    budgetSummary,
    selectedBudgetMonth,
    setSelectedBudgetMonth,
  } = useWallet();

  const { isNarrowMobile, isTablet, isDesktop } = useResponsive();
  const isWide = isTablet || isDesktop;

  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState<TransactionFilterState>(DEFAULT_TRANSACTION_FILTERS);

  const { totalIncome, totalExpense, availableCashBalance } = incomeExpenseSummary;
  const { totalBudget, totalSpent, remainingBudget, percentage: spentPercentage } = budgetSummary;

  const getMonthLabel = (monthStr: string) => {
    try {
      const [year, month] = monthStr.split('-');
      const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
      return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    } catch {
      return monthStr;
    }
  };

  const handlePrevMonth = () => {
    const [year, month] = selectedBudgetMonth.split('-').map(Number);
    const d = new Date(year, month - 2, 1);
    setSelectedBudgetMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    const [year, month] = selectedBudgetMonth.split('-').map(Number);
    const d = new Date(year, month, 1);
    setSelectedBudgetMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const financeTransactionsCount = useMemo(
    () => transactions.filter((t) => t.type === 'income' || t.type === 'expense').length,
    [transactions]
  );

  const dateBounds = useMemo(
    () =>
      getDateRangeBounds(
        filters.datePreset,
        filters.customStartDate,
        filters.customEndDate
      ),
    [filters.datePreset, filters.customStartDate, filters.customEndDate]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.datePreset !== 'all_time') count += 1;
    if (filters.categoryId) count += 1;
    if (filters.subcategoryName) count += 1;
    if (filters.accountId) count += 1;
    if (filters.minAmount.trim() || filters.maxAmount.trim()) count += 1;
    if (filters.sortBy !== 'newest') count += 1;
    return count;
  }, [filters]);

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];

    if (filters.datePreset !== 'all_time') {
      const label =
        filters.datePreset === 'custom'
          ? `${filters.customStartDate || '...'} to ${filters.customEndDate || '...'}`
          : getDatePresetLabel(filters.datePreset);
      chips.push({
        key: 'date',
        label,
        onRemove: () =>
          setFilters((prev) => ({
            ...prev,
            datePreset: 'all_time',
            customStartDate: '',
            customEndDate: '',
          })),
      });
    }

    if (filters.categoryId) {
      const cat = categories.find((c) => c.id === filters.categoryId);
      chips.push({
        key: 'category',
        label: cat?.name || 'Category',
        onRemove: () =>
          setFilters((prev) => ({ ...prev, categoryId: '', subcategoryName: '' })),
      });
    }

    if (filters.subcategoryName) {
      chips.push({
        key: 'subcategory',
        label: filters.subcategoryName,
        onRemove: () => setFilters((prev) => ({ ...prev, subcategoryName: '' })),
      });
    }

    if (filters.accountId) {
      const acc = accounts.find((a) => a.id === filters.accountId);
      chips.push({
        key: 'account',
        label: acc?.name || 'Account',
        onRemove: () => setFilters((prev) => ({ ...prev, accountId: '' })),
      });
    }

    if (filters.minAmount.trim() || filters.maxAmount.trim()) {
      const minStr = filters.minAmount.trim() ? `₹${filters.minAmount.trim()}` : '₹0';
      const maxStr = filters.maxAmount.trim() ? `₹${filters.maxAmount.trim()}` : 'Any';
      chips.push({
        key: 'amount',
        label: `${minStr} – ${maxStr}`,
        onRemove: () =>
          setFilters((prev) => ({ ...prev, minAmount: '', maxAmount: '' })),
      });
    }

    if (filters.sortBy !== 'newest') {
      chips.push({
        key: 'sort',
        label: getSortOptionLabel(filters.sortBy),
        onRemove: () => setFilters((prev) => ({ ...prev, sortBy: 'newest' })),
      });
    }

    return chips;
  }, [filters, categories, accounts]);

  const pdfFilterLabels = useMemo(() => {
    const labels: string[] = [];
    if (filterType !== 'all') {
      labels.push(filterType === 'income' ? 'Type: Income' : 'Type: Expense');
    }
    if (searchQuery.trim()) {
      labels.push(`Search: "${searchQuery.trim()}"`);
    }
    activeFilterChips.forEach((chip) => labels.push(chip.label));
    return labels;
  }, [filterType, searchQuery, activeFilterChips]);

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setFilters(DEFAULT_TRANSACTION_FILTERS);
  };

  // Filtered & sorted transactions for Mode 1 (Mode 1 must only display income & expense)
  const filteredTransactions = useMemo(() => {
    const minAmt = parseFloat(filters.minAmount);
    const maxAmt = parseFloat(filters.maxAmount);
    const q = searchQuery.trim().toLowerCase();

    const list = transactions.filter((tx) => {
      if (tx.type !== 'income' && tx.type !== 'expense') {
        return false;
      }
      if (filterType !== 'all' && tx.type !== filterType) {
        return false;
      }
      if (dateBounds.startDate && tx.transactionDate < dateBounds.startDate) {
        return false;
      }
      if (dateBounds.endDate && tx.transactionDate > dateBounds.endDate) {
        return false;
      }
      if (filters.categoryId && tx.categoryId !== filters.categoryId) {
        return false;
      }
      const cat = categories.find((c) => c.id === tx.categoryId);
      const subName =
        tx.subcategoryName ||
        cat?.subcategories?.find((s) => s.id === tx.subcategoryId)?.name ||
        '';
      if (filters.subcategoryName && subName !== filters.subcategoryName) {
        return false;
      }
      if (filters.accountId && tx.accountId !== filters.accountId) {
        return false;
      }
      if (!isNaN(minAmt) && tx.amount < minAmt) {
        return false;
      }
      if (!isNaN(maxAmt) && tx.amount > maxAmt) {
        return false;
      }
      if (q) {
        const acc = accounts.find((a) => a.id === tx.accountId);
        const amountStr = String(tx.amount);
        const formattedAmt = formatRupees(tx.amount).toLowerCase();
        const matchesTitle = tx.title.toLowerCase().includes(q);
        const matchesDesc = tx.description?.toLowerCase().includes(q);
        const matchesCat = cat?.name.toLowerCase().includes(q);
        const matchesSub = subName.toLowerCase().includes(q);
        const matchesAcc = acc?.name.toLowerCase().includes(q);
        const matchesAmt = amountStr.includes(q) || formattedAmt.includes(q);
        return Boolean(
          matchesTitle ||
            matchesDesc ||
            matchesCat ||
            matchesSub ||
            matchesAcc ||
            matchesAmt
        );
      }
      return true;
    });

    list.sort((a, b) => {
      if (filters.sortBy === 'oldest') {
        const dCmp = (a.transactionDate || '').localeCompare(b.transactionDate || '');
        if (dCmp !== 0) return dCmp;
        const tCmp = (a.transactionTime || '00:00').localeCompare(b.transactionTime || '00:00');
        if (tCmp !== 0) return tCmp;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      }
      if (filters.sortBy === 'highest_amount') {
        if (b.amount !== a.amount) return b.amount - a.amount;
        return (b.transactionDate || '').localeCompare(a.transactionDate || '');
      }
      if (filters.sortBy === 'lowest_amount') {
        if (a.amount !== b.amount) return a.amount - b.amount;
        return (b.transactionDate || '').localeCompare(a.transactionDate || '');
      }
      // Default: newest first
      const dCmp = (b.transactionDate || '').localeCompare(a.transactionDate || '');
      if (dCmp !== 0) return dCmp;
      const tCmp = (b.transactionTime || '00:00').localeCompare(a.transactionTime || '00:00');
      if (tCmp !== 0) return tCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    return list;
  }, [
    transactions,
    categories,
    accounts,
    filterType,
    searchQuery,
    filters,
    dateBounds,
  ]);

  const groupedTransactions = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    const yesterdayStr = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;

    const groups = new Map<string, typeof filteredTransactions>();
    for (const tx of filteredTransactions) {
      const key = tx.transactionDate || '';
      const arr = groups.get(key) || [];
      arr.push(tx);
      groups.set(key, arr);
    }

    return Array.from(groups.entries()).map(([dateKey, items]) => {
      let label = formatDate(dateKey);
      if (dateKey === todayStr) label = 'Today';
      else if (dateKey === yesterdayStr) label = 'Yesterday';
      return { dateKey, label, items };
    });
  }, [filteredTransactions]);

  const getCategory = (id: string) => categories.find((c) => c.id === id);
  const getAccount = (id?: string) => accounts.find((a) => a.id === id);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { padding: isNarrowMobile ? 12 : 16 },
        isWide && styles.contentWide,
      ]}
    >
      <View style={isWide ? styles.innerWide : styles.inner}>
        {/* 1. Main Available Balance Card */}
        <View style={styles.mainBalanceCard}>
          <View style={styles.balanceHeader}>
            <Wallet size={14} color="#BAE6FD" style={{ flexShrink: 0 }} />
            <Text
              style={styles.balanceLabel}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              AVAILABLE CASH BALANCE
            </Text>
          </View>
          <Text
            style={[styles.balanceAmount, isNarrowMobile && styles.balanceAmountSmall]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
          >
            {formatRupees(availableCashBalance)}
          </Text>
          <Text style={styles.balanceSubtitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            Opening Balance + Income − Expense
          </Text>
        </View>

        {/* 2. Quick Action Buttons */}
        <View style={[styles.actionRow, isNarrowMobile && styles.actionRowNarrow]}>
          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              styles.incomeBtn,
              isNarrowMobile && styles.actionBtnNarrow,
              pressed && styles.actionBtnPressed,
            ]}
            onPress={onAddIncome}
            android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
          >
            <PlusCircle size={isNarrowMobile ? 16 : 18} color={colors.white} style={{ flexShrink: 0 }} />
            <Text
              style={[styles.actionBtnText, isNarrowMobile && styles.actionBtnTextNarrow]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              Add Income
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              styles.expenseBtn,
              isNarrowMobile && styles.actionBtnNarrow,
              pressed && styles.actionBtnPressed,
            ]}
            onPress={onAddExpense}
            android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
          >
            <MinusCircle size={isNarrowMobile ? 16 : 18} color={colors.white} style={{ flexShrink: 0 }} />
            <Text
              style={[styles.actionBtnText, isNarrowMobile && styles.actionBtnTextNarrow]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              Add Expense
            </Text>
          </Pressable>
        </View>

        {/* 3. Income & Expense Dual Metric Cards */}
        <View style={[styles.gridRow, isNarrowMobile && styles.gridRowNarrow]}>
          <View style={styles.gridCol}>
            <MetricCard
              title="Total Income"
              amount={totalIncome}
              variant="income"
              subtitle="Money received"
              icon={<TrendingUp size={14} color={colors.income.text} />}
            />
          </View>
          <View style={styles.gridCol}>
            <MetricCard
              title="Total Expense"
              amount={totalExpense}
              variant="expense"
              subtitle="Money spent"
              icon={<TrendingDown size={14} color={colors.expense.text} />}
            />
          </View>
        </View>

        {/* 4. Monthly Budget Section (Fully Editable, with 80% & 100% Alerts) */}
        {totalBudget === 0 ? (
          <View style={styles.budgetEmptyCard}>
            <View style={styles.budgetEmptyHeader}>
              <View style={styles.budgetEmptyIcon}>
                <Target size={14} color="#0369A1" />
              </View>
              <View style={styles.budgetEmptyTitleWrap}>
                <Text style={styles.budgetEmptyTitle} numberOfLines={1}>
                  Monthly Budget
                </Text>
                <Text style={styles.budgetEmptySub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                  Plan and control your spending
                </Text>
              </View>
            </View>

            <View style={styles.budgetEmptyMonthRow}>
              <Text style={styles.budgetMonthLabel} numberOfLines={1}>
                Budget month
              </Text>
              <View style={styles.budgetMonthPill}>
                <TouchableOpacity onPress={handlePrevMonth} style={styles.monthPillBtn} activeOpacity={0.7}>
                  <ChevronLeft size={15} color={colors.slate[600]} />
                </TouchableOpacity>
                <Text style={styles.monthPillText} numberOfLines={1}>
                  {getMonthLabel(selectedBudgetMonth)}
                </Text>
                <TouchableOpacity onPress={handleNextMonth} style={styles.monthPillBtn} activeOpacity={0.7}>
                  <ChevronRight size={15} color={colors.slate[600]} />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={styles.setBudgetBtn}
              onPress={() => setIsBudgetModalOpen(true)}
              activeOpacity={0.8}
            >
              <Target size={15} color={colors.white} />
              <Text style={styles.setBudgetBtnText}>Set Monthly Budget</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.budgetCard}>
            <View style={styles.budgetHeader}>
              <View style={styles.budgetMonthControl}>
                <TouchableOpacity onPress={handlePrevMonth} style={styles.monthPillBtn} activeOpacity={0.7}>
                  <ChevronLeft size={16} color={colors.slate[700]} />
                </TouchableOpacity>
                <Text style={styles.budgetTitle}>{getMonthLabel(selectedBudgetMonth)} Budget</Text>
                <TouchableOpacity onPress={handleNextMonth} style={styles.monthPillBtn} activeOpacity={0.7}>
                  <ChevronRight size={16} color={colors.slate[700]} />
                </TouchableOpacity>
              </View>

              <View style={styles.budgetHeaderRight}>
                <View
                  style={[
                    styles.budgetBadge,
                    spentPercentage >= 100
                      ? styles.budgetBadgeDanger
                      : spentPercentage >= 80
                      ? styles.budgetBadgeWarning
                      : styles.budgetBadgeNormal,
                  ]}
                >
                  <Text
                    style={[
                      styles.budgetBadgeText,
                      spentPercentage >= 100
                        ? styles.budgetBadgeTextDanger
                        : spentPercentage >= 80
                        ? styles.budgetBadgeTextWarning
                        : styles.budgetBadgeTextNormal,
                    ]}
                  >
                    {Math.round(spentPercentage)}% Used
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.editBudgetIconBtn}
                  onPress={() => setIsBudgetModalOpen(true)}
                  activeOpacity={0.7}
                >
                  <Edit3 size={15} color={colors.brand[600]} />
                </TouchableOpacity>
              </View>
            </View>

            {/* 4 Values: Monthly Budget, Total Expenses, Remaining Budget, Percentage Used */}
            <View style={styles.budgetMetricsRow}>
              <View style={styles.budgetMetricItem}>
                <Text style={styles.budgetMetricLabel} numberOfLines={1}>Monthly Budget</Text>
                <Text style={styles.budgetMetricVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {formatRupees(totalBudget)}
                </Text>
              </View>
              <View style={styles.budgetMetricItem}>
                <Text style={styles.budgetMetricLabel} numberOfLines={1}>Total Expenses</Text>
                <Text
                  style={[styles.budgetMetricVal, { color: colors.expense.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {formatRupees(totalSpent)}
                </Text>
              </View>
              <View style={styles.budgetMetricItem}>
                <Text style={styles.budgetMetricLabel} numberOfLines={1}>Remaining</Text>
                <Text
                  style={[
                    styles.budgetMetricVal,
                    { color: remainingBudget >= 0 ? colors.income.text : colors.expense.text },
                  ]}
                >
                  {formatRupees(remainingBudget)}
                </Text>
              </View>
              <View style={styles.budgetMetricItem}>
                <Text style={styles.budgetMetricLabel}>Used</Text>
                <Text style={styles.budgetMetricVal}>{Math.round(spentPercentage)}%</Text>
              </View>
            </View>

            {/* Progress Bar */}
            <View style={styles.progressBarBg}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.min(100, Math.max(2, spentPercentage))}%`,
                    backgroundColor:
                      spentPercentage >= 100
                        ? colors.expense.solid
                        : spentPercentage >= 80
                        ? colors.payable.solid
                        : colors.income.solid,
                  },
                ]}
              />
            </View>

            {/* Threshold Warnings */}
            {spentPercentage >= 100 && (
              <View style={styles.budgetAlertDanger}>
                <AlertCircle size={14} color={colors.expense.text} />
                <Text style={styles.budgetAlertTextDanger}>
                  Budget Exceeded: Over budget by {formatRupees(Math.abs(remainingBudget))}
                </Text>
              </View>
            )}
            {spentPercentage >= 80 && spentPercentage < 100 && (
              <View style={styles.budgetAlertWarning}>
                <AlertTriangle size={14} color={colors.payable.text} />
                <Text style={styles.budgetAlertTextWarning}>
                  Budget Alert: 80%+ limit reached. Remaining: {formatRupees(remainingBudget)}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* 5. Comprehensive Financial Graphs & Analytics */}
        <FinanceAnalyticsSection
          transactions={transactions}
          categories={categories}
          availableCashBalance={availableCashBalance}
        />

        {/* 6. Transactions Header, PDF Export, Search & Filter Tabs */}
        <View style={styles.filterSection}>
          <View style={styles.txHeaderRow}>
            <Text style={styles.sectionTitle} numberOfLines={1}>
              Transactions ({filteredTransactions.length})
            </Text>
            <TouchableOpacity
              style={styles.pdfExportBtn}
              onPress={() => setIsPdfModalOpen(true)}
              activeOpacity={0.8}
            >
              <Download size={13} color={colors.white} strokeWidth={2.4} />
              <Text style={styles.pdfExportText}>PDF</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchRow}>
            <View style={styles.searchBox}>
              <Search size={15} color="#64748B" style={{ flexShrink: 0 }} />
              <TextInput
                placeholder="Search title, category, amount, account..."
                placeholderTextColor="#64748B"
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={styles.searchInput}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  style={styles.clearSearchBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Clear search"
                >
                  <X size={14} color="#64748B" />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[
                styles.filterIconBtn,
                activeFilterCount > 0 && styles.filterIconBtnActive,
              ]}
              onPress={() => setIsFilterModalOpen(true)}
              activeOpacity={0.75}
              accessibilityLabel="Filter and sort transactions"
            >
              <SlidersHorizontal
                size={17}
                color={activeFilterCount > 0 ? colors.brand[700] : colors.slate[600]}
              />
              {activeFilterCount > 0 && (
                <View style={styles.filterCountBadge}>
                  <Text style={styles.filterCountBadgeText}>{activeFilterCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {activeFilterChips.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.activeChipsRow}
            >
              {activeFilterChips.map((chip) => (
                <TouchableOpacity
                  key={chip.key}
                  style={styles.activeChip}
                  onPress={chip.onRemove}
                  activeOpacity={0.75}
                >
                  <Text style={styles.activeChipText}>{chip.label}</Text>
                  <X size={12} color={colors.brand[700]} />
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={styles.clearAllChip}
                onPress={handleResetAllFilters}
                activeOpacity={0.75}
              >
                <RotateCcw size={11} color={colors.slate[600]} />
                <Text style={styles.clearAllChipText}>Clear All</Text>
              </TouchableOpacity>
            </ScrollView>
          )}

          <View style={styles.filterTabs}>
            <TouchableOpacity
              style={[styles.filterTab, filterType === 'all' && styles.filterTabActive]}
              onPress={() => setFilterType('all')}
            >
              <Text
                style={[
                  styles.filterTabText,
                  filterType === 'all' && styles.filterTabTextActive,
                ]}
                numberOfLines={1}
              >
                All ({financeTransactionsCount})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterTab, filterType === 'income' && styles.filterTabActive]}
              onPress={() => setFilterType('income')}
            >
              <Text
                style={[
                  styles.filterTabText,
                  filterType === 'income' && styles.filterTabTextActive,
                ]}
                numberOfLines={1}
              >
                Income
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterTab, filterType === 'expense' && styles.filterTabActive]}
              onPress={() => setFilterType('expense')}
            >
              <Text
                style={[
                  styles.filterTabText,
                  filterType === 'expense' && styles.filterTabTextActive,
                ]}
                numberOfLines={1}
              >
                Expense
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 7. Date-Grouped Transactions List */}
        <View style={styles.txListContainer}>
          {filteredTransactions.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Search size={24} color={colors.slate[300]} />
              <Text style={styles.emptyTitle}>
                {financeTransactionsCount === 0
                  ? 'No transactions yet'
                  : 'No matching transactions'}
              </Text>
              <Text style={styles.emptyText}>
                {financeTransactionsCount === 0
                  ? 'Tap "Add Income" or "Add Expense" above to record your first transaction.'
                  : 'Try adjusting your search query or active filters.'}
              </Text>
              {financeTransactionsCount > 0 &&
                (searchQuery.trim().length > 0 ||
                  activeFilterCount > 0 ||
                  filterType !== 'all') && (
                  <TouchableOpacity
                    style={styles.emptyResetBtn}
                    onPress={handleResetAllFilters}
                    activeOpacity={0.75}
                  >
                    <RotateCcw size={13} color={colors.brand[700]} />
                    <Text style={styles.emptyResetBtnText}>Clear Search & Filters</Text>
                  </TouchableOpacity>
                )}
            </View>
          ) : (
            groupedTransactions.map((group) => (
              <View key={group.dateKey} style={styles.dateGroup}>
                <Text style={styles.dateGroupHeader}>{group.label}</Text>
                {group.items.map((tx) => {
                  const isInc = tx.type === 'income';
                  const cat = getCategory(tx.categoryId);
                  const acc = getAccount(tx.accountId);

                  return (
                    <TouchableOpacity
                      key={tx.id}
                      style={styles.txItem}
                      onPress={() => onSelectTransaction(tx)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.txLeft}>
                        <View
                          style={[
                            styles.txIconBox,
                            {
                              backgroundColor: cat?.color
                                ? `${cat.color}15`
                                : isInc
                                ? '#ECFDF5'
                                : '#FFF1F2',
                            },
                          ]}
                        >
                          <CategoryIcon
                            name={cat?.icon}
                            size={17}
                            color={cat?.color || (isInc ? '#047857' : '#BE123C')}
                          />
                        </View>
                        <View style={styles.txInfo}>
                          <Text style={styles.txTitle} numberOfLines={1}>
                            {tx.title}
                          </Text>
                          <View style={styles.txMeta}>
                            {cat && (
                              <Text style={styles.txMetaText} numberOfLines={1}>
                                {cat.name}
                                {tx.subcategoryName ? ` • ${tx.subcategoryName}` : ''}
                              </Text>
                            )}
                            {tx.transactionTime && (
                              <Text style={styles.txMetaText}>• {tx.transactionTime}</Text>
                            )}
                            {acc && (
                              <Text style={styles.txMetaText} numberOfLines={1}>
                                • {acc.name}
                              </Text>
                            )}
                            {tx.attachments && tx.attachments.length > 0 && (
                              <View style={styles.attachPill}>
                                <Paperclip size={10} color="#64748B" />
                                <Text style={styles.attachText}>{tx.attachments.length}</Text>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>

                      <Text
                        style={[
                          styles.txAmount,
                          isInc ? styles.txAmountIncome : styles.txAmountExpense,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {isInc ? '+' : '-'}{formatRupees(tx.amount)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))
          )}
        </View>
      </View>

      <BudgetModal
        visible={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
        initialMonth={selectedBudgetMonth}
      />

      <FinancePdfExportModal
        visible={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        filteredContext={
          pdfFilterLabels.length > 0
            ? {
                transactions: filteredTransactions,
                startDate: dateBounds.startDate,
                endDate: dateBounds.endDate,
                filterLabels: pdfFilterLabels,
              }
            : null
        }
      />

      <TransactionFilterModal
        visible={isFilterModalOpen}
        filters={filters}
        categories={categories}
        accounts={accounts}
        onApply={setFilters}
        onClose={() => setIsFilterModalOpen(false)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: 108,
  },
  contentWide: {
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    gap: 14,
  },
  innerWide: {
    width: '100%',
    maxWidth: 1100,
    gap: 16,
  },
  mainBalanceCard: {
    backgroundColor: '#075985',
    borderRadius: 24,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: '#075985',
  },
  balanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    gap: 6,
  },
  balanceLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#BAE6FD',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  balanceAmount: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    color: colors.white,
    letterSpacing: -0.8,
  },
  balanceAmountSmall: {
    fontSize: 24,
    lineHeight: 29,
  },
  balanceSubtitle: {
    fontSize: 11,
    color: '#BAE6FD',
    marginTop: 3,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  actionRowNarrow: {
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 14,
    gap: 7,
  },
  actionBtnNarrow: {
    paddingHorizontal: 8,
    gap: 5,
  },
  actionBtnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  incomeBtn: {
    backgroundColor: colors.income.solid,
  },
  expenseBtn: {
    backgroundColor: colors.expense.solid,
  },
  actionBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  actionBtnTextNarrow: {
    fontSize: 13,
  },
  stackCol: {
    gap: 12,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  gridRowNarrow: {
    gap: 8,
  },
  chartGrid2Col: {
    flexDirection: 'row',
    gap: 14,
  },
  gridCol: {
    flex: 1,
    minWidth: 0,
  },
  budgetEmptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  budgetEmptyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  budgetEmptyIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  budgetEmptyTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  budgetEmptyTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.slate[900],
  },
  budgetEmptySub: {
    fontSize: 11.5,
    color: colors.slate[500],
    lineHeight: 15,
    marginTop: 1,
  },
  budgetEmptyMonthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  budgetMonthLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate[600],
    flexShrink: 1,
  },
  budgetMonthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 2,
    paddingVertical: 1,
    flexShrink: 0,
  },
  monthPillBtn: {
    padding: 5,
  },
  monthPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate[700],
    paddingHorizontal: 4,
  },
  setBudgetBtn: {
    width: '100%',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand[600],
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  setBudgetBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  budgetMonthControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  budgetHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBudgetIconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.brand[50],
  },
  budgetMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
    gap: 4,
  },
  budgetMetricItem: {
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  budgetMetricLabel: {
    fontSize: 10,
    color: colors.slate[500],
    fontWeight: '600',
    marginBottom: 2,
  },
  budgetMetricVal: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.slate[800],
  },
  budgetAlertDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.expense.bg,
    borderRadius: 10,
    padding: 8,
    gap: 6,
    marginTop: 8,
  },
  budgetAlertTextDanger: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.expense.text,
    flex: 1,
  },
  budgetAlertWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.payable.bg,
    borderRadius: 10,
    padding: 8,
    gap: 6,
    marginTop: 8,
  },
  budgetAlertTextWarning: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.payable.text,
    flex: 1,
  },
  budgetCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  budgetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  budgetTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.slate[800],
  },
  budgetSub: {
    fontSize: 11,
    color: colors.slate[500],
    fontWeight: '600',
    marginTop: 2,
  },
  budgetBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  budgetBadgeNormal: {
    backgroundColor: colors.income.bg,
  },
  budgetBadgeWarning: {
    backgroundColor: colors.payable.bg,
  },
  budgetBadgeDanger: {
    backgroundColor: colors.expense.bg,
  },
  budgetBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  budgetBadgeTextNormal: {
    color: colors.income.text,
  },
  budgetBadgeTextWarning: {
    color: colors.payable.text,
  },
  budgetBadgeTextDanger: {
    color: colors.expense.text,
  },
  progressBarBg: {
    height: 8,
    backgroundColor: colors.slate[100],
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  filterSection: {
    gap: 10,
  },
  txHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pdfExportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brand[600],
    paddingHorizontal: 11,
    height: 34,
    borderRadius: 10,
    flexShrink: 0,
  },
  pdfExportText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.white,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.slate[200],
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: 13,
    color: colors.slate[900],
  },
  clearSearchBtn: {
    padding: 4,
    borderRadius: 10,
    backgroundColor: colors.slate[100],
    flexShrink: 0,
  },
  filterIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate[200],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    position: 'relative',
  },
  filterIconBtnActive: {
    backgroundColor: colors.brand[50],
    borderColor: colors.brand[300],
  },
  filterCountBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterCountBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.white,
  },
  activeChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.brand[700],
  },
  clearAllChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.slate[100],
    borderWidth: 1,
    borderColor: colors.slate[200],
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  clearAllChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.slate[600],
  },
  emptyResetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
  },
  emptyResetBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.brand[700],
  },
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  filterTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
  },
  filterTabActive: {
    backgroundColor: '#E0F2FE',
  },
  filterTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  filterTabTextActive: {
    fontWeight: '800',
    color: '#0369A1',
  },
  txListContainer: {
    gap: 12,
  },
  dateGroup: {
    gap: 8,
  },
  dateGroupHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.slate[900],
    flexShrink: 1,
  },
  emptyContainer: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.slate[200],
    gap: 6,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  emptyText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.slate[200],
    gap: 8,
  },
  txLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  txIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  txInfo: {
    flex: 1,
    minWidth: 0,
  },
  txTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  txMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    flexWrap: 'wrap',
  },
  txMetaText: {
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '500',
  },
  attachPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    gap: 2,
  },
  attachText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#475569',
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 0,
    maxWidth: '38%',
  },
  txAmountIncome: {
    color: colors.income.text,
  },
  txAmountExpense: {
    color: colors.expense.text,
  },
});
