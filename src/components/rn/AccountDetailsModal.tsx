import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import {
  X,
  Building2,
  Smartphone,
  Banknote,
  Landmark,
  ArrowRightLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Pencil,
  Trash2,
  Check,
  History,
  ShieldAlert,
} from 'lucide-react-native';
import { useWallet } from '../../context/WalletContext';
import { colors } from '../../theme/colors';
import { formatRupees } from '../../lib/currency';
import { formatDate, formatTime } from '../../lib/date';
import { AccountType } from '../../types';

interface AccountDetailsModalProps {
  visible: boolean;
  accountId: string | null;
  onClose: () => void;
  onOpenTransfer: () => void;
}

export const AccountDetailsModal: React.FC<AccountDetailsModalProps> = ({
  visible,
  accountId,
  onClose,
  onOpenTransfer,
}) => {
  const {
    accounts,
    transactions,
    accountTransfers,
    updateAccount,
    deleteAccount,
  } = useWallet();

  const account = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType>('bank');
  const [editOpeningBalance, setEditOpeningBalance] = useState('');
  const [editAccountNumber, setEditAccountNumber] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (account && visible) {
      setIsEditing(false);
      setEditName(account.name);
      setEditType(account.type);
      setEditOpeningBalance(String(account.openingBalance || 0));
      setEditAccountNumber(account.accountNumber || '');
    }
  }, [account?.id, visible]);

  const accountActivity = useMemo(() => {
    if (!account) return { items: [], totalInflow: 0, totalOutflow: 0, linkedCount: 0 };

    interface ActivityItem {
      id: string;
      title: string;
      date: string;
      time: string;
      amount: number;
      kind: 'income' | 'expense' | 'transfer_in' | 'transfer_out';
    }

    const items: ActivityItem[] = [];
    let totalInflow = 0;
    let totalOutflow = 0;

    for (const tx of transactions) {
      if (tx.accountId === account.id) {
        if (tx.type === 'income') {
          totalInflow += tx.amount;
          items.push({
            id: `tx-${tx.id}`,
            title: tx.title,
            date: tx.transactionDate,
            time: tx.transactionTime || '12:00',
            amount: tx.amount,
            kind: 'income',
          });
        } else if (tx.type === 'expense') {
          totalOutflow += tx.amount;
          items.push({
            id: `tx-${tx.id}`,
            title: tx.title,
            date: tx.transactionDate,
            time: tx.transactionTime || '12:00',
            amount: tx.amount,
            kind: 'expense',
          });
        }
      }
    }

    for (const tr of accountTransfers) {
      if (tr.fromAccountId === account.id) {
        const destAcc = accounts.find((a) => a.id === tr.toAccountId);
        totalOutflow += tr.amount;
        items.push({
          id: `tr-out-${tr.id}`,
          title: `Transfer to ${destAcc?.name || 'Account'}`,
          date: tr.date,
          time: tr.time || '12:00',
          amount: tr.amount,
          kind: 'transfer_out',
        });
      } else if (tr.toAccountId === account.id) {
        const srcAcc = accounts.find((a) => a.id === tr.fromAccountId);
        totalInflow += tr.amount;
        items.push({
          id: `tr-in-${tr.id}`,
          title: `Transfer from ${srcAcc?.name || 'Account'}`,
          date: tr.date,
          time: tr.time || '12:00',
          amount: tr.amount,
          kind: 'transfer_in',
        });
      }
    }

    items.sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return b.time.localeCompare(a.time);
    });

    return { items, totalInflow, totalOutflow, linkedCount: items.length };
  }, [account, transactions, accountTransfers, accounts]);

  if (!account) return null;

  const getIcon = (type: AccountType, size = 20) => {
    switch (type) {
      case 'cash':
        return <Banknote size={size} color={colors.income.text} />;
      case 'bank':
        return <Building2 size={size} color={colors.brand[700]} />;
      case 'upi':
        return <Smartphone size={size} color={colors.overview.text} />;
      default:
        return <Landmark size={size} color={colors.slate[600]} />;
    }
  };

  const accountTypes: { label: string; value: AccountType }[] = [
    { label: 'Bank', value: 'bank' },
    { label: 'UPI', value: 'upi' },
    { label: 'Cash', value: 'cash' },
    { label: 'Card / Other', value: 'custom' },
  ];

  const handleSaveEdit = async () => {
    const trimmed = editName.trim();
    if (!trimmed) {
      Alert.alert('Required', 'Please enter an account name.');
      return;
    }

    const parsedOpening = parseFloat(editOpeningBalance);
    const nextOpening = isNaN(parsedOpening) ? 0 : parsedOpening;

    setIsSaving(true);
    try {
      await updateAccount(account.id, {
        name: trimmed,
        type: editType,
        openingBalance: nextOpening,
        accountNumber: editAccountNumber.trim() || undefined,
        color:
          editType === 'bank'
            ? '#3b82f6'
            : editType === 'upi'
            ? '#6366f1'
            : editType === 'cash'
            ? '#10b981'
            : '#64748b',
        icon:
          editType === 'bank'
            ? 'Building2'
            : editType === 'upi'
            ? 'Smartphone'
            : editType === 'cash'
            ? 'Banknote'
            : 'Landmark',
      });
      setIsEditing(false);
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update account.');
    } finally {
      setIsSaving(false);
    }
  };

  const isSystemDefault =
    account.isDefault ||
    account.id === 'acc-cash' ||
    account.id === 'acc-bank' ||
    account.id === 'acc-upi';
  const hasBalance = Math.abs(account.currentBalance || 0) > 0.01;
  const hasLinkedActivity = accountActivity.linkedCount > 0;
  const canSafelyDelete = !isSystemDefault && !hasBalance && !hasLinkedActivity;

  const handleDeletePress = () => {
    if (isSystemDefault) {
      Alert.alert(
        'Protected Account',
        'Default system accounts cannot be deleted. You can rename or update its details instead.'
      );
      return;
    }

    if (hasBalance || hasLinkedActivity) {
      const reasons: string[] = [];
      if (hasBalance) reasons.push(`a non-zero balance (${formatRupees(account.currentBalance)})`);
      if (hasLinkedActivity) reasons.push(`${accountActivity.linkedCount} linked transaction(s)`);
      Alert.alert(
        'Cannot Delete Account',
        `This account has ${reasons.join(' and ')}. Transfer the remaining balance or reassign transactions before deleting.`
      );
      return;
    }

    Alert.alert(
      'Delete Account',
      `Are you sure you want to delete "${account.name}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteAccount(account.id);
            if (!res.success) {
              Alert.alert('Cannot Delete', res.error || 'Account deletion failed.');
              return;
            }
            onClose();
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View style={styles.headerIconBox}>{getIcon(account.type, 18)}</View>
              <View style={styles.headerTextWrap}>
                <Text style={styles.title} numberOfLines={1}>
                  {account.name}
                </Text>
                <Text style={styles.subtitle}>
                  {account.type.toUpperCase()}
                  {account.accountNumber ? ` • •••• ${account.accountNumber}` : ''}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={18} color={colors.slate[600]} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {/* Balance Card */}
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>CURRENT BALANCE</Text>
              <Text
                style={styles.balanceAmount}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {formatRupees(account.currentBalance || 0)}
              </Text>
              <View style={styles.flowRow}>
                <View style={styles.flowItem}>
                  <Text style={styles.flowLabel}>Total Inflow</Text>
                  <Text style={[styles.flowVal, { color: colors.income.text }]}>
                    +{formatRupees(accountActivity.totalInflow)}
                  </Text>
                </View>
                <View style={styles.flowDivider} />
                <View style={styles.flowItem}>
                  <Text style={styles.flowLabel}>Total Outflow</Text>
                  <Text style={[styles.flowVal, { color: colors.expense.text }]}>
                    -{formatRupees(accountActivity.totalOutflow)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Quick Actions */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.actionBtnOutline}
                onPress={() => {
                  onClose();
                  onOpenTransfer();
                }}
                activeOpacity={0.8}
              >
                <ArrowRightLeft size={14} color={colors.brand[700]} />
                <Text style={styles.actionBtnOutlineText}>Transfer</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionBtnOutline}
                onPress={() => setIsEditing((v) => !v)}
                activeOpacity={0.8}
              >
                <Pencil size={14} color={colors.brand[700]} />
                <Text style={styles.actionBtnOutlineText}>
                  {isEditing ? 'Cancel Edit' : 'Edit Account'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.deleteIconBtn,
                  !canSafelyDelete && styles.deleteIconBtnMuted,
                ]}
                onPress={handleDeletePress}
                activeOpacity={0.8}
              >
                <Trash2
                  size={15}
                  color={canSafelyDelete ? colors.expense.text : colors.slate[400]}
                />
              </TouchableOpacity>
            </View>

            {/* Edit Form */}
            {isEditing && (
              <View style={styles.editCard}>
                <Text style={styles.editSectionTitle}>Edit Account Details</Text>

                <Text style={styles.fieldLabel}>ACCOUNT NAME *</Text>
                <TextInput
                  style={styles.textInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Account name"
                  placeholderTextColor="#64748B"
                />

                <Text style={[styles.fieldLabel, { marginTop: 10 }]}>ACCOUNT TYPE / ICON</Text>
                <View style={styles.typeRow}>
                  {accountTypes.map((t) => (
                    <TouchableOpacity
                      key={t.value}
                      style={[styles.typeChip, editType === t.value && styles.typeChipActive]}
                      onPress={() => setEditType(t.value)}
                    >
                      <Text
                        style={[
                          styles.typeChipText,
                          editType === t.value && styles.typeChipTextActive,
                        ]}
                      >
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.dualFields}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { marginTop: 10 }]}>OPENING BALANCE</Text>
                    <TextInput
                      style={styles.textInput}
                      value={editOpeningBalance}
                      onChangeText={setEditOpeningBalance}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { marginTop: 10 }]}>LAST 4 DIGITS</Text>
                    <TextInput
                      style={styles.textInput}
                      value={editAccountNumber}
                      onChangeText={setEditAccountNumber}
                      keyboardType="numeric"
                      maxLength={4}
                      placeholder="Optional"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.saveBtn, isSaving && { opacity: 0.7 }]}
                  onPress={handleSaveEdit}
                  disabled={isSaving}
                  activeOpacity={0.8}
                >
                  <Check size={15} color={colors.white} />
                  <Text style={styles.saveBtnText}>
                    {isSaving ? 'Saving...' : 'Save Changes'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Deletion Protection Info */}
            {!canSafelyDelete && (
              <View style={styles.protectionNote}>
                <ShieldAlert size={13} color={colors.slate[500]} />
                <Text style={styles.protectionText}>
                  {isSystemDefault
                    ? 'Default system account (protected from deletion).'
                    : 'Protected: clear balance and linked transactions before deleting.'}
                </Text>
              </View>
            )}

            {/* Account Activity History */}
            <View style={styles.historySection}>
              <View style={styles.historyHeader}>
                <History size={14} color={colors.slate[600]} />
                <Text style={styles.historyTitle}>
                  Account Activity ({accountActivity.items.length})
                </Text>
              </View>

              {accountActivity.items.length === 0 ? (
                <View style={styles.emptyHistory}>
                  <Text style={styles.emptyHistoryText}>
                    No transactions or transfers recorded for this account yet.
                  </Text>
                </View>
              ) : (
                <View style={styles.activityList}>
                  {accountActivity.items.slice(0, 30).map((item, idx) => {
                    const isPositive = item.kind === 'income' || item.kind === 'transfer_in';
                    const isTransfer =
                      item.kind === 'transfer_in' || item.kind === 'transfer_out';
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.activityRow,
                          idx === Math.min(29, accountActivity.items.length - 1) &&
                            styles.activityRowLast,
                        ]}
                      >
                        <View
                          style={[
                            styles.activityIconBox,
                            {
                              backgroundColor: isTransfer
                                ? '#E0F2FE'
                                : isPositive
                                ? '#ECFDF5'
                                : '#FFF1F2',
                            },
                          ]}
                        >
                          {isTransfer ? (
                            <ArrowRightLeft size={14} color={colors.brand[700]} />
                          ) : isPositive ? (
                            <ArrowDownLeft size={14} color={colors.income.text} />
                          ) : (
                            <ArrowUpRight size={14} color={colors.expense.text} />
                          )}
                        </View>
                        <View style={styles.activityInfo}>
                          <Text style={styles.activityTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.activityMeta}>
                            {formatDate(item.date)} • {formatTime(item.time)}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.activityAmount,
                            {
                              color: isPositive ? colors.income.text : colors.expense.text,
                            },
                          ]}
                        >
                          {isPositive ? '+' : '-'}
                          {formatRupees(item.amount)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate[200],
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    flexShrink: 0,
  },
  scrollBody: {
    paddingTop: 14,
    paddingBottom: 24,
    gap: 12,
  },
  balanceCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
  },
  balanceLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  balanceAmount: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
    marginBottom: 10,
  },
  flowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  flowItem: {
    flex: 1,
  },
  flowDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 12,
  },
  flowLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
  },
  flowVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0369A1',
    borderRadius: 10,
    paddingVertical: 9,
  },
  actionBtnOutlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369A1',
  },
  deleteIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtnMuted: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  editCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
  },
  editSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 4,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typeChipActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#BAE6FD',
  },
  typeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  typeChipTextActive: {
    color: '#0369A1',
    fontWeight: '700',
  },
  dualFields: {
    flexDirection: 'row',
    gap: 8,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0284C7',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 12,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  protectionNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  protectionText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  historySection: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 12,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  historyTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyHistory: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyHistoryText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  activityList: {
    gap: 2,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  activityRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  activityIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  activityInfo: {
    flex: 1,
    minWidth: 0,
  },
  activityTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  activityMeta: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  activityAmount: {
    fontSize: 12.5,
    fontWeight: '800',
    flexShrink: 0,
  },
});
