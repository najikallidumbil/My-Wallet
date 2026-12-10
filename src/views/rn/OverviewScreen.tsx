import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import {
  Wallet,
  Scale,
  HandCoins,
  ArrowRightLeft,
  Plus,
  Landmark,
  Building2,
  Smartphone,
  Banknote,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  BookOpen,
  Calendar,
  PiggyBank,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Download,
  FileText,
} from 'lucide-react-native';
import { useWallet } from '../../context/WalletContext';
import { colors } from '../../theme/colors';
import { formatRupees } from '../../lib/currency';
import { formatDate } from '../../lib/date';
import { useResponsive } from '../../lib/useResponsive';
import { Transaction } from '../../types';

// Analytics & Charts
import {
  AnalyticsDateFilterType,
  getAnalyticsDateRange,
  getComparisonDateRange,
  calculateDashboardKPIs,
} from '../../lib/analyticsEngine';
import { IncomeExpenseCurveChart } from '../../components/rn/charts/IncomeExpenseCurveChart';
import { ExpenseDonutChart } from '../../components/rn/charts/ExpenseDonutChart';
import { IncomeDonutChart } from '../../components/rn/charts/IncomeDonutChart';
import { MonthlyTrendsBarChart } from '../../components/rn/charts/MonthlyTrendsBarChart';
import { BalanceGrowthAreaChart } from '../../components/rn/charts/BalanceGrowthAreaChart';
import { CombinedNetWorthChart } from '../../components/rn/charts/CombinedNetWorthChart';

// Modals
import { AnalyticsTransactionModal } from '../../components/rn/analytics/AnalyticsTransactionModal';
import { CustomDateRangeModal } from '../../components/rn/analytics/CustomDateRangeModal';
import { TransactionDetailsModal } from '../../components/rn/TransactionDetailsModal';
import { PdfReportModal } from '../../components/rn/reports/PdfReportModal';
import { AccountDetailsModal } from '../../components/rn/AccountDetailsModal';

interface OverviewScreenProps {
  onOpenTransfer: () => void;
  onAddAccount: () => void;
}

const FILTER_PRESETS: { key: AnalyticsDateFilterType; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'this_week', label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_3_months', label: 'Last 3M' },
  { key: 'last_6_months', label: 'Last 6M' },
  { key: 'this_year', label: 'This Year' },
  { key: 'custom', label: 'Custom' },
];

