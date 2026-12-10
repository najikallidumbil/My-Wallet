import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  X,
  Camera,
  Image as ImageIcon,
  FileText,
  Trash2,
  Check,
  User,
  Phone,
  BookUser,
  History,
  ChevronDown,
  Building2,
  Smartphone,
  Banknote,
  Wallet,
  Search,
} from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useWallet } from '../../context/WalletContext';
import { colors } from '../../theme/colors';
import { Attachment, Transaction } from '../../types';
import { useResponsive } from '../../lib/useResponsive';
import { PhoneSelectorModal } from './PhoneSelectorModal';
import {
  pickContactFromDevice,
  openDeviceSettings,
  ContactPhoneNumber,
} from '../../lib/contactPicker';
import { DateTimePickerField } from './DateTimePickerField';
import { DatePickerField } from './DatePickerField';
import { CategorySelector } from './CategorySelector';

interface QuickAddModalProps {
  visible: boolean;
  onClose: () => void;
  initialMode?: 'income' | 'expense' | 'credit' | 'debt';
  initialPersonName?: string;
  initialPersonPhone?: string;
  editingTransaction?: Transaction | null;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  visible,
  onClose,
  initialMode = 'expense',
  initialPersonName = '',
  initialPersonPhone = '',
  editingTransaction = null,
}) => {
  const {
    transactions,
    categories,
    accounts,
    people,
    quickAdd,
    updateTransaction,
    addPerson,
  } = useWallet();

  const { isNarrowMobile, isTablet, isDesktop } = useResponsive();
  const isWide = isTablet || isDesktop;
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const amountInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const isSubmittingRef = useRef(false);
  const wasVisibleRef = useRef(false);

  const [mode, setMode] = useState<'income' | 'expense' | 'credit' | 'debt'>(initialMode);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState<string | undefined>(undefined);
  const [subcategoryName, setSubcategoryName] = useState<string | undefined>(undefined);
  const [accountId, setAccountId] = useState(accounts[0]?.id || 'acc-cash');
  const [personName, setPersonName] = useState('');
  const [personPhone, setPersonPhone] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isImportingContact, setIsImportingContact] = useState(false);
  const [isPhoneModalVisible, setIsPhoneModalVisible] = useState(false);
  const [pendingContactPhones, setPendingContactPhones] = useState<ContactPhoneNumber[]>([]);
  const [pendingContactName, setPendingContactName] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [isAccountModalVisible, setIsAccountModalVisible] = useState(false);
  const [accountSearchQuery, setAccountSearchQuery] = useState('');

  // Deduplicated, ranked title history per mode (strictly Finance income/expense only)
  const learnedTitleEntries = useMemo(() => {
    if (mode !== 'income' && mode !== 'expense') return [];

    const map = new Map<
      string,
      {
        key: string;
        title: string;
        categoryId: string;
        subcategoryId?: string;
        subcategoryName?: string;
        count: number;
        lastUsed: string;
      }
    >();

    for (const tx of transactions) {
      if (tx.type !== mode) continue;
      const trimmed = (tx.title || '').trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      const txStamp = `${tx.transactionDate || ''}T${tx.transactionTime || '00:00'}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          title: trimmed,
          categoryId: tx.categoryId,
          subcategoryId: tx.subcategoryId,
          subcategoryName: tx.subcategoryName,
          count: 1,
          lastUsed: txStamp,
        });
      } else {
        existing.count += 1;
        if (txStamp >= existing.lastUsed) {
          existing.lastUsed = txStamp;
          existing.title = trimmed;
          existing.categoryId = tx.categoryId;
          existing.subcategoryId = tx.subcategoryId;
          existing.subcategoryName = tx.subcategoryName;
        }
      }
    }

    return Array.from(map.values());
  }, [transactions, mode]);

  const titleSuggestions = useMemo(() => {
    const query = title.trim().toLowerCase();
    if (!showTitleSuggestions || !query || (mode !== 'income' && mode !== 'expense')) {
      return [];
    }

    return learnedTitleEntries
      .filter((entry) => entry.key.includes(query))
      .sort((a, b) => {
        const aPrefix = a.key.startsWith(query) ? 1 : 0;
        const bPrefix = b.key.startsWith(query) ? 1 : 0;
        if (aPrefix !== bPrefix) return bPrefix - aPrefix;
        if (a.count !== b.count) return b.count - a.count;
        return b.lastUsed.localeCompare(a.lastUsed);
      })
      .slice(0, 5);
  }, [learnedTitleEntries, showTitleSuggestions, title, mode]);

  const handleSelectTitleSuggestion = (item: (typeof learnedTitleEntries)[number]) => {
    setTitle(item.title);
    setShowTitleSuggestions(false);

    const matchedCat = categories.find((c) => c.id === item.categoryId && c.type === mode);
    if (matchedCat) {
      setCategoryId(matchedCat.id);
      const matchedSub = (matchedCat.subcategories || []).find(
        (s) =>
          (item.subcategoryId && s.id === item.subcategoryId) ||
          (item.subcategoryName &&
            s.name.trim().toLowerCase() === item.subcategoryName.trim().toLowerCase())
      );
      if (matchedSub) {
        setSubcategoryId(matchedSub.id);
        setSubcategoryName(matchedSub.name);
      } else {
        setSubcategoryId(undefined);
        setSubcategoryName(undefined);
      }
    }
  };

  const renderHighlightedTitle = (text: string, query: string) => {
    const q = query.trim();
    if (!q) return <Text style={styles.suggestionTitle}>{text}</Text>;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return <Text style={styles.suggestionTitle}>{text}</Text>;
    const before = text.slice(0, idx);
    const match = text.slice(idx, idx + q.length);
    const after = text.slice(idx + q.length);
    return (
      <Text style={styles.suggestionTitle} numberOfLines={1}>
        {before}
        <Text style={styles.suggestionTitleMatch}>{match}</Text>
        {after}
      </Text>
    );
  };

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
  const [dueDate, setDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditMode = Boolean(editingTransaction);

  // Synchronize state when modal opens (false -> true) without wiping entered values on background updates
  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      if (editingTransaction) {
        const editMode: 'income' | 'expense' =
          editingTransaction.type === 'income' ? 'income' : 'expense';
        setMode(editMode);
        setTitle(editingTransaction.title || '');
        setAmount(
          editingTransaction.amount !== undefined && editingTransaction.amount !== null
            ? String(editingTransaction.amount)
            : ''
        );
        setCategoryId(editingTransaction.categoryId || '');
        setSubcategoryId(editingTransaction.subcategoryId);
        setSubcategoryName(editingTransaction.subcategoryName);
        setAccountId(
          editingTransaction.accountId && accounts.some((a) => a.id === editingTransaction.accountId)
            ? editingTransaction.accountId
            : accounts[0]?.id || 'acc-cash'
        );
        const current = getNowLocal();
        setDate(editingTransaction.transactionDate || current.date);
        setTime(editingTransaction.transactionTime || current.time);
        setNotes(editingTransaction.description || '');
        setAttachments(
          editingTransaction.attachments ? [...editingTransaction.attachments] : []
        );
        setPersonName('');
        setPersonPhone('');
        setSelectedPersonId(null);
        setDueDate('');
        setIsAccountModalVisible(false);
        setAccountSearchQuery('');
        setShowTitleSuggestions(false);
        wasVisibleRef.current = true;
        return;
      }

      setMode(initialMode);
      setTitle('');
      setAmount('');
      setPersonName(initialPersonName);
      setPersonPhone(initialPersonPhone);
      if (initialPersonName) {
        const match = people.find(
          (p) => p.name.trim().toLowerCase() === initialPersonName.trim().toLowerCase()
        );
        setSelectedPersonId(match ? match.id : null);
      } else {
        setSelectedPersonId(null);
      }
      setIsImportingContact(false);
      setIsPhoneModalVisible(false);
      setPendingContactPhones([]);
      setPendingContactName('');
      setCategoryId('');
      setSubcategoryId(undefined);
      setSubcategoryName(undefined);
      setAccountId((prev) =>
        accounts.some((a) => a.id === prev) ? prev : accounts[0]?.id || 'acc-cash'
      );
      setIsAccountModalVisible(false);
      setAccountSearchQuery('');
      setNotes('');
      setAttachments([]);
      setDueDate('');
      setShowTitleSuggestions(false);
      const current = getNowLocal();
      setDate(current.date);
      setTime(current.time);

      const timer = setTimeout(() => {
        amountInputRef.current?.focus();
      }, 150);
      wasVisibleRef.current = true;
      return () => clearTimeout(timer);
    } else if (!visible) {
      wasVisibleRef.current = false;
    }
  }, [visible, initialMode, initialPersonName, initialPersonPhone, editingTransaction, people, accounts]);

  const handleAmountChange = (raw: string) => {
    // Allow only digits and a single decimal point with up to 2 decimal places
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (!cleaned) {
      setAmount('');
      return;
    }
    const dotIndex = cleaned.indexOf('.');
    if (dotIndex === -1) {
      setAmount(cleaned);
      return;
    }
    const intPart = cleaned.slice(0, dotIndex);
    const decPart = cleaned.slice(dotIndex + 1).replace(/\./g, '').slice(0, 2);
    setAmount(`${intPart}.${decPart}`);
  };

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || accounts[0],
    [accounts, accountId]
  );

  const filteredAccounts = useMemo(() => {
    const q = accountSearchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.type.toLowerCase().includes(q)
    );
  }, [accounts, accountSearchQuery]);

  const getAccountTypeLabel = (type: string) => {
    switch (type) {
      case 'cash':
        return 'Cash';
      case 'bank':
        return 'Bank Account';
      case 'upi':
        return 'Digital / UPI Wallet';
      default:
        return 'Account';
    }
  };

  const renderAccountIcon = (type: string, iconColor: string, size = 18) => {
    switch (type) {
      case 'bank':
        return <Building2 size={size} color={iconColor} />;
      case 'upi':
        return <Smartphone size={size} color={iconColor} />;
      case 'cash':
        return <Banknote size={size} color={iconColor} />;
      default:
        return <Wallet size={size} color={iconColor} />;
    }
  };

  // Filter categories by transaction type
  const availableCategories = useMemo(() => {
    return categories.filter((c) =>
      mode === 'income' ? c.type === 'income' : c.type === 'expense'
    );
  }, [categories, mode]);

  const handlePickContact = async () => {
    try {
      setIsImportingContact(true);
      const res = await pickContactFromDevice();
      if (res.success && res.contact) {
        const { name: importedName, phone: importedPhone, phones } = res.contact;
        setPersonName(importedName);

        // Check if imported contact matches an existing person in Khata records
        const matched = people.find(
          (p) => p.name.trim().toLowerCase() === importedName.trim().toLowerCase()
        );
        if (matched) {
          setSelectedPersonId(matched.id);
        } else {
          setSelectedPersonId(null);
        }

        if (phones && phones.length > 1) {
          // Multiple numbers: ask user to select their preferred number
          setPendingContactName(importedName);
          setPendingContactPhones(phones);
          setIsPhoneModalVisible(true);
        } else if (importedPhone) {
          setPersonPhone(importedPhone);
        } else {
          setPersonPhone('');
        }
      } else if (res.permissionDenied) {
        if (res.canOpenSettings) {
          Alert.alert(
            'Contacts Permission Required',
            'MY WALLET needs permission to access your device contacts so you can quickly add people to your Khata Book.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => openDeviceSettings() },
            ]
          );
        } else {
          Alert.alert(
            'Permission Denied',
            'Contacts permission was denied. You can enter the name and phone number manually, or enable permission in Settings.'
          );
        }
      } else if (!res.cancelled && res.error) {
        Alert.alert('Contacts Notice', res.error);
      }
    } catch (err) {
      console.warn('Contact picker error:', err);
      Alert.alert('Contacts Error', 'Could not access device contacts.');
    } finally {
      setIsImportingContact(false);
    }
  };

  const handlePersonNameChange = (text: string) => {
    setPersonName(text);
    const trimmed = text.trim().toLowerCase();
    const exactMatch = people.find((p) => p.name.trim().toLowerCase() === trimmed);
    if (exactMatch) {
      setSelectedPersonId(exactMatch.id);
      if (!personPhone && exactMatch.phone) {
        setPersonPhone(exactMatch.phone);
      }
    } else {
      setSelectedPersonId(null);
    }
  };

  const handleTakePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'Camera permission is required to capture receipt photos.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const newAttachment: Attachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: asset.fileName || `Photo_${Date.now()}.jpg`,
          fileType: 'image/jpeg',
          fileSize: asset.fileSize || 0,
          storagePath: asset.uri,
          dataUrl: asset.uri,
          createdAt: new Date().toISOString(),
        };
        setAttachments((prev) => [...prev, newAttachment]);
      }
    } catch (err) {
      console.warn('Camera error:', err);
      Alert.alert('Camera Error', 'Could not access device camera.');
    }
  };

  const handleChooseImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'Media library access is required to attach receipt images.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
        allowsMultipleSelection: true,
      });

      if (!result.canceled && result.assets) {
        const newAtts: Attachment[] = result.assets.map((asset) => ({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: asset.fileName || `Image_${Date.now()}.jpg`,
          fileType: 'image/jpeg',
          fileSize: asset.fileSize || 0,
          storagePath: asset.uri,
          dataUrl: asset.uri,
          createdAt: new Date().toISOString(),
        }));
        setAttachments((prev) => [...prev, ...newAtts]);
      }
    } catch (err) {
      console.warn('Image picker error:', err);
      Alert.alert('Error', 'Could not open image gallery.');
    }
  };

  const handleChoosePDF = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const newAttachment: Attachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: asset.name,
          fileType: 'application/pdf',
          fileSize: asset.size || 0,
          storagePath: asset.uri,
          dataUrl: asset.uri,
          createdAt: new Date().toISOString(),
        };
        setAttachments((prev) => [...prev, newAttachment]);
      }
    } catch (err) {
      console.warn('Document picker error:', err);
      Alert.alert('Error', 'Could not open document picker.');
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSubmit = async () => {
    if (isSubmittingRef.current) return;

    const numAmount = parseFloat(amount);
    if (!amount.trim() || isNaN(numAmount) || !isFinite(numAmount) || numAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount greater than ₹0.');
      amountInputRef.current?.focus();
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (mode === 'income' || mode === 'expense') {
        const cleanTitle = title.trim();
        if (!cleanTitle) {
          Alert.alert(
            'Required Field',
            mode === 'income'
              ? 'Please enter an income source / title.'
              : 'Please enter a transaction title.'
          );
          return;
        }

        const resolvedCategoryId =
          categoryId || availableCategories[0]?.id || (mode === 'income' ? 'cat-inc-1' : 'cat-exp-1');
        const resolvedAccountId = accountId || accounts[0]?.id || 'acc-cash';

        if (editingTransaction) {
          await updateTransaction(editingTransaction.id, {
            type: mode,
            title: cleanTitle,
            amount: numAmount,
            categoryId: resolvedCategoryId,
            subcategoryId,
            subcategoryName,
            accountId: resolvedAccountId,
            transactionDate: date,
            transactionTime: time,
            description: notes.trim(),
            attachments,
          });
        } else {
          const res = await quickAdd({
            mode,
            title: cleanTitle,
            amount: numAmount,
            categoryId: resolvedCategoryId,
            subcategoryId,
            subcategoryName,
            accountId: resolvedAccountId,
            date,
            time,
            description: notes.trim(),
            attachments,
          });

          if (res && !res.success) {
            Alert.alert('Save Error', res.error || 'Failed to save transaction.');
            return;
          }

          if (res && res.isOffline) {
            Alert.alert('Saved Offline', 'Saved Offline – Will Sync Automatically');
          }
        }
      } else {
        // Credit or Debt (Khata)
        const cleanName = personName.trim();
        if (!cleanName) {
          Alert.alert('Required Field', 'Please enter or select the person\'s name.');
          return;
        }

        // Check if person exists in people (either by selected ID or case-insensitive name match)
        let matchedPerson =
          (selectedPersonId ? people.find((p) => p.id === selectedPersonId) : undefined) ||
          people.find((p) => p.name.trim().toLowerCase() === cleanName.toLowerCase());

        let resolvedPersonId: string;
        let counterpartName = cleanName;
        let counterpartPhone = personPhone.trim();

        if (matchedPerson) {
          resolvedPersonId = matchedPerson.id;
          counterpartName = matchedPerson.name;
          if (!counterpartPhone && matchedPerson.phone) {
            counterpartPhone = matchedPerson.phone;
          }
        } else {
          // Automatically create new person record
          const createdPerson = await addPerson({
            name: cleanName,
            phone: counterpartPhone || undefined,
          });
          resolvedPersonId = createdPerson.id;
          counterpartName = createdPerson.name;
        }

        const res = await quickAdd({
          mode,
          title: counterpartName,
          counterpartName,
          counterpartPhone: counterpartPhone || undefined,
          personId: resolvedPersonId,
          amount: numAmount,
          date,
          time,
          dueDate: dueDate.trim() || undefined,
          description: notes.trim(),
          attachments,
        });

        if (res && !res.success) {
          Alert.alert('Save Error', res.error || 'Failed to save Khata record.');
          return;
        }

        if (res && res.isOffline) {
          Alert.alert('Saved Offline', 'Saved Offline – Will Sync Automatically');
        }
      }

      onClose();
    } catch (err: any) {
      console.error('[QuickAdd Submit Error]', err);
      Alert.alert(
        'Save Notice',
        err.message || 'Could not complete save operation.'
      );
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const getModalTitle = () => {
    if (isEditMode) {
      return mode === 'income' ? 'Edit Income' : 'Edit Expense';
    }
    switch (mode) {
      case 'expense':
        return 'Add Expense';
      case 'income':
        return 'Add Income';
      case 'credit':
        return 'Give Money (Credit)';
      case 'debt':
        return 'Borrow Money (Debt)';
    }
  };

  const getModalSubtitle = () => {
    if (isEditMode) {
      return mode === 'income'
        ? 'Update income details • Recalculates cash balance'
        : 'Update expense details • Recalculates cash balance';
    }
    switch (mode) {
      case 'expense':
        return 'Personal expense • Deducts from cash balance';
      case 'income':
        return 'Personal income • Adds to cash balance';
      case 'credit':
        return 'Money given to person • Khata receivable (they owe you)';
      case 'debt':
        return 'Money borrowed from person • Khata payable (you owe them)';
    }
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
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleCol}>
              <Text style={styles.modalTitle}>{getModalTitle()}</Text>
              <Text style={styles.modalSubtitle}>{getModalSubtitle()}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7} accessibilityLabel="Close">
              <X size={20} color={colors.slate[600]} />
            </TouchableOpacity>
          </View>

          {/* Mode Selector Pill Strip */}
          <View style={styles.modeTabs}>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'expense' && styles.modeTabExpense]}
              onPress={() => setMode('expense')}
            >
              <Text
                style={[styles.modeTabText, mode === 'expense' && styles.modeTabTextActive]}
              >
                Expense
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, mode === 'income' && styles.modeTabIncome]}
              onPress={() => setMode('income')}
            >
              <Text
                style={[styles.modeTabText, mode === 'income' && styles.modeTabTextActive]}
              >
                Income
              </Text>
            </TouchableOpacity>

            {!isEditMode && (
              <>
                <TouchableOpacity
                  style={[styles.modeTab, mode === 'credit' && styles.modeTabCredit]}
                  onPress={() => setMode('credit')}
                >
                  <Text
                    style={[styles.modeTabText, mode === 'credit' && styles.modeTabTextActive]}
                  >
                    Lend (Credit)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeTab, mode === 'debt' && styles.modeTabDebt]}
                  onPress={() => setMode('debt')}
                >
                  <Text
                    style={[styles.modeTabText, mode === 'debt' && styles.modeTabTextActive]}
                  >
                    Borrow (Debt)
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={styles.formScrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bounces={false}
            overScrollMode="never"
          >
            {/* Amount Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>AMOUNT *</Text>
              <View
                style={[
                  styles.amountInputWrapper,
                  focusedField === 'amount' &&
                    (mode === 'income'
                      ? styles.amountFocusedIncome
                      : mode === 'expense'
                      ? styles.amountFocusedExpense
                      : styles.inputFocused),
                ]}
              >
                <Text
                  style={[
                    styles.currencyPrefix,
                    mode === 'income' && { color: colors.income.text },
                    mode === 'expense' && { color: colors.expense.text },
                  ]}
                >
                  ₹
                </Text>
                <TextInput
                  ref={amountInputRef}
                  style={styles.amountInput}
                  placeholder="0.00"
                  placeholderTextColor={colors.slate[400]}
                  keyboardType="decimal-pad"
                  returnKeyType="next"
                  value={amount}
                  onChangeText={handleAmountChange}
                  onFocus={() => setFocusedField('amount')}
                  onBlur={() => setFocusedField((prev) => (prev === 'amount' ? null : prev))}
                />
              </View>
            </View>

            {/* Dynamic Field 1: Title (Income/Expense) or Person Details (Credit/Debt) */}
            {mode === 'credit' || mode === 'debt' ? (
              <>
                {/* 1. Person Name Field with Integrated Contacts Icon */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>
                    {mode === 'credit'
                      ? 'PERSON NAME (WHO RECEIVED MONEY?) *'
                      : 'PERSON NAME (WHO LENT YOU MONEY?) *'}
                  </Text>

                  <View style={[styles.personInputContainer, focusedField === 'personName' && styles.inputFocused]}>
                    <User size={18} color="#64748B" style={styles.inputLeftIcon} />
                    <TextInput
                      style={styles.textInputWithIcon}
                      placeholder="Enter person's name"
                      placeholderTextColor="#64748B"
                      value={personName}
                      onChangeText={handlePersonNameChange}
                      autoCapitalize="words"
                      returnKeyType="next"
                      onFocus={() => setFocusedField('personName')}
                      onBlur={() => setFocusedField((prev) => (prev === 'personName' ? null : prev))}
                    />
                    {selectedPersonId ? (
                      <View style={styles.linkedBadge}>
                        <Check size={11} color={colors.income.text} />
                        <Text style={styles.linkedBadgeText}>Saved</Text>
                      </View>
                    ) : null}
                    <TouchableOpacity
                      style={styles.contactPickerBtn}
                      onPress={handlePickContact}
                      disabled={isImportingContact}
                      activeOpacity={0.7}
                      accessibilityLabel="Import from Contacts"
                    >
                      {isImportingContact ? (
                        <ActivityIndicator size="small" color={colors.brand[600]} />
                      ) : (
                        <BookUser size={18} color={colors.brand[600]} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                {/* 2. Phone Number Field Directly Below Person Name */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>
                    PHONE NUMBER (FOR WHATSAPP / SMS REMINDERS)
                  </Text>
                  <View style={[styles.personInputContainer, focusedField === 'personPhone' && styles.inputFocused]}>
                    <Phone size={18} color="#64748B" style={styles.inputLeftIcon} />
                    <TextInput
                      style={styles.textInputWithIcon}
                      placeholder="10-digit mobile number (optional)"
                      placeholderTextColor="#64748B"
                      keyboardType="phone-pad"
                      value={personPhone}
                      onChangeText={setPersonPhone}
                      onFocus={() => setFocusedField('personPhone')}
                      onBlur={() => setFocusedField((prev) => (prev === 'personPhone' ? null : prev))}
                    />
                    {personPhone ? (
                      <TouchableOpacity
                        onPress={() => setPersonPhone('')}
                        style={styles.clearPhoneBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <X size={14} color="#64748B" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                {/* Payment Due Date (Credit & Debt only) */}
                <DatePickerField
                  value={dueDate}
                  onChange={setDueDate}
                  label="EXPECTED REPAYMENT DUE DATE (OPTIONAL)"
                  placeholder="Select due date (optional)"
                />
              </>
            ) : (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  {mode === 'income' ? 'INCOME SOURCE / TITLE *' : 'TRANSACTION TITLE / PURPOSE *'}
                </Text>
                <TextInput
                  style={[styles.textInput, focusedField === 'title' && styles.inputFocused]}
                  placeholder={
                    mode === 'income'
                      ? 'e.g. Monthly Salary, Freelance project, Dividend...'
                      : 'e.g. Grocery shopping, Electricity bill, Dinner...'
                  }
                  placeholderTextColor="#64748B"
                  value={title}
                  onChangeText={(val) => {
                    setTitle(val);
                    setShowTitleSuggestions(val.trim().length > 0);
                  }}
                  onFocus={() => {
                    setFocusedField('title');
                    if (title.trim().length > 0) {
                      setShowTitleSuggestions(true);
                    }
                  }}
                  onBlur={() => {
                    setFocusedField((prev) => (prev === 'title' ? null : prev));
                    setTimeout(() => setShowTitleSuggestions(false), 150);
                  }}
                />

                {titleSuggestions.length > 0 && (
                  <View style={styles.suggestionBox}>
                    <ScrollView
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                      style={styles.suggestionScroll}
                    >
                      {titleSuggestions.map((item, idx) => {
                        const cat = categories.find(
                          (c) => c.id === item.categoryId && c.type === mode
                        );
                        const sub = cat?.subcategories?.find(
                          (s) =>
                            (item.subcategoryId && s.id === item.subcategoryId) ||
                            (item.subcategoryName &&
                              s.name.trim().toLowerCase() ===
                                item.subcategoryName.trim().toLowerCase())
                        );
                        const categoryLabel = cat
                          ? sub
                            ? `${cat.name} • ${sub.name}`
                            : cat.name
                          : item.subcategoryName || 'Uncategorized';

                        return (
                          <TouchableOpacity
                            key={item.key}
                            style={[
                              styles.suggestionItem,
                              idx === titleSuggestions.length - 1 && styles.suggestionItemLast,
                            ]}
                            onPress={() => handleSelectTitleSuggestion(item)}
                            activeOpacity={0.7}
                          >
                            <History size={14} color="#64748B" style={{ flexShrink: 0 }} />
                            <View style={styles.suggestionTextCol}>
                              {renderHighlightedTitle(item.title, title)}
                              <Text style={styles.suggestionCategory} numberOfLines={1}>
                                {categoryLabel}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </View>
            )}

            {/* Trackwallet-Inspired Category & Subcategory Selector (Income & Expense) */}
            {(mode === 'income' || mode === 'expense') && (
              <CategorySelector
                mode={mode}
                selectedCategoryId={categoryId || (availableCategories[0]?.id || '')}
                selectedSubcategoryId={subcategoryId}
                onSelect={(catId, subId, subName) => {
                  setCategoryId(catId);
                  setSubcategoryId(subId);
                  setSubcategoryName(subName);
                }}
              />
            )}

            {/* Account Selector (Income & Expense only) */}
            {(mode === 'income' || mode === 'expense') && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  {mode === 'income' ? 'DEPOSITED TO ACCOUNT' : 'PAID FROM ACCOUNT'}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.accountDropdownBtn,
                    isAccountModalVisible && styles.inputFocused,
                  ]}
                  onPress={() => {
                    setAccountSearchQuery('');
                    setIsAccountModalVisible(true);
                  }}
                  activeOpacity={0.75}
                >
                  <View style={styles.accountIconBadge}>
                    {renderAccountIcon(
                      selectedAccount?.type || 'cash',
                      colors.brand[700],
                      17
                    )}
                  </View>
                  <View style={styles.accountDropdownTextCol}>
                    <Text style={styles.accountDropdownName}>
                      {selectedAccount?.name || 'Select Account'}
                    </Text>
                    {selectedAccount && (
                      <Text style={styles.accountDropdownType}>
                        {getAccountTypeLabel(selectedAccount.type)}
                      </Text>
                    )}
                  </View>
                  <ChevronDown size={18} color={colors.slate[500]} style={{ flexShrink: 0 }} />
                </TouchableOpacity>
              </View>
            )}

            {/* ONE Single-Line Combined Date & Time Field */}
            <DateTimePickerField
              date={date}
              time={time}
              onChange={(newDate, newTime) => {
                setDate(newDate);
                setTime(newTime);
              }}
              label="TRANSACTION DATE & TIME"
            />

            {/* Notes / Description */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                {mode === 'credit' || mode === 'debt' ? 'LOAN NOTES / REASON' : 'NOTES / DETAILS'}
              </Text>
              <TextInput
                style={[styles.textInput, styles.notesInput, focusedField === 'notes' && styles.inputFocused]}
                placeholder={
                  mode === 'credit' || mode === 'debt'
                    ? 'Optional reason, terms or repayment details...'
                    : 'Optional notes or receipt reference...'
                }
                placeholderTextColor="#64748B"
                multiline
                numberOfLines={2}
                value={notes}
                onChangeText={setNotes}
                onFocus={() => setFocusedField('notes')}
                onBlur={() => setFocusedField((prev) => (prev === 'notes' ? null : prev))}
              />
            </View>

            {/* Attachments Section */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                ATTACHMENTS & RECEIPTS ({attachments.length})
              </Text>

              {/* Action Buttons: Take Photo, Choose Gallery, Choose PDF */}
              <View style={styles.attachBtnRow}>
                <TouchableOpacity
                  style={styles.attachBtn}
                  onPress={handleTakePhoto}
                  activeOpacity={0.7}
                >
                  <Camera size={16} color={colors.brand[600]} />
                  <Text style={styles.attachBtnText}>Camera</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.attachBtn}
                  onPress={handleChooseImage}
                  activeOpacity={0.7}
                >
                  <ImageIcon size={16} color={colors.brand[600]} />
                  <Text style={styles.attachBtnText}>Gallery</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.attachBtn}
                  onPress={handleChoosePDF}
                  activeOpacity={0.7}
                >
                  <FileText size={16} color={colors.brand[600]} />
                  <Text style={styles.attachBtnText}>PDF</Text>
                </TouchableOpacity>
              </View>

              {/* Previews List */}
              {attachments.length > 0 && (
                <View style={styles.previewGrid}>
                  {attachments.map((att) => {
                    const fileUri = att.dataUrl || att.storagePath;
                    const isImg =
                      att.fileType?.startsWith('image/') ||
                      fileUri?.match(/\.(jpg|jpeg|png|webp)/i);
                    return (
                      <View key={att.id} style={styles.previewItem}>
                        {isImg && fileUri ? (
                          <Image source={{ uri: fileUri }} style={styles.previewImage} />
                        ) : (
                          <View style={styles.previewPdfBox}>
                            <FileText size={24} color={colors.slate[600]} />
                            <Text style={styles.previewPdfName} numberOfLines={1}>
                              {att.fileName}
                            </Text>
                          </View>
                        )}
                        <TouchableOpacity
                          style={styles.removeAttachBtn}
                          onPress={() => handleRemoveAttachment(att.id)}
                        >
                          <Trash2 size={12} color={colors.white} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Submit Button */}
          <TouchableOpacity
            style={[
              styles.submitBtn,
              mode === 'expense' && styles.submitBtnExpense,
              mode === 'income' && styles.submitBtnIncome,
              mode === 'credit' && styles.submitBtnCredit,
              mode === 'debt' && styles.submitBtnDebt,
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
                <Check size={18} color={colors.white} />
                <Text style={styles.submitBtnText}>
                  {isEditMode
                    ? 'Update Transaction'
                    : `Save ${mode === 'credit' ? 'Credit Entry' : mode === 'debt' ? 'Debt Entry' : 'Transaction'}`}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <PhoneSelectorModal
        visible={isPhoneModalVisible}
        contactName={pendingContactName}
        phones={pendingContactPhones}
        onSelectPhone={(num) => {
          setPersonPhone(num);
          setIsPhoneModalVisible(false);
        }}
        onClose={() => setIsPhoneModalVisible(false)}
      />

      {/* Searchable Account Selector Modal */}
      <Modal
        visible={isAccountModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setIsAccountModalVisible(false)}
      >
        <View style={styles.accountModalBackdrop}>
          <View
            style={[
              styles.accountModalCard,
              { maxWidth: Math.min(windowWidth - 32, 420) },
            ]}
          >
            <View style={styles.accountModalHeader}>
              <Text style={styles.accountModalTitle}>
                {mode === 'income' ? 'Deposit To Account' : 'Pay From Account'}
              </Text>
              <TouchableOpacity
                onPress={() => setIsAccountModalVisible(false)}
                style={styles.closeBtn}
                activeOpacity={0.7}
              >
                <X size={18} color={colors.slate[600]} />
              </TouchableOpacity>
            </View>

            {accounts.length > 4 && (
              <View style={styles.accountSearchBox}>
                <Search size={16} color={colors.slate[500]} />
                <TextInput
                  style={styles.accountSearchInput}
                  placeholder="Search accounts..."
                  placeholderTextColor={colors.slate[500]}
                  value={accountSearchQuery}
                  onChangeText={setAccountSearchQuery}
                  autoCapitalize="none"
                />
                {!!accountSearchQuery && (
                  <TouchableOpacity onPress={() => setAccountSearchQuery('')}>
                    <X size={15} color={colors.slate[400]} />
                  </TouchableOpacity>
                )}
              </View>
            )}

            <ScrollView
              style={styles.accountModalList}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {filteredAccounts.map((acc) => {
                const isSelected = acc.id === (selectedAccount?.id || accountId);
                return (
                  <TouchableOpacity
                    key={acc.id}
                    style={[
                      styles.accountOptionRow,
                      isSelected && styles.accountOptionRowSelected,
                    ]}
                    onPress={() => {
                      setAccountId(acc.id);
                      setIsAccountModalVisible(false);
                    }}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.accountIconBadge,
                        isSelected && styles.accountIconBadgeSelected,
                      ]}
                    >
                      {renderAccountIcon(
                        acc.type,
                        isSelected ? colors.brand[700] : colors.slate[600],
                        17
                      )}
                    </View>
                    <View style={styles.accountDropdownTextCol}>
                      <Text
                        style={[
                          styles.accountOptionName,
                          isSelected && styles.accountOptionNameSelected,
                        ]}
                      >
                        {acc.name}
                      </Text>
                      <Text style={styles.accountDropdownType}>
                        {getAccountTypeLabel(acc.type)}
                      </Text>
                    </View>
                    {isSelected && (
                      <View style={styles.accountCheckCircle}>
                        <Check size={13} color={colors.white} strokeWidth={3} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
              {filteredAccounts.length === 0 && (
                <Text style={styles.emptyAccountsText}>
                  No accounts match "{accountSearchQuery}"
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    maxHeight: '92%',
    padding: 20,
    paddingBottom: 32,
  },
  modalCardWide: {
    width: '100%',
    maxWidth: 540,
    borderRadius: 24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  modalCardNarrow: {
    padding: 14,
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitleCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.slate[900],
  },
  modalSubtitle: {
    fontSize: 12,
    color: colors.slate[500],
    marginTop: 2,
    lineHeight: 16,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.slate[100],
    flexShrink: 0,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: colors.slate[100],
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
  },
  modeTabExpense: {
    backgroundColor: colors.expense.solid,
  },
  modeTabIncome: {
    backgroundColor: colors.income.solid,
  },
  modeTabCredit: {
    backgroundColor: colors.receivable.solid,
  },
  modeTabDebt: {
    backgroundColor: colors.payable.solid,
  },
  modeTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate[500],
  },
  modeTabTextActive: {
    color: colors.white,
  },
  formScroll: {
    flexShrink: 1,
  },
  formScrollContent: {
    paddingBottom: 16,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate[500],
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  inputFocused: {
    borderColor: '#0284C7',
  },
  amountInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 14,
    minHeight: 56,
  },
  amountFocusedIncome: {
    borderColor: colors.income.solid,
  },
  amountFocusedExpense: {
    borderColor: colors.expense.solid,
  },
  currencyPrefix: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.slate[700],
    marginRight: 8,
    flexShrink: 0,
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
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
  suggestionBox: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    overflow: 'hidden',
    maxHeight: 220,
  },
  suggestionScroll: {
    maxHeight: 220,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  suggestionItemLast: {
    borderBottomWidth: 0,
  },
  suggestionTextCol: {
    flex: 1,
    minWidth: 0,
  },
  suggestionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  suggestionTitleMatch: {
    backgroundColor: '#E0F2FE',
    color: '#0369A1',
    fontWeight: '800',
  },
  suggestionCategory: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  personInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
  },
  inputLeftIcon: {
    marginRight: 10,
  },
  textInputWithIcon: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 13,
    color: colors.slate[900],
  },
  contactPickerBtn: {
    padding: 6,
    marginLeft: 6,
    borderRadius: 8,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.brand[100],
  },
  clearPhoneBtn: {
    padding: 6,
    marginLeft: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.income.bg,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    marginRight: 2,
  },
  linkedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.income.text,
  },
  notesInput: {
    minHeight: 48,
    maxHeight: 110,
    textAlignVertical: 'top',
  },
  accountDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 50,
    gap: 10,
  },
  accountIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  accountIconBadgeSelected: {
    backgroundColor: colors.brand[100],
  },
  accountDropdownTextCol: {
    flex: 1,
    minWidth: 0,
  },
  accountDropdownName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.slate[900],
  },
  accountDropdownType: {
    fontSize: 11,
    color: colors.slate[500],
    marginTop: 1,
  },
  accountModalBackdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  accountModalCard: {
    width: '100%',
    maxHeight: '75%',
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  accountModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  accountModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.slate[900],
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  accountSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.slate[50],
    borderWidth: 1,
    borderColor: colors.slate[200],
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
    gap: 8,
  },
  accountSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: colors.slate[900],
    paddingVertical: 0,
  },
  accountModalList: {
    maxHeight: 340,
  },
  accountOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate[200],
    backgroundColor: colors.white,
    marginBottom: 8,
    gap: 10,
  },
  accountOptionRowSelected: {
    backgroundColor: colors.brand[50],
    borderColor: colors.brand[200],
  },
  accountOptionName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.slate[800],
  },
  accountOptionNameSelected: {
    color: colors.brand[700],
  },
  accountCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  emptyAccountsText: {
    textAlign: 'center',
    fontSize: 13,
    color: colors.slate[500],
    paddingVertical: 20,
  },
  catScroll: {
    flexDirection: 'row',
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.slate[100],
    marginRight: 8,
    gap: 6,
  },
  catPillActive: {
    backgroundColor: '#E0F2FE',
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  catPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate[700],
  },
  catPillTextActive: {
    color: '#0369A1',
  },
  accPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
  },
  accPillActive: {
    backgroundColor: '#E0F2FE',
  },
  accPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate[700],
  },
  accPillTextActive: {
    color: '#0369A1',
  },
  dualRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  dualCol: {
    flex: 1,
  },
  iconInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 12,
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 12,
    color: colors.slate[900],
  },
  attachBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  attachBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    paddingVertical: 10,
    gap: 6,
  },
  attachBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369A1',
  },
  previewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  previewItem: {
    width: 72,
    height: 72,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.slate[100],
    position: 'relative',
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewPdfBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  previewPdfName: {
    fontSize: 8,
    color: colors.slate[600],
    textAlign: 'center',
    marginTop: 2,
  },
  removeAttachBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: colors.expense.solid,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    paddingVertical: 14,
    marginTop: 14,
    gap: 8,
  },
  submitBtnExpense: {
    backgroundColor: colors.expense.solid,
  },
  submitBtnIncome: {
    backgroundColor: colors.income.solid,
  },
  submitBtnCredit: {
    backgroundColor: colors.receivable.solid,
  },
  submitBtnDebt: {
    backgroundColor: colors.payable.solid,
  },
  submitBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
