import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { colors } from '../../theme/colors';
import { formatRupees } from '../../lib/currency';

interface MetricCardProps {
  title: string;
  amount?: number;
  customValue?: React.ReactNode;
  subtitle?: string;
  badge?: string;
  variant?: 'income' | 'expense' | 'receivable' | 'payable' | 'overview' | 'neutral' | 'overdue';
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  amount,
  customValue,
  subtitle,
  badge,
  variant = 'neutral',
  icon,
  action,
}) => {
  const getTheme = () => {
    switch (variant) {
      case 'income':
        return {
          bg: colors.white,
          border: colors.slate[200],
          iconBg: '#ECFDF5',
          text: '#047857',
          badgeBg: '#ECFDF5',
        };
      case 'expense':
        return {
          bg: colors.white,
          border: colors.slate[200],
          iconBg: '#FFF1F2',
          text: '#BE123C',
          badgeBg: '#FFF1F2',
        };
      case 'receivable':
        return {
          bg: colors.white,
          border: colors.slate[200],
          iconBg: '#E0F2FE',
          text: '#0369A1',
          badgeBg: '#E0F2FE',
        };
      case 'payable':
        return {
          bg: colors.white,
          border: colors.slate[200],
          iconBg: '#FFFBEB',
          text: '#B45309',
          badgeBg: '#FFFBEB',
        };
      case 'overview':
        return {
          bg: colors.white,
          border: colors.slate[200],
          iconBg: '#F5F3FF',
          text: '#6D28D9',
          badgeBg: '#F5F3FF',
        };
      case 'overdue':
        return {
          bg: colors.white,
          border: colors.slate[200],
          iconBg: '#FFF1F2',
          text: '#BE123C',
          badgeBg: '#FFF1F2',
        };
      default:
        return {
          bg: colors.white,
          border: colors.slate[200],
          iconBg: '#ECFDF5',
          text: colors.slate[900],
          badgeBg: colors.slate[100],
        };
    }
  };

  const theme = getTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.bg, borderColor: theme.border }]}>
      <View style={styles.topRow}>
        <Text
          style={[
            styles.title,
            Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as any) : null,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {title}
        </Text>
        {icon && <View style={[styles.iconBox, { backgroundColor: theme.iconBg }]}>{icon}</View>}
        {badge && (
          <View style={[styles.badgeBox, { backgroundColor: theme.badgeBg }]}>
            <Text style={[styles.badgeText, { color: theme.text }]}>{badge}</Text>
          </View>
        )}
      </View>

      {customValue ? (
        <View style={styles.customValueBox}>
          {customValue}
        </View>
      ) : (
        <Text
          style={[styles.amount, { color: theme.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {formatRupees(amount ?? 0)}
        </Text>
      )}

      {(subtitle || action) && (
        <View style={styles.bottomRow}>
          {subtitle && (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          )}
          {action}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexGrow: 1,
    alignSelf: 'stretch',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.025,
    shadowRadius: 6,
    elevation: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 22,
    marginBottom: 4,
    gap: 4,
  },
  title: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate[600],
    textTransform: 'uppercase',
    letterSpacing: 0,
    lineHeight: 14,
    flex: 1,
    flexShrink: 1,
    marginRight: 2,
  },
  amount: {
    fontSize: 19,
    lineHeight: 23,
    fontWeight: '900',
    letterSpacing: -0.5,
    minHeight: 23,
  },
  customValueBox: {
    minHeight: 23,
    justifyContent: 'center',
  },
  bottomRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 14,
    marginTop: 2,
    gap: 6,
  },
  subtitle: {
    fontSize: 11,
    lineHeight: 14,
    color: colors.slate[500],
    fontWeight: '500',
    flex: 1,
    flexShrink: 1,
  },
  iconBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  badgeBox: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
});
