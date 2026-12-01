import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { colors, fonts, radius, spacing, tnum } from '../theme';
import { formatMoney } from '../data/config';
import type { FlowPoint } from '../store/StoreContext';

const CHART_H = 132;

function Bar({ value, max, color, selected, dim }: { value: number; max: number; color: string; selected: boolean; dim: boolean }) {
  const target = value > 0 ? Math.max(3, (value / max) * CHART_H) : 0;
  const h = useSharedValue(0);
  useEffect(() => {
    h.value = withTiming(target, { duration: 650, easing: Easing.out(Easing.cubic) });
  }, [target]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <Animated.View
      style={[
        styles.bar,
        { backgroundColor: color, opacity: dim ? 0.38 : 1 },
        selected && styles.barSel,
        style,
      ]}
    />
  );
}

/**
 * Barras de ENTRADAS (ventas) contra SALIDAS (mercancía vendida + gastos).
 * Toca una columna para ver el detalle de ese día.
 */
export function FlowChart({ data }: { data: FlowPoint[] }) {
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [data]);

  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.outflow]));
  const p = sel !== null ? data[sel] : null;

  return (
    <View>
      {/* Detalle del día tocado */}
      <View style={styles.detail}>
        {p ? (
          <>
            <Text style={styles.detailTitle}>{p.tip}</Text>
            <View style={styles.detailRow}>
              <Dot color={colors.success} />
              <Text style={styles.detailLbl}>Entró</Text>
              <Text style={[styles.detailVal, { color: colors.success }]}>{formatMoney(p.income)}</Text>
            </View>
            <View style={styles.detailRow}>
              <Dot color={colors.danger} />
              <Text style={styles.detailLbl}>Salió</Text>
              <Text style={[styles.detailVal, { color: colors.danger }]}>{formatMoney(p.outflow)}</Text>
            </View>
            {p.outflow > 0 && (
              <Text style={styles.detailSub}>
                mercancía {formatMoney(p.cogs)} · gastos {formatMoney(p.expenses)}
              </Text>
            )}
            <View style={styles.detailRow}>
              <Dot color={colors.primary} />
              <Text style={styles.detailLbl}>Queda</Text>
              <Text style={[styles.detailVal, { color: p.income - p.outflow >= 0 ? colors.success : colors.danger }]}>
                {p.income - p.outflow >= 0 ? '' : '−'}
                {formatMoney(Math.abs(p.income - p.outflow))}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.hint}>Toca una barra para ver el detalle del día</Text>
        )}
      </View>

      <View style={styles.chart}>
        {data.map((d, i) => (
          <Pressable key={i} style={styles.col} onPress={() => setSel((s) => (s === i ? null : i))}>
            <View style={styles.bars}>
              <Bar value={d.income} max={max} color={colors.success} selected={sel === i} dim={sel !== null && sel !== i} />
              <Bar value={d.outflow} max={max} color={colors.danger} selected={sel === i} dim={sel !== null && sel !== i} />
            </View>
          </Pressable>
        ))}
      </View>
      <View style={styles.labels}>
        {data.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[styles.label, styles.labelW, d.isToday && styles.labelToday, sel === i && styles.labelSel]}>
              {d.label}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <Dot color={colors.success} />
          <Text style={styles.legendTxt}>Entradas (ventas)</Text>
        </View>
        <View style={styles.legendItem}>
          <Dot color={colors.danger} />
          <Text style={styles.legendTxt}>Salidas (mercancía + gastos)</Text>
        </View>
      </View>
    </View>
  );
}

function Dot({ color }: { color: string }) {
  return <View style={[styles.dot, { backgroundColor: color }]} />;
}

const styles = StyleSheet.create({
  detail: {
    minHeight: 86,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
    justifyContent: 'center',
    gap: 4,
  },
  detailTitle: { fontFamily: fonts.bold, fontSize: 13, color: colors.text, textTransform: 'capitalize', marginBottom: 2 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  detailLbl: { flex: 1, fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  detailSub: { fontFamily: fonts.medium, fontSize: 11, color: colors.textSubtle, marginLeft: 15, marginTop: -2 },
  detailVal: { fontFamily: fonts.bold, fontSize: 13, ...tnum },
  hint: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSubtle, textAlign: 'center' },

  chart: {
    height: CHART_H,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  col: { flex: 1, height: CHART_H, justifyContent: 'flex-end', alignItems: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 1.5, paddingHorizontal: 1 },
  bar: { width: 6, borderTopLeftRadius: 3, borderTopRightRadius: 3, minWidth: 3 },
  barSel: { width: 8 },
  labels: { flexDirection: 'row', marginTop: 8 },
  label: { fontFamily: fonts.medium, fontSize: 10.5, color: colors.textSubtle },
  labelW: { width: 28, textAlign: 'center' },
  labelToday: { color: colors.primary, fontFamily: fonts.bold },
  labelSel: { color: colors.text, fontFamily: fonts.bold },

  legend: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendTxt: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