export const OverviewScreen: React.FC<OverviewScreenProps> = ({
  onOpenTransfer,
  onAddAccount,
}) => {
  const {
    combinedFinancialSummary,
    accounts,
    categories,
    transactions,
    creditDebtRecords,
    setCurrentMode,
  } = useWallet();

  const { isNarrowMobile, isTablet, isDesktop } = useResponsive();
  const isWide = isTablet || isDesktop;

  const {
    actualCashBalance,
    totalReceivable,
    totalPayable,
    netWorth,
  } = combinedFinancialSummary;

  // Active Date Filter state (Defaults to 'this_month')
  const [activeFilter, setActiveFilter] = useState<AnalyticsDateFilterType>('this_month');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);

  // Drilldown modal states
  const [drilldownCategory, setDrilldownCategory] = useState<{
    id: string | null;
    name: string | null;
    subcategoryName?: string | null;
  } | null>(null);

  const [inspectTx, setInspectTx] = useState<Transaction | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  // Resolve active date range & comparison range
  const dateRange = useMemo(() => {
    return getAnalyticsDateRange(activeFilter, customStart, customEnd);
  }, [activeFilter, customStart, customEnd]);

  const prevRange = useMemo(() => {
    return getComparisonDateRange(activeFilter, dateRange.startDate, dateRange.endDate);
  }, [activeFilter, dateRange]);

  // Compute Dashboard KPIs
  const kpis = useMemo(() => {
    return calculateDashboardKPIs(transactions, dateRange, prevRange, actualCashBalance);
  }, [transactions, dateRange, prevRange, actualCashBalance]);

  // Recent Khata Activity
  const recentKhataActivity = useMemo(() => {
    return [...creditDebtRecords]
      .sort(
        (a, b) =>
          new Date(b.transactionDate || b.createdAt).getTime() -
          new Date(a.transactionDate || a.createdAt).getTime()
      )
      .slice(0, 5);
  }, [creditDebtRecords]);

  const handleSelectFilter = (filterKey: AnalyticsDateFilterType) => {
    if (filterKey === 'custom') {
      setIsCustomModalOpen(true);
    } else {
      setActiveFilter(filterKey);
    }
  };

  const handleApplyCustomRange = (start: string, end: string) => {
    setCustomStart(start);
    setCustomEnd(end);
    setActiveFilter('custom');
  };

  const handleInspectCategoryTransactions = (
    categoryId: string,
    categoryName: string,
    subcategoryName?: string
  ) => {
    setDrilldownCategory({
      id: categoryId,
      name: categoryName,
      subcategoryName,
    });
  };

  const getAccountIcon = (type: string) => {
    switch (type) {
      case 'bank':
        return <Building2 size={16} color={colors.brand[600]} />;
      case 'upi':
        return <Smartphone size={16} color={colors.overview.solid} />;
      case 'cash':
        return <Banknote size={16} color={colors.income.solid} />;
      default:
        return <Landmark size={16} color={colors.slate[500]} />;
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { padding: isNarrowMobile ? 12 : 16 },
        isWide && styles.contentWide,
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={isWide ? styles.innerWide : styles.inner}>
        {/* 1. Analytics Header & Date Filter Bar */}
        <View style={styles.filterSection}>
          <View style={styles.analyticsHeaderRow}>
            <View style={styles.analyticsTitleCol}>
              <View style={styles.analyticsTitleWrap}>
                <Sparkles size={16} color={colors.brand[600]} />
                <Text style={styles.analyticsMainTitle} numberOfLines={1}>Financial Analytics</Text>
              </View>
              <Text style={styles.dateRangeSubtitle}>
                {dateRange.startDate} to {dateRange.endDate} • {dateRange.label}
              </Text>
            </View>

            <View style={styles.headerButtonsRow}>
              <TouchableOpacity
                style={styles.downloadPdfTrigger}
                onPress={() => setIsPdfModalOpen(true)}
                activeOpacity={0.7}
              >
                <Download size={13} color={colors.white} strokeWidth={2.4} />
                <Text style={styles.downloadPdfTriggerText} numberOfLines={1}>Download PDF</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.customDateTrigger}
                onPress={() => setIsCustomModalOpen(true)}
                activeOpacity={0.7}
              >
                <Calendar size={13} color={colors.brand[600]} />
                <Text style={styles.customDateTriggerText} numberOfLines={1}>Range</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Filter Pills Horizontal Scroll */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterPillsContent}
            style={styles.filterPillsScroll}
          >
            {FILTER_PRESETS.map((item) => {
              const isActive = activeFilter === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.filterChip, isActive && styles.filterChipActive]}
                  onPress={() => handleSelectFilter(item.key)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* 2. Premium Analytics KPI Dashboard */}
        <View style={styles.kpiDashboardCard}>
          {/* Top Row: Total Balance & Net Savings */}
          <View style={styles.kpiTopRow}>
            <View style={styles.kpiMainBox}>
              <View style={styles.kpiHeaderRow}>
                <Wallet size={14} color={colors.slate[500]} />
                <Text style={styles.kpiMainLabel}>TOTAL BALANCE</Text>
              </View>
              <Text style={styles.kpiMainAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {formatRupees(actualCashBalance)}
              </Text>
              <Text style={styles.kpiMainSub} numberOfLines={2}>Cash & Bank Liquid Capital</Text>
            </View>

            <View style={styles.kpiDividerVert} />

            <View style={styles.kpiMainBox}>
              <View style={styles.kpiHeaderRow}>
                <PiggyBank size={14} color={colors.overview.text} />
                <Text style={styles.kpiMainLabel}>NET SAVINGS</Text>
              </View>
              <Text
                style={[
                  styles.kpiMainAmount,
                  { color: kpis.netSavings >= 0 ? colors.income.text : colors.expense.text },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {kpis.netSavings >= 0 ? '+' : ''}
                {formatRupees(kpis.netSavings)}
              </Text>
              <View style={styles.savingsRatePill}>
                <Text style={styles.savingsRateText} numberOfLines={1}>{kpis.savingsRate}% Savings Rate</Text>
              </View>
            </View>
          </View>

          {/* Bottom Grid: Income & Expense with MoM Badges */}
          <View style={styles.kpiBottomGrid}>
            {/* Income Tile */}
            <View style={styles.kpiTile}>
              <View style={styles.kpiTileHeader}>
                <View style={[styles.kpiTileDot, { backgroundColor: colors.income.solid }]} />
                <Text style={styles.kpiTileLabel} numberOfLines={1}>Total Income</Text>
              </View>
              <Text
                style={[styles.kpiTileAmount, { color: colors.income.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                +{formatRupees(kpis.totalIncome)}
              </Text>
              <View style={styles.momBadgeRow}>
                <View
                  style={[
                    styles.momBadge,
                    {
                      backgroundColor:
                        kpis.incomeChangePct >= 0 ? colors.income.bg : colors.slate[100],
                    },
                  ]}
                >
                  {kpis.incomeChangePct >= 0 ? (
                    <TrendingUp size={10} color={colors.income.text} />
                  ) : (
                    <TrendingDown size={10} color={colors.slate[600]} />
                  )}
                  <Text
                    style={[
                      styles.momBadgeText,
                      { color: kpis.incomeChangePct >= 0 ? colors.income.text : colors.slate[700] },
                    ]}
                  >
                    {kpis.incomeChangePct >= 0 ? '+' : ''}
                    {kpis.incomeChangePct}%
                  </Text>
                </View>
                <Text style={styles.momLabel}>{kpis.comparisonLabel}</Text>
              </View>
            </View>

            {/* Expense Tile */}
            <View style={styles.kpiTile}>
              <View style={styles.kpiTileHeader}>
                <View style={[styles.kpiTileDot, { backgroundColor: colors.expense.solid }]} />
                <Text style={styles.kpiTileLabel} numberOfLines={1}>Total Expenses</Text>
              </View>
              <Text
                style={[styles.kpiTileAmount, { color: colors.expense.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                -{formatRupees(kpis.totalExpenses)}
              </Text>
              <View style={styles.momBadgeRow}>
                <View
                  style={[
                    styles.momBadge,
                    {
                      backgroundColor:
                        kpis.expenseChangePct <= 0 ? colors.income.bg : colors.expense.bg,
                    },
                  ]}
                >
                  {kpis.expenseChangePct <= 0 ? (
                    <TrendingDown size={10} color={colors.income.text} />
                  ) : (
                    <TrendingUp size={10} color={colors.expense.text} />
                  )}
                  <Text
                    style={[
                      styles.momBadgeText,
                      {
                        color: kpis.expenseChangePct <= 0 ? colors.income.text : colors.expense.text,
                      },
                    ]}
                  >
                    {kpis.expenseChangePct >= 0 ? '+' : ''}
                    {kpis.expenseChangePct}%
                  </Text>
                </View>
                <Text style={styles.momLabel}>{kpis.comparisonLabel}</Text>
              </View>
            </View>
          </View>

          {/* Savings Rate Progress Bar */}
          <View style={styles.savingsProgressWrap}>
            <View style={styles.savingsProgressHeader}>
              <Text style={styles.savingsProgressLabel}>Savings Performance Rate</Text>
              <Text style={styles.savingsProgressVal}>
                {kpis.savingsRate}% of income saved
              </Text>
            </View>
            <View style={styles.savingsProgressBarTrack}>
              <View
                style={[
                  styles.savingsProgressBarFill,
                  {
                    width: `${Math.max(2, Math.min(100, kpis.savingsRate))}%`,
                    backgroundColor:
                      kpis.savingsRate >= 30
                        ? colors.income.solid
                        : kpis.savingsRate >= 10
                        ? colors.brand[500]
                        : colors.slate[400],
                  },
                ]}
              />
            </View>
          </View>
        </View>

        {/* 3. Advanced Interactive Graphs */}
        {/* A. Income vs Expense Smooth Curved Line Chart */}
        <IncomeExpenseCurveChart
          transactions={transactions}
          startDate={dateRange.startDate}
          endDate={dateRange.endDate}
        />

        {/* B & C. Dual Donut Breakdown Charts (Expenses & Income) */}
        <View style={isWide ? styles.chartGrid2Col : styles.stackCol}>
          <View style={styles.gridCol}>
            <ExpenseDonutChart
              transactions={transactions}
              categories={categories}
              startDate={dateRange.startDate}
              endDate={dateRange.endDate}
              onSelectCategoryTransactions={handleInspectCategoryTransactions}
            />
          </View>
          <View style={styles.gridCol}>
            <IncomeDonutChart
              transactions={transactions}
              categories={categories}
              startDate={dateRange.startDate}
              endDate={dateRange.endDate}
              onSelectCategoryTransactions={handleInspectCategoryTransactions}
            />
          </View>
        </View>

        {/* D. Monthly Financial Trends Bar Chart (6M & 12M Comparison) */}
        <MonthlyTrendsBarChart transactions={transactions} />

        {/* E. Savings & Balance Growth Area Chart */}
        <BalanceGrowthAreaChart
          transactions={transactions}
          currentBalance={actualCashBalance}
          startDate={dateRange.startDate}
          endDate={dateRange.endDate}
        />

        {/* 4. Combined Financial Position & Net Worth Banner */}
        <View style={styles.netWorthCard}>
          <View style={styles.netWorthHeader}>
            <View style={styles.netWorthTitleRow}>
              <View style={styles.netWorthIconBox}>
                <Scale size={18} color={colors.overview.text} />
              </View>
              <View style={styles.netWorthTextWrap}>
                <Text style={styles.netWorthLabel}>TOTAL NET WORTH</Text>
                <Text style={styles.netWorthSubtitle}>Finance + Khata Combined Position</Text>
              </View>
            </View>
            <View style={styles.netWorthBadge}>
              <Text style={styles.netWorthBadgeText}>Combined</Text>
            </View>
          </View>

          <Text
            style={[styles.netWorthAmount, isNarrowMobile && styles.netWorthAmountSmall]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatRupees(netWorth)}
          </Text>

          {/* Dynamic Formula Calculation Breakdown */}
          <View style={styles.formulaRow}>
            <View style={styles.formulaItem}>
              <Text style={styles.formulaLabel}>Actual Cash</Text>
              <Text style={[styles.formulaValue, { color: colors.income.text }]}>
                {formatRupees(actualCashBalance)}
              </Text>
            </View>
            <Text style={styles.formulaOperator}>+</Text>
            <View style={styles.formulaItem}>
              <Text style={styles.formulaLabel}>Receivable</Text>
              <Text style={[styles.formulaValue, { color: colors.receivable.text }]}>
                {formatRupees(totalReceivable)}
              </Text>
            </View>
            <Text style={styles.formulaOperator}>-</Text>
            <View style={styles.formulaItem}>
              <Text style={styles.formulaLabel}>Payable</Text>
              <Text style={[styles.formulaValue, { color: colors.payable.text }]}>
                {formatRupees(totalPayable)}
              </Text>
            </View>
          </View>
        </View>

        {/* 5. Total Net Worth Trend & Combined Financial Position */}
        <CombinedNetWorthChart
          transactions={transactions}
          creditDebtRecords={creditDebtRecords}
          actualCashBalance={actualCashBalance}
          totalReceivable={totalReceivable}
          totalPayable={totalPayable}
        />

        {/* 6. Recent Khata Activity Section */}
        <View style={styles.khataSectionCard}>
          <View style={styles.khataSectionHeader}>
            <View style={styles.khataHeaderLeft}>
              <View style={styles.khataHeaderIconBox}>
                <BookOpen size={18} color={colors.brand[600]} />
              </View>
              <View style={styles.khataHeaderTextWrap}>
                <Text style={styles.sectionTitle}>Recent Khata Activity</Text>
                <Text style={styles.sectionSub}>Recent credit, debt & repayments</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.viewAllKhataBtn}
              onPress={() => setCurrentMode('khata_book')}
              activeOpacity={0.8}
            >
              <Text style={styles.viewAllKhataText}>View All Khata</Text>
              <ChevronRight size={14} color={colors.brand[600]} />
            </TouchableOpacity>
          </View>

          {recentKhataActivity.length === 0 ? (
            <View style={styles.emptyKhataBox}>
              <HandCoins size={32} color={colors.slate[300]} />
              <Text style={styles.emptyKhataTitle}>No Khata records yet</Text>
              <Text style={styles.emptyKhataSub}>
                Lend or borrow money from contacts to start tracking dues.
              </Text>
            </View>
          ) : (
            <View style={styles.khataList}>
              {recentKhataActivity.map((record, idx) => {
                const isCredit = record.type === 'credit';
                const isSettled = record.status === 'settled';
                const isLast = idx === recentKhataActivity.length - 1;
                return (
                  <View key={record.id} style={[styles.khataItem, isLast && styles.khataItemLast]}>
                    <View style={styles.khataItemLeft}>
                      <View
                        style={[
                          styles.khataItemIconBox,
                          {
                            backgroundColor: isSettled
                              ? colors.income.bg
                              : isCredit
                              ? colors.receivable.bg
                              : colors.payable.bg,
                          },
                        ]}
                      >
                        {isSettled ? (
                          <ArrowDownLeft size={16} color={colors.income.text} />
                        ) : isCredit ? (
                          <ArrowUpRight size={16} color={colors.receivable.text} />
                        ) : (
                          <ArrowDownLeft size={16} color={colors.payable.text} />
                        )}
                      </View>
                      <View style={styles.khataItemInfo}>
                        <Text style={styles.khataItemName} numberOfLines={1}>
                          {record.counterpartName}
                        </Text>
                        <Text style={styles.khataItemDate} numberOfLines={1}>
                          {formatDate(record.transactionDate || record.createdAt)}
                          {record.dueDate ? ` • Due: ${formatDate(record.dueDate)}` : ''}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.khataItemRight}>
                      <Text
                        style={[
                          styles.khataItemAmount,
                          {
                            color: isSettled
                              ? colors.income.text
                              : isCredit
                              ? colors.receivable.text
                              : colors.payable.text,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {isCredit ? '+' : '-'}{formatRupees(record.remainingAmount || record.originalAmount)}
                      </Text>
                      <View
                        style={[
                          styles.khataStatusBadge,
                          {
                            backgroundColor:
                              record.status === 'settled'
                                ? colors.income.bg
                                : record.status === 'overdue'
                                ? colors.expense.bg
                                : colors.slate[100],
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.khataStatusText,
                            {
                              color:
                                record.status === 'settled'
                                  ? colors.income.text
                                  : record.status === 'overdue'
                                  ? colors.expense.text
                                  : colors.slate[700],
                            },
                          ]}
                        >
                          {record.status}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 6.5. Professional PDF Statements & Reports Banner */}
        <View style={[styles.pdfBannerCard, !isWide && styles.pdfBannerCardMobile]}>
          <View style={styles.pdfBannerLeft}>
            <View style={styles.pdfBannerIconBox}>
              <FileText size={22} color={colors.brand[600]} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.pdfBannerTitle}>Statements & PDF Reports</Text>
              <Text style={styles.pdfBannerSub}>
                Export publication-ready financial statements with real records
              </Text>
              <View style={styles.pdfBannerTags}>
                <Text style={styles.pdfBannerTag}>Income & Expense</Text>
                <Text style={styles.pdfBannerTag}>Khata Ledger</Text>
                <Text style={styles.pdfBannerTag}>Category Analysis</Text>
              </View>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.pdfBannerBtn, !isWide && styles.pdfBannerBtnMobile]}
            onPress={() => setIsPdfModalOpen(true)}
            activeOpacity={0.8}
          >
            <Download size={14} color={colors.white} strokeWidth={2.2} />
            <Text style={styles.pdfBannerBtnText}>Export PDF</Text>
          </TouchableOpacity>
        </View>

        {/* 7. Accounts Grid */}
        <View style={styles.accountsCard}>
          <View style={styles.accountsHeader}>
            <View style={styles.accountsHeaderLeft}>
              <Text style={styles.cardTitle}>Bank & Digital Wallets</Text>
              <Text style={styles.cardSub}>Liquid balances across accounts</Text>
            </View>
            <View style={styles.accountsActions}>
              <TouchableOpacity
                style={styles.transferBtn}
                onPress={onOpenTransfer}
                activeOpacity={0.8}
              >
                <ArrowRightLeft size={13} color={colors.brand[600]} />
                <Text style={styles.transferBtnText}>Transfer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.addAccountBtn}
                onPress={onAddAccount}
                activeOpacity={0.8}
              >
                <Plus size={13} color={colors.white} />
                <Text style={styles.addAccountBtnText}>Add Account</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.accountsGrid}>
            {accounts.map((acc) => (
              <TouchableOpacity
                key={acc.id}
                style={[styles.accountItem, isWide && styles.accountItemWide]}
                onPress={() => setSelectedAccountId(acc.id)}
                activeOpacity={0.75}
              >
                <View style={styles.accountIconBox}>{getAccountIcon(acc.type)}</View>
                <View style={styles.accountInfo}>
                  <Text style={styles.accountName} numberOfLines={2}>
                    {acc.name}
                  </Text>
                  <Text
                    style={styles.accountBalance}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {formatRupees(acc.currentBalance || 0)}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      {/* Custom Date Range Modal */}
      <CustomDateRangeModal
        visible={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        initialStartDate={dateRange.startDate}
        initialEndDate={dateRange.endDate}
        onApply={handleApplyCustomRange}
      />

      {/* Account Details, Edit, History & Safe Delete Modal */}
      <AccountDetailsModal
        visible={!!selectedAccountId}
        accountId={selectedAccountId}
        onClose={() => setSelectedAccountId(null)}
        onOpenTransfer={onOpenTransfer}
      />

      {/* Filtered Category Transactions Modal */}
      {drilldownCategory && (
        <AnalyticsTransactionModal
          visible={!!drilldownCategory}
          onClose={() => setDrilldownCategory(null)}
          transactions={transactions}
          categories={categories}
          accounts={accounts}
          categoryId={drilldownCategory.id}
          categoryName={drilldownCategory.name}
          subcategoryName={drilldownCategory.subcategoryName}
          startDate={dateRange.startDate}
          endDate={dateRange.endDate}
          onSelectTransaction={(tx) => {
            setDrilldownCategory(null);
            setInspectTx(tx);
          }}
        />
      )}

      {/* Full Transaction Details Inspection */}
      {inspectTx && (
        <TransactionDetailsModal
          visible={!!inspectTx}
          transaction={inspectTx}
          onClose={() => setInspectTx(null)}
        />
      )}

      {/* Professional PDF Financial Reports Modal */}
      <PdfReportModal
        visible={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        initialStartDate={dateRange.startDate}
        initialEndDate={dateRange.endDate}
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
    paddingBottom: 104,
  },
  contentWide: {
    alignItems: 'center',
  },
  inner: {
    width: '100%',
  },
  innerWide: {
    width: '100%',
    maxWidth: 960,
  },
  filterSection: {
    marginBottom: 12,
  },
  analyticsHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  analyticsTitleCol: {
    flex: 1,
    minWidth: 180,
  },
  analyticsTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  analyticsMainTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.slate[900],
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  dateRangeSubtitle: {
    fontSize: 11,
    color: colors.slate[500],
    marginTop: 2,
    fontWeight: '500',
  },
  headerButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  downloadPdfTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.brand[600],
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  downloadPdfTriggerText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.white,
  },
  customDateTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate[200],
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  customDateTriggerText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[600],
  },
  pdfBannerCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.slate[200],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pdfBannerCardMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 12,
  },
  pdfBannerLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  pdfBannerIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.brand[100],
    flexShrink: 0,
  },
  pdfBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.slate[900],
  },
  pdfBannerSub: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.slate[500],
    marginTop: 2,
  },
  pdfBannerTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  pdfBannerTag: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.brand[700],
    backgroundColor: colors.brand[50],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pdfBannerBtn: {
    backgroundColor: colors.brand[600],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  pdfBannerBtnMobile: {
    width: '100%',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  pdfBannerBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.white,
  },
  filterPillsScroll: {
    marginHorizontal: -4,
  },
  filterPillsContent: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  filterChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  filterChipActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#BAE6FD',
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#0369A1',
  },
  kpiDashboardCard: {
    backgroundColor: colors.white,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.slate[200],
    marginBottom: 14,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate[100],
    gap: 8,
  },
  kpiMainBox: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'flex-start',
  },
  kpiDividerVert: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: colors.slate[100],
    marginHorizontal: 4,
  },
  kpiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 18,
    marginBottom: 4,
  },
  kpiMainLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.slate[500],
    letterSpacing: 0.6,
  },
  kpiMainAmount: {
    fontSize: 20,
    lineHeight: 26,
    minHeight: 26,
    fontWeight: '900',
    color: colors.slate[900],
    letterSpacing: -0.4,
  },
  kpiMainSub: {
    fontSize: 10,
    color: colors.slate[500],
    marginTop: 2,
  },
  savingsRatePill: {
    backgroundColor: `${colors.income.solid}15`,
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 3,
  },
  savingsRateText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.income.text,
  },
  kpiBottomGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    paddingTop: 12,
    paddingBottom: 12,
  },
  kpiTile: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'flex-start',
  },
  kpiTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 16,
    marginBottom: 4,
  },
  kpiTileDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  kpiTileLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  kpiTileAmount: {
    fontSize: 16,
    lineHeight: 22,
    minHeight: 22,
    fontWeight: '900',
    marginBottom: 6,
  },
  momBadgeRow: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 3,
  },
  momBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  momBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  momLabel: {
    fontSize: 9,
    lineHeight: 12,
    color: '#64748B',
  },
  savingsProgressWrap: {
    paddingTop: 8,
  },
  savingsProgressHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
  },
  savingsProgressLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.slate[500],
  },
  savingsProgressVal: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.slate[800],
  },
  savingsProgressBarTrack: {
    height: 5,
    backgroundColor: colors.slate[100],
    borderRadius: 3,
    overflow: 'hidden',
  },
  savingsProgressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  chartGrid2Col: {
    flexDirection: 'row',
    gap: 12,
  },
  stackCol: {
    flexDirection: 'column',
    gap: 0,
  },
  gridCol: {
    flex: 1,
  },
  netWorthCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.slate[200],
    marginBottom: 12,
  },
  netWorthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  netWorthTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  netWorthTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  netWorthIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.overview.bg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  netWorthLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.overview.text,
    letterSpacing: 0.5,
  },
  netWorthSubtitle: {
    fontSize: 11,
    color: colors.slate[400],
  },
  netWorthBadge: {
    backgroundColor: colors.overview.bg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    flexShrink: 0,
    alignSelf: 'flex-start',
  },
  netWorthBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.overview.text,
  },
  netWorthAmount: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.slate[900],
    letterSpacing: -0.5,
    marginBottom: 10,
  },
  netWorthAmountSmall: {
    fontSize: 21,
  },
  formulaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate[200],
    flexWrap: 'wrap',
    gap: 4,
  },
  formulaItem: {
    alignItems: 'center',
    minWidth: 0,
    flexShrink: 1,
  },
  formulaLabel: {
    fontSize: 9,
    color: colors.slate[400],
    fontWeight: '600',
    marginBottom: 2,
  },
  formulaValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  formulaOperator: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.slate[400],
  },
  breakdownCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.slate[200],
    marginBottom: 14,
  },
  breakdownHeader: {
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.slate[900],
  },
  cardSub: {
    fontSize: 11,
    color: colors.slate[500],
    marginTop: 1,
  },
  barContainer: {
    height: 10,
    flexDirection: 'row',
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: colors.slate[100],
    marginBottom: 14,
  },
  barSegment: {
    height: '100%',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 80,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 9,
    color: colors.slate[400],
    fontWeight: '600',
  },
  legendVal: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate[800],
  },
  khataSectionCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.slate[200],
    marginBottom: 14,
  },
  khataSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  khataHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 190,
  },
  khataHeaderTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  khataHeaderIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: `${colors.brand[500]}15`,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.slate[900],
  },
  sectionSub: {
    fontSize: 11,
    color: colors.slate[500],
    lineHeight: 15,
  },
  viewAllKhataBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: `${colors.brand[500]}12`,
    flexShrink: 0,
    alignSelf: 'flex-start',
  },
  viewAllKhataText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[600],
  },
  emptyKhataBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyKhataTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate[700],
    marginTop: 8,
  },
  emptyKhataSub: {
    fontSize: 11,
    color: colors.slate[400],
    textAlign: 'center',
    marginTop: 2,
  },
  khataList: {
    gap: 4,
  },
  khataItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate[100],
    gap: 8,
  },
  khataItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  khataItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  khataItemIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  khataItemInfo: {
    flex: 1,
    minWidth: 0,
  },
  khataItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate[800],
  },
  khataItemDate: {
    fontSize: 10,
    color: colors.slate[400],
    marginTop: 1,
  },
  khataItemRight: {
    alignItems: 'flex-end',
    gap: 3,
    flexShrink: 0,
  },
  khataItemAmount: {
    fontSize: 13,
    fontWeight: '800',
  },
  khataStatusBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  khataStatusText: {
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  accountsCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.slate[200],
    marginBottom: 14,
  },
  accountsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  accountsHeaderLeft: {
    flex: 1,
    minWidth: 170,
  },
  accountsActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    alignSelf: 'flex-start',
  },
  transferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#0369A1',
  },
  transferBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369A1',
  },
  addAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.brand[600],
  },
  addAccountBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.white,
  },
  accountsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  accountItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    width: '48%',
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  accountItemWide: {
    width: '31.5%',
  },
  accountIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  accountInfo: {
    flex: 1,
    minWidth: 0,
  },
  accountName: {
    fontSize: 11.5,
    lineHeight: 15,
    minHeight: 30,
    fontWeight: '600',
    color: colors.slate[700],
  },
  accountBalance: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.slate[900],
    marginTop: 4,
  },
});
