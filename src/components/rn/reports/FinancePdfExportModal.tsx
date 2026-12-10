import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  X,
  FileText,
  Download,
  Eye,
  Calendar,
} from 'lucide-react-native';
import { useWallet } from '../../../context/WalletContext';
import { useAuth } from '../../../context/AuthContext';
import { colors } from '../../../theme/colors';
import { formatRupees } from '../../../lib/currency';
import { useResponsive } from '../../../lib/useResponsive';
import { Transaction } from '../../../types';
import { DatePickerField } from '../DatePickerField';
import {
  FinancePdfScope,
  FinancePdfOptions,
  computeFinanceStatementData,
  buildFinanceStatementHtml,
  previewFinancePdf,
  downloadFinancePdf,
} from '../../../services/financePdfService';

interface FilteredExportContext {
  transactions: Transaction[];
  startDate?: string;
  endDate?: string;
  filterLabels: string[];
}

interface FinancePdfExportModalProps {
  visible: boolean;
  onClose: () => void;
  filteredContext?: FilteredExportContext | null;
}

export const FinancePdfExportModal: React.FC<FinancePdfExportModalProps> = ({
  visible,
  onClose,
  filteredContext = null,
}) => {
  const { transactions, categories, accounts, incomeExpenseSummary } = useWallet();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const { isNarrowMobile, isTablet, isDesktop } = useResponsive();
  const isWide = isTablet || isDesktop;

  const hasFiltered = Boolean(
    filteredContext && filteredContext.filterLabels.length > 0
  );

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const monthStartStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;

  const [scope, setScope] = useState<FinancePdfScope>('all');
  const [customStartDate, setCustomStartDate] = useState(monthStartStr);
  const [customEndDate, setCustomEndDate] = useState(todayStr);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeCategoryBreakdown, setIncludeCategoryBreakdown] = useState(true);
  const [includeSubcategoryBreakdown, setIncludeSubcategoryBreakdown] = useState(true);
  const [includeAccountBreakdown, setIncludeAccountBreakdown] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [busyAction, setBusyAction] = useState<'preview' | 'download' | null>(null);

  useEffect(() => {
    if (visible) {
      setScope(hasFiltered ? 'filtered' : 'all');
    }
  }, [visible, hasFiltered]);

  const pdfOptions: FinancePdfOptions = useMemo(
    () => ({
      scope,
      startDate:
        scope === 'custom_range'
          ? customStartDate
          : scope === 'filtered'
          ? filteredContext?.startDate || ''
          : '',
      endDate:
        scope === 'custom_range'
          ? customEndDate
          : scope === 'filtered'
          ? filteredContext?.endDate || ''
          : '',
      includeSummary,
      includeCategoryBreakdown,
      includeSubcategoryBreakdown,
      includeAccountBreakdown,
      includeNotes,
      filteredTransactions:
        scope === 'filtered' ? filteredContext?.transactions : undefined,
      appliedFilterLabels:
        scope === 'filtered' ? filteredContext?.filterLabels : undefined,
      userName: profile?.fullName || user?.email?.split('@')[0] || 'Account Holder',
      userEmail: user?.email || undefined,
    }),
    [
      scope,
      customStartDate,
      customEndDate,
      filteredContext,
      includeSummary,
      includeCategoryBreakdown,
      includeSubcategoryBreakdown,
      includeAccountBreakdown,
      includeNotes,
      profile,
      user,
    ]
  );

  const previewStats = useMemo(
    () =>
      computeFinanceStatementData(
        transactions,
        categories,
        accounts,
        incomeExpenseSummary.openingBalance,
        pdfOptions
      ),
    [
      transactions,
      categories,
      accounts,
      incomeExpenseSummary.openingBalance,
      pdfOptions,
    ]
  );

  const handlePreview = async () => {
    if (busyAction) return;
    setBusyAction('preview');
    try {
      const { html } = buildFinanceStatementHtml(
        transactions,
        categories,
        accounts,
        incomeExpenseSummary.openingBalance,
        pdfOptions
      );
      await previewFinancePdf(html);
    } catch (err: any) {
      Alert.alert('Preview Failed', err?.message || 'Could not open PDF preview.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    if (busyAction) return;
    setBusyAction('download');
    try {
      const result = await downloadFinancePdf(
        transactions,
        categories,
        accounts,
        incomeExpenseSummary.openingBalance,
        pdfOptions
      );
      Alert.alert(
        'PDF Ready',
        `Generated ${result.filename} (${result.recordCount} transactions).`
      );
    } catch (err: any) {
      Alert.alert('Export Failed', err?.message || 'Could not generate PDF statement.');
    } finally {
      setBusyAction(null);
    }
  };

  const scopeOptions: { key: FinancePdfScope; label: string; disabled?: boolean }[] = [
    { key: 'all', label: 'All Transactions' },
    {
      key: 'filtered',
      label: hasFiltered && filteredContext
        ? `Filtered (${filteredContext.transactions.length})`
        : 'Currently Filtered',
      disabled: !hasFiltered,
    },
    { key: 'custom_range', label: 'Custom Date Range' },
    { key: 'income_only', label: 'Income Only' },
    { key: 'expense_only', label: 'Expense Only' },
  ];

  const switches: {
    label: string;
    value: boolean;
    onValueChange: (v: boolean) => void;
  }[] = [
    {
      label: 'Include Financial Summary',
      value: includeSummary,
      onValueChange: setIncludeSummary,
    },
    {
      label: 'Include Category Breakdown',
      value: includeCategoryBreakdown,
      onValueChange: setIncludeCategoryBreakdown,
    },
    {
      label: 'Include Subcategory Breakdown',
      value: includeSubcategoryBreakdown,
      onValueChange: setIncludeSubcategoryBreakdown,
    },
    {
      label: 'Include Account Breakdown',
      value: includeAccountBreakdown,
      onValueChange: setIncludeAccountBreakdown,
    },
    {
      label: 'Include Transaction Notes',
      value: includeNotes,
      onValueChange: setIncludeNotes,
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, isWide && styles.backdropWide]}>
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
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <FileText size={18} color={colors.brand[700]} />
              </View>
              <View style={styles.headerTextCol}>
                <Text style={styles.title} numberOfLines={1}>
                  Export Finance PDF
                </Text>
                <Text style={styles.subtitle} numberOfLines={1}>
                  A4 Income &amp; Expense Statement
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <X size={20} color={colors.slate[600]} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
          >
            {/* Scope Selection */}
            <Text style={styles.sectionLabel}>EXPORT TRANSACTIONS</Text>
            <View style={styles.chipGrid}>
              {scopeOptions.map((opt) => {
                const active = scope === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.scopeChip,
                      active && styles.scopeChipActive,
                      opt.disabled && styles.scopeChipDisabled,
                    ]}
                    onPress={() => !opt.disabled && setScope(opt.key)}
                    disabled={opt.disabled}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.scopeChipText,
                        active && styles.scopeChipTextActive,
                        opt.disabled && styles.scopeChipTextDisabled,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom Date Range */}
            {scope === 'custom_range' && (
              <View style={styles.customDateCard}>
                <View style={styles.customDateHeader}>
                  <Calendar size={14} color={colors.brand[700]} />
                  <Text style={styles.customDateTitle}>Select Reporting Period</Text>
                </View>
                <View style={styles.customDateRow}>
                  <View style={styles.customDateCol}>
                    <DatePickerField
                      label="FROM"
                      value={customStartDate}
                      onChange={setCustomStartDate}
                    />
                  </View>
                  <View style={styles.customDateCol}>
                    <DatePickerField
                      label="TO"
                      value={customEndDate}
                      onChange={setCustomEndDate}
                    />
                  </View>
                </View>
              </View>
            )}

            {/* Statement Preview Strip */}
            <View style={styles.previewCard}>
              <View style={styles.previewRow}>
                <View style={styles.previewCell}>
                  <Text style={styles.previewLabel}>Opening</Text>
                  <Text style={styles.previewVal} numberOfLines={1}>
                    {formatRupees(previewStats.openingBalance)}
                  </Text>
                </View>
                <View style={styles.previewCell}>
                  <Text style={styles.previewLabel}>Income</Text>
                  <Text style={[styles.previewVal, { color: colors.income.text }]} numberOfLines={1}>
                    +{formatRupees(previewStats.totalIncome)}
                  </Text>
                </View>
                <View style={styles.previewCell}>
                  <Text style={styles.previewLabel}>Expense</Text>
                  <Text style={[styles.previewVal, { color: colors.expense.text }]} numberOfLines={1}>
                    -{formatRupees(previewStats.totalExpense)}
                  </Text>
                </View>
                <View style={styles.previewCell}>
                  <Text style={styles.previewLabel}>Closing</Text>
                  <Text style={[styles.previewVal, { color: colors.brand[700] }]} numberOfLines={1}>
                    {formatRupees(previewStats.closingBalance)}
                  </Text>
                </View>
              </View>
              <Text style={styles.previewCountText}>
                {previewStats.exportedTransactions.length} personal Finance records will be included
              </Text>
            </View>

            {/* Optional Switches */}
            <Text style={styles.sectionLabel}>STATEMENT SECTIONS</Text>
            <View style={styles.switchList}>
              {switches.map((sw, idx) => (
                <View
                  key={sw.label}
                  style={[
                    styles.switchRow,
                    idx > 0 && styles.switchRowDivider,
                  ]}
                >
                  <Text style={styles.switchLabel}>{sw.label}</Text>
                  <Switch
                    value={sw.value}
                    onValueChange={sw.onValueChange}
                    trackColor={{ false: colors.slate[200], true: colors.brand[200] }}
                    thumbColor={sw.value ? colors.brand[600] : colors.slate[400]}
                  />
                </View>
              ))}
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footerActions}>
            <TouchableOpacity
              style={styles.previewBtn}
              onPress={handlePreview}
              disabled={busyAction !== null}
              activeOpacity={0.75}
            >
              {busyAction === 'preview' ? (
                <ActivityIndicator size="small" color={colors.brand[700]} />
              ) : (
                <>
                  <Eye size={16} color={colors.brand[700]} />
                  <Text style={styles.previewBtnText}>Preview PDF</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.downloadBtn}
              onPress={handleDownload}
              disabled={busyAction !== null}
              activeOpacity={0.8}
            >
              {busyAction === 'download' ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <>
                  <Download size={16} color={colors.white} />
                  <Text style={styles.downloadBtnText}>Download PDF</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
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
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.slate[900],
  },
  subtitle: {
    fontSize: 12,
    color: colors.slate[500],
    marginTop: 1,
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
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate[600],
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  scopeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.slate[100],
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  scopeChipActive: {
    backgroundColor: colors.brand[100],
    borderColor: colors.brand[300],
  },
  scopeChipDisabled: {
    opacity: 0.45,
  },
  scopeChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.slate[700],
  },
  scopeChipTextActive: {
    fontWeight: '800',
    color: colors.brand[700],
  },
  scopeChipTextDisabled: {
    color: colors.slate[400],
  },
  customDateCard: {
    backgroundColor: colors.slate[50],
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.slate[200],
    padding: 12,
    marginBottom: 14,
  },
  customDateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  customDateTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand[700],
  },
  customDateRow: {
    flexDirection: 'row',
    gap: 10,
  },
  customDateCol: {
    flex: 1,
    minWidth: 0,
  },
  previewCard: {
    backgroundColor: colors.slate[50],
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.slate[200],
    padding: 12,
    marginBottom: 14,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  previewCell: {
    flex: 1,
    minWidth: 0,
  },
  previewLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.slate[500],
    textTransform: 'uppercase',
  },
  previewVal: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.slate[900],
    marginTop: 2,
  },
  previewCountText: {
    fontSize: 11,
    color: colors.slate[500],
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.slate[200],
  },
  switchList: {
    backgroundColor: colors.slate[50],
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.slate[200],
    paddingHorizontal: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 10,
  },
  switchRowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.slate[200],
  },
  switchLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
    color: colors.slate[800],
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
  previewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: 14,
    paddingVertical: 13,
    minHeight: 48,
    gap: 6,
  },
  previewBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.brand[700],
  },
  downloadBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryButton,
    borderRadius: 14,
    paddingVertical: 13,
    minHeight: 48,
    gap: 6,
  },
  downloadBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.white,
  },
});
