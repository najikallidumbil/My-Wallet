import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  X,
  RotateCcw,
  Check,
  Calendar,
  Tag,
  Wallet,
  ArrowUpDown,
  IndianRupee,
} from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { Account, Category } from '../../types';
import { useResponsive } from '../../lib/useResponsive';
import { DatePickerField } from './DatePickerField';

export type DateRangePreset =
  | 'all_time'
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'this_year'
  | 'custom';

export type TransactionSortOption =
  | 'newest'
  | 'oldest'
  | 'highest_amount'
  | 'lowest_amount';

export interface TransactionFilterState {
  datePreset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  categoryId: string;
  subcategoryName: string;
  accountId: string;
  minAmount: string;
  maxAmount: string;
  sortBy: TransactionSortOption;
}

export const DEFAULT_TRANSACTION_FILTERS: TransactionFilterState = {
  datePreset: 'all_time',
  customStartDate: '',
  customEndDate: '',
  categoryId: '',
  subcategoryName: '',
  accountId: '',
  minAmount: '',
  maxAmount: '',
  sortBy: 'newest',
};

const DATE_PRESETS: { key: DateRangePreset; label: string }[] = [
  { key: 'all_time', label: 'All Time' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'this_week', label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_3_months', label: 'Last 3 Months' },
  { key: 'this_year', label: 'This Year' },
  { key: 'custom', label: 'Custom Range' },
];

const SORT_OPTIONS: { key: TransactionSortOption; label: string }[] = [
  { key: 'newest', label: 'Newest First' },
  { key: 'oldest', label: 'Oldest First' },
  { key: 'highest_amount', label: 'Highest Amount' },
  { key: 'lowest_amount', label: 'Lowest Amount' },
];

export function getDatePresetLabel(preset: DateRangePreset): string {
  return DATE_PRESETS.find((p) => p.key === preset)?.label || 'All Time';
}

export function getSortOptionLabel(sortBy: TransactionSortOption): string {
  return SORT_OPTIONS.find((s) => s.key === sortBy)?.label || 'Newest First';
}

export function getDateRangeBounds(
  preset: DateRangePreset,
  customStartDate: string,
  customEndDate: string
): { startDate: string; endDate: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const todayStr = fmt(now);

  switch (preset) {
    case 'all_time':
      return { startDate: '', endDate: '' };
    case 'today':
      return { startDate: todayStr, endDate: todayStr };
    case 'yesterday': {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      const yStr = fmt(yest);
      return { startDate: yStr, endDate: yStr };
    }
    case 'this_week': {
      const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
      const start = new Date(now);
      start.setDate(start.getDate() - dayOfWeek);
      return { startDate: fmt(start), endDate: todayStr };
    }
    case 'this_month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { startDate: fmt(start), endDate: todayStr };
    }
    case 'last_month': {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { startDate: fmt(start), endDate: fmt(end) };
    }
    case 'last_3_months': {
      const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      return { startDate: fmt(start), endDate: todayStr };
    }
    case 'this_year': {
      const start = new Date(now.getFullYear(), 0, 1);
      return { startDate: fmt(start), endDate: todayStr };
    }
    case 'custom':
      return { startDate: customStartDate || '', endDate: customEndDate || '' };
  }
}

interface TransactionFilterModalProps {
  visible: boolean;
  filters: TransactionFilterState;
  categories: Category[];
  accounts: Account[];
  onApply: (next: TransactionFilterState) => void;
  onClose: () => void;
}

