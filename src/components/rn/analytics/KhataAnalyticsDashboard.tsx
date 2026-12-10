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
  HandCoins,
  Calendar,
  AlertTriangle,
  Scale,
  Users,
  CheckCircle2,
  TrendingUp,
  Activity,
} from 'lucide-react-native';
import { colors } from '../../../theme/colors';
import { formatRupees } from '../../../lib/currency';
import { CreditDebtRecord, Person } from '../../../types';
import {
  AnalyticsDateFilterType,
  getAnalyticsDateRange,
  calculateKhataAnalytics,
  calculateKhataMonthlyTrends,
  calculateKhataBalanceTrend,
} from '../../../lib/analyticsEngine';
import { CustomDateRangeModal } from './CustomDateRangeModal';

interface KhataAnalyticsDashboardProps {
  creditDebtRecords: CreditDebtRecord[];
  people: Person[];
  totalReceivable: number;
  totalPayable: number;
}

const KHATA_DATE_FILTERS: { key: AnalyticsDateFilterType; label: string }[] = [
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_3_months', label: 'Last 3M' },
  { key: 'last_6_months', label: 'Last 6M' },
  { key: 'last_12_months', label: 'Last 12M' },
  { key: 'this_year', label: 'This Year' },
  { key: 'custom', label: 'Custom' },
];

