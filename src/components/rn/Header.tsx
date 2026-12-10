import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Wallet, Cloud, CloudOff, RefreshCw } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { AppMode } from '../../types';
import { useWallet } from '../../context/WalletContext';

interface HeaderProps {
  currentMode: AppMode;
}

export const Header: React.FC<HeaderProps> = ({ currentMode }) => {
  const { syncState, pendingSyncCount, triggerManualSync } = useWallet();

  const getModeLabel = () => {
    switch (currentMode) {
      case 'income_expense':
        return 'Finance • Income & Expense';
      case 'khata_book':
        return 'Khata Book • Lending & Budgeting';
      case 'financial_overview':
        return 'Overview • Combined Analytics';
      default:
        return 'Khata Book • Lending & Budgeting';
    }
  };

  const handleSyncPress = async () => {
    if (pendingSyncCount > 0) {
      const res = await triggerManualSync();
      if (res.success) {
        Alert.alert('Sync Successful', 'All offline transactions have been synchronized to Supabase.');
      } else {
        Alert.alert(
          'Offline Mode',
          `You have ${pendingSyncCount} transaction(s) saved locally on your device. They will synchronize automatically as soon as internet connection is available.`
        );
      }
    } else {
      Alert.alert('Sync Status', 'All your records are safely saved and up to date.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.left}>
        <View style={styles.iconCircle}>
          <Wallet size={20} color={colors.white} />
        </View>
        <View style={styles.titleCol}>
          <Text style={styles.title} numberOfLines={1}>MY WALLET</Text>
          {/* Subtitle is fully visible and readable without truncation or ellipsis */}
          <Text style={styles.subtitle}>{getModeLabel()}</Text>
        </View>
      </View>

      <View style={styles.right}>
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={handleSyncPress}
          accessibilityLabel="Cloud Sync Status"
          activeOpacity={0.7}
        >
          {syncState === 'syncing' ? (
            <RefreshCw size={18} color={colors.brand[600]} />
          ) : syncState === 'offline' || pendingSyncCount > 0 ? (
            <View style={styles.iconWrapper}>
              <CloudOff size={18} color={colors.warning.solid} />
              {pendingSyncCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {pendingSyncCount > 9 ? '9+' : pendingSyncCount}
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <Cloud size={18} color={colors.income.solid} />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate[200],
    minHeight: 58,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
    marginRight: 10,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brand[700],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.slate[900],
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: colors.slate[500],
    marginTop: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  syncBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: colors.warning.solid,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: '800',
  },
});
