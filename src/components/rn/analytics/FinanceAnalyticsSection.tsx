import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Rect,
  Line,
  Path,
  Circle,
  Defs,
  LinearGradient,
  Stop,
  Text as SvgText,
  G,
} from 'react-native-svg';
import {
  TrendingUp,
  PiggyBank,
  PieChart as PieIcon,
  BarChart3,
  Calendar,
  Activity,
} from 'lucide-react-native';
import { colors } from '../../../theme/colors';
import { formatRupees } from '../../../lib/currency';
import { Transaction, Category } from '../../../types';
import {
  AnalyticsDateFilterType,
  getAnalyticsDateRange,
  calculateCurveData,
  calculateSavingsTrend,
  calculateDailyCashFlow,
  calculateMonthlyTrends,
  filterTransactionsByDate,
} from '../../../lib/analyticsEngine';
import { ExpenseDonutChart } from '../charts/ExpenseDonutChart';
import { IncomeDonutChart } from '../charts/IncomeDonutChart';
import { CustomDateRangeModal } from './CustomDateRangeModal';

interface FinanceAnalyticsSectionProps {
  transactions: Transaction[];
  categories: Category[];
  availableCashBalance: number;
}

const FINANCE_DATE_FILTERS: { key: AnalyticsDateFilterType; label: string }[] = [
  { key: 'this_week', label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_3_months', label: 'Last 3M' },
  { key: 'last_6_months', label: 'Last 6M' },
  { key: 'last_12_months', label: 'Last 12M' },
  { key: 'custom', label: 'Custom' },
];

export const FinanceAnalyticsSection: React.FC<FinanceAnalyticsSectionProps> = ({
  transactions,
  categories,
  availableCashBalance,
}) => {
  const [containerWidth, setContainerWidth] = useState(340);
  const [activeFilter, setActiveFilter] = useState<AnalyticsDateFilterType>('this_month');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  // Active chart tab
  const [activeTab, setActiveTab] = useState<'compare' | 'trends' | 'breakdown' | 'savings' | 'cashflow'>('compare');

  // Sub-controls
  const [compareGrouping, setCompareGrouping] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [activeTooltipIdx, setActiveTooltipIdx] = useState<number | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - containerWidth) > 4) {
      setContainerWidth(w);
    }
  };

  const chartWidth = Math.max(260, containerWidth - 32);

  // Date range calculation
  const dateRange = useMemo(() => {
    return getAnalyticsDateRange(activeFilter, customStart, customEnd);
  }, [activeFilter, customStart, customEnd]);

  // In-range transactions
  const inRangeTxs = useMemo(() => {
    return filterTransactionsByDate(transactions, dateRange.startDate, dateRange.endDate);
  }, [transactions, dateRange]);

  const totalIncome = useMemo(() => {
    return inRangeTxs.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
  }, [inRangeTxs]);

  const totalExpense = useMemo(() => {
    return inRangeTxs.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
  }, [inRangeTxs]);

  const netSavings = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? Math.max(0, Math.min(100, Math.round((netSavings / totalIncome) * 100))) : 0;

  // Comparison Bar & Curve Data
  const curvePoints = useMemo(() => {
    return calculateCurveData(transactions, dateRange.startDate, dateRange.endDate, compareGrouping);
  }, [transactions, dateRange, compareGrouping]);

  // Savings Trend Data
  const savingsPoints = useMemo(() => {
    return calculateSavingsTrend(transactions, dateRange.startDate, dateRange.endDate, compareGrouping);
  }, [transactions, dateRange, compareGrouping]);

  // Daily Cash Flow Trend Data
  const cashFlowPoints = useMemo(() => {
    return calculateDailyCashFlow(transactions, availableCashBalance, dateRange.startDate, dateRange.endDate);
  }, [transactions, availableCashBalance, dateRange]);

  // Monthly Income & Expense Trends Data (6M & 12M)
  const monthlyData = useMemo(() => {
    return calculateMonthlyTrends(transactions, activeFilter === 'last_12_months' ? 12 : 6);
  }, [transactions, activeFilter]);

  const handleSelectFilter = (filterKey: AnalyticsDateFilterType) => {
    if (filterKey === 'custom') {
      setIsCustomModalOpen(true);
    } else {
      setActiveFilter(filterKey);
      setActiveTooltipIdx(null);
    }
  };

  const handleApplyCustom = (s: string, e: string) => {
    setCustomStart(s);
    setCustomEnd(e);
    setActiveFilter('custom');
    setActiveTooltipIdx(null);
  };

  // Geometry helper for Y-axis labels
  const formatYAxis = (num: number) => {
    if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
    if (num >= 1000) return `₹${(num / 1000).toFixed(0)}k`;
    return `₹${num}`;
  };

  return (
    <View style={styles.card} onLayout={onLayout}>
      {/* 1. Header with Badge & Current Date Range */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.headerIconBox}>
            <Activity size={17} color={colors.income.text} />
          </View>
          <View>
            <Text style={styles.headerTitle}>Finance Analytics</Text>
            <Text style={styles.headerSubtitle}>Income, Expense & Savings Intelligence</Text>
          </View>
        </View>

        <View style={styles.dateBadge}>
          <Calendar size={11} color={colors.slate[600]} />
          <Text style={styles.dateBadgeText}>{dateRange.label}</Text>
        </View>
      </View>

      {/* 2. Scrollable Date Range Filter Bar (Inside Card) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScroll}
        style={styles.filterScrollWrapper}
      >
        {FINANCE_DATE_FILTERS.map((f) => {
          const isActive = activeFilter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterPill, isActive && styles.filterPillActive]}
              onPress={() => handleSelectFilter(f.key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* 3. Executive Mini-KPI Ribbon */}
      <View style={styles.kpiRibbon}>
        <View style={styles.kpiRibbonItem}>
          <Text style={styles.kpiRibbonLabel}>INCOME</Text>
          <Text style={[styles.kpiRibbonVal, { color: colors.income.text }]} numberOfLines={1}>
            {formatRupees(totalIncome)}
          </Text>
        </View>
        <View style={styles.kpiDivider} />
        <View style={styles.kpiRibbonItem}>
          <Text style={styles.kpiRibbonLabel}>EXPENSE</Text>
          <Text style={[styles.kpiRibbonVal, { color: colors.expense.text }]} numberOfLines={1}>
            {formatRupees(totalExpense)}
          </Text>
        </View>
        <View style={styles.kpiDivider} />
        <View style={styles.kpiRibbonItem}>
          <Text style={styles.kpiRibbonLabel}>NET SAVINGS</Text>
          <Text
            style={[
              styles.kpiRibbonVal,
              { color: netSavings >= 0 ? colors.income.text : colors.expense.text },
            ]}
            numberOfLines={1}
          >
            {netSavings >= 0 ? '+' : ''}{formatRupees(netSavings)}
          </Text>
        </View>
        <View style={styles.kpiDivider} />
        <View style={styles.kpiRibbonItem}>
          <Text style={styles.kpiRibbonLabel}>SAVINGS %</Text>
          <Text style={[styles.kpiRibbonVal, { color: colors.brand[700] }]} numberOfLines={1}>
            {savingsRate}%
          </Text>
        </View>
      </View>

      {/* 4. Chart Navigation Tabs (Inside Card) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabBar}
      >
        <TouchableOpacity
          style={[styles.tab, activeTab === 'compare' && styles.tabActive]}
          onPress={() => {
            setActiveTab('compare');
            setActiveTooltipIdx(null);
          }}
          activeOpacity={0.7}
        >
          <BarChart3 size={13} color={activeTab === 'compare' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'compare' && styles.tabTextActive]}>
            Income vs Expense
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'trends' && styles.tabActive]}
          onPress={() => {
            setActiveTab('trends');
            setActiveTooltipIdx(null);
          }}
          activeOpacity={0.7}
        >
          <TrendingUp size={13} color={activeTab === 'trends' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'trends' && styles.tabTextActive]}>
            Monthly Trends
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'breakdown' && styles.tabActive]}
          onPress={() => {
            setActiveTab('breakdown');
            setActiveTooltipIdx(null);
          }}
          activeOpacity={0.7}
        >
          <PieIcon size={13} color={activeTab === 'breakdown' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'breakdown' && styles.tabTextActive]}>
            Categories & Sources
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'savings' && styles.tabActive]}
          onPress={() => {
            setActiveTab('savings');
            setActiveTooltipIdx(null);
          }}
          activeOpacity={0.7}
        >
          <PiggyBank size={13} color={activeTab === 'savings' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'savings' && styles.tabTextActive]}>
            Savings Trend
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'cashflow' && styles.tabActive]}
          onPress={() => {
            setActiveTab('cashflow');
            setActiveTooltipIdx(null);
          }}
          activeOpacity={0.7}
        >
          <Activity size={13} color={activeTab === 'cashflow' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'cashflow' && styles.tabTextActive]}>
            Daily Cash Flow
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* =========================================================================
          TAB 1: INCOME VS EXPENSE (DAILY / WEEKLY / MONTHLY BAR & CURVE)
          ========================================================================= */}
      {activeTab === 'compare' && (
        <View style={styles.chartPanel}>
          {/* Sub Controls: Grouping selector & Legend */}
          <View style={styles.chartControlsRow}>
            <View style={styles.groupingPills}>
              {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.groupPill, compareGrouping === g && styles.groupPillActive]}
                  onPress={() => {
                    setCompareGrouping(g);
                    setActiveTooltipIdx(null);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.groupPillText, compareGrouping === g && styles.groupPillTextActive]}>
                    {g === 'daily' ? 'Daily' : g === 'weekly' ? 'Weekly' : 'Monthly'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.income.solid }]} />
                <Text style={styles.legendText}>Income</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.expense.solid }]} />
                <Text style={styles.legendText}>Expense</Text>
              </View>
            </View>
          </View>

          {/* Interactive Tooltip Banner */}
          {activeTooltipIdx !== null && curvePoints[activeTooltipIdx] && (
            <View style={styles.interactiveTooltipCard}>
              <View style={styles.tooltipHeader}>
                <Text style={styles.tooltipDate}>{curvePoints[activeTooltipIdx].fullDate}</Text>
                <Text
                  style={[
                    styles.tooltipNet,
                    {
                      color:
                        curvePoints[activeTooltipIdx].net >= 0
                          ? colors.income.text
                          : colors.expense.text,
                    },
                  ]}
                >
                  Net: {curvePoints[activeTooltipIdx].net >= 0 ? '+' : ''}
                  {formatRupees(curvePoints[activeTooltipIdx].net)}
                </Text>
              </View>
              <View style={styles.tooltipValuesRow}>
                <Text style={[styles.tooltipVal, { color: colors.income.text }]}>
                  +{formatRupees(curvePoints[activeTooltipIdx].income)}
                </Text>
                <Text style={[styles.tooltipVal, { color: colors.expense.text }]}>
                  -{formatRupees(curvePoints[activeTooltipIdx].expense)}
                </Text>
              </View>
            </View>
          )}

          {/* SVG Grouped Bar Chart */}
          {curvePoints.length === 0 || (totalIncome === 0 && totalExpense === 0) ? (
            <View style={styles.emptyChartBox}>
              <BarChart3 size={32} color={colors.slate[300]} />
              <Text style={styles.emptyChartTitle}>No Transaction Activity</Text>
              <Text style={styles.emptyChartSub}>
                Add income or expense transactions in this date range to visualize the comparison.
              </Text>
            </View>
          ) : (
            (() => {
              const chartHeight = 170;
              const paddingLeft = 38;
              const paddingRight = 12;
              const paddingTop = 16;
              const paddingBottom = 26;
              const innerW = Math.max(100, chartWidth - paddingLeft - paddingRight);
              const innerH = chartHeight - paddingTop - paddingBottom;

              const maxVal = Math.max(
                100,
                ...curvePoints.map((p) => Math.max(p.income, p.expense))
              );

              const colWidth = innerW / curvePoints.length;
              const barWidth = Math.max(4, Math.min(14, (colWidth - 6) / 2));

              return (
                <View style={styles.svgWrapper}>
                  <Svg width={chartWidth} height={chartHeight}>
                    {/* Horizontal Grid lines */}
                    {[0, 0.5, 1].map((ratio, idx) => {
                      const y = paddingTop + innerH * (1 - ratio);
                      const val = Math.round(maxVal * ratio);
                      return (
                        <G key={idx}>
                          <Line
                            x1={paddingLeft}
                            y1={y}
                            x2={paddingLeft + innerW}
                            y2={y}
                            stroke={colors.slate[200]}
                            strokeDasharray={ratio === 0 ? undefined : '3,3'}
                            strokeWidth={1}
                          />
                          <SvgText
                            x={paddingLeft - 6}
                            y={y + 3}
                            fontSize="9"
                            fill={colors.slate[400]}
                            textAnchor="end"
                            fontWeight="600"
                          >
                            {formatYAxis(val)}
                          </SvgText>
                        </G>
                      );
                    })}

                    {/* Bars */}
                    {curvePoints.map((item, idx) => {
                      const groupX = paddingLeft + idx * colWidth;
                      const centerX = groupX + colWidth / 2;

                      const incH = maxVal > 0 ? (item.income / maxVal) * innerH : 0;
                      const expH = maxVal > 0 ? (item.expense / maxVal) * innerH : 0;

                      const incX = centerX - barWidth - 1;
                      const incY = paddingTop + innerH - incH;
                      const expX = centerX + 1;
                      const expY = paddingTop + innerH - expH;

                      const isSelected = activeTooltipIdx === idx;

                      return (
                        <G key={idx} onPress={() => setActiveTooltipIdx(isSelected ? null : idx)}>
                          {/* Selection indicator band */}
                          {isSelected && (
                            <Rect
                              x={groupX}
                              y={paddingTop}
                              width={colWidth}
                              height={innerH}
                              fill={`${colors.brand[500]}10`}
                              rx={4}
                            />
                          )}

                          {/* Income Bar (Green) */}
                          <Rect
                            x={incX}
                            y={incY}
                            width={barWidth}
                            height={Math.max(1, incH)}
                            fill={colors.income.solid}
                            rx={2}
                          />

                          {/* Expense Bar (Rose) */}
                          <Rect
                            x={expX}
                            y={expY}
                            width={barWidth}
                            height={Math.max(1, expH)}
                            fill={colors.expense.solid}
                            rx={2}
                          />

                          {/* X-axis label (Sample if many) */}
                          {(curvePoints.length <= 10 || idx % Math.ceil(curvePoints.length / 7) === 0) && (
                            <SvgText
                              x={centerX}
                              y={chartHeight - 6}
                              fontSize="8"
                              fill={isSelected ? colors.brand[700] : colors.slate[500]}
                              fontWeight={isSelected ? '700' : '500'}
                              textAnchor="middle"
                            >
                              {item.label}
                            </SvgText>
                          )}
                        </G>
                      );
                    })}
                  </Svg>
                  <Text style={styles.chartTip}>Tap any bar to view exact amount and breakdown</Text>
                </View>
              );
            })()
          )}
        </View>
      )}

      {/* =========================================================================
          TAB 2: MONTHLY TRENDS (MONTHLY INCOME TREND & EXPENSE TREND)
          ========================================================================= */}
      {activeTab === 'trends' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Calendar Month Performance</Text>
            <Text style={styles.chartSectionSub}>
              Trajectory across the last {monthlyData.length} months
            </Text>
          </View>

          {/* Monthly Comparison Bars */}
          {(() => {
            const chartH = 170;
            const padL = 38;
            const padR = 12;
            const padT = 16;
            const padB = 26;
            const innerW = Math.max(100, chartWidth - padL - padR);
            const innerH = chartH - padT - padB;

            const maxM = Math.max(100, ...monthlyData.map((m) => Math.max(m.income, m.expense)));
            const colW = innerW / monthlyData.length;
            const barW = Math.max(6, Math.min(16, (colW - 8) / 2));

            return (
              <View style={styles.svgWrapper}>
                <Svg width={chartWidth} height={chartH}>
                  {[0, 0.5, 1].map((r, idx) => {
                    const y = padT + innerH * (1 - r);
                    return (
                      <G key={idx}>
                        <Line
                          x1={padL}
                          y1={y}
                          x2={padL + innerW}
                          y2={y}
                          stroke={colors.slate[200]}
                          strokeDasharray={r === 0 ? undefined : '3,3'}
                          strokeWidth={1}
                        />
                        <SvgText
                          x={padL - 6}
                          y={y + 3}
                          fontSize="9"
                          fill={colors.slate[400]}
                          textAnchor="end"
                          fontWeight="600"
                        >
                          {formatYAxis(Math.round(maxM * r))}
                        </SvgText>
                      </G>
                    );
                  })}

                  {monthlyData.map((m, idx) => {
                    const groupX = padL + idx * colW;
                    const cX = groupX + colW / 2;
                    const incH = maxM > 0 ? (m.income / maxM) * innerH : 0;
                    const expH = maxM > 0 ? (m.expense / maxM) * innerH : 0;

                    return (
                      <G key={m.monthKey}>
                        <Rect
                          x={cX - barW - 1}
                          y={padT + innerH - incH}
                          width={barW}
                          height={Math.max(1, incH)}
                          fill={colors.income.solid}
                          rx={3}
                        />
                        <Rect
                          x={cX + 1}
                          y={padT + innerH - expH}
                          width={barW}
                          height={Math.max(1, expH)}
                          fill={colors.expense.solid}
                          rx={3}
                        />
                        <SvgText
                          x={cX}
                          y={chartH - 6}
                          fontSize="9"
                          fill={m.isCurrentMonth ? colors.brand[700] : colors.slate[500]}
                          fontWeight={m.isCurrentMonth ? '700' : '500'}
                          textAnchor="middle"
                        >
                          {m.label}
                        </SvgText>
                      </G>
                    );
                  })}
                </Svg>
              </View>
            );
          })()}

          {/* Monthly Summary Cards Grid */}
          <View style={styles.monthlySummaryGrid}>
            {monthlyData.slice(-3).map((m) => (
              <View key={m.monthKey} style={styles.monthlyTile}>
                <Text style={styles.monthlyTileLabel}>{m.label} {m.year}</Text>
                <Text style={[styles.monthlyTileAmount, { color: colors.income.text }]}>
                  +{formatRupees(m.income)}
                </Text>
                <Text style={[styles.monthlyTileAmount, { color: colors.expense.text }]}>
                  -{formatRupees(m.expense)}
                </Text>
                <View
                  style={[
                    styles.monthlySavingsPill,
                    { backgroundColor: m.savings >= 0 ? `${colors.income.solid}15` : `${colors.expense.solid}15` },
                  ]}
                >
                  <Text
                    style={[
                      styles.monthlySavingsText,
                      { color: m.savings >= 0 ? colors.income.text : colors.expense.text },
                    ]}
                  >
                    Net: {m.savings >= 0 ? '+' : ''}{formatRupees(m.savings)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* =========================================================================
          TAB 3: CATEGORIES & SOURCES (EXPENSE & INCOME DONUTS)
          ========================================================================= */}
      {activeTab === 'breakdown' && (
        <View style={styles.chartPanel}>
          {/* Dual Donut View */}
          <View style={styles.donutStack}>
            <View style={styles.donutBox}>
              <ExpenseDonutChart
                transactions={transactions}
                categories={categories}
                startDate={dateRange.startDate}
                endDate={dateRange.endDate}
              />
            </View>

            <View style={[styles.donutBox, { marginTop: 16 }]}>
              <IncomeDonutChart
                transactions={transactions}
                categories={categories}
                startDate={dateRange.startDate}
                endDate={dateRange.endDate}
              />
            </View>
          </View>
        </View>
      )}

      {/* =========================================================================
          TAB 4: SAVINGS TREND (INCOME MINUS EXPENSE)
          ========================================================================= */}
      {activeTab === 'savings' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Net Savings Trajectory</Text>
            <Text style={styles.chartSectionSub}>
              Surplus (Emerald Green) vs Deficit (Rose Red) per period
            </Text>
          </View>

          {/* Savings Metric Header */}
          <View style={styles.savingsHeroCard}>
            <View>
              <Text style={styles.savingsHeroLabel}>PERIOD NET SAVINGS</Text>
              <Text
                style={[
                  styles.savingsHeroAmount,
                  { color: netSavings >= 0 ? colors.income.text : colors.expense.text },
                ]}
              >
                {netSavings >= 0 ? '+' : ''}{formatRupees(netSavings)}
              </Text>
            </View>
            <View
              style={[
                styles.savingsHeroBadge,
                { backgroundColor: netSavings >= 0 ? colors.income.bg : colors.expense.bg },
              ]}
            >
              <Text
                style={[
                  styles.savingsHeroBadgeText,
                  { color: netSavings >= 0 ? colors.income.text : colors.expense.text },
                ]}
              >
                {savingsRate}% Saved
              </Text>
            </View>
          </View>

          {/* Savings Bars Chart */}
          {(() => {
            const chartH = 160;
            const padL = 40;
            const padR = 12;
            const padT = 16;
            const padB = 26;
            const innerW = Math.max(100, chartWidth - padL - padR);
            const innerH = chartH - padT - padB;

            const maxAbs = Math.max(100, ...savingsPoints.map((p) => Math.abs(p.savings)));
            const baselineY = padT + innerH / 2;
            const colW = innerW / savingsPoints.length;
            const barW = Math.max(5, Math.min(16, colW * 0.55));

            return (
              <View style={styles.svgWrapper}>
                <Svg width={chartWidth} height={chartH}>
                  {/* Zero Baseline */}
                  <Line
                    x1={padL}
                    y1={baselineY}
                    x2={padL + innerW}
                    y2={baselineY}
                    stroke={colors.slate[400]}
                    strokeWidth={1.5}
                  />

                  {/* Y Axis Zero text */}
                  <SvgText
                    x={padL - 6}
                    y={baselineY + 3}
                    fontSize="9"
                    fill={colors.slate[500]}
                    textAnchor="end"
                    fontWeight="600"
                  >
                    ₹0
                  </SvgText>

                  {/* Top and Bottom reference lines */}
                  <Line
                    x1={padL}
                    y1={padT}
                    x2={padL + innerW}
                    y2={padT}
                    stroke={colors.slate[200]}
                    strokeDasharray="3,3"
                    strokeWidth={1}
                  />
                  <SvgText
                    x={padL - 6}
                    y={padT + 4}
                    fontSize="8"
                    fill={colors.income.text}
                    textAnchor="end"
                    fontWeight="600"
                  >
                    +{formatYAxis(maxAbs)}
                  </SvgText>

                  <Line
                    x1={padL}
                    y1={padT + innerH}
                    x2={padL + innerW}
                    y2={padT + innerH}
                    stroke={colors.slate[200]}
                    strokeDasharray="3,3"
                    strokeWidth={1}
                  />
                  <SvgText
                    x={padL - 6}
                    y={padT + innerH + 4}
                    fontSize="8"
                    fill={colors.expense.text}
                    textAnchor="end"
                    fontWeight="600"
                  >
                    -{formatYAxis(maxAbs)}
                  </SvgText>

                  {/* Savings Bars */}
                  {savingsPoints.map((item, idx) => {
                    const cX = padL + idx * colW + colW / 2;
                    const h = maxAbs > 0 ? (Math.abs(item.savings) / maxAbs) * (innerH / 2) : 0;
                    const isPositive = item.savings >= 0;
                    const barY = isPositive ? baselineY - h : baselineY;

                    return (
                      <G key={idx}>
                        <Rect
                          x={cX - barW / 2}
                          y={barY}
                          width={barW}
                          height={Math.max(1, h)}
                          fill={isPositive ? colors.income.solid : colors.expense.solid}
                          rx={2}
                        />
                        {(savingsPoints.length <= 10 || idx % Math.ceil(savingsPoints.length / 7) === 0) && (
                          <SvgText
                            x={cX}
                            y={chartH - 6}
                            fontSize="8"
                            fill={colors.slate[500]}
                            textAnchor="middle"
                          >
                            {item.label}
                          </SvgText>
                        )}
                      </G>
                    );
                  })}
                </Svg>
              </View>
            );
          })()}
        </View>
      )}

      {/* =========================================================================
          TAB 5: DAILY CASH FLOW TREND (CONTINUOUS RUNNING BALANCE)
          ========================================================================= */}
      {activeTab === 'cashflow' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Daily Cash Flow Movement</Text>
            <Text style={styles.chartSectionSub}>
              Cumulative liquid cash balance progression over the period
            </Text>
          </View>

          {/* Balance Curve Chart */}
          {(() => {
            const chartH = 170;
            const padL = 42;
            const padR = 14;
            const padT = 16;
            const padB = 26;
            const innerW = Math.max(100, chartWidth - padL - padR);
            const innerH = chartH - padT - padB;

            const balances = cashFlowPoints.map((p) => p.runningBalance);
            const minB = Math.min(0, ...balances);
            const maxB = Math.max(100, ...balances);
            const range = maxB - minB || 1;

            const stepX = innerW / Math.max(1, cashFlowPoints.length - 1);

            const coords = cashFlowPoints.map((p, i) => {
              const x = padL + i * stepX;
              const y = padT + innerH - ((p.runningBalance - minB) / range) * innerH;
              return { x, y, ...p };
            });

            // Smooth Bezier line
            let pathD = '';
            if (coords.length > 0) {
              pathD = `M ${coords[0].x} ${coords[0].y}`;
              for (let i = 1; i < coords.length; i++) {
                const prev = coords[i - 1];
                const curr = coords[i];
                const cpX = prev.x + (curr.x - prev.x) / 2;
                pathD += ` C ${cpX} ${prev.y}, ${cpX} ${curr.y}, ${curr.x} ${curr.y}`;
              }
            }

            const areaD = coords.length > 0
              ? `${pathD} L ${coords[coords.length - 1].x} ${padT + innerH} L ${coords[0].x} ${padT + innerH} Z`
              : '';

            return (
              <View style={styles.svgWrapper}>
                <Svg width={chartWidth} height={chartH}>
                  <Defs>
                    <LinearGradient id="cashflowGrad" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={colors.income.solid} stopOpacity="0.25" />
                      <Stop offset="1" stopColor={colors.income.solid} stopOpacity="0.0" />
                    </LinearGradient>
                  </Defs>

                  {/* Grid Lines */}
                  {[0, 0.5, 1].map((r, idx) => {
                    const y = padT + innerH * (1 - r);
                    const val = Math.round(minB + range * r);
                    return (
                      <G key={idx}>
                        <Line
                          x1={padL}
                          y1={y}
                          x2={padL + innerW}
                          y2={y}
                          stroke={colors.slate[200]}
                          strokeDasharray={r === 0 ? undefined : '3,3'}
                          strokeWidth={1}
                        />
                        <SvgText
                          x={padL - 6}
                          y={y + 3}
                          fontSize="9"
                          fill={colors.slate[400]}
                          textAnchor="end"
                          fontWeight="600"
                        >
                          {formatYAxis(val)}
                        </SvgText>
                      </G>
                    );
                  })}

                  {/* Area fill */}
                  {areaD ? <Path d={areaD} fill="url(#cashflowGrad)" /> : null}

                  {/* Curve stroke */}
                  {pathD ? (
                    <Path
                      d={pathD}
                      fill="none"
                      stroke={colors.income.solid}
                      strokeWidth={2.4}
                    />
                  ) : null}

                  {/* Highlight Points */}
                  {coords.map((c, i) => {
                    const isEdge = i === 0 || i === coords.length - 1;
                    if (!isEdge && coords.length > 15) return null;
                    return (
                      <Circle
                        key={i}
                        cx={c.x}
                        cy={c.y}
                        r={isEdge ? 3.5 : 2.5}
                        fill={colors.white}
                        stroke={colors.income.solid}
                        strokeWidth={2}
                      />
                    );
                  })}
                </Svg>
              </View>
            );
          })()}

          {/* Cash Flow Summary Metrics */}
          <View style={styles.cashFlowMetaGrid}>
            <View style={styles.metaBox}>
              <Text style={styles.metaLabel}>Current Liquid Cash</Text>
              <Text style={[styles.metaVal, { color: colors.income.text }]}>
                {formatRupees(availableCashBalance)}
              </Text>
            </View>
            <View style={styles.metaBox}>
              <Text style={styles.metaLabel}>Range Inflow</Text>
              <Text style={[styles.metaVal, { color: colors.income.text }]}>
                +{formatRupees(totalIncome)}
              </Text>
            </View>
            <View style={styles.metaBox}>
              <Text style={styles.metaLabel}>Range Outflow</Text>
              <Text style={[styles.metaVal, { color: colors.expense.text }]}>
                -{formatRupees(totalExpense)}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Custom Date Range Picker Modal */}
      <CustomDateRangeModal
        visible={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        initialStartDate={dateRange.startDate}
        initialEndDate={dateRange.endDate}
        onApply={handleApplyCustom}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.slate[200],
    padding: 16,
    marginBottom: 16,
    shadowColor: colors.slate[900],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: `${colors.income.solid}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.slate[900],
  },
  headerSubtitle: {
    fontSize: 11,
    color: colors.slate[500],
    fontWeight: '500',
  },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.slate[100],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dateBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate[700],
  },
  filterScrollWrapper: {
    marginBottom: 12,
  },
  filterScroll: {
    gap: 6,
    paddingVertical: 2,
  },
  filterPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: colors.slate[100],
    borderWidth: 1,
    borderColor: 'transparent',
  },
  filterPillActive: {
    backgroundColor: `${colors.brand[600]}15`,
    borderColor: colors.brand[600],
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.slate[600],
  },
  filterPillTextActive: {
    color: colors.brand[700],
    fontWeight: '700',
  },
  kpiRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.slate[50],
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.slate[100],
  },
  kpiRibbonItem: {
    flex: 1,
    alignItems: 'center',
  },
  kpiDivider: {
    width: 1,
    height: 22,
    backgroundColor: colors.slate[200],
  },
  kpiRibbonLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.slate[500],
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  kpiRibbonVal: {
    fontSize: 12,
    fontWeight: '800',
  },
  tabBar: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: colors.slate[50],
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  tabActive: {
    backgroundColor: colors.white,
    borderColor: colors.brand[600],
    shadowColor: colors.brand[600],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 1,
  },
  tabText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.slate[600],
  },
  tabTextActive: {
    color: colors.brand[700],
    fontWeight: '700',
  },
  chartPanel: {
    paddingTop: 4,
  },
  chartControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  groupingPills: {
    flexDirection: 'row',
    gap: 4,
  },
  groupPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.slate[100],
  },
  groupPillActive: {
    backgroundColor: colors.slate[800],
  },
  groupPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate[600],
  },
  groupPillTextActive: {
    color: colors.white,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate[600],
  },
  interactiveTooltipCard: {
    backgroundColor: colors.slate[900],
    padding: 10,
    borderRadius: 10,
    marginBottom: 8,
  },
  tooltipHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  tooltipDate: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.white,
  },
  tooltipNet: {
    fontSize: 11,
    fontWeight: '700',
  },
  tooltipValuesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tooltipVal: {
    fontSize: 12,
    fontWeight: '800',
  },
  svgWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartTip: {
    fontSize: 10,
    color: colors.slate[400],
    textAlign: 'center',
    marginTop: 6,
  },
  subHeader: {
    marginBottom: 10,
  },
  chartSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate[900],
  },
  chartSectionSub: {
    fontSize: 11,
    color: colors.slate[500],
  },
  monthlySummaryGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  monthlyTile: {
    flex: 1,
    backgroundColor: colors.slate[50],
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.slate[100],
  },
  monthlyTileLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate[800],
    marginBottom: 4,
  },
  monthlyTileAmount: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  monthlySavingsPill: {
    marginTop: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  monthlySavingsText: {
    fontSize: 9,
    fontWeight: '700',
  },
  donutStack: {
    width: '100%',
  },
  donutBox: {
    width: '100%',
  },
  savingsHeroCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.slate[50],
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.slate[100],
  },
  savingsHeroLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.slate[500],
    letterSpacing: 0.5,
  },
  savingsHeroAmount: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  savingsHeroBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  savingsHeroBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cashFlowMetaGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  metaBox: {
    flex: 1,
    backgroundColor: colors.slate[50],
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.slate[100],
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.slate[500],
    marginBottom: 2,
  },
  metaVal: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyChartBox: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyChartTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate[700],
    marginTop: 8,
  },
  emptyChartSub: {
    fontSize: 11,
    color: colors.slate[500],
    textAlign: 'center',
    maxWidth: 240,
    marginTop: 4,
  },
});
