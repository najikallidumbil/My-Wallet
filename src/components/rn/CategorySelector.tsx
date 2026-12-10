import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import {
  Plus,
  Check,
  Settings2,
  X,
  LayoutGrid,
  Search,
} from 'lucide-react-native';
import { useWallet } from '../../context/WalletContext';
import { useResponsive } from '../../lib/useResponsive';
import { colors } from '../../theme/colors';
import { Category, SubCategory, TransactionType } from '../../types';
import { CategoryIcon } from './CategoryIcon';
import { CategoryManagementModal } from './CategoryManagementModal';

interface CategorySelectorProps {
  mode: TransactionType; // 'income' | 'expense'
  selectedCategoryId: string;
  selectedSubcategoryId?: string;
  onSelect: (categoryId: string, subcategoryId?: string, subcategoryName?: string) => void;
}

export const CategorySelector: React.FC<CategorySelectorProps> = ({
  mode,
  selectedCategoryId,
  selectedSubcategoryId,
  onSelect,
}) => {
  const { categories, transactions, addSubcategory } = useWallet();
  const { width } = useResponsive();

  const [isManagementOpen, setIsManagementOpen] = useState(false);
  const [isViewAllOpen, setIsViewAllOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');

  // Inline quick-add subcategory state
  const [isAddingSubInline, setIsAddingSubInline] = useState(false);
  const [inlineSubName, setInlineSubName] = useState('');
  const [isSubmittingSub, setIsSubmittingSub] = useState(false);

  // Filter categories by transaction type and sort by usage frequency
  const availableCategories = useMemo(() => {
    const filtered = categories.filter((c) => c.type === mode);
    const freqMap = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === mode && tx.categoryId) {
        freqMap.set(tx.categoryId, (freqMap.get(tx.categoryId) || 0) + 1);
      }
    }
    return [...filtered].sort((a, b) => {
      const diff = (freqMap.get(b.id) || 0) - (freqMap.get(a.id) || 0);
      return diff;
    });
  }, [categories, transactions, mode]);

  // Selected category object
  const activeCategory = useMemo(() => {
    return (
      availableCategories.find((c) => c.id === selectedCategoryId) ||
      availableCategories[0] ||
      null
    );
  }, [availableCategories, selectedCategoryId]);

  // Show up to 5 most frequent categories (ensuring activeCategory is always visible) + View All tile
  const { visibleCategories, hasMoreCategories } = useMemo(() => {
    if (availableCategories.length <= 5) {
      return { visibleCategories: availableCategories, hasMoreCategories: false };
    }
    const topFive = availableCategories.slice(0, 5);
    if (activeCategory && !topFive.some((c) => c.id === activeCategory.id)) {
      return {
        visibleCategories: [...topFive.slice(0, 4), activeCategory],
        hasMoreCategories: true,
      };
    }
    return { visibleCategories: topFive, hasMoreCategories: true };
  }, [availableCategories, activeCategory]);

  // Filtered list for View All searchable modal
  const searchedCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return availableCategories;
    return availableCategories.filter((c) => c.name.toLowerCase().includes(q));
  }, [availableCategories, categorySearch]);

  // Available subcategories for active category
  const activeSubcategories = useMemo(() => {
    return activeCategory?.subcategories || [];
  }, [activeCategory]);

  // Handle selecting a category
  const handleSelectCategory = (cat: Category) => {
    onSelect(cat.id, undefined, undefined);
    setIsAddingSubInline(false);
    setInlineSubName('');
  };

  // Handle toggling subcategory
  const handleToggleSubcategory = (sub: SubCategory) => {
    if (!activeCategory) return;
    if (selectedSubcategoryId === sub.id) {
      onSelect(activeCategory.id, undefined, undefined);
    } else {
      onSelect(activeCategory.id, sub.id, sub.name);
    }
  };

  // Quick Inline Subcategory Addition
  const handleSaveInlineSubcategory = async () => {
    if (!activeCategory) return;
    const clean = inlineSubName.trim();
    if (!clean) {
      Alert.alert('Required', 'Please enter a subcategory name.');
      return;
    }

    setIsSubmittingSub(true);
    try {
      const created = await addSubcategory(activeCategory.id, clean);
      onSelect(activeCategory.id, created.id, created.name);
      setInlineSubName('');
      setIsAddingSubInline(false);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not save subcategory.');
    } finally {
      setIsSubmittingSub(false);
    }
  };

  const isExpense = mode === 'expense';
  const semanticBg = isExpense ? '#FFF1F2' : '#ECFDF5';
  const semanticBorder = isExpense ? '#FECDD3' : '#A7F3D0';
  const semanticAccent = isExpense ? '#BE123C' : '#047857';

  // Responsive 3-column grid (2 columns on ultra-narrow < 340px)
  const isTwoCol = width < 340;
  const tileWidthStyle = isTwoCol ? styles.categoryCard2Col : styles.categoryCard3Col;

  const surfaceNeutralBg = colors.slate[50];
  const surfaceNeutralBorder = colors.slate[200];
  const textNeutral = colors.slate[800];
  const iconNeutral = colors.slate[500];

  return (
    <View style={styles.container}>
      {/* Simplified Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionLabel} numberOfLines={1}>
          Category *
        </Text>
        <TouchableOpacity
          style={styles.manageBtn}
          onPress={() => setIsManagementOpen(true)}
          activeOpacity={0.7}
        >
          <Settings2 size={12} color="#0369A1" />
          <Text style={styles.manageBtnText}>Manage</Text>
        </TouchableOpacity>
      </View>

      {/* Responsive 3-Column Category Grid */}
      <View style={styles.categoryGrid}>
        {visibleCategories.map((c) => {
          const isSelected = activeCategory?.id === c.id;
          return (
            <TouchableOpacity
              key={c.id}
              style={[
                styles.categoryCard,
                tileWidthStyle,
                {
                  backgroundColor: isSelected ? semanticBg : surfaceNeutralBg,
                  borderColor: isSelected ? semanticBorder : surfaceNeutralBorder,
                },
              ]}
              onPress={() => handleSelectCategory(c)}
              activeOpacity={0.75}
            >
              {isSelected && (
                <View style={[styles.selectedCheckBadge, { backgroundColor: semanticAccent }]}>
                  <Check size={9} color="#FFFFFF" strokeWidth={3} />
                </View>
              )}
              <View style={styles.categoryIconWrap}>
                <CategoryIcon
                  name={c.icon}
                  size={17}
                  color={isSelected ? semanticAccent : iconNeutral}
                />
              </View>
              <Text
                style={[
                  styles.categoryNameText,
                  width < 380 && styles.categoryNameTextCompact,
                  { color: isSelected ? semanticAccent : textNeutral },
                  isSelected && { fontWeight: '800' },
                ]}
                textBreakStrategy="simple"
              >
                {c.name}
              </Text>
            </TouchableOpacity>
          );
        })}

        {hasMoreCategories && (
          <TouchableOpacity
            style={[
              styles.categoryCard,
              tileWidthStyle,
              styles.viewAllCard,
            ]}
            onPress={() => {
              setCategorySearch('');
              setIsViewAllOpen(true);
            }}
            activeOpacity={0.75}
          >
            <View style={styles.categoryIconWrap}>
              <LayoutGrid size={17} color="#0369A1" />
            </View>
            <Text style={[styles.viewAllText, width < 380 && styles.categoryNameTextCompact]}>
              View All ({availableCategories.length})
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Subcategories Section (Wrapping Chips) */}
      {activeCategory && (
        <View style={styles.subcategoriesContainer}>
          <View style={styles.subHeaderRow}>
            <View style={styles.subTitleWrap}>
              <Text style={styles.subSectionLabel}>
                SUBCATEGORY
              </Text>
              <View
                style={[
                  styles.activeCatBadge,
                  { backgroundColor: semanticBg, borderColor: semanticBorder },
                ]}
              >
                <Text style={[styles.activeCatBadgeText, { color: semanticAccent }]} numberOfLines={1}>
                  {activeCategory.name}
                </Text>
              </View>
            </View>

            {!isAddingSubInline && (
              <TouchableOpacity
                style={styles.quickAddSubBtn}
                onPress={() => setIsAddingSubInline(true)}
                activeOpacity={0.7}
              >
                <Plus size={12} color="#0369A1" />
                <Text style={styles.quickAddSubBtnText}>Add New</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Inline Quick Add Input */}
          {isAddingSubInline && (
            <View style={styles.inlineAddBox}>
              <TextInput
                style={styles.inlineSubInput}
                placeholder={`New subcategory for ${activeCategory.name}...`}
                placeholderTextColor="#64748B"
                value={inlineSubName}
                onChangeText={setInlineSubName}
                autoFocus
              />
              <TouchableOpacity
                style={styles.inlineSaveBtn}
                onPress={handleSaveInlineSubcategory}
                disabled={isSubmittingSub}
                activeOpacity={0.7}
              >
                {isSubmittingSub ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Check size={14} color={colors.white} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.inlineCancelBtn}
                onPress={() => {
                  setIsAddingSubInline(false);
                  setInlineSubName('');
                }}
              >
                <X size={15} color="#64748B" />
              </TouchableOpacity>
            </View>
          )}

          {/* Wrapping Subcategory Chips */}
          <View style={styles.subChipsWrap}>
            {activeSubcategories.length === 0 && !isAddingSubInline ? (
              <TouchableOpacity
                style={styles.noSubPill}
                onPress={() => setIsAddingSubInline(true)}
                activeOpacity={0.7}
              >
                <Plus size={12} color="#64748B" />
                <Text style={styles.noSubPillText}>No subcategories yet — Tap to add</Text>
              </TouchableOpacity>
            ) : (
              activeSubcategories.map((sub) => {
                const isSelected = selectedSubcategoryId === sub.id;
                return (
                  <TouchableOpacity
                    key={sub.id}
                    style={[
                      styles.subPill,
                      isSelected && {
                        backgroundColor: semanticBg,
                        borderColor: semanticBorder,
                      },
                    ]}
                    onPress={() => handleToggleSubcategory(sub)}
                    activeOpacity={0.7}
                  >
                    {isSelected && (
                      <Check size={12} color={semanticAccent} style={{ marginRight: 4 }} />
                    )}
                    <Text
                      style={[
                        styles.subPillText,
                        isSelected && { color: semanticAccent, fontWeight: '700' },
                      ]}
                    >
                      {sub.name}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        </View>
      )}

      {/* Searchable View All Categories Modal */}
      <Modal
        visible={isViewAllOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setIsViewAllOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                All {isExpense ? 'Expense' : 'Income'} Categories
              </Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsViewAllOpen(false)}
              >
                <X size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearchBox}>
              <Search size={15} color="#64748B" />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search categories..."
                placeholderTextColor="#64748B"
                value={categorySearch}
                onChangeText={setCategorySearch}
              />
              {categorySearch.length > 0 && (
                <TouchableOpacity onPress={() => setCategorySearch('')}>
                  <X size={14} color="#64748B" />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalGridScroll}
            >
              {searchedCategories.length === 0 ? (
                <Text style={styles.emptySearchText}>No matching categories found.</Text>
              ) : (
                <View style={styles.categoryGrid}>
                  {searchedCategories.map((c) => {
                    const isSelected = activeCategory?.id === c.id;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[
                          styles.categoryCard,
                          tileWidthStyle,
                          {
                            backgroundColor: isSelected ? semanticBg : surfaceNeutralBg,
                            borderColor: isSelected ? semanticBorder : surfaceNeutralBorder,
                          },
                        ]}
                        onPress={() => {
                          handleSelectCategory(c);
                          setIsViewAllOpen(false);
                        }}
                        activeOpacity={0.75}
                      >
                        {isSelected && (
                          <View
                            style={[styles.selectedCheckBadge, { backgroundColor: semanticAccent }]}
                          >
                            <Check size={9} color="#FFFFFF" strokeWidth={3} />
                          </View>
                        )}
                        <View style={styles.categoryIconWrap}>
                          <CategoryIcon
                            name={c.icon}
                            size={17}
                            color={isSelected ? semanticAccent : iconNeutral}
                          />
                        </View>
                        <Text
                          style={[
                            styles.categoryNameText,
                            width < 380 && styles.categoryNameTextCompact,
                            { color: isSelected ? semanticAccent : textNeutral },
                            isSelected && { fontWeight: '800' },
                          ]}
                          textBreakStrategy="simple"
                        >
                          {c.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Category Management Modal */}
      <CategoryManagementModal
        visible={isManagementOpen}
        onClose={() => setIsManagementOpen(false)}
        initialType={mode}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    flex: 1,
    minWidth: 0,
  },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    flexShrink: 0,
  },
  manageBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369A1',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryCard: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 58,
  },
  categoryCard3Col: {
    width: '31.5%',
  },
  categoryCard2Col: {
    width: '48.2%',
  },
  selectedCheckBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryIconWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  categoryNameText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  categoryNameTextCompact: {
    fontSize: 9.5,
    lineHeight: 12,
  },
  viewAllCard: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BAE6FD',
  },
  viewAllText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: '#0369A1',
    textAlign: 'center',
  },
  subcategoriesContainer: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  subTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  subSectionLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
    flexShrink: 0,
  },
  activeCatBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
    flexShrink: 1,
  },
  activeCatBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  quickAddSubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#EFF6FF',
    flexShrink: 0,
  },
  quickAddSubBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0369A1',
  },
  inlineAddBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 8,
    gap: 6,
  },
  inlineSubInput: {
    flex: 1,
    fontSize: 12,
    color: '#0F172A',
    paddingVertical: 4,
  },
  inlineSaveBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineCancelBtn: {
    padding: 4,
  },
  subChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  noSubPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  noSubPillText: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 10,
    gap: 8,
    marginBottom: 12,
  },
  modalSearchInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  modalGridScroll: {
    paddingBottom: 8,
  },
  emptySearchText: {
    textAlign: 'center',
    fontSize: 12,
    color: '#64748B',
    paddingVertical: 20,
  },
});
