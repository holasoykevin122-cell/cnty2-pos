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
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useStore } from '../../store/StoreContext';
import { config } from '../../data/config';
import { EXPENSE_CATEGORIES } from '../../data/types';
import { useAuth } from '../../store/AuthContext';
import { notify } from '../../lib/dialog';
import { colors, fonts, radius, shadow, spacing, type } from '../../theme';
import { Icon } from '../../components/Icon';
import { PressableScale } from '../../components/PressableScale';

const DAY = 24 * 60 * 60 * 1000;
const WHEN = [
  { label: 'Hoy', back: 0 },
  { label: 'Ayer', back: 1 },
  { label: 'Hace 2 días', back: 2 },
  { label: 'Hace 3 días', back: 3 },
  { label: 'Hace 1 semana', back: 7 },
];

export default function NewExpenseGate() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Redirect href="/sell" />;
  return <NewExpense />;
}

function NewExpense() {
  const insets = useSafeAreaInsets();
  const { addExpense } = useStore();
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Arriendo');
  const [back, setBack] = useState(0);

  const amountNum = parseInt(amount.replace(/[^\d]/g, ''), 10) || 0;

  const submit = () => {
    if (!concept.trim()) return notify('Falta el concepto', '¿En qué fue el gasto?');
    if (amountNum <= 0) return notify('Falta el monto', 'Escribe cuánto gastaste.');
    addExpense(concept, amountNum, category, Date.now() - back * DAY);
    router.back();
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale style={styles.iconBtn} onPress={() => router.back()} to={0.9}>
          <Icon name="x" size={22} color={colors.text} />
        </PressableScale>
        <Text style={styles.topTitle}>Nuevo gasto</Text>
        <View style={styles.iconBtn} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.xl }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(400)}>
            <Text style={styles.label}>Categoría</Text>
            <View style={styles.sugRow}>
              {EXPENSE_CATEGORIES.map((c) => {
                const on = category === c.key;
                return (
                  <PressableScale
                    key={c.key}
                    style={[styles.sug, on && { backgroundColor: c.color, borderColor: c.color }]}
                    onPress={() => setCategory(c.key)}
                    to={0.94}
                  >
                    <View style={[styles.sugDot, { backgroundColor: on ? '#fff' : c.color }]} />
                    <Text style={[styles.sugTxt, on && { color: '#fff' }]}>{c.key}</Text>
                  </PressableScale>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: spacing.xl }]}>¿En qué gastaste?</Text>
            <TextInput
              value={concept}
              onChangeText={setConcept}
              placeholder="Ej. Arriendo del local de diciembre"
              placeholderTextColor={colors.textSubtle}
              style={styles.input}
            />

            <Text style={[styles.label, { marginTop: spacing.xl }]}>Monto</Text>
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

            <Text style={[styles.label, { marginTop: spacing.xl }]}>¿Cuándo fue?</Text>
            <View style={styles.sugRow}>
              {WHEN.map((w) => {
                const on = back === w.back;
                return (
                  <PressableScale
                    key={w.back}
                    style={[styles.sug, on && styles.sugOn]}
                    onPress={() => setBack(w.back)}
                    to={0.94}
                  >
                    <Text style={[styles.sugTxt, on && { color: colors.primary, fontFamily: fonts.bold }]}>{w.label}</Text>
                  </PressableScale>
                );
              })}
            </View>

            <View style={styles.note}>
              <Icon name="alert" size={15} color={colors.clay} />
              <Text style={styles.noteTxt}>
                No registres aquí la compra de mercancía: su costo ya se descuenta solo en cada venta.
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PressableScale style={styles.submit} onPress={submit} to={0.97}>
          <Text style={styles.submitTxt}>Guardar gasto</Text>
        </PressableScale>
      </View>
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

  label: { ...type.small, color: colors.textMuted, marginBottom: 8 },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    height: 52,
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.text,
  },
  sugRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  sug: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sugTxt: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  sugOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  sugDot: { width: 8, height: 8, borderRadius: 4 },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: colors.claySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.xl,
  },
  noteTxt: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, color: colors.clay },

  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    height: 60,
  },
  cur: { fontFamily: fonts.bold, fontSize: 22, color: colors.textMuted },
  amountInput: { flex: 1, fontFamily: fonts.extrabold, fontSize: 24, color: colors.text, padding: 0 },

  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  submit: {
    backgroundColor: colors.primary,
    height: 54,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.floating,
  },
  submitTxt: { fontFamily: fonts.bold, fontSize: 16, color: colors.onPrimary },
});
