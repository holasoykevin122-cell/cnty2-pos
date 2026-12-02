import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useStore } from '../../store/StoreContext';
import { useAuth } from '../../store/AuthContext';
import { Sale } from '../../data/types';
import { formatMoney } from '../../data/config';
import { colors, fonts, radius, shadow, spacing, tnum, type } from '../../theme';
import { Icon } from '../../components/Icon';
import { PressableScale } from '../../components/PressableScale';
import { UserChip } from '../../components/UserChip';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { SaleEditModal } from '../../components/SaleEditModal';
import { confirmDialog } from '../../lib/dialog';

const DAY = 24 * 60 * 60 * 1000;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function fmtTime(ts: number) {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}
function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Ventas de cada día, con opción de corregir (Editar) o borrar cada una. */
export default function Ventas() {
  const insets = useSafeAreaInsets();
  const { sales, products, deleteSale, updateSale } = useStore();
  const { isAdmin } = useAuth();
  const [back, setBack] = useState(0); // días hacia atrás (0 = hoy)
  const [editing, setEditing] = useState<Sale | null>(null);

  const maxDays = isAdmin ? 30 : 7; // la vendedora ve y corrige los últimos 7 días
  const today = startOfDay(Date.now());
  const dayStart = today - back * DAY;

  const daySales = useMemo(
    () =>
      sales
        .filter((s) => s.date >= dayStart && s.date < dayStart + DAY)
        .sort((a, b) => b.date - a.date),
    [sales, dayStart]
  );
  const dayTotal = daySales.reduce((a, s) => a + s.total, 0);
  const dayPieces = daySales.reduce((a, s) => a + s.items.reduce((b, it) => b + it.qty, 0), 0);

  // Tira de días con cuántas ventas tuvo cada uno
  const strip = useMemo(() => {
    const counts = new Map<number, number>();
    sales.forEach((s) => {
      const k = startOfDay(s.date);
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return Array.from({ length: maxDays }, (_, i) => {
      const ts = today - i * DAY;
      const d = new Date(ts);
      return {
        back: i,
        label: i === 0 ? 'Hoy' : i === 1 ? 'Ayer' : cap(DIAS[d.getDay()]),
        num: d.getDate(),
        count: counts.get(ts) || 0,
      };
    });
  }, [sales, today, maxDays]);

  const selDate = new Date(dayStart);
  const selLabel =
    back === 0
      ? 'hoy'
      : back === 1
      ? 'ayer'
      : `${DIAS_LARGO[selDate.getDay()]} ${selDate.getDate()} de ${MESES[selDate.getMonth()]}`;

  const remove = async (s: Sale) => {
    const ok = await confirmDialog(
      'Eliminar venta',
      `¿Eliminar la venta de ${formatMoney(s.total)} de las ${fmtTime(s.date)}? Las piezas vuelven al inventario. No se puede deshacer.`,
      'Eliminar',
      true
    );
    if (ok) deleteSale(s.id);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 150, paddingHorizontal: spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(450)} style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Ventas</Text>
            <Text style={styles.subtitle}>Lo que se vendió cada día</Text>
          </View>
          <UserChip />
        </Animated.View>

        {/* Selector de día */}
        <Animated.View entering={FadeInDown.duration(420).delay(60)} style={{ marginTop: spacing.lg, marginHorizontal: -spacing.xl }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.xl }}
          >
            {strip.map((d) => {
              const on = d.back === back;
              return (
                <PressableScale
                  key={d.back}
                  style={[styles.dayChip, on && styles.dayChipOn]}
                  onPress={() => setBack(d.back)}
                  to={0.93}
                >
                  <Text style={[styles.dayName, on && styles.dayNameOn]}>{d.label}</Text>
                  <Text style={[styles.dayNum, on && styles.dayNumOn]}>{d.num}</Text>
                  <View style={[styles.dayCount, on && { backgroundColor: 'rgba(255,255,255,0.25)' }, d.count === 0 && { opacity: 0.35 }]}>
                    <Text style={[styles.dayCountTxt, on && { color: '#fff' }]}>{d.count}</Text>
                  </View>
                </PressableScale>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* Resumen del día */}
        <Animated.View entering={FadeInDown.duration(440).delay(110)} style={styles.summary}>
          <Text style={styles.overline}>VENDIDO {selLabel.toUpperCase()}</Text>
          <AnimatedNumber value={dayTotal} format={formatMoney} style={styles.bigValue} />
          <Text style={styles.summarySub}>
            {daySales.length} {daySales.length === 1 ? 'venta' : 'ventas'} · {dayPieces} {dayPieces === 1 ? 'pieza' : 'piezas'}
          </Text>
        </Animated.View>

        {!isAdmin && (
          <Text style={styles.note}>Puedes corregir o borrar las ventas de los últimos 7 días.</Text>
        )}

        {/* Lista */}
        {daySales.length === 0 ? (
          <Animated.View entering={FadeIn.duration(350)} style={styles.empty}>
            <Icon name="bag" size={32} color={colors.textSubtle} />
            <Text style={styles.emptyTxt}>No hay ventas registradas {selLabel}</Text>
            <PressableScale
              style={styles.addBtn}
              onPress={() => router.navigate({ pathname: '/sell', params: { back: String(back) } })}
              to={0.96}
            >
              <Icon name="plus" size={15} color={colors.onPrimary} strokeWidth={2.6} />
              <Text style={styles.addTxt}>Agregar una venta de {selLabel}</Text>
            </PressableScale>
          </Animated.View>
        ) : (
          <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
            {daySales.map((s) => (
              <Animated.View key={s.id} layout={LinearTransition.springify()} style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={styles.clock}>
                    <Icon name="calendar" size={13} color={colors.textMuted} />
                    <Text style={styles.time}>{fmtTime(s.date)}</Text>
                  </View>
                  {s.sellerName ? <Text style={styles.seller}>{cap(s.sellerName)}</Text> : <View />}
                  <Text style={styles.total}>{formatMoney(s.total)}</Text>
                </View>

                <View style={styles.items}>
                  {s.items.map((it, i) => (
                    <View key={i} style={styles.itemLine}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {it.qty} × {it.name}
                      </Text>
                      <Text style={styles.itemVal}>{formatMoney(it.qty * it.unitPrice)}</Text>
                    </View>
                  ))}
                </View>

                <View style={styles.actions}>
                  <PressableScale style={styles.editBtn} onPress={() => setEditing(s)} to={0.96}>
                    <Icon name="edit" size={15} color={colors.primary} />
                    <Text style={styles.editTxt}>Editar</Text>
                  </PressableScale>
                  <PressableScale style={styles.delBtn} onPress={() => remove(s)} to={0.96}>
                    <Icon name="trash" size={15} color={colors.danger} />
                    <Text style={styles.delTxt}>Eliminar</Text>
                  </PressableScale>
                </View>
              </Animated.View>
            ))}

            <PressableScale
              style={styles.addBtnLight}
              onPress={() => router.navigate({ pathname: '/sell', params: { back: String(back) } })}
              to={0.97}
            >
              <Icon name="plus" size={15} color={colors.primary} strokeWidth={2.6} />
              <Text style={styles.addLightTxt}>Agregar otra venta de {selLabel}</Text>
            </PressableScale>
          </View>
        )}
      </ScrollView>

      <SaleEditModal
        sale={editing}
        products={products}
        limitedDays={isAdmin ? null : 7}
        onClose={() => setEditing(null)}
        onSave={(lines, date) => editing && updateSale(editing.id, lines, date)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  title: { ...type.h1, color: colors.text },
  subtitle: { ...type.small, color: colors.textMuted, marginTop: 2 },

  dayChip: {
    width: 58,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  dayChipOn: { backgroundColor: colors.primary, borderColor: colors.primary, ...shadow.floating },
  dayName: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted },
  dayNameOn: { color: 'rgba(255,255,255,0.8)' },
  dayNum: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.text, ...tnum },
  dayNumOn: { color: '#fff' },
  dayCount: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1, marginTop: 2 },
  dayCountTxt: { fontFamily: fonts.bold, fontSize: 10.5, color: colors.primary },

  summary: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.lg,
    ...shadow.soft,
  },
  overline: { ...type.overline, color: colors.textMuted },
  bigValue: { fontFamily: fonts.extrabold, fontSize: 34, letterSpacing: -1, color: colors.text, marginTop: 4, ...tnum },
  summarySub: { ...type.small, color: colors.textMuted, marginTop: 2 },
  note: { ...type.caption, color: colors.textMuted, marginTop: spacing.md, textAlign: 'center' },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...shadow.soft,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  time: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textMuted },
  seller: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: colors.textSubtle },
  total: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.success, ...tnum },
  items: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, gap: 5 },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  itemName: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.text },
  itemVal: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.textMuted, ...tnum },

  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: 11,
  },
  editTxt: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.primary },
  delBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    paddingVertical: 11,
  },
  delTxt: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.danger },

  empty: { alignItems: 'center', paddingVertical: 44, gap: 12 },
  emptyTxt: { ...type.body, color: colors.textMuted, textAlign: 'center' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: 12,
    borderRadius: radius.pill,
    marginTop: 4,
  },
  addTxt: { fontFamily: fonts.bold, fontSize: 14, color: colors.onPrimary },
  addBtnLight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: 13,
  },
  addLightTxt: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.primary },
});
