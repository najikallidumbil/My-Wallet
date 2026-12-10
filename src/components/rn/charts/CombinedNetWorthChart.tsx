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
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
    if (abs >= 1000) {
      const k = abs / 1000;
      return `${sign}₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
    }
    return `${sign}₹${Math.round(abs)}`;
  };

  return (
    <View style={styles.card} onLayout={onLayout}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.headerIconBox}>
            <Scale size={18} color={colors.overview.text} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle}>Total Net Worth Trend</Text>
            <Text style={styles.headerSubtitle}>Finance + Khata Combined Wealth Trajectory</Text>
          </View>
        </View>

        {/* 6M / 12M Range Selector (Below Subtitle) */}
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
            <View style={styles.heroAmountCol}>
              <Text style={styles.heroMonthLabel}>
                {activePoint.label} Net Worth {activeIdx === null ? '(Current)' : ''}
              </Text>
              <Text
                style={[
                  styles.heroAmount,
                  { color: activePoint.netWorth >= 0 ? colors.overview.text : colors.expense.text },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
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
        const padL = 46;
        const padR = 24;
        const padT = 16;
        const padB = 26;
        const innerW = Math.max(100, chartWidth - padL - padR);
        const innerH = chartH - padT - padB;

        const netValues = points.map((p) => p.netWorth);
        const dataMin = netValues.length > 0 ? Math.min(0, ...netValues) : 0;
        const dataMax = netValues.length > 0 ? Math.max(0, ...netValues) : 100;

        // Compute clean, rounded Y-axis tick intervals (supporting positive, zero & negative values)
        let minVal = 0;
        let maxVal = 100;
        let ticks: number[] = [0, 50, 100];
        if (dataMax > dataMin) {
          const rawSpan = dataMax - dataMin;
          const roughStep = rawSpan / 3;
          const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
          const norm = roughStep / mag;
          const niceMult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
          const niceStep = Math.max(1, niceMult * mag);
          minVal = Math.floor(dataMin / niceStep) * niceStep;
          maxVal = Math.ceil(dataMax / niceStep) * niceStep;
          ticks = [];
          for (let v = minVal; v <= maxVal + niceStep * 0.001; v += niceStep) {
            ticks.push(Math.round(v));
          }
        }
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

        const baseY =
          minVal < 0 && maxVal > 0
            ? padT + innerH - ((0 - minVal) / range) * innerH
            : padT + innerH;

        const areaD = coords.length > 0
          ? `${pathD} L ${coords[coords.length - 1].x} ${baseY} L ${coords[0].x} ${baseY} Z`
          : '';

        return (
          <View style={styles.svgWrapper}>
            <Svg width={chartWidth} height={chartH}>
              <Defs>
                <LinearGradient id="netWorthAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.overview.solid} stopOpacity="0.08" />
                  <Stop offset="1" stopColor={colors.overview.solid} stopOpacity="0.0" />
                </LinearGradient>
              </Defs>

              {/* Clean Rounded Grid Lines */}
              {ticks.map((val, idx) => {
                const y = padT + innerH - ((val - minVal) / range) * innerH;
                const isZero = val === 0;
                return (
                  <G key={idx}>
                    <Line
                      x1={padL}
                      y1={y}
                      x2={padL + innerW}
                      y2={y}
                      stroke={isZero ? colors.slate[300] : colors.slate[200]}
                      strokeDasharray={isZero ? undefined : '3,3'}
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

              {/* Data points & Collision-Free X-Axis Labels */}
              {(() => {
                const minLabelGap = 36;
                const selectedLabels = new Set<number>();
                if (coords.length > 0) {
                  selectedLabels.add(0);
                  if (coords.length > 1) {
                    const lastIdx = coords.length - 1;
                    const firstX = coords[0].x;
                    const lastX = coords[lastIdx].x;
                    let prevX = firstX;
                    for (let i = 1; i < lastIdx; i++) {
                      if (coords[i].x - prevX >= minLabelGap && lastX - coords[i].x >= minLabelGap) {
                        selectedLabels.add(i);
                        prevX = coords[i].x;
                      }
                    }
                    if (lastX - firstX >= 28) {
                      selectedLabels.add(lastIdx);
                    }
                  }
                }

                return coords.map((c, i) => {
                  const isSelected = activeIdx === i;
                  const showLabel = selectedLabels.has(i);
                  const anchor =
                    coords.length > 1 && i === 0
                      ? 'start'
                      : coords.length > 1 && i === coords.length - 1
                      ? 'end'
                      : 'middle';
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
                      {showLabel && (
                        <SvgText
                          x={c.x}
                          y={chartH - 6}
                          fontSize="8"
                          fill={isSelected ? colors.overview.text : colors.slate[500]}
                          fontWeight={isSelected ? '700' : '500'}
                          textAnchor={anchor}
                        >
                          {c.label}
                        </SvgText>
                      )}
                    </G>
                  );
                });
              })()}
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
          {ratios.cashSharePct > 0 && (
            <View
              style={[
                styles.stackBarSeg,
                {
                  width: `${ratios.cashSharePct}%`,
                  backgroundColor: colors.income.solid,
                },
              ]}
            />
          )}
          {ratios.receivableSharePct > 0 && (
            <View
              style={[
                styles.stackBarSeg,
                {
                  width: `${ratios.receivableSharePct}%`,
                  backgroundColor: colors.receivable.solid,
                },
              ]}
            />
          )}
          {ratios.payableSharePct > 0 && (
            <View
              style={[
                styles.stackBarSeg,
                {
                  width: `${ratios.payableSharePct}%`,
                  backgroundColor: colors.payable.solid,
                },
              ]}
            />
          )}
        </View>

        {/* 3 Pillar Cards */}
        <View style={styles.pillarsRow}>
          {/* Pillar 1: Liquid Cash */}
          <View style={styles.pillarCard}>
            <View style={styles.pillarTag}>
              <View style={[styles.dot, { backgroundColor: '#047857' }]} />
              <Text style={styles.pillarLabel} numberOfLines={1}>Liquid Cash</Text>
            </View>
            <Text style={[styles.pillarAmount, { color: '#047857' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {formatRupees(ratios.cashBalance)}
            </Text>
            <Text style={styles.pillarPct} numberOfLines={1}>{ratios.cashSharePct}% share</Text>
          </View>

          {/* Pillar 2: Receivable */}
          <View style={styles.pillarCard}>
            <View style={styles.pillarTag}>
              <View style={[styles.dot, { backgroundColor: '#0369A1' }]} />
              <Text style={styles.pillarLabel} numberOfLines={1}>Receivable</Text>
            </View>
            <Text style={[styles.pillarAmount, { color: '#0369A1' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {formatRupees(ratios.totalReceivable)}
            </Text>
            <Text style={styles.pillarPct} numberOfLines={1}>{ratios.receivableSharePct}% share</Text>
          </View>

          {/* Pillar 3: Payable */}
          <View style={styles.pillarCard}>
            <View style={styles.pillarTag}>
              <View style={[styles.dot, { backgroundColor: '#B45309' }]} />
              <Text style={styles.pillarLabel} numberOfLines={1}>Payable</Text>
            </View>
            <Text style={[styles.pillarAmount, { color: '#B45309' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {formatRupees(ratios.totalPayable)}
            </Text>
            <Text style={styles.pillarPct} numberOfLines={1}>{ratios.payableSharePct}% share</Text>
          </View>
        </View>

        {/* Liquidity Coverage Indicator */}
        <View style={styles.liquidityBanner}>
          <ShieldCheck size={15} color={colors.brand[600]} />
          <Text style={styles.liquidityText}>
            {ratios.totalPayable === 0
              ? 'Zero Debt: 100% of your assets are unencumbered.'
              : ratios.liquidityRatio >= 1.5
              ? `Strong Liquidity: Cash in hand covers ${(ratios.liquidityRatio * 100).toFixed(0)}% of your payables.`
              : ratios.liquidityRatio >= 1
              ? `Full Coverage: Cash covers ${(ratios.liquidityRatio * 100).toFixed(0)}% of payables (keep building a buffer).`
              : `Liquidity Watch: Cash in hand covers ${(ratios.liquidityRatio * 100).toFixed(0)}% of pending payables.`}
          </Text>
        </View>
      </View>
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
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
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
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
    alignSelf: 'flex-start',
  },
  rangeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rangeBtnActive: {
    backgroundColor: '#E0F2FE',
  },
  rangeBtnText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  rangeBtnTextActive: {
    color: '#0369A1',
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
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  heroAmountCol: {
    flex: 1,
    minWidth: 170,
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
    flexShrink: 0,
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.overview.text,
  },
  heroBreakdownRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.slate[200],
  },
  heroBreakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: '45%',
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
    alignItems: 'stretch',
    gap: 8,
  },
  pillarCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
