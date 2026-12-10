import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  X,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
  UserCheck,
  UserPlus,
  User,
  Phone,
  Info,
} from 'lucide-react-native';
import { useWallet } from '../../context/WalletContext';
import { colors } from '../../theme/colors';
import { formatRupees } from '../../lib/currency';
import { DateTimePickerField } from './DateTimePickerField';
import { Person } from '../../types';

interface KhataSettleModalProps {
  visible: boolean;
  mode: 'receive' | 'repay'; // 'receive' = smart receive money; 'repay' = debt paid back
  initialPersonId?: string;
  onClose: () => void;
}

export const KhataSettleModal: React.FC<KhataSettleModalProps> = ({
  visible,
  mode,
  initialPersonId,
  onClose,
}) => {
  const {
    people,
    creditDebtRecords,
    settleCreditDebt,
    addCreditDebt,
    addPerson,
  } = useWallet();

  const [selectedPersonId, setSelectedPersonId] = useState<string>('');
  const [isAddingNewPerson, setIsAddingNewPerson] = useState(false);
  const [personName, setPersonName] = useState('');
  const [personPhone, setPersonPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getNowLocal = () => {
    const n = new Date();
    const y = n.getFullYear();
    const m = String(n.getMonth() + 1).padStart(2, '0');
    const d = String(n.getDate()).padStart(2, '0');
    const hh = String(n.getHours()).padStart(2, '0');
    const mm = String(n.getMinutes()).padStart(2, '0');
    return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
  };

  const initialDateTime = getNowLocal();
  const [date, setDate] = useState(initialDateTime.date);
  const [time, setTime] = useState(initialDateTime.time);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const isReceive = mode === 'receive';

  // Deduplicate people by ID to guarantee unique React keys
  const uniquePeople = useMemo(() => {
    const map = new Map<string, Person>();
    for (const p of people) {
      if (p?.id && !map.has(p.id)) {
        map.set(p.id, p);
      }
    }
    return Array.from(map.values());
  }, [people]);

  // Helper to get pending credit (receivable) and pending debt (payable) per person
  const personBalancesMap = useMemo(() => {
    const map = new Map<
      string,
      {
        receivable: number;
        payable: number;
        pendingCreditRecords: typeof creditDebtRecords;
        pendingDebtRecords: typeof creditDebtRecords;
      }
    >();

    for (const p of uniquePeople) {
      const pRecords = creditDebtRecords.filter(
        (r) =>
          (r.personId === p.id || r.counterpartName.trim().toLowerCase() === p.name.trim().toLowerCase()) &&
          r.remainingAmount > 0
      );
      const pendingCreditRecords = pRecords.filter((r) => r.type === 'credit');
      const pendingDebtRecords = pRecords.filter((r) => r.type === 'debt');
      map.set(p.id, {
        receivable: pendingCreditRecords.reduce((sum, r) => sum + r.remainingAmount, 0),
        payable: pendingDebtRecords.reduce((sum, r) => sum + r.remainingAmount, 0),
        pendingCreditRecords,
        pendingDebtRecords,
      });
    }
    return map;
  }, [uniquePeople, creditDebtRecords]);

  // Eligible people for 'repay' mode (those I owe money to)
  const repayEligiblePeople = useMemo(() => {
    return uniquePeople
      .map((p) => {
        const bal = personBalancesMap.get(p.id);
        return {
          person: p,
          pendingRecords: bal?.pendingDebtRecords || [],
          totalPending: bal?.payable || 0,
        };
      })
      .filter((item) => item.totalPending > 0);
  }, [uniquePeople, personBalancesMap]);

  // Reset form when modal opens
  useEffect(() => {
    if (visible) {
      setAmount('');
      setNotes('');
      const current = getNowLocal();
      setDate(current.date);
      setTime(current.time);

      if (isReceive) {
        if (initialPersonId && uniquePeople.some((p) => p.id === initialPersonId)) {
          const matched = uniquePeople.find((p) => p.id === initialPersonId)!;
          setSelectedPersonId(matched.id);
          setIsAddingNewPerson(false);
          setPersonName(matched.name);
          setPersonPhone(matched.phone || '');
        } else if (uniquePeople.length > 0) {
          // Prefer selecting first person who owes money, else first person
          const firstWithReceivable = uniquePeople.find(
            (p) => (personBalancesMap.get(p.id)?.receivable || 0) > 0
          );
          const defaultPerson = firstWithReceivable || uniquePeople[0];
          setSelectedPersonId(defaultPerson.id);
          setIsAddingNewPerson(false);
          setPersonName(defaultPerson.name);
          setPersonPhone(defaultPerson.phone || '');
        } else {
          setSelectedPersonId('');
          setIsAddingNewPerson(true);
          setPersonName('');
          setPersonPhone('');
        }
      } else {
        setIsAddingNewPerson(false);
        if (initialPersonId && repayEligiblePeople.some((e) => e.person.id === initialPersonId)) {
          setSelectedPersonId(initialPersonId);
        } else if (repayEligiblePeople.length > 0) {
          setSelectedPersonId(repayEligiblePeople[0].person.id);
        } else {
          setSelectedPersonId('');
        }
      }
    }
  }, [visible, isReceive, initialPersonId, uniquePeople, repayEligiblePeople, personBalancesMap]);

  const selectedPerson = useMemo(() => {
    if (isAddingNewPerson || !selectedPersonId) return undefined;
    return uniquePeople.find((p) => p.id === selectedPersonId);
  }, [isAddingNewPerson, selectedPersonId, uniquePeople]);

  const selectedPersonBalance = useMemo(() => {
    if (!selectedPerson) return { receivable: 0, payable: 0, pendingCreditRecords: [], pendingDebtRecords: [] };
    return (
      personBalancesMap.get(selectedPerson.id) || {
        receivable: 0,
        payable: 0,
        pendingCreditRecords: [],
        pendingDebtRecords: [],
      }
    );
  }, [selectedPerson, personBalancesMap]);

  const activeRepayData = useMemo(() => {
    return repayEligiblePeople.find((e) => e.person.id === selectedPersonId);
  }, [repayEligiblePeople, selectedPersonId]);

  const numericAmount = parseFloat(amount);
  const hasValidAmount = !isNaN(numericAmount) && numericAmount > 0;

  // Live preview calculation for Receive Money
  const receivePreview = useMemo(() => {
    if (!isReceive || !hasValidAmount) return null;

    const targetName = isAddingNewPerson
      ? personName.trim() || 'New Person'
      : selectedPerson?.name || 'Selected Person';

    const outstandingReceivable = selectedPersonBalance.receivable;
    const toDeduct = Math.min(numericAmount, outstandingReceivable);
    const remainingReceivableAfter = Math.max(0, outstandingReceivable - toDeduct);
    const toBorrow = Math.max(0, numericAmount - outstandingReceivable);

    return {
      targetName,
      outstandingReceivable,
      toDeduct,
      remainingReceivableAfter,
      toBorrow,
      newTotalPayable: selectedPersonBalance.payable + toBorrow,
    };
  }, [isReceive, hasValidAmount, numericAmount, isAddingNewPerson, personName, selectedPerson, selectedPersonBalance]);

  const handleSelectExistingPerson = (p: Person) => {
    setIsAddingNewPerson(false);
    setSelectedPersonId(p.id);
    setPersonName(p.name);
    setPersonPhone(p.phone || '');
  };

  const handleTapAddNewPerson = () => {
    setIsAddingNewPerson(true);
    setSelectedPersonId('');
    setPersonName('');
    setPersonPhone('');
  };

  const handlePersonNameChange = (text: string) => {
    setPersonName(text);
    const trimmed = text.trim().toLowerCase();
    const match = uniquePeople.find((p) => p.name.trim().toLowerCase() === trimmed);
    if (match) {
      setSelectedPersonId(match.id);
      if (!personPhone && match.phone) {
        setPersonPhone(match.phone);
      }
    } else {
      setSelectedPersonId('');
    }
  };

  const handleSubmit = async () => {
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount greater than ₹0.');
      return;
    }

    if (isReceive) {
      // 1. Resolve Person (existing or create new)
      let resolvedPerson: Person | undefined = selectedPerson;
      if (!resolvedPerson) {
        const cleanName = personName.trim();
        if (!cleanName) {
          Alert.alert('Required Field', 'Please select an existing person or enter a new person\'s name.');
          return;
        }
        const existingMatch = uniquePeople.find(
          (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (existingMatch) {
          resolvedPerson = existingMatch;
        }
      }

      setIsSubmitting(true);
      try {
        if (!resolvedPerson) {
          resolvedPerson = await addPerson({
            name: personName.trim(),
            phone: personPhone.trim() || undefined,
          });
        }

        const bal = personBalancesMap.get(resolvedPerson.id);
        const outstandingReceivable = bal?.receivable || 0;
        const toDeduct = Math.min(numAmount, outstandingReceivable);
        const toBorrow = Math.max(0, numAmount - outstandingReceivable);

        // Case A / C: Deduct from existing receivables (oldest first)
        if (toDeduct > 0 && bal) {
          let remainingToSettle = toDeduct;
          const sortedCredits = [...bal.pendingCreditRecords].sort((a, b) =>
            a.transactionDate.localeCompare(b.transactionDate)
          );
          for (const rec of sortedCredits) {
            if (remainingToSettle <= 0) break;
            const amountForRec = Math.min(rec.remainingAmount, remainingToSettle);
            await settleCreditDebt(
              rec.id,
              amountForRec,
              [],
              notes.trim() || undefined,
              date,
              time
            );
            remainingToSettle -= amountForRec;
          }
        }

        // Case B / C: Record new or excess amount as money borrowed from them
        if (toBorrow > 0) {
          const cleanNotes = notes.trim();
          const finalNotes = cleanNotes
            ? cleanNotes
            : toDeduct > 0
            ? `Excess received after clearing ${formatRupees(toDeduct)} receivable`
            : 'Money received (Borrowed)';

          await addCreditDebt({
            type: 'debt',
            counterpartName: resolvedPerson.name,
            counterpartPhone: resolvedPerson.phone || personPhone.trim() || undefined,
            personId: resolvedPerson.id,
            originalAmount: toBorrow,
            settledAmount: 0,
            status: 'pending',
            transactionDate: date,
            transactionTime: time,
            notes: finalNotes,
            attachments: [],
            repayments: [],
          });
        }

        if (toDeduct > 0 && toBorrow > 0) {
          Alert.alert(
            'Transaction Saved',
            `Cleared ${formatRupees(toDeduct)} owed by ${resolvedPerson.name} and recorded remaining ${formatRupees(toBorrow)} as borrowed.`
          );
        } else if (toDeduct > 0) {
          Alert.alert(
            'Payment Received',
            `Deducted ${formatRupees(toDeduct)} from ${resolvedPerson.name}'s outstanding balance.`
          );
        } else {
          Alert.alert(
            'Borrowed Recorded',
            `Recorded ${formatRupees(toBorrow)} borrowed from ${resolvedPerson.name}.`
          );
        }
        onClose();
      } catch (err: any) {
        console.error('[KhataSettle Receive Error]', err);
        Alert.alert('Save Failed', err.message || 'Could not record transaction.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Repay Mode (used from Person Ledger)
    if (!activeRepayData) {
      Alert.alert('Select Person', 'Please select a person to record this repayment.');
      return;
    }

    if (numAmount > activeRepayData.totalPending) {
      Alert.alert(
        'Amount Exceeds Balance',
        `Repayment cannot exceed total pending balance of ${formatRupees(activeRepayData.totalPending)}.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let remainingToSettle = numAmount;
      const recordsToProcess = [...activeRepayData.pendingRecords].sort((a, b) =>
        a.transactionDate.localeCompare(b.transactionDate)
      );

      for (const rec of recordsToProcess) {
        if (remainingToSettle <= 0) break;
        const amountForRec = Math.min(rec.remainingAmount, remainingToSettle);
        await settleCreditDebt(
          rec.id,
          amountForRec,
          [],
          notes.trim() || undefined,
          date,
          time
        );
        remainingToSettle -= amountForRec;
      }

      Alert.alert(
        'Repayment Recorded',
        `Successfully recorded debt repayment of ${formatRupees(numAmount)} for ${activeRepayData.person.name}.`
      );
      onClose();
    } catch (err: any) {
      console.error('[KhataSettle Repay Error]', err);
      Alert.alert('Settlement Failed', err.message || 'Could not record repayment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
              <Text style={styles.title} numberOfLines={1}>
                {isReceive ? 'Receive Money' : 'Repay Money (Debt Repaid)'}
              </Text>
              <Text style={styles.subtitle}>
                {isReceive
                  ? 'Select a person or add a new one — balances adjust automatically'
                  : 'Record money you paid back to someone you owe'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <X size={20} color={colors.slate[600]} />
            </TouchableOpacity>
          </View>

          {!isReceive && repayEligiblePeople.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={[styles.emptyIconBox, styles.bgPay]}>
                <CheckCircle2 size={36} color={colors.payable.solid} />
              </View>
              <Text style={styles.emptyTitle}>No Pending Debts</Text>
              <Text style={styles.emptyText}>
                You have no outstanding debts to repay. All borrowed accounts are clear!
              </Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={onClose}>
                <Text style={styles.emptyBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
              {/* Person Selector */}
              {isReceive ? (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>SELECT PERSON OR ADD NEW *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillsScroll}>
                    <TouchableOpacity
                      key="__add_new_person__"
                      style={[
                        styles.personPill,
                        styles.addNewPill,
                        isAddingNewPerson && styles.addNewPillActive,
                      ]}
                      onPress={handleTapAddNewPerson}
                    >
                      <UserPlus
                        size={14}
                        color={isAddingNewPerson ? colors.white : colors.brand[700]}
                      />
                      <Text
                        style={[
                          styles.personPillText,
                          styles.addNewPillText,
                          isAddingNewPerson && styles.personPillTextActive,
                        ]}
                      >
                        + Add Person
                      </Text>
                    </TouchableOpacity>

                    {uniquePeople.map((p) => {
                      const isSel = !isAddingNewPerson && selectedPersonId === p.id;
                      const bal = personBalancesMap.get(p.id);
                      const recAmt = bal?.receivable || 0;
                      return (
                        <TouchableOpacity
                          key={p.id}
                          style={[styles.personPill, isSel && styles.personPillActive]}
                          onPress={() => handleSelectExistingPerson(p)}
                        >
                          <UserCheck size={14} color={isSel ? colors.white : colors.slate[600]} />
                          <Text style={[styles.personPillText, isSel && styles.personPillTextActive]}>
                            {p.name}
                            {recAmt > 0 ? ` (Owes ${formatRupees(recAmt)})` : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>SELECT PERSON (WHO DID YOU REPAY?) *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillsScroll}>
                    {repayEligiblePeople.map((item) => (
                      <TouchableOpacity
                        key={item.person.id}
                        style={[
                          styles.personPill,
                          selectedPersonId === item.person.id && styles.personPillActive,
                        ]}
                        onPress={() => setSelectedPersonId(item.person.id)}
                      >
                        <UserCheck
                          size={14}
                          color={selectedPersonId === item.person.id ? colors.white : colors.slate[600]}
                        />
                        <Text
                          style={[
                            styles.personPillText,
                            selectedPersonId === item.person.id && styles.personPillTextActive,
                          ]}
                        >
                          {item.person.name} ({formatRupees(item.totalPending)})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* New Person Inputs when "+ Add Person" is active */}
              {isReceive && isAddingNewPerson && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>NEW PERSON NAME *</Text>
                    <View style={[styles.iconInput, focusedField === 'personName' && styles.inputFocused]}>
                      <User size={15} color="#64748B" />
                      <TextInput
                        style={styles.inlineInput}
                        placeholder="Enter person or contact name..."
                        placeholderTextColor="#64748B"
                        value={personName}
                        onChangeText={handlePersonNameChange}
                        onFocus={() => setFocusedField('personName')}
                        onBlur={() => setFocusedField((prev) => (prev === 'personName' ? null : prev))}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>PHONE NUMBER (OPTIONAL)</Text>
                    <View style={[styles.iconInput, focusedField === 'personPhone' && styles.inputFocused]}>
                      <Phone size={15} color="#64748B" />
                      <TextInput
                        style={styles.inlineInput}
                        placeholder="e.g. 9876543210"
                        placeholderTextColor="#64748B"
                        keyboardType="phone-pad"
                        value={personPhone}
                        onChangeText={setPersonPhone}
                        onFocus={() => setFocusedField('personPhone')}
                        onBlur={() => setFocusedField((prev) => (prev === 'personPhone' ? null : prev))}
                      />
                    </View>
                  </View>
                </>
              )}

              {/* Existing Person Balance Summary Banner */}
              {isReceive && selectedPerson && (
                <View style={styles.balanceCard}>
                  <View style={styles.balanceRow}>
                    <Text style={styles.balanceLabel}>
                      {selectedPersonBalance.receivable > 0
                        ? `${selectedPerson.name} owes you`
                        : `No debt owed by ${selectedPerson.name}`}
                    </Text>
                    <Text
                      style={[
                        styles.balanceAmount,
                        selectedPersonBalance.receivable > 0 ? styles.textRec : styles.textMuted,
                      ]}
                    >
                      {formatRupees(selectedPersonBalance.receivable)}
                    </Text>
                  </View>
                </View>
              )}

              {!isReceive && activeRepayData && (
                <View style={styles.balanceCard}>
                  <View style={styles.balanceRow}>
                    <Text style={styles.balanceLabel}>Total Money You Owe</Text>
                    <Text style={[styles.balanceAmount, styles.textPay]}>
                      {formatRupees(activeRepayData.totalPending)}
                    </Text>
                  </View>
                </View>
              )}

              {/* Amount Input */}
              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.inputLabel}>AMOUNT RECEIVED (₹) *</Text>
                  {isReceive && selectedPersonBalance.receivable > 0 && (
                    <TouchableOpacity
                      onPress={() => setAmount(String(selectedPersonBalance.receivable))}
                    >
                      <Text style={styles.fullAmountBtnText}>
                        Receive Full ({formatRupees(selectedPersonBalance.receivable)})
                      </Text>
                    </TouchableOpacity>
                  )}
                  {!isReceive && activeRepayData && (
                    <TouchableOpacity
                      onPress={() => setAmount(String(activeRepayData.totalPending))}
                    >
                      <Text style={styles.fullAmountBtnText}>
                        Pay Full ({formatRupees(activeRepayData.totalPending)})
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                <TextInput
                  style={[styles.amountInput, focusedField === 'amount' && styles.inputFocused]}
                  placeholder="0.00"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                  onFocus={() => setFocusedField('amount')}
                  onBlur={() => setFocusedField((prev) => (prev === 'amount' ? null : prev))}
                />
              </View>

              {/* Transaction Preview Card (before saving) */}
              {isReceive && receivePreview && (selectedPerson || personName.trim().length > 0) && (
                <View style={styles.previewCard}>
                  <View style={styles.previewHeader}>
                    <Info size={14} color={colors.brand[700]} />
                    <Text style={styles.previewTitle}>Transaction Preview</Text>
                  </View>

                  {receivePreview.toDeduct > 0 && receivePreview.toBorrow === 0 && (
                    <View style={styles.previewBody}>
                      <Text style={styles.previewLine}>
                        • Deduct{' '}
                        <Text style={styles.previewBoldRec}>
                          {formatRupees(receivePreview.toDeduct)}
                        </Text>{' '}
                        from {receivePreview.targetName}&apos;s debt to you.
                      </Text>
                      <Text style={styles.previewSub}>
                        Remaining they owe you: {formatRupees(receivePreview.remainingReceivableAfter)}
                      </Text>
                    </View>
                  )}

                  {receivePreview.toDeduct === 0 && receivePreview.toBorrow > 0 && (
                    <View style={styles.previewBody}>
                      <Text style={styles.previewLine}>
                        • Record{' '}
                        <Text style={styles.previewBoldPay}>
                          {formatRupees(receivePreview.toBorrow)}
                        </Text>{' '}
                        as money you borrowed from {receivePreview.targetName}.
                      </Text>
                      <Text style={styles.previewSub}>
                        Your payable to {receivePreview.targetName}: {formatRupees(receivePreview.newTotalPayable)}
                      </Text>
                    </View>
                  )}

                  {receivePreview.toDeduct > 0 && receivePreview.toBorrow > 0 && (
                    <View style={styles.previewBody}>
                      <Text style={styles.previewLine}>
                        • 1. Clear{' '}
                        <Text style={styles.previewBoldRec}>
                          {formatRupees(receivePreview.toDeduct)}
                        </Text>{' '}
                        owed to you by {receivePreview.targetName} (Debt → ₹0).
                      </Text>
                      <Text style={styles.previewLine}>
                        • 2. Record remaining{' '}
                        <Text style={styles.previewBoldPay}>
                          {formatRupees(receivePreview.toBorrow)}
                        </Text>{' '}
                        as money borrowed from {receivePreview.targetName}.
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* Date & Time Field */}
              <DateTimePickerField
                date={date}
                time={time}
                onChange={(newDate, newTime) => {
                  setDate(newDate);
                  setTime(newTime);
                }}
                label={isReceive ? 'RECEIVED DATE & TIME' : 'REPAYMENT DATE & TIME'}
              />

              {/* Notes */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>NOTES / PAYMENT MODE</Text>
                <TextInput
                  style={[styles.textInput, styles.notesInput, focusedField === 'notes' && styles.inputFocused]}
                  placeholder="e.g. Received via GPay, Cash handed over, Bank transfer..."
                  placeholderTextColor="#64748B"
                  value={notes}
                  onChangeText={setNotes}
                  onFocus={() => setFocusedField('notes')}
                  onBlur={() => setFocusedField((prev) => (prev === 'notes' ? null : prev))}
                />
              </View>

              {/* Confirm Button */}
              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  isReceive ? styles.btnRec : styles.btnPay,
                  isSubmitting && { opacity: 0.7 },
                ]}
                onPress={handleSubmit}
                disabled={isSubmitting}
                activeOpacity={0.8}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <>
                    {isReceive ? (
                      <ArrowDownLeft size={18} color={colors.white} />
                    ) : (
                      <ArrowUpRight size={18} color={colors.white} />
                    )}
                    <Text style={styles.submitBtnText}>
                      {isReceive ? 'Confirm Receive Money' : 'Confirm Debt Repaid'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          )}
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
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
    padding: 22,
    paddingBottom: 34,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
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
  scrollContent: {
    maxHeight: 490,
  },
  inputGroup: {
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate[500],
    letterSpacing: 0.5,
  },
  fullAmountBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[600],
  },
  pillsScroll: {
    flexDirection: 'row',
    marginTop: 6,
  },
  personPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.slate[100],
    marginRight: 8,
  },
  personPillActive: {
    backgroundColor: colors.brand[600],
  },
  addNewPill: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
  },
  addNewPillActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  addNewPillText: {
    color: colors.brand[700],
  },
  personPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate[700],
  },
  personPillTextActive: {
    color: colors.white,
  },
  balanceCard: {
    backgroundColor: colors.slate[50],
    borderWidth: 1,
    borderColor: colors.slate[200],
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate[600],
    flex: 1,
  },
  balanceAmount: {
    fontSize: 17,
    fontWeight: '900',
  },
  textRec: {
    color: colors.receivable.solid,
  },
  textPay: {
    color: colors.payable.solid,
  },
  textMuted: {
    color: colors.slate[500],
  },
  inputFocused: {
    borderColor: '#0284C7',
  },
  amountInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
  },
  previewCard: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    gap: 6,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.brand[800],
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  previewBody: {
    gap: 4,
  },
  previewLine: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate[700],
    fontWeight: '600',
  },
  previewSub: {
    fontSize: 11.5,
    color: colors.slate[500],
    fontWeight: '600',
    marginTop: 2,
  },
  previewBoldRec: {
    fontWeight: '800',
    color: colors.receivable.text,
  },
  previewBoldPay: {
    fontWeight: '800',
    color: colors.payable.text,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  notesInput: {
    marginTop: 6,
  },
  iconInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 12,
    gap: 8,
    marginTop: 6,
  },
  inlineInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    paddingVertical: 14,
    marginTop: 8,
    gap: 8,
  },
  btnRec: {
    backgroundColor: colors.receivable.solid,
  },
  btnPay: {
    backgroundColor: colors.payable.solid,
  },
  submitBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  emptyIconBox: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  bgPay: {
    backgroundColor: colors.payable.bg,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.slate[900],
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: colors.slate[500],
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  emptyBtn: {
    backgroundColor: colors.brand[600],
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 14,
  },
  emptyBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
