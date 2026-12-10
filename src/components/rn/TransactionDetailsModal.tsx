import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import {
  X,
  Trash2,
  Calendar,
  Building2,
  Smartphone,
  Banknote,
  Wallet,
  FileText,
  Pencil,
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
} from 'lucide-react-native';
import { useWallet } from '../../context/WalletContext';
import { colors } from '../../theme/colors';
import { formatRupees } from '../../lib/currency';
import { formatFullDate, formatTime } from '../../lib/date';
import { useResponsive } from '../../lib/useResponsive';
import { CategoryIcon } from './CategoryIcon';
import { QuickAddModal } from './QuickAddModal';
import { Attachment, Transaction } from '../../types';

interface TransactionDetailsModalProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
}

export const TransactionDetailsModal: React.FC<TransactionDetailsModalProps> = ({
  visible,
  transaction,
  onClose,
}) => {
  const { transactions, categories, accounts, deleteTransaction } = useWallet();
  const insets = useSafeAreaInsets();
  const { isNarrowMobile, isTablet, isDesktop } = useResponsive();
  const isWide = isTablet || isDesktop;

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isDeletingRef = useRef(false);

  if (!visible || !transaction) return null;

  // Always read the latest version from context so edits reflect immediately
  const currentTx =
    transactions.find((t) => t.id === transaction.id) || transaction;

  const isInc = currentTx.type === 'income';
  const cat = categories.find((c) => c.id === currentTx.categoryId);
  const subName =
    currentTx.subcategoryName ||
    cat?.subcategories?.find((s) => s.id === currentTx.subcategoryId)?.name;
  const acc = accounts.find((a) => a.id === currentTx.accountId);
  const formattedTime = formatTime(currentTx.transactionTime);
  const hasNotes = Boolean(currentTx.description && currentTx.description.trim().length > 0);
  const attachments = currentTx.attachments || [];

  const renderAccountIcon = (type?: string) => {
    switch (type) {
      case 'bank':
        return <Building2 size={16} color={colors.slate[600]} />;
      case 'upi':
        return <Smartphone size={16} color={colors.slate[600]} />;
      case 'cash':
        return <Banknote size={16} color={colors.slate[600]} />;
      default:
        return <Wallet size={16} color={colors.slate[600]} />;
    }
  };

  const handleOpenAttachment = async (att: Attachment) => {
    const fileUri = att.dataUrl || att.storagePath;
    if (!fileUri) return;

    const isImg =
      att.fileType?.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|gif)$/i.test(fileUri);

    if (isImg) {
      setPreviewAttachment(att);
      return;
    }

    // PDF or document attachment
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare && (fileUri.startsWith('file://') || fileUri.startsWith('content://'))) {
        await Sharing.shareAsync(fileUri, {
          mimeType: att.fileType || 'application/pdf',
          dialogTitle: att.fileName || 'View Attachment',
        });
        return;
      }

      const canOpen = await Linking.canOpenURL(fileUri);
      if (canOpen) {
        await Linking.openURL(fileUri);
      } else {
        Alert.alert(
          'Attachment Preview',
          `Cannot open "${att.fileName || 'this file'}" directly on this device.`
        );
      }
    } catch {
      Alert.alert(
        'Attachment Notice',
        `Unable to open "${att.fileName || 'this attachment'}".`
      );
    }
  };

  const handleDelete = () => {
    if (isDeletingRef.current) return;

    Alert.alert(
      'Delete Transaction',
      `Are you sure you want to delete "${currentTx.title}" (${formatRupees(currentTx.amount)})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Transaction',
          style: 'destructive',
          onPress: async () => {
            if (isDeletingRef.current) return;
            isDeletingRef.current = true;
            setIsDeleting(true);
            try {
              await deleteTransaction(currentTx.id);
              onClose();
            } catch (err: any) {
              Alert.alert(
                'Delete Failed',
                err?.message || 'Could not delete transaction from database.'
              );
            } finally {
              isDeletingRef.current = false;
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  const previewUri = previewAttachment?.dataUrl || previewAttachment?.storagePath;

  return (
    <>
      <Modal
        visible={visible && !isEditModalOpen}
        animationType="slide"
        transparent
        onRequestClose={onClose}
      >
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
              <Text style={styles.title}>Transaction Details</Text>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                activeOpacity={0.7}
                accessibilityLabel="Close"
              >
                <X size={20} color={colors.slate[600]} />
              </TouchableOpacity>
            </View>

            {/* Scrollable Details */}
            <ScrollView
              style={styles.scrollBody}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
            >
              {/* Amount & Type Banner */}
              <View
                style={[
                  styles.amountBanner,
                  isInc ? styles.bannerInc : styles.bannerExp,
                ]}
              >
                <View
                  style={[
                    styles.typeBadge,
                    isInc ? styles.typeBadgeInc : styles.typeBadgeExp,
                  ]}
                >
                  {isInc ? (
                    <ArrowDownLeft size={13} color={colors.income.text} />
                  ) : (
                    <ArrowUpRight size={13} color={colors.expense.text} />
                  )}
                  <Text
                    style={[
                      styles.typeBadgeText,
                      isInc ? styles.textInc : styles.textExp,
                    ]}
                  >
                    {isInc ? 'Income' : 'Expense'}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.amountText,
                    isInc ? styles.textInc : styles.textExp,
                  ]}
                >
                  {isInc ? '+' : '-'} {formatRupees(currentTx.amount)}
                </Text>

                <Text style={styles.txTitleText}>{currentTx.title}</Text>
              </View>

              {/* Info Card */}
              <View style={styles.infoCard}>
                {/* Category & Subcategory */}
                <View style={styles.infoRow}>
                  <View
                    style={[
                      styles.infoIconBox,
                      { backgroundColor: isInc ? colors.income.bg : colors.expense.bg },
                    ]}
                  >
                    <CategoryIcon
                      name={cat?.icon}
                      size={17}
                      color={cat?.color || (isInc ? colors.income.text : colors.expense.text)}
                    />
                  </View>
                  <View style={styles.infoContent}>
                    <Text style={styles.infoLabel}>Category</Text>
                    <View style={styles.catBadge}>
                      <Text style={styles.infoValue}>
                        {cat?.name || 'Uncategorized'}
                      </Text>
                      {!!subName && (
                        <View
                          style={[
                            styles.subBadge,
                            isInc ? styles.subBadgeInc : styles.subBadgeExp,
                          ]}
                        >
                          <Text
                            style={[
                              styles.subBadgeText,
                              isInc ? styles.textInc : styles.textExp,
                            ]}
                          >
                            {subName}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* Date & Time */}
                <View style={[styles.infoRow, styles.infoRowDivider]}>
                  <View style={styles.infoIconBox}>
                    <Calendar size={16} color={colors.slate[600]} />
                  </View>
                  <View style={styles.infoContent}>
                    <Text style={styles.infoLabel}>Date & Time</Text>
                    <Text style={styles.infoValue}>
                      {formatFullDate(currentTx.transactionDate)}
                      {formattedTime ? ` • ${formattedTime}` : ''}
                    </Text>
                  </View>
                </View>

                {/* Account */}
                {acc && (
                  <View style={[styles.infoRow, styles.infoRowDivider]}>
                    <View style={styles.infoIconBox}>
                      {renderAccountIcon(acc.type)}
                    </View>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>
                        {isInc ? 'Deposited To' : 'Paid From'}
                      </Text>
                      <Text style={styles.infoValue}>{acc.name}</Text>
                    </View>
                  </View>
                )}

                {/* Notes (only shown when non-empty) */}
                {hasNotes && (
                  <View style={[styles.infoRow, styles.infoRowDivider]}>
                    <View style={styles.infoIconBox}>
                      <FileText size={16} color={colors.slate[600]} />
                    </View>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Notes</Text>
                      <Text style={styles.notesValue}>
                        {currentTx.description?.trim()}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Attachments Section */}
              {attachments.length > 0 && (
                <View style={styles.attachSection}>
                  <Text style={styles.attachTitle}>
                    Attachments & Receipts ({attachments.length})
                  </Text>
                  <View style={styles.attachGrid}>
                    {attachments.map((att) => {
                      const fileUri = att.dataUrl || att.storagePath;
                      const isImg =
                        att.fileType?.startsWith('image/') ||
                        /\.(jpg|jpeg|png|webp|gif)$/i.test(fileUri || '');
                      return (
                        <TouchableOpacity
                          key={att.id}
                          style={styles.attachItem}
                          onPress={() => handleOpenAttachment(att)}
                          activeOpacity={0.75}
                        >
                          {isImg && fileUri ? (
                            <Image source={{ uri: fileUri }} style={styles.attachImg} />
                          ) : (
                            <View style={styles.attachPdf}>
                              <FileText size={22} color={colors.brand[600]} />
                              <Text style={styles.attachPdfName} numberOfLines={2}>
                                {att.fileName || 'Document.pdf'}
                              </Text>
                              <View style={styles.pdfOpenPill}>
                                <ExternalLink size={10} color={colors.brand[700]} />
                                <Text style={styles.pdfOpenText}>Open</Text>
                              </View>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Fixed Footer Actions: Edit (Primary) & Delete (Secondary) */}
            <View style={styles.footerActions}>
              <TouchableOpacity
                style={styles.editBtn}
                onPress={() => setIsEditModalOpen(true)}
                disabled={isDeleting}
                activeOpacity={0.8}
              >
                <Pencil size={16} color={colors.white} />
                <Text style={styles.editBtnText}>Edit Transaction</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.deleteBtn, isDeleting && { opacity: 0.6 }]}
                onPress={handleDelete}
                disabled={isDeleting}
                activeOpacity={0.75}
                accessibilityLabel="Delete Transaction"
              >
                {isDeleting ? (
                  <ActivityIndicator size="small" color={colors.expense.solid} />
                ) : (
                  <>
                    <Trash2 size={16} color={colors.expense.solid} />
                    <Text style={styles.deleteBtnText}>Delete</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Transaction Modal */}
      <QuickAddModal
        visible={isEditModalOpen}
        editingTransaction={currentTx}
        onClose={() => setIsEditModalOpen(false)}
      />

      {/* Fullscreen Image Attachment Preview */}
      <Modal
        visible={!!previewAttachment}
        animationType="fade"
        transparent
        onRequestClose={() => setPreviewAttachment(null)}
      >
        <View style={styles.previewBackdrop}>
          <View
            style={[
              styles.previewHeader,
              { paddingTop: Math.max(insets.top, 16) },
            ]}
          >
            <Text style={styles.previewTitle} numberOfLines={1}>
              {previewAttachment?.fileName || 'Receipt Preview'}
            </Text>
            <TouchableOpacity
              onPress={() => setPreviewAttachment(null)}
              style={styles.previewCloseBtn}
              activeOpacity={0.7}
            >
              <X size={20} color={colors.white} />
            </TouchableOpacity>
          </View>
          <View style={styles.previewImageWrap}>
            {previewUri ? (
              <Image
                source={{ uri: previewUri }}
                style={styles.previewFullImage}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </>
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
    maxHeight: '88%',
  },
  modalCardWide: {
    width: '100%',
    maxWidth: 520,
    borderRadius: 24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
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
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.slate[900],
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.slate[100],
    flexShrink: 0,
  },
  scrollBody: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 8,
  },
  amountBanner: {
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
  },
  bannerInc: {
    backgroundColor: colors.income.bg,
    borderColor: colors.income.border,
  },
  bannerExp: {
    backgroundColor: colors.expense.bg,
    borderColor: colors.expense.border,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 8,
  },
  typeBadgeInc: {
    backgroundColor: '#D1FAE5',
  },
  typeBadgeExp: {
    backgroundColor: '#FFE4E6',
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  amountText: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  textInc: {
    color: colors.income.text,
  },
  textExp: {
    color: colors.expense.text,
  },
  txTitleText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.slate[800],
    marginTop: 6,
    textAlign: 'center',
  },
  infoCard: {
    backgroundColor: colors.slate[50],
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.slate[200],
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 14,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  infoRowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.slate[200],
  },
  infoIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate[200],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  infoContent: {
    flex: 1,
    minWidth: 0,
  },
  infoLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.slate[500],
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  infoValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.slate[900],
    marginTop: 2,
  },
  notesValue: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.slate[700],
    marginTop: 2,
    lineHeight: 18,
  },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  subBadge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  subBadgeInc: {
    backgroundColor: colors.income.bg,
    borderColor: '#A7F3D0',
  },
  subBadgeExp: {
    backgroundColor: colors.expense.bg,
    borderColor: '#FECDD3',
  },
  subBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  attachSection: {
    marginBottom: 8,
  },
  attachTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.slate[700],
    marginBottom: 10,
  },
  attachGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  attachItem: {
    width: 92,
    height: 92,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.slate[100],
    borderWidth: 1,
    borderColor: colors.slate[200],
  },
  attachImg: {
    width: '100%',
    height: '100%',
  },
  attachPdf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    backgroundColor: colors.white,
  },
  attachPdfName: {
    fontSize: 9.5,
    fontWeight: '600',
    color: colors.slate[700],
    textAlign: 'center',
    marginTop: 4,
  },
  pdfOpenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 4,
    backgroundColor: colors.brand[50],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pdfOpenText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.brand[700],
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
  editBtn: {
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
  editBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.expense.bg,
    borderWidth: 1,
    borderColor: colors.expense.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 48,
    gap: 6,
  },
  deleteBtnText: {
    color: colors.expense.solid,
    fontSize: 13.5,
    fontWeight: '800',
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  previewTitle: {
    flex: 1,
    minWidth: 0,
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
    paddingRight: 12,
  },
  previewCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImageWrap: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewFullImage: {
    width: '100%',
    height: '100%',
  },
});
