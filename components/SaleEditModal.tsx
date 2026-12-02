import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import type { Product, Sale } from '../data/types';
import { config, formatMoney } from '../data/config';
import { colors, fonts, radius, shadow, spacing, tnum, type } from '../theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

const DAY = 24 * 60 * 60 * 1000;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function dayText(ts: number) {
  const today = startOfDay(Date.now());
  const d = startOfDay(ts);
  if (d === today) return 'Hoy';
  if (d === today - DAY) return 'Ayer';
  const x = new Date(ts);
  const dia = DIAS[x.getDay()];
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${x.getDate()} ${MESES[x.getMonth()]}`;
}

export type EditLine = { productId: string; name: string; qty: number; unitPrice: number };

type Props = {
  sale: Sale | null;
  products: Product[];
  /** La vendedora solo puede dejar la venta dentro de los últimos 7 días. */
  limitedDays: number | null;
  onClose: () => void;
  onSave: (lines: EditLine[], date: number | undefined) => void;
};

/** Hoja para corregir una venta: productos, cantidades, precios y fecha. */
export function SaleEditModal({ sale, products, limitedDays, onClose, onSave }: Props) {
  const [lines, setLines] = useState<EditLine[]>([]);
  const [date, setDate] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!sale) return;
    setLines(sale.items.map((it) => ({ productId: it.productId, name: it.name, qty: it.qty, unitPrice: it.unitPrice })));
    setDate(sale.date);
    setQuery('');
  }, [sale?.id]);

  // Cuánto se puede poner de cada producto: lo que hay en inventario + lo que ya tenía esta venta
  const maxFor = (productId: string) => {
    const p = products.find((x) => x.id === productId);
    const had = sale?.items.filter((it) => it.productId === productId).reduce((a, it) => a + it.qty, 0) ?? 0;
    return p ? p.stock + had : had;
  };

  const total = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => !lines.some((l) => l.productId === p.id) && p.name.toLowerCase().includes(q))
      .slice(0, 5);
  }, [products, lines, query]);

  if (!sale) return null;

  const changeQty = (id: string, d: number) =>
    setLines((prev) =>
      prev.map((l) => (l.productId === id ? { ...l, qty: Math.max(1, Math.min(maxFor(id), l.qty + d)) } : l))
    );
  const setPrice = (id: string, v: string) => {
    const n = parseInt(v.replace(/[^\d]/g, ''), 10) || 0;
    setLines((prev) => prev.map((l) => (l.productId === id ? { ...l, unitPrice: n } : l)));
  };
  const remove = (id: string) => setLines((prev) => prev.filter((l) => l.productId !== id));
  const addProduct = (p: Product) => {
    setLines((prev) => [...prev, { productId: p.id, name: p.name, qty: 1, unitPrice: p.price }]);
    setQuery('');
  };

  const today = startOfDay(Date.now());
  const oldest = limitedDays ? today - (limitedDays - 1) * DAY : null;
  const canGoBack = oldest === null || startOfDay(date) - DAY >= oldest;
  const canGoForward = startOfDay(date) < today;
  const shiftDate = (d: number) => {
    const next = date + d * DAY;
    setDate(Math.min(next, Date.now()));
  };

  const changed =
    startOfDay(date) !== startOfDay(sale.date) ||
    lines.length !== sale.items.length ||
    lines.some((l) => {
      const o = sale.items.find((it) => it.productId === l.productId);
      return !o || o.qty !== l.qty || o.unitPrice !== l.unitPrice;
    });
  const invalid = lines.length === 0 || lines.some((l) => l.unitPrice <= 0);

  const save = () => {
    if (invalid) return;
    onSave(lines, startOfDay(date) !== startOfDay(sale.date) ? date : undefined);
    onClose();
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View entering={FadeInDown.duration(260)} style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.head}>
              <Text style={styles.title}>Editar venta</Text>
              <PressableScale onPress={onClose} to={0.9} style={styles.close}>
                <Icon name="x" size={18} color={colors.textMuted} />
              </PressableScale>
            </View>

            <ScrollView style={{ maxHeight: 440 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {lines.map((l) => (
                <View key={l.productId} style={styles.line}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lineName} numberOfLines={1}>{l.name}</Text>
                    <View style={styles.priceBox}>
                      <Text style={styles.cur}>{config.currencySymbol}</Text>
                      <TextInput
                        value={l.unitPrice ? l.unitPrice.toLocaleString(config.currencyLocale) : ''}
                        onChangeText={(v) => setPrice(l.productId, v)}
                        keyboardType="numeric"
                        selectTextOnFocus
                        style={styles.priceInput}
                      />
                    </View>
                  </View>
                  <View style={styles.stepper}>
                    <PressableScale style={styles.stepBtn} onPress={() => changeQty(l.productId, -1)} to={0.85}>
                      <Icon name="minus" size={14} color={colors.primary} strokeWidth={2.6} />
                    </PressableScale>
                    <Text style={styles.qty}>{l.qty}</Text>
                    <PressableScale style={styles.stepBtn} onPress={() => changeQty(l.productId, 1)} to={0.85}>
                      <Icon name="plus" size={14} color={colors.primary} strokeWidth={2.6} />
                    </PressableScale>
                  </View>
                  <Text style={styles.lineTotal}>{formatMoney(l.qty * l.unitPrice)}</Text>
                  <PressableScale style={styles.rm} onPress={() => remove(l.productId)} to={0.85}>
                    <Icon name="trash" size={15} color={colors.danger} />
                  </PressableScale>
                </View>
              ))}
              {lines.length === 0 && (
                <Text style={styles.emptyHint}>
                  La venta quedó sin productos. Agrega alguno, o cierra y usa «Eliminar» para borrarla.
                </Text>
              )}

              {/* Agregar otro producto */}
              <Text style={styles.label}>Agregar otro producto</Text>
              <View style={styles.search}>
                <Icon name="search" size={16} color={colors.textSubtle} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar producto…"
                  placeholderTextColor={colors.textSubtle}
                  style={styles.searchInput}
                />
              </View>
              {matches.map((p) => (
                <PressableScale key={p.id} style={styles.match} onPress={() => addProduct(p)} to={0.98}>
                  <Text style={styles.matchName} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.matchPrice}>{formatMoney(p.price)}</Text>
                  <Icon name="plus" size={15} color={colors.primary} strokeWidth={2.6} />
                </PressableScale>
              ))}

              {/* Fecha */}
              <Text style={styles.label}>Fecha de la venta</Text>
              <View style={styles.dateRow}>
                <PressableScale
                  style={[styles.dateBtn, !canGoBack && { opacity: 0.3 }]}
                  onPress={() => canGoBack && shiftDate(-1)}
                  to={0.88}
                >
                  <Icon name="arrowLeft" size={15} color={colors.text} />
                </PressableScale>
                <Text style={styles.dateVal}>{dayText(date)}</Text>
                <PressableScale
                  style={[styles.dateBtn, !canGoForward && { opacity: 0.3 }]}
                  onPress={() => canGoForward && shiftDate(1)}
                  to={0.88}
                >
                  <Icon name="chevronRight" size={15} color={colors.text} />
                </PressableScale>
              </View>
            </ScrollView>

            <View style={styles.totalRow}>
              <Text style={styles.totalLbl}>Total de la venta</Text>
              <Text style={styles.totalVal}>{formatMoney(total)}</Text>
            </View>
            <PressableScale
              style={[styles.submit, (!changed || invalid) && { opacity: 0.45 }]}
              onPress={save}
              to={0.97}
              disabled={!changed || invalid}
            >
              <Text style={styles.submitTxt}>Guardar cambios</Text>
            </PressableScale>
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,18,36,0.45)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    paddingBottom: spacing.xxl,
    ...shadow.floating,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  title: { ...type.h2, color: colors.text },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },

  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lineName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 5,
  },
  cur: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.primary },
  priceInput: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.primary, padding: 0, width: 78 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  qty: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text, minWidth: 18, textAlign: 'center' },
  lineTotal: { fontFamily: fonts.bold, fontSize: 13, color: colors.text, minWidth: 62, textAlign: 'right', ...tnum },
  rm: { padding: 5 },
  emptyHint: { ...type.small, color: colors.danger, paddingVertical: spacing.md },

  label: { ...type.small, color: colors.textMuted, marginTop: spacing.lg, marginBottom: 7 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.text,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null),
  },
  match: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 11,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  matchName: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.text },
  matchPrice: { fontFamily: fonts.bold, fontSize: 13, color: colors.textMuted, ...tnum },

  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dateBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  dateVal: { fontFamily: fonts.bold, fontSize: 15, color: colors.text, minWidth: 96, textAlign: 'center' },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  totalLbl: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  totalVal: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.text, ...tnum },
  submit: {
    backgroundColor: colors.primary,
    height: 54,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    ...shadow.floating,
  },
  submitTxt: { fontFamily: fonts.bold, fontSize: 16, color: colors.onPrimary },
});