export const TransactionFilterModal: React.FC<TransactionFilterModalProps> = ({
  visible,
  filters,
  categories,
  accounts,
  onApply,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { isNarrowMobile, isTablet, isDesktop } = useResponsive();
  const isWide = isTablet || isDesktop;

  const [draft, setDraft] = useState<TransactionFilterState>(filters);

  useEffect(() => {
    if (visible) {
      setDraft(filters);
    }
  }, [visible, filters]);

  const financeCategories = useMemo(
    () => categories.filter((c) => c.type === 'income' || c.type === 'expense'),
    [categories]
  );

  const selectedCategory = useMemo(
    () => financeCategories.find((c) => c.id === draft.categoryId),
    [financeCategories, draft.categoryId]
  );

  const availableSubcategories = useMemo(
    () => selectedCategory?.subcategories || [],
    [selectedCategory]
  );

  const handleAmountInput = (field: 'minAmount' | 'maxAmount', raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (!cleaned) {
      setDraft((prev) => ({ ...prev, [field]: '' }));
      return;
    }
    const dotIndex = cleaned.indexOf('.');
    if (dotIndex === -1) {
      setDraft((prev) => ({ ...prev, [field]: cleaned }));
      return;
    }
    const intPart = cleaned.slice(0, dotIndex);
    const decPart = cleaned.slice(dotIndex + 1).replace(/\./g, '').slice(0, 2);
    setDraft((prev) => ({ ...prev, [field]: `${intPart}.${decPart}` }));
  };

  const handleReset = () => {
    setDraft(DEFAULT_TRANSACTION_FILTERS);
  };

  const handleApply = () => {
    onApply(draft);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.backdrop, isWide && styles.backdropWide]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.modalCard,
            isWide && styles.modalCardWide,
            isNarrowMobile && styles.modalCardNarrow,
            !isWide && { paddingBottom: Math.max(insets.bottom, 16) + 4 },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTextCol}>
              <Text style={styles.title}>Filter & Sort</Text>
              <Text style={styles.subtitle}>
                Refine your transaction list without affecting balances
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <X size={20} color={colors.slate[600]} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bounces={false}
            overScrollMode="never"
          >
            {/* 1. Sort By */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <ArrowUpDown size={14} color={colors.slate[600]} />
                <Text style={styles.sectionLabel}>SORT BY</Text>
              </View>
              <View style={styles.chipGrid}>
                {SORT_OPTIONS.map((opt) => {
                  const active = draft.sortBy === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setDraft((prev) => ({ ...prev, sortBy: opt.key }))}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 2. Date Range */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Calendar size={14} color={colors.slate[600]} />
                <Text style={styles.sectionLabel}>DATE RANGE</Text>
              </View>
              <View style={styles.chipGrid}>
                {DATE_PRESETS.map((preset) => {
                  const active = draft.datePreset === preset.key;
                  return (
                    <TouchableOpacity
                      key={preset.key}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        setDraft((prev) => ({ ...prev, datePreset: preset.key }))
                      }
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {draft.datePreset === 'custom' && (
                <View style={styles.customDateGrid}>
                  <View style={styles.customDateCol}>
                    <DatePickerField
                      label="FROM DATE"
                      value={draft.customStartDate}
                      onChange={(val) =>
                        setDraft((prev) => ({ ...prev, customStartDate: val }))
                      }
                      placeholder="Start date"
                    />
                  </View>
                  <View style={styles.customDateCol}>
                    <DatePickerField
                      label="TO DATE"
                      value={draft.customEndDate}
                      onChange={(val) =>
                        setDraft((prev) => ({ ...prev, customEndDate: val }))
                      }
                      placeholder="End date"
                    />
                  </View>
                </View>
              )}
            </View>

            {/* 3. Category */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Tag size={14} color={colors.slate[600]} />
                <Text style={styles.sectionLabel}>CATEGORY</Text>
              </View>
              <View style={styles.chipGrid}>
                <TouchableOpacity
                  style={[styles.chip, !draft.categoryId && styles.chipActive]}
                  onPress={() =>
                    setDraft((prev) => ({
                      ...prev,
                      categoryId: '',
                      subcategoryName: '',
                    }))
                  }
                  activeOpacity={0.75}
                >
                  <Text style={[styles.chipText, !draft.categoryId && styles.chipTextActive]}>
                    All Categories
                  </Text>
                </TouchableOpacity>
                {financeCategories.map((cat) => {
                  const active = draft.categoryId === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        setDraft((prev) => ({
                          ...prev,
                          categoryId: cat.id,
                          subcategoryName: '',
                        }))
                      }
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 4. Subcategory (Dynamic based on selected Category) */}
            {selectedCategory && availableSubcategories.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Tag size={14} color={colors.brand[700]} />
                  <Text style={styles.sectionLabel}>
                    SUBCATEGORY ({selectedCategory.name.toUpperCase()})
                  </Text>
                </View>
                <View style={styles.chipGrid}>
                  <TouchableOpacity
                    style={[styles.chip, !draft.subcategoryName && styles.chipActive]}
                    onPress={() =>
                      setDraft((prev) => ({ ...prev, subcategoryName: '' }))
                    }
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        !draft.subcategoryName && styles.chipTextActive,
                      ]}
                    >
                      All Subcategories
                    </Text>
                  </TouchableOpacity>
                  {availableSubcategories.map((sub) => {
                    const active = draft.subcategoryName === sub.name;
                    return (
                      <TouchableOpacity
                        key={sub.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() =>
                          setDraft((prev) => ({ ...prev, subcategoryName: sub.name }))
                        }
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {sub.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 5. Account */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Wallet size={14} color={colors.slate[600]} />
                <Text style={styles.sectionLabel}>ACCOUNT</Text>
              </View>
              <View style={styles.chipGrid}>
                <TouchableOpacity
                  style={[styles.chip, !draft.accountId && styles.chipActive]}
                  onPress={() => setDraft((prev) => ({ ...prev, accountId: '' }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.chipText, !draft.accountId && styles.chipTextActive]}>
                    All Accounts
                  </Text>
                </TouchableOpacity>
                {accounts.map((acc) => {
                  const active = draft.accountId === acc.id;
                  return (
                    <TouchableOpacity
                      key={acc.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setDraft((prev) => ({ ...prev, accountId: acc.id }))}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {acc.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 6. Amount Range */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <IndianRupee size={14} color={colors.slate[600]} />
                <Text style={styles.sectionLabel}>AMOUNT RANGE (OPTIONAL)</Text>
              </View>
              <View style={styles.amountRow}>
                <View style={styles.amountCol}>
                  <Text style={styles.amountFieldLabel}>Min (₹)</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0"
                    placeholderTextColor={colors.slate[400]}
                    keyboardType="decimal-pad"
                    value={draft.minAmount}
                    onChangeText={(v) => handleAmountInput('minAmount', v)}
                  />
                </View>
                <View style={styles.amountCol}>
                  <Text style={styles.amountFieldLabel}>Max (₹)</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="Any"
                    placeholderTextColor={colors.slate[400]}
                    keyboardType="decimal-pad"
                    value={draft.maxAmount}
                    onChangeText={(v) => handleAmountInput('maxAmount', v)}
                  />
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footerActions}>
            <TouchableOpacity
              style={styles.resetBtn}
              onPress={handleReset}
              activeOpacity={0.75}
            >
              <RotateCcw size={15} color={colors.slate[700]} />
              <Text style={styles.resetBtnText}>Reset All</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.applyBtn}
              onPress={handleApply}
              activeOpacity={0.8}
            >
              <Check size={16} color={colors.white} />
              <Text style={styles.applyBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
  },
  backdropWide: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 24,
    maxHeight: '90%',
  },
  modalCardWide: {
    width: '100%',
    maxWidth: 540,
    borderRadius: 24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '86%',
  },
  modalCardNarrow: {
    padding: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.slate[900],
  },
  subtitle: {
    fontSize: 12,
    color: colors.slate[500],
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.slate[100],
    flexShrink: 0,
  },
  scrollArea: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 12,
    gap: 16,
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate[600],
    letterSpacing: 0.5,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.slate[100],
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  chipActive: {
    backgroundColor: colors.brand[100],
    borderColor: colors.brand[300],
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.slate[700],
  },
  chipTextActive: {
    fontWeight: '800',
    color: colors.brand[700],
  },
  customDateGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  customDateCol: {
    flex: 1,
    minWidth: 0,
  },
  amountRow: {
    flexDirection: 'row',
    gap: 10,
  },
  amountCol: {
    flex: 1,
    minWidth: 0,
  },
  amountFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate[500],
    marginBottom: 4,
  },
  amountInput: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate[300],
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '700',
    color: colors.slate[900],
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.slate[100],
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.slate[100],
    borderWidth: 1,
    borderColor: colors.slate[200],
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 48,
    gap: 6,
  },
  resetBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.slate[700],
  },
  applyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryButton,
    borderRadius: 14,
    paddingVertical: 13,
    minHeight: 48,
    gap: 8,
  },
  applyBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.white,
  },
});
