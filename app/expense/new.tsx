import React, { useMemo, useState } from 'react';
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
import { EXPENSE_CATEGORIES, MERCHANDISE } from '../../data/types';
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
  const { addExpense, expenses } = useStore();
  const [qty, setQty] = useState('');
  const [supplier, setSupplier] = useState('');
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Mercancía');
  const [back, setBack] = useState(0);

  // Compras de mercancía anteriores (para repetirlas con un toque)
  const recentMerch = useMemo(() => {
    const seen = new Set<string>();
    expenses
      .filter((e) => e.category === MERCHANDISE)
      .sort((a, b) => b.date - a.date)
      .forEach((e) => seen.add(e.concept.split(/ ×| · /)[0].trim()));
    return [...seen].slice(0, 6);
  }, [expenses]);

  const amountNum = parseInt(amount.replace(/[^\d]/g, ''), 10) || 0;

  const submit = () => {
    if (!concept.trim()) return notify('Falta el concepto', '¿En qué fue el gasto?');
    if (amountNum <= 0) return notify('Falta el monto', 'Escribe cuánto gastaste.');
    // En mercancía se arma el detalle: qué compraste, cuántas piezas y a quién
    let label = concept.trim();
    if (category === MERCHANDISE) {
      const q = parseInt(qty.replace(/[^\d]/g, ''), 10) || 0;
      if (q > 0) label += ` ×${q}`;
      if (supplier.trim()) label += ` · ${supplier.trim()}`;
    }
    addExpense(label, amountNum, category, Date.now() - back * DAY);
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

            <Text style={[styles.label, { marginTop: spacing.xl }]}>
              {category === MERCHANDISE ? '¿Qué compraste?' : '¿En qué gastaste?'}
            </Text>
            <TextInput
              value={concept}
              onChangeText={setConcept}
              placeholder={category === MERCHANDISE ? 'Ej. Jeans skinny tiro alto' : 'Ej. Arriendo del local de diciembre'}
              placeholderTextColor={colors.textSubtle}
              style={styles.input}
            />
            {category === MERCHANDISE && recentMerch.length > 0 && (
              <View style={styles.sugRow}>
                {recentMerch.map((m) => (
                  <PressableScale key={m} style={styles.sug} onPress={() => setConcept(m)} to={0.94}>
                    <Text style={styles.sugTxt}>{m}</Text>
                  </PressableScale>
                ))}
              </View>
            )}

            {category === MERCHANDISE && (
              <View style={styles.twoCols}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { marginTop: spacing.xl }]}>Piezas (opcional)</Text>
                  <TextInput
                    value={qty}
                    onChangeText={setQty}
                    placeholder="Ej. 20"
                    placeholderTextColor={colors.textSubtle}
                    keyboardType="numeric"
                    style={styles.input}
                  />
                </View>
                <View style={{ flex: 1.4 }}>
                  <Text style={[styles.label, { marginTop: spacing.xl }]}>Proveedor (opcional)</Text>
                  <TextInput
                    value={supplier}
                    onChangeText={setSupplier}
                    placeholder="Ej. Textiles del Norte"
                    placeholderTextColor={colors.textSubtle}
                    style={styles.input}
                  />
                </View>
              </View>
            )}

            <Text style={[styles.label, { marginTop: spacing.xl }]}>{category === MERCHANDISE ? 'Cuánto pagaste' : 'Monto'}</Text>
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
                {category === 'Mercancía'
                  ? 'Registra aquí lo que pagas por mercancía: se descuenta de tus ganancias en Finanzas.'
                  : 'Para arriendo, nómina o servicios que se repiten cada mes usa Gastos fijos en Finanzas.'}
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
  twoCols: { flexDirection: 'row', gap: spacing.md },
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
