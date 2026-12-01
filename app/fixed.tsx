import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useStore } from '../store/StoreContext';
import { useAuth } from '../store/AuthContext';
import { categoryColor, EXPENSE_CATEGORIES, FixedExpense } from '../data/types';
import { config, formatMoney } from '../data/config';
import { colors, fonts, radius, shadow, spacing, tnum, type } from '../theme';
import { Icon } from '../components/Icon';
import { PressableScale } from '../components/PressableScale';
import { confirmDialog, notify } from '../lib/dialog';

const SUGGEST = [
  { concept: 'Arriendo', category: 'Arriendo' },
  { concept: 'Nómina', category: 'Nómina' },
  { concept: 'Servicios (luz, agua, internet)', category: 'Servicios' },
];

export default function FixedGate() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Redirect href="/sell" />;
  return <FixedScreen />;
}

function FixedScreen() {
  const insets = useSafeAreaInsets();
  const { fixedExpenses, addFixedExpense, updateFixedExpense, deleteFixedExpense } = useStore();
  const [editing, setEditing] = useState<FixedExpense | null>(null);
  const [concept, setConcept] = useState('');
  const [category, setCategory] = useState<string>('Arriendo');
  const [amount, setAmount] = useState('');

  const amountNum = parseInt(amount.replace(/[^\d]/g, ''), 10) || 0;
  const reset = () => {
    setEditing(null);
    setConcept('');
    setAmount('');
    setCategory('Arriendo');
  };

  const startEdit = (f: FixedExpense) => {
    setEditing(f);
    setConcept(f.concept);
    setCategory(f.category);
    setAmount(String(f.amount));
  };

  const save = () => {
    if (!concept.trim()) return notify('Falta el nombre', 'Ej. Arriendo, Nómina, Servicios.');
    if (amountNum <= 0) return notify('Falta el monto', 'Escribe el valor mensual por defecto.');
    if (editing) updateFixedExpense(editing.id, { concept, category, amount: amountNum });
    else addFixedExpense({ concept, category, amount: amountNum });
    reset();
  };

  const remove = async (f: FixedExpense) => {
    if (
      await confirmDialog(
        'Eliminar gasto fijo',
        `¿Eliminar "${f.concept}"? Los gastos que ya registraste se conservan.`,
        'Eliminar',
        true
      )
    ) {
      deleteFixedExpense(f.id);
      if (editing?.id === f.id) reset();
    }
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale style={styles.iconBtn} onPress={() => router.back()} to={0.9}>
          <Icon name="x" size={22} color={colors.text} />
        </PressableScale>
        <Text style={styles.topTitle}>Gastos fijos</Text>
        <View style={styles.iconBtn} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: spacing.xl, paddingBottom: insets.bottom + 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.Text entering={FadeIn.duration(350)} style={styles.intro}>
            Lo que pagas todos los meses. Aquí defines el monto por defecto; cada mes lo registras en
            Finanzas y puedes ajustar el valor antes de guardarlo.
          </Animated.Text>

          {/* Lista */}
          {fixedExpenses.length > 0 && (
            <Animated.View entering={FadeInDown.duration(400)} style={styles.listCard}>
              {fixedExpenses.map((f, i) => (
                <Animated.View key={f.id} layout={LinearTransition.springify()}>
                  <PressableScale
                    style={[styles.row, i < fixedExpenses.length - 1 && styles.rowDivider, editing?.id === f.id && styles.rowOn]}
                    onPress={() => startEdit(f)}
                    to={0.99}
                  >
                    <View style={[styles.dot, { backgroundColor: categoryColor(f.category) }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.concept} numberOfLines={1}>{f.concept}</Text>
                      <Text style={styles.cat}>{f.category}</Text>
                    </View>
                    <Text style={styles.amt}>{formatMoney(f.amount)}</Text>
                    <PressableScale style={styles.del} onPress={() => remove(f)} to={0.85}>
                      <Icon name="trash" size={16} color={colors.textSubtle} />
                    </PressableScale>
                  </PressableScale>
                </Animated.View>
              ))}
            </Animated.View>
          )}

          {/* Formulario */}
          <Animated.View entering={FadeInDown.duration(420).delay(60)} style={styles.formCard}>
            <Text style={styles.formTitle}>{editing ? 'Editar gasto fijo' : 'Nuevo gasto fijo'}</Text>

            {!editing && (
              <View style={styles.sugRow}>
                {SUGGEST.map((s) => (
                  <PressableScale
                    key={s.concept}
                    style={styles.sug}
                    onPress={() => {
                      setConcept(s.concept);
                      setCategory(s.category);
                    }}
                    to={0.94}
                  >
                    <Text style={styles.sugTxt}>{s.concept.split(' (')[0]}</Text>
                  </PressableScale>
                ))}
              </View>
            )}

            <Text style={styles.label}>Nombre</Text>
            <TextInput
              value={concept}
              onChangeText={setConcept}
              placeholder="Ej. Arriendo del local"
              placeholderTextColor={colors.textSubtle}
              style={styles.input}
            />

            <Text style={styles.label}>Categoría</Text>
            <View style={styles.sugRow}>
              {EXPENSE_CATEGORIES.filter((c) => c.key !== 'Mercancía').map((c) => {
                const on = category === c.key;
                return (
                  <PressableScale
                    key={c.key}
                    style={[styles.chip, on && { backgroundColor: c.color, borderColor: c.color }]}
                    onPress={() => setCategory(c.key)}
                    to={0.94}
                  >
                    <View style={[styles.chipDot, { backgroundColor: on ? '#fff' : c.color }]} />
                    <Text style={[styles.chipTxt, on && { color: '#fff' }]}>{c.key}</Text>
                  </PressableScale>
                );
              })}
            </View>

            <Text style={styles.label}>Monto mensual por defecto</Text>
            <View style={styles.amountBox}>
              <Text style={styles.cur}>{config.currencySymbol}</Text>
              <TextInput
                value={amountNum ? amountNum.toLocaleString(config.currencyLocale) : ''}
                onChangeText={setAmount}
                placeholder="0"
                placeholderTextColor={colors.textSubtle}
                keyboardType="numeric"
                style={styles.amountInput}
              />
            </View>

            <View style={styles.btnRow}>
              {editing && (
                <PressableScale style={styles.cancel} onPress={reset} to={0.97}>
                  <Text style={styles.cancelTxt}>Cancelar</Text>
                </PressableScale>
              )}
              <PressableScale style={[styles.submit, { flex: 1 }]} onPress={save} to={0.97}>
                <Text style={styles.submitTxt}>{editing ? 'Guardar cambios' : 'Agregar gasto fijo'}</Text>
              </PressableScale>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  topTitle: { ...type.h2, color: colors.text },
  intro: { ...type.small, color: colors.textMuted, lineHeight: 19, marginBottom: spacing.lg },

  listCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.lg,
    ...shadow.soft,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowOn: { backgroundColor: colors.primarySoft },
  dot: { width: 10, height: 10, borderRadius: 5 },
  concept: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.text },
  cat: { ...type.caption, color: colors.textMuted, marginTop: 1 },
  amt: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text, ...tnum },
  del: { padding: 4 },

  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    ...shadow.soft,
  },
  formTitle: { ...type.h2, color: colors.text, marginBottom: spacing.md },
  label: { ...type.small, color: colors.textMuted, marginBottom: 8, marginTop: spacing.lg },
  input: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    height: 52,
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.text,
  },
  sugRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sug: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  sugTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipTxt: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    height: 58,
  },
  cur: { fontFamily: fonts.bold, fontSize: 20, color: colors.textMuted },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.extrabold,
    fontSize: 22,
    color: colors.text,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null),
  },
  btnRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl },
  cancel: {
    height: 52,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTxt: { fontFamily: fonts.bold, fontSize: 15, color: colors.textMuted },
  submit: {
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.floating,
  },
  submitTxt: { fontFamily: fonts.bold, fontSize: 15.5, color: colors.onPrimary },
});
