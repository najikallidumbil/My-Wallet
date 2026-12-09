import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Path,
  Circle,
  Line,
  Defs,
  LinearGradient,
  Stop,
  Text as SvgText,
  G,
} from 'react-native-svg';
import {
  Scale,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react-native';
import { colors } from '../../../theme/colors';
import { formatRupees } from '../../../lib/currency';
import { Transaction, CreditDebtRecord } from '../../../types';
import {
  calculateNetWorthTrend,
  calculateFinancialPositionRatios,
  NetWorthTrendPoint,
} from '../../../lib/analyticsEngine';

interface CombinedNetWorthChartProps {
  transactions: Transaction[];
  creditDebtRecords: CreditDebtRecord[];
  actualCashBalance: number;
  totalReceivable: number;
  totalPayable: number;
}

export const CombinedNetWorthChart: React.FC<CombinedNetWorthChartProps> = ({
  transactions,
  creditDebtRecords,
  actualCashBalance,
  totalReceivable,
  totalPayable,
}) => {
  const [containerWidth, setContainerWidth] = useState(340);
  const [monthsCount, setMonthsCount] = useState<6 | 12>(6);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - containerWidth) > 4) {
      setContainerWidth(w);
    }
  };

  const chartWidth = Math.max(260, containerWidth - 32);

  // Net worth historical points
  const points: NetWorthTrendPoint[] = useMemo(() => {
    return calculateNetWorthTrend(transactions, creditDebtRecords, actualCashBalance, monthsCount);
  }, [transactions, creditDebtRecords, actualCashBalance, monthsCount]);

  // Financial position ratios
  const ratios = useMemo(() => {
    return calculateFinancialPositionRatios(actualCashBalance, totalReceivable, totalPayable);
  }, [actualCashBalance, totalReceivable, totalPayable]);

  const activePoint = useMemo(() => {
    if (activeIdx !== null && points[activeIdx]) return points[activeIdx];
    return points[points.length - 1] || null;
  }, [points, activeIdx]);

  const formatYAxis = (num: number) => {
    if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
    if (num >= 1000) return `₹${(num / 1000).toFixed(0)}k`;
    return `₹${num}`;
  };

  return (
    <View style={styles.card} onLayout={onLayout}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.headerIconBox}>
            <Scale size={18} color={colors.overview.text} />
          </View>
          <View>
            <Text style={styles.headerTitle}>Total Net Worth Trend</Text>
            <Text style={styles.headerSubtitle}>Finance + Khata Combined Wealth Trajectory</Text>
          </View>
        </View>

        {/* 6M / 12M Range Selector */}
        <View style={styles.rangeSelector}>
          <TouchableOpacity
            style={[styles.rangeBtn, monthsCount === 6 && styles.rangeBtnActive]}
            onPress={() => {
              setMonthsCount(6);
              setActiveIdx(null);
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.rangeBtnText, monthsCount === 6 && styles.rangeBtnTextActive]}>
              6M
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.rangeBtn, monthsCount === 12 && styles.rangeBtnActive]}
            onPress={() => {
              setMonthsCount(12);
              setActiveIdx(null);
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.rangeBtnText, monthsCount === 12 && styles.rangeBtnTextActive]}>
              12M
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero Net Worth Active Display */}
      {activePoint && (
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View>
              <Text style={styles.heroMonthLabel}>
                {activePoint.label} Net Worth {activeIdx === null ? '(Current)' : ''}
              </Text>
              <Text
                style={[
                  styles.heroAmount,
                  { color: activePoint.netWorth >= 0 ? colors.overview.text : colors.expense.text },
                ]}
              >
                {activePoint.netWorth >= 0 ? '' : '-'}{formatRupees(Math.abs(activePoint.netWorth))}
              </Text>
            </View>

            <View style={styles.heroBadge}>
              <TrendingUp size={12} color={colors.overview.text} />
              <Text style={styles.heroBadgeText}>Combined</Text>
            </View>
          </View>

          {/* Breakdown Mini Row */}
          <View style={styles.heroBreakdownRow}>
            <View style={styles.heroBreakdownItem}>
              <View style={[styles.dot, { backgroundColor: colors.income.solid }]} />
              <Text style={styles.heroBreakdownText}>
                Cash: <Text style={{ fontWeight: '700' }}>{formatRupees(activePoint.cashBalance)}</Text>
              </Text>
            </View>
            <View style={styles.heroBreakdownItem}>
              <View style={[styles.dot, { backgroundColor: colors.receivable.solid }]} />
              <Text style={styles.heroBreakdownText}>
                Receivable: <Text style={{ fontWeight: '700' }}>{formatRupees(activePoint.receivable)}</Text>
              </Text>
            </View>
            <View style={styles.heroBreakdownItem}>
              <View style={[styles.dot, { backgroundColor: colors.payable.solid }]} />
              <Text style={styles.heroBreakdownText}>
                Payable: <Text style={{ fontWeight: '700' }}>{formatRupees(activePoint.payable)}</Text>
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* SVG Net Worth Curve */}
      {(() => {
        const chartH = 175;
        const padL = 42;
        const padR = 14;
        const padT = 16;
        const padB = 26;
        const innerW = Math.max(100, chartWidth - padL - padR);
        const innerH = chartH - padT - padB;

        const netValues = points.map((p) => p.netWorth);
        const minVal = Math.min(0, ...netValues);
        const maxVal = Math.max(100, ...netValues);
        const range = maxVal - minVal || 1;

        const stepX = innerW / Math.max(1, points.length - 1);

        const coords = points.map((p, i) => {
          const x = padL + i * stepX;
          const y = padT + innerH - ((p.netWorth - minVal) / range) * innerH;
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
                <LinearGradient id="netWorthAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.overview.solid} stopOpacity="0.25" />
                  <Stop offset="1" stopColor={colors.overview.solid} stopOpacity="0.0" />
                </LinearGradient>
              </Defs>

              {/* Grid Lines */}
              {[0, 0.5, 1].map((r, idx) => {
                const y = padT + innerH * (1 - r);
                const val = Math.round(minVal + range * r);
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

              {/* Area Fill */}
              {areaD ? <Path d={areaD} fill="url(#netWorthAreaGrad)" /> : null}

              {/* Curve Line */}
              {pathD ? (
                <Path
                  d={pathD}
                  fill="none"
                  stroke={colors.overview.solid}
                  strokeWidth={2.4}
                />
              ) : null}

              {/* Data points */}
              {coords.map((c, i) => {
                const isSelected = activeIdx === i;
                return (
                  <G key={i} onPress={() => setActiveIdx(isSelected ? null : i)}>
                    {isSelected && (
                      <Circle
                        cx={c.x}
                        cy={c.y}
                        r={8}
                        fill={`${colors.overview.solid}30`}
                      />
                    )}
                    <Circle
                      cx={c.x}
                      cy={c.y}
                      r={isSelected ? 4.5 : 3}
                      fill={colors.white}
                      stroke={colors.overview.solid}
                      strokeWidth={2}
                    />
                    <SvgText
                      x={c.x}
                      y={chartH - 6}
                      fontSize="8"
                      fill={isSelected ? colors.overview.text : colors.slate[500]}
                      fontWeight={isSelected ? '700' : '500'}
                      textAnchor="middle"
                    >
                      {c.label}
                    </SvgText>
                  </G>
                );
              })}
            </Svg>
            <Text style={styles.chartTip}>Tap any point on the curve to inspect that month's position</Text>
          </View>
        );
      })()}

      {/* Available Cash vs Receivable vs Payable 3-Pillar Breakdown */}
      <View style={styles.pillarSection}>
        <View style={styles.pillarHeader}>
          <Text style={styles.pillarTitle}>Available Cash vs Receivable vs Payable</Text>
          <Text style={styles.pillarSubtitle}>Consolidated Balance Sheet Allocation</Text>
        </View>

        {/* 3-Color Horizontal Stack Bar */}
        <View style={styles.stackBarBg}>
          <View
            style={[
              styles.stackBarSeg,
              {
                width: `${Math.max(4, ratios.cashSharePct)}%`,
                backgroundColor: colors.income.solid,
              },
            ]}
          />
          <View
            style={[
              styles.stackBarSeg,
              {
                width: `${Math.max(4, ratios.receivableSharePct)}%`,
                backgroundColor: colors.receivable.solid,
              },
            ]}
          />
          <View
            style={[
              styles.stackBarSeg,
              {
                width: `${Math.max(4, ratios.payableSharePct)}%`,
                backgroundColor: colors.payable.solid,
              },
            ]}
          />
        </View>

        {/* 3 Pillar Cards */}
        <View style={styles.pillarsRow}>
          {/* Pillar 1: Liquid Cash */}
          <View style={styles.pillarCard}>
            <View style={styles.pillarTag}>
              <View style={[styles.dot, { backgroundColor: colors.income.solid }]} />
              <Text style={styles.pillarLabel}>Liquid Cash</Text>
            </View>
            <Text style={[styles.pillarAmount, { color: colors.income.text }]}>
              {formatRupees(ratios.cashBalance)}
            </Text>
            <Text style={styles.pillarPct}>{ratios.cashSharePct}% share</Text>
          </View>

          {/* Pillar 2: Receivable */}
          <View style={styles.pillarCard}>
            <View style={styles.pillarTag}>
              <View style={[styles.dot, { backgroundColor: colors.receivable.solid }]} />
              <Text style={styles.pillarLabel}>Receivable</Text>
            </View>
            <Text style={[styles.pillarAmount, { color: colors.receivable.text }]}>
              {formatRupees(ratios.totalReceivable)}
            </Text>
            <Text style={styles.pillarPct}>{ratios.receivableSharePct}% share</Text>
          </View>

          {/* Pillar 3: Payable */}
          <View style={styles.pillarCard}>
            <View style={styles.pillarTag}>
              <View style={[styles.dot, { backgroundColor: colors.payable.solid }]} />
              <Text style={styles.pillarLabel}>Payable</Text>
            </View>
            <Text style={[styles.pillarAmount, { color: colors.payable.text }]}>
              {formatRupees(ratios.totalPayable)}
            </Text>
            <Text style={styles.pillarPct}>{ratios.payableSharePct}% share</Text>
          </View>
        </View>

        {/* Liquidity Coverage Indicator */}
        <View style={styles.liquidityBanner}>
          <ShieldCheck size={15} color={colors.brand[600]} />
          <Text style={styles.liquidityText}>
            {ratios.totalPayable === 0
              ? 'Zero Debt: 100% of your assets are unencumbered.'
              : ratios.liquidityRatio >= 1
              ? `Healthy Liquidity: Cash in hand covers ${(ratios.liquidityRatio * 100).toFixed(0)}% of your payables.`
              : `Liquidity Watch: Cash in hand covers ${(ratios.liquidityRatio * 100).toFixed(0)}% of pending payables.`}
          </Text>
        </View>
      </View>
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
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: `${colors.overview.solid}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.slate[900],
  },
  headerSubtitle: {
    fontSize: 11,
    color: colors.slate[500],
    fontWeight: '500',
  },
  rangeSelector: {
    flexDirection: 'row',
    backgroundColor: colors.slate[100],
    borderRadius: 8,
    padding: 2,
  },
  rangeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rangeBtnActive: {
    backgroundColor: colors.white,
    shadowColor: colors.slate[900],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  rangeBtnText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate[500],
  },
  rangeBtnTextActive: {
    color: colors.brand[700],
    fontWeight: '700',
  },
  heroCard: {
    backgroundColor: colors.slate[50],
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  heroMonthLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.slate[500],
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${colors.overview.solid}15`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.overview.text,
  },
  heroBreakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.slate[200],
  },
  heroBreakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  heroBreakdownText: {
    fontSize: 10,
    color: colors.slate[600],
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
  pillarSection: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.slate[100],
  },
  pillarHeader: {
    marginBottom: 10,
  },
  pillarTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate[900],
  },
  pillarSubtitle: {
    fontSize: 10,
    color: colors.slate[500],
  },
  stackBarBg: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.slate[200],
    marginBottom: 12,
  },
  stackBarSeg: {
    height: '100%',
  },
  pillarsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  pillarCard: {
    flex: 1,
    backgroundColor: colors.slate[50],
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  pillarTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  pillarLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.slate[600],
  },
  pillarAmount: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  pillarPct: {
    fontSize: 9,
    color: colors.slate[400],
    fontWeight: '600',
  },
  liquidityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: `${colors.brand[600]}10`,
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
  },
  liquidityText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.brand[800],
    flex: 1,
  },
});