export const KhataAnalyticsDashboard: React.FC<KhataAnalyticsDashboardProps> = ({
  creditDebtRecords,
  people,
}) => {
  const [containerWidth, setContainerWidth] = useState(340);
  const [activeFilter, setActiveFilter] = useState<AnalyticsDateFilterType>('this_year');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  // Active chart tab
  const [activeTab, setActiveTab] = useState<
    'position' | 'monthly' | 'trend' | 'settled' | 'persons' | 'overdue'
  >('position');

  const [activeMonthlyIdx, setActiveMonthlyIdx] = useState<number | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - containerWidth) > 4) {
      setContainerWidth(w);
    }
  };

  const chartWidth = Math.max(260, containerWidth - 32);
  const isCompactGrid = containerWidth < 410;

  // Date range calculation
  const dateRange = useMemo(() => {
    return getAnalyticsDateRange(activeFilter, customStart, customEnd);
  }, [activeFilter, customStart, customEnd]);

  // Khata Analytics Data
  const analyticsData = useMemo(() => {
    return calculateKhataAnalytics(creditDebtRecords, people, dateRange.startDate, dateRange.endDate);
  }, [creditDebtRecords, people, dateRange]);

  // Monthly trends (6 or 12 months)
  const monthlyTrends = useMemo(() => {
    return calculateKhataMonthlyTrends(creditDebtRecords, activeFilter === 'last_12_months' ? 12 : 6);
  }, [creditDebtRecords, activeFilter]);

  // Balance trend
  const balanceTrend = useMemo(() => {
    return calculateKhataBalanceTrend(creditDebtRecords, dateRange.startDate, dateRange.endDate);
  }, [creditDebtRecords, dateRange]);

  const handleSelectFilter = (filterKey: AnalyticsDateFilterType) => {
    if (filterKey === 'custom') {
      setIsCustomModalOpen(true);
    } else {
      setActiveFilter(filterKey);
      setActiveMonthlyIdx(null);
    }
  };

  const handleApplyCustom = (s: string, e: string) => {
    setCustomStart(s);
    setCustomEnd(e);
    setActiveFilter('custom');
    setActiveMonthlyIdx(null);
  };

  const formatYAxis = (num: number) => {
    if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
    if (num >= 1000) return `₹${(num / 1000).toFixed(0)}k`;
    return `₹${num}`;
  };

  // Position ratios
  const totalOutstanding = analyticsData.pendingReceivable + analyticsData.pendingPayable || 1;
  const recPct = Math.round((analyticsData.pendingReceivable / totalOutstanding) * 100);
  const payPct = 100 - recPct;

  return (
    <View style={styles.card} onLayout={onLayout}>
      {/* 1. Header with Badge & Range */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.headerIconBox}>
            <HandCoins size={17} color={colors.receivable.text} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Khata Analytics
            </Text>
            <Text style={styles.headerSubtitle}>
              Lending, Borrowing & Recovery Intelligence
            </Text>
          </View>
        </View>

        <View style={styles.dateBadge}>
          <Calendar size={11} color={colors.slate[600]} />
          <Text style={styles.dateBadgeText} numberOfLines={1}>
            {dateRange.label}
          </Text>
        </View>
      </View>

      {/* 2. Scrollable Date Range Filter Bar (Inside Card) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScroll}
        style={styles.filterScrollWrapper}
      >
        {KHATA_DATE_FILTERS.map((f) => {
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

      {/* 3. Executive Mini-KPI Summary (2x2 Grid on Mobile, 4-Col Ribbon on Wide) */}
      {isCompactGrid ? (
        <View style={styles.kpiGridCard}>
          <View style={styles.kpiGridRow}>
            <View style={styles.kpiGridCell}>
              <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                RECEIVABLE
              </Text>
              <Text
                style={[styles.kpiRibbonVal, { color: colors.receivable.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {formatRupees(analyticsData.pendingReceivable)}
              </Text>
            </View>
            <View style={styles.kpiGridVertDivider} />
            <View style={styles.kpiGridCell}>
              <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                PAYABLE
              </Text>
              <Text
                style={[styles.kpiRibbonVal, { color: colors.payable.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {formatRupees(analyticsData.pendingPayable)}
              </Text>
            </View>
          </View>

          <View style={styles.kpiGridHorizDivider} />

          <View style={styles.kpiGridRow}>
            <View style={styles.kpiGridCell}>
              <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                NET POSITION
              </Text>
              <Text
                style={[
                  styles.kpiRibbonVal,
                  { color: analyticsData.netPosition >= 0 ? colors.income.text : colors.expense.text },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {analyticsData.netPosition >= 0 ? '+' : ''}
                {formatRupees(analyticsData.netPosition)}
              </Text>
            </View>
            <View style={styles.kpiGridVertDivider} />
            <View style={styles.kpiGridCell}>
              <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                RECOVERY RATE
              </Text>
              <Text
                style={[styles.kpiRibbonVal, { color: colors.income.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {analyticsData.recoveryRate}%
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.kpiRibbon}>
          <View style={styles.kpiRibbonItem}>
            <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              RECEIVABLE
            </Text>
            <Text
              style={[styles.kpiRibbonVal, { color: colors.receivable.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatRupees(analyticsData.pendingReceivable)}
            </Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiRibbonItem}>
            <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              PAYABLE
            </Text>
            <Text
              style={[styles.kpiRibbonVal, { color: colors.payable.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatRupees(analyticsData.pendingPayable)}
            </Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiRibbonItem}>
            <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              NET POSITION
            </Text>
            <Text
              style={[
                styles.kpiRibbonVal,
                { color: analyticsData.netPosition >= 0 ? colors.income.text : colors.expense.text },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {analyticsData.netPosition >= 0 ? '+' : ''}
              {formatRupees(analyticsData.netPosition)}
            </Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiRibbonItem}>
            <Text style={styles.kpiRibbonLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              RECOVERY RATE
            </Text>
            <Text
              style={[styles.kpiRibbonVal, { color: colors.income.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {analyticsData.recoveryRate}%
            </Text>
          </View>
        </View>
      )}

      {/* 4. Chart Navigation Tabs (Inside Card) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabBar}
      >
        <TouchableOpacity
          style={[styles.tab, activeTab === 'position' && styles.tabActive]}
          onPress={() => setActiveTab('position')}
          activeOpacity={0.7}
        >
          <Scale size={13} color={activeTab === 'position' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'position' && styles.tabTextActive]}>
            Position & Overview
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'monthly' && styles.tabActive]}
          onPress={() => setActiveTab('monthly')}
          activeOpacity={0.7}
        >
          <Activity size={13} color={activeTab === 'monthly' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'monthly' && styles.tabTextActive]}>
            Monthly Activity
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'trend' && styles.tabActive]}
          onPress={() => setActiveTab('trend')}
          activeOpacity={0.7}
        >
          <TrendingUp size={13} color={activeTab === 'trend' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'trend' && styles.tabTextActive]}>
            Balance Trajectory
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'settled' && styles.tabActive]}
          onPress={() => setActiveTab('settled')}
          activeOpacity={0.7}
        >
          <CheckCircle2 size={13} color={activeTab === 'settled' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'settled' && styles.tabTextActive]}>
            Pending vs Settled
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'persons' && styles.tabActive]}
          onPress={() => setActiveTab('persons')}
          activeOpacity={0.7}
        >
          <Users size={13} color={activeTab === 'persons' ? colors.brand[700] : colors.slate[500]} />
          <Text style={[styles.tabText, activeTab === 'persons' && styles.tabTextActive]}>
            Person Breakdown
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'overdue' && styles.tabActive]}
          onPress={() => setActiveTab('overdue')}
          activeOpacity={0.7}
        >
          <AlertTriangle
            size={13}
            color={analyticsData.overdueCount > 0 ? colors.expense.solid : activeTab === 'overdue' ? colors.brand[700] : colors.slate[500]}
          />
          <Text
            style={[
              styles.tabText,
              activeTab === 'overdue' && styles.tabTextActive,
              analyticsData.overdueCount > 0 && { color: colors.expense.text },
            ]}
          >
            Overdue ({analyticsData.overdueCount})
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* =========================================================================
          TAB 1: POSITION & OVERVIEW
          ========================================================================= */}
      {activeTab === 'position' && (
        <View style={styles.chartPanel}>
          {/* A. Total Receivable vs Total Payable Ratio Bar */}
          <View style={styles.subCard}>
            <View style={styles.subCardHeader}>
              <Text style={styles.subCardTitle}>Total Receivable vs Total Payable</Text>
              <Text style={styles.subCardSubtitle}>Pending Volume Distribution</Text>
            </View>

            {/* Proportional Split Bar */}
            <View style={styles.splitBarWrapper}>
              <View
                style={[
                  styles.splitBarSegment,
                  {
                    width: `${Math.max(4, Math.min(96, recPct))}%`,
                    backgroundColor: colors.receivable.solid,
                  },
                ]}
              />
              <View
                style={[
                  styles.splitBarSegment,
                  {
                    width: `${Math.max(4, Math.min(96, payPct))}%`,
                    backgroundColor: colors.payable.solid,
                  },
                ]}
              />
            </View>

            {/* Legend & Amounts */}
            <View style={styles.legendDualRow}>
              <View style={styles.legendDualCol}>
                <View style={styles.legendDualTag}>
                  <View style={[styles.legendDot, { backgroundColor: colors.receivable.solid }]} />
                  <Text style={styles.legendDualLabel}>Receivable ({recPct}%)</Text>
                </View>
                <Text style={[styles.legendDualAmount, { color: colors.receivable.text }]}>
                  {formatRupees(analyticsData.pendingReceivable)}
                </Text>
              </View>

              <View style={styles.legendDualDivider} />

              <View style={styles.legendDualCol}>
                <View style={styles.legendDualTag}>
                  <View style={[styles.legendDot, { backgroundColor: colors.payable.solid }]} />
                  <Text style={styles.legendDualLabel}>Payable ({payPct}%)</Text>
                </View>
                <Text style={[styles.legendDualAmount, { color: colors.payable.text }]}>
                  {formatRupees(analyticsData.pendingPayable)}
                </Text>
              </View>
            </View>

            {/* Net Position Pill */}
            <View
              style={[
                styles.netPositionPill,
                {
                  backgroundColor:
                    analyticsData.netPosition >= 0 ? colors.income.bg : colors.expense.bg,
                },
              ]}
            >
              <Text
                style={[
                  styles.netPositionText,
                  { color: analyticsData.netPosition >= 0 ? colors.income.text : colors.expense.text },
                ]}
              >
                {analyticsData.netPosition >= 0
                  ? `Net Asset: Others owe you ${formatRupees(analyticsData.netPosition)} more than you owe`
                  : `Net Liability: You owe others ${formatRupees(Math.abs(analyticsData.netPosition))} more than you are owed`}
              </Text>
            </View>
          </View>

          {/* B. Money Lent vs Money Received Card */}
          <View style={[styles.subCard, { marginTop: 12 }]}>
            <View style={styles.subCardHeader}>
              <Text style={styles.subCardTitle}>Money Lent vs Money Received</Text>
              <Text style={styles.subCardSubtitle}>Credit Collection & Recovery Performance</Text>
            </View>

            <View style={styles.recoveryMetricRow}>
              <View>
                <Text style={styles.recoveryRateText}>{analyticsData.recoveryRate}%</Text>
                <Text style={styles.recoveryRateSub}>Collected so far</Text>
              </View>
              <View style={styles.recoveryAmountsRight}>
                <Text style={styles.recoveryStatLine}>
                  Total Lent: <Text style={{ fontWeight: '700' }}>{formatRupees(analyticsData.totalLent)}</Text>
                </Text>
                <Text style={styles.recoveryStatLine}>
                  Received: <Text style={{ fontWeight: '700', color: colors.income.text }}>{formatRupees(analyticsData.totalReceived)}</Text>
                </Text>
                <Text style={styles.recoveryStatLine}>
                  Pending: <Text style={{ fontWeight: '700', color: colors.receivable.text }}>{formatRupees(analyticsData.pendingReceivable)}</Text>
                </Text>
              </View>
            </View>

            <View style={styles.progressBarBg}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.min(100, Math.max(2, analyticsData.recoveryRate))}%`,
                    backgroundColor: colors.receivable.solid,
                  },
                ]}
              />
            </View>
          </View>

          {/* C. Money Borrowed vs Money Repaid Card */}
          <View style={[styles.subCard, { marginTop: 12 }]}>
            <View style={styles.subCardHeader}>
              <Text style={styles.subCardTitle}>Money Borrowed vs Money Repaid</Text>
              <Text style={styles.subCardSubtitle}>Debt Settlement Performance</Text>
            </View>

            <View style={styles.recoveryMetricRow}>
              <View>
                <Text style={styles.recoveryRateText}>{analyticsData.repaymentRate}%</Text>
                <Text style={styles.recoveryRateSub}>Repaid so far</Text>
              </View>
              <View style={styles.recoveryAmountsRight}>
                <Text style={styles.recoveryStatLine}>
                  Total Borrowed: <Text style={{ fontWeight: '700' }}>{formatRupees(analyticsData.totalBorrowed)}</Text>
                </Text>
                <Text style={styles.recoveryStatLine}>
                  Repaid: <Text style={{ fontWeight: '700', color: colors.income.text }}>{formatRupees(analyticsData.totalRepaid)}</Text>
                </Text>
                <Text style={styles.recoveryStatLine}>
                  Remaining: <Text style={{ fontWeight: '700', color: colors.payable.text }}>{formatRupees(analyticsData.pendingPayable)}</Text>
                </Text>
              </View>
            </View>

            <View style={styles.progressBarBg}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.min(100, Math.max(2, analyticsData.repaymentRate))}%`,
                    backgroundColor: colors.payable.solid,
                  },
                ]}
              />
            </View>
          </View>
        </View>
      )}

      {/* =========================================================================
          TAB 2: MONTHLY LENDING & BORROWING TREND
          ========================================================================= */}
      {activeTab === 'monthly' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Monthly Credit vs Debt Activity</Text>
            <Text style={styles.chartSectionSub}>
              Lending (Credit) vs Borrowing (Debt) volume across calendar months
            </Text>
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.receivable.solid }]} />
              <Text style={styles.legendText}>Lent (Credit)</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.payable.solid }]} />
              <Text style={styles.legendText}>Borrowed (Debt)</Text>
            </View>
          </View>

          {/* Interactive Tooltip Card */}
          {activeMonthlyIdx !== null && monthlyTrends[activeMonthlyIdx] && (
            <View style={styles.interactiveTooltipCard}>
              <Text style={styles.tooltipDate}>{monthlyTrends[activeMonthlyIdx].label} Activity</Text>
              <View style={styles.tooltipValuesRow}>
                <Text style={[styles.tooltipVal, { color: colors.receivable.text }]}>
                  Lent: {formatRupees(monthlyTrends[activeMonthlyIdx].creditLent)} (Recv: {formatRupees(monthlyTrends[activeMonthlyIdx].creditReceived)})
                </Text>
                <Text style={[styles.tooltipVal, { color: colors.payable.text }]}>
                  Borrowed: {formatRupees(monthlyTrends[activeMonthlyIdx].debtBorrowed)} (Repaid: {formatRupees(monthlyTrends[activeMonthlyIdx].debtRepaid)})
                </Text>
              </View>
            </View>
          )}

          {/* Monthly Grouped Bar Chart */}
          {(() => {
            const chartH = 170;
            const padL = 38;
            const padR = 12;
            const padT = 16;
            const padB = 26;
            const innerW = Math.max(100, chartWidth - padL - padR);
            const innerH = chartH - padT - padB;

            const maxVal = Math.max(
              100,
              ...monthlyTrends.map((m) => Math.max(m.creditLent, m.debtBorrowed))
            );

            const colW = innerW / monthlyTrends.length;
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
                          {formatYAxis(Math.round(maxVal * r))}
                        </SvgText>
                      </G>
                    );
                  })}

                  {monthlyTrends.map((m, idx) => {
                    const groupX = padL + idx * colW;
                    const cX = groupX + colW / 2;

                    const credH = maxVal > 0 ? (m.creditLent / maxVal) * innerH : 0;
                    const debtH = maxVal > 0 ? (m.debtBorrowed / maxVal) * innerH : 0;

                    const isSelected = activeMonthlyIdx === idx;

                    return (
                      <G key={m.monthKey} onPress={() => setActiveMonthlyIdx(isSelected ? null : idx)}>
                        {isSelected && (
                          <Rect
                            x={groupX}
                            y={padT}
                            width={colW}
                            height={innerH}
                            fill={`${colors.brand[500]}10`}
                            rx={4}
                          />
                        )}

                        {/* Credit Bar */}
                        <Rect
                          x={cX - barW - 1}
                          y={padT + innerH - credH}
                          width={barW}
                          height={Math.max(1, credH)}
                          fill={colors.receivable.solid}
                          rx={3}
                        />

                        {/* Debt Bar */}
                        <Rect
                          x={cX + 1}
                          y={padT + innerH - debtH}
                          width={barW}
                          height={Math.max(1, debtH)}
                          fill={colors.payable.solid}
                          rx={3}
                        />

                        <SvgText
                          x={cX}
                          y={chartH - 6}
                          fontSize="9"
                          fill={isSelected ? colors.brand[700] : colors.slate[500]}
                          fontWeight={isSelected ? '700' : '500'}
                          textAnchor="middle"
                        >
                          {m.label}
                        </SvgText>
                      </G>
                    );
                  })}
                </Svg>
                <Text style={styles.chartTip}>Tap any month to see exact figures</Text>
              </View>
            );
          })()}
        </View>
      )}

      {/* =========================================================================
          TAB 3: OUTSTANDING BALANCE TREND
          ========================================================================= */}
      {activeTab === 'trend' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Outstanding Balance Trajectory</Text>
            <Text style={styles.chartSectionSub}>
              Cumulative Net Khata Position (Receivable minus Payable) over time
            </Text>
          </View>

          {(() => {
            const chartH = 170;
            const padL = 42;
            const padR = 14;
            const padT = 16;
            const padB = 26;
            const innerW = Math.max(100, chartWidth - padL - padR);
            const innerH = chartH - padT - padB;

            const balances = balanceTrend.map((p) => p.netBalance);
            const minB = Math.min(0, ...balances);
            const maxB = Math.max(100, ...balances);
            const range = maxB - minB || 1;

            const stepX = innerW / Math.max(1, balanceTrend.length - 1);

            const coords = balanceTrend.map((p, i) => {
              const x = padL + i * stepX;
              const y = padT + innerH - ((p.netBalance - minB) / range) * innerH;
              return { x, y, ...p };
            });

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
                    <LinearGradient id="khataTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={colors.receivable.solid} stopOpacity="0.2" />
                      <Stop offset="1" stopColor={colors.receivable.solid} stopOpacity="0.0" />
                    </LinearGradient>
                  </Defs>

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

                  {areaD ? <Path d={areaD} fill="url(#khataTrendGrad)" /> : null}

                  {pathD ? (
                    <Path
                      d={pathD}
                      fill="none"
                      stroke={colors.receivable.solid}
                      strokeWidth={2.4}
                    />
                  ) : null}

                  {coords.map((c, i) => (
                    <Circle
                      key={i}
                      cx={c.x}
                      cy={c.y}
                      r={3}
                      fill={colors.white}
                      stroke={colors.receivable.solid}
                      strokeWidth={2}
                    />
                  ))}
                </Svg>
              </View>
            );
          })()}
        </View>
      )}

      {/* =========================================================================
          TAB 4: PENDING VS SETTLED PAYMENTS
          ========================================================================= */}
      {activeTab === 'settled' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Settlement Velocity</Text>
            <Text style={styles.chartSectionSub}>
              Proportion of total Khata transactions cleared vs pending
            </Text>
          </View>

          {/* Settled Bar */}
          <View style={styles.subCard}>
            <View style={styles.splitBarWrapper}>
              <View
                style={[
                  styles.splitBarSegment,
                  {
                    width: `${Math.max(4, Math.min(96, analyticsData.settlementRate))}%`,
                    backgroundColor: colors.income.solid,
                  },
                ]}
              />
              <View
                style={[
                  styles.splitBarSegment,
                  {
                    width: `${Math.max(4, Math.min(96, 100 - analyticsData.settlementRate))}%`,
                    backgroundColor: colors.slate[300],
                  },
                ]}
              />
            </View>

            <View style={styles.legendDualRow}>
              <View style={styles.legendDualCol}>
                <View style={styles.legendDualTag}>
                  <View style={[styles.legendDot, { backgroundColor: colors.income.solid }]} />
                  <Text style={styles.legendDualLabel}>Settled ({analyticsData.settlementRate}%)</Text>
                </View>
                <Text style={[styles.legendDualAmount, { color: colors.income.text }]}>
                  {formatRupees(analyticsData.totalSettledVolume)}
                </Text>
              </View>

              <View style={styles.legendDualDivider} />

              <View style={styles.legendDualCol}>
                <View style={styles.legendDualTag}>
                  <View style={[styles.legendDot, { backgroundColor: colors.slate[400] }]} />
                  <Text style={styles.legendDualLabel}>Pending ({100 - analyticsData.settlementRate}%)</Text>
                </View>
                <Text style={[styles.legendDualAmount, { color: colors.slate[700] }]}>
                  {formatRupees(analyticsData.totalOutstanding)}
                </Text>
              </View>
            </View>
          </View>

          {/* Settled Summary Details */}
          <View style={styles.settledDetailRow}>
            <View style={styles.settledDetailTile}>
              <Text style={styles.settledDetailLabel}>Credit Received</Text>
              <Text style={[styles.settledDetailVal, { color: colors.income.text }]}>
                {formatRupees(analyticsData.totalReceived)}
              </Text>
              <Text style={styles.settledDetailSub}>of {formatRupees(analyticsData.totalLent)} lent</Text>
            </View>

            <View style={styles.settledDetailTile}>
              <Text style={styles.settledDetailLabel}>Debt Repaid</Text>
              <Text style={[styles.settledDetailVal, { color: colors.income.text }]}>
                {formatRupees(analyticsData.totalRepaid)}
              </Text>
              <Text style={styles.settledDetailSub}>of {formatRupees(analyticsData.totalBorrowed)} borrowed</Text>
            </View>
          </View>
        </View>
      )}

      {/* =========================================================================
          TAB 5: PERSON-WISE BREAKDOWN
          ========================================================================= */}
      {activeTab === 'persons' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Contact-Wise Distribution</Text>
            <Text style={styles.chartSectionSub}>
              Top debtors (who owe you) & top creditors (whom you owe)
            </Text>
          </View>

          {/* Top 5 Receivables */}
          <View style={styles.subCard}>
            <View style={styles.personSubHeader}>
              <Text style={[styles.personSubTitle, { color: colors.receivable.text }]}>
                Top People Who Owe You (Receivable)
              </Text>
            </View>

            {analyticsData.topReceivables.length === 0 ? (
              <Text style={styles.noDataText}>No pending receivables</Text>
            ) : (
              analyticsData.topReceivables.map((p, idx) => (
                <View key={p.id + idx} style={styles.personRow}>
                  <View style={styles.personInfoRow}>
                    <Text style={styles.personName}>{p.name}</Text>
                    <Text style={[styles.personAmount, { color: colors.receivable.text }]}>
                      {formatRupees(p.amount)}
                    </Text>
                  </View>
                  <View style={styles.personBarBg}>
                    <View
                      style={[
                        styles.personBarFill,
                        {
                          width: `${Math.max(4, p.percentage)}%`,
                          backgroundColor: colors.receivable.solid,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))
            )}
          </View>

          {/* Top 5 Payables */}
          <View style={[styles.subCard, { marginTop: 12 }]}>
            <View style={styles.personSubHeader}>
              <Text style={[styles.personSubTitle, { color: colors.payable.text }]}>
                Top People You Owe (Payable)
              </Text>
            </View>

            {analyticsData.topPayables.length === 0 ? (
              <Text style={styles.noDataText}>No pending payables</Text>
            ) : (
              analyticsData.topPayables.map((p, idx) => (
                <View key={p.id + idx} style={styles.personRow}>
                  <View style={styles.personInfoRow}>
                    <Text style={styles.personName}>{p.name}</Text>
                    <Text style={[styles.personAmount, { color: colors.payable.text }]}>
                      {formatRupees(p.amount)}
                    </Text>
                  </View>
                  <View style={styles.personBarBg}>
                    <View
                      style={[
                        styles.personBarFill,
                        {
                          width: `${Math.max(4, p.percentage)}%`,
                          backgroundColor: colors.payable.solid,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      )}

      {/* =========================================================================
          TAB 6: OVERDUE PAYMENTS ANALYSIS
          ========================================================================= */}
      {activeTab === 'overdue' && (
        <View style={styles.chartPanel}>
          <View style={styles.subHeader}>
            <Text style={styles.chartSectionTitle}>Overdue Payments Analysis</Text>
            <Text style={styles.chartSectionSub}>
              Transactions past their committed due date
            </Text>
          </View>

          {analyticsData.overdueCount === 0 ? (
            <View style={styles.emptyOverdueCard}>
              <CheckCircle2 size={32} color={colors.income.solid} />
              <Text style={styles.emptyOverdueTitle}>All Collections on Track</Text>
              <Text style={styles.emptyOverdueSub}>
                Zero overdue payments detected across all contacts.
              </Text>
            </View>
          ) : (
            <View>
              {/* Overdue Split Ribbon */}
              <View style={styles.overdueHeroRibbon}>
                <View style={styles.overdueHeroItem}>
                  <Text style={styles.overdueHeroLabel}>OVERDUE RECEIVABLE</Text>
                  <Text style={[styles.overdueHeroAmount, { color: colors.expense.text }]}>
                    {formatRupees(analyticsData.overdueReceivable)}
                  </Text>
                  <Text style={styles.overdueHeroSub}>Others owe you past due</Text>
                </View>
                <View style={styles.kpiDivider} />
                <View style={styles.overdueHeroItem}>
                  <Text style={styles.overdueHeroLabel}>OVERDUE PAYABLE</Text>
                  <Text style={[styles.overdueHeroAmount, { color: colors.payable.text }]}>
                    {formatRupees(analyticsData.overduePayable)}
                  </Text>
                  <Text style={styles.overdueHeroSub}>You owe others past due</Text>
                </View>
              </View>

              {/* Overdue Items List */}
              <View style={[styles.subCard, { marginTop: 12 }]}>
                <Text style={styles.overdueListTitle}>Urgent Past Due List ({analyticsData.overdueItems.length})</Text>
                {analyticsData.overdueItems.map((item) => (
                  <View key={item.id} style={styles.overdueItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.overdueContactName}>{item.counterpartName}</Text>
                      <Text style={styles.overdueDaysText}>
                        {item.daysPastDue} days overdue (Due: {item.dueDate})
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text
                        style={[
                          styles.overdueAmount,
                          {
                            color:
                              item.type === 'credit'
                                ? colors.expense.text
                                : colors.payable.text,
                          },
                        ]}
                      >
                        {formatRupees(item.amount)}
                      </Text>
                      <Text style={styles.overdueTypeBadge}>
                        {item.type === 'credit' ? 'To Receive' : 'To Repay'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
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
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 200,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: `${colors.receivable.solid}15`,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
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
    lineHeight: 15,
  },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.slate[100],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
    alignSelf: 'flex-start',
  },
  dateBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate[700],
  },
  filterScrollWrapper: {
    marginBottom: 12,
    width: '100%',
    overflow: 'hidden',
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
    backgroundColor: '#E0F2FE',
    borderColor: '#BAE6FD',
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
  kpiGridCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    overflow: 'hidden',
  },
  kpiGridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  kpiGridCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  kpiGridVertDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
  },
  kpiGridHorizDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  kpiRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiRibbonItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  kpiDivider: {
    width: 1,
    height: 22,
    backgroundColor: colors.slate[200],
  },
  kpiRibbonLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: colors.slate[500],
    letterSpacing: 0.3,
    marginBottom: 2,
    textAlign: 'center',
  },
  kpiRibbonVal: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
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
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  tabActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#BAE6FD',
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
  subCard: {
    backgroundColor: colors.slate[50],
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  subCardHeader: {
    marginBottom: 10,
  },
  subCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate[900],
  },
  subCardSubtitle: {
    fontSize: 10,
    color: colors.slate[500],
  },
  splitBarWrapper: {
    flexDirection: 'row',
    height: 14,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: colors.slate[200],
    marginBottom: 10,
  },
  splitBarSegment: {
    height: '100%',
  },
  legendDualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  legendDualCol: {
    flex: 1,
  },
  legendDualDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.slate[200],
    marginHorizontal: 12,
  },
  legendDualTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendDualLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate[600],
  },
  legendDualAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  netPositionPill: {
    marginTop: 10,
    padding: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  netPositionText: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  recoveryMetricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  recoveryRateText: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.slate[900],
  },
  recoveryRateSub: {
    fontSize: 10,
    color: colors.slate[500],
    fontWeight: '600',
  },
  recoveryAmountsRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  recoveryStatLine: {
    fontSize: 11,
    color: colors.slate[600],
  },
  progressBarBg: {
    height: 8,
    backgroundColor: colors.slate[200],
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate[600],
  },
  interactiveTooltipCard: {
    backgroundColor: '#0F172A',
    padding: 10,
    borderRadius: 10,
    marginBottom: 8,
  },
  tooltipDate: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.white,
    marginBottom: 4,
  },
  tooltipValuesRow: {
    gap: 2,
  },
  tooltipVal: {
    fontSize: 11,
    fontWeight: '700',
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
  settledDetailRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  settledDetailTile: {
    flex: 1,
    backgroundColor: colors.slate[50],
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  settledDetailLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.slate[600],
    marginBottom: 2,
  },
  settledDetailVal: {
    fontSize: 13,
    fontWeight: '800',
  },
  settledDetailSub: {
    fontSize: 9,
    color: colors.slate[400],
    marginTop: 2,
  },
  personSubHeader: {
    marginBottom: 8,
  },
  personSubTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  noDataText: {
    fontSize: 11,
    color: colors.slate[400],
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  personRow: {
    paddingVertical: 6,
  },
  personInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  personName: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.slate[800],
  },
  personAmount: {
    fontSize: 11,
    fontWeight: '700',
  },
  personBarBg: {
    height: 5,
    backgroundColor: colors.slate[200],
    borderRadius: 3,
    overflow: 'hidden',
  },
  personBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyOverdueCard: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyOverdueTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.income.text,
    marginTop: 8,
  },
  emptyOverdueSub: {
    fontSize: 11,
    color: colors.slate[500],
    textAlign: 'center',
    marginTop: 4,
  },
  overdueHeroRibbon: {
    flexDirection: 'row',
    backgroundColor: colors.slate[50],
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  overdueHeroItem: {
    flex: 1,
    alignItems: 'center',
  },
  overdueHeroLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.slate[500],
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  overdueHeroAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  overdueHeroSub: {
    fontSize: 9,
    color: colors.slate[500],
    marginTop: 2,
  },
  overdueListTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate[700],
    marginBottom: 8,
  },
  overdueItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate[100],
  },
  overdueContactName: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate[900],
  },
  overdueDaysText: {
    fontSize: 10,
    color: colors.expense.text,
    fontWeight: '600',
    marginTop: 1,
  },
  overdueAmount: {
    fontSize: 12,
    fontWeight: '800',
  },
  overdueTypeBadge: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.slate[500],
  },
});
