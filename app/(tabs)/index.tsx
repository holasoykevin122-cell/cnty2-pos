import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import { periodRange, useStore } from '../../store/StoreContext';
import { Period, PERIODS } from '../../data/types';
import { formatMoney } from '../../data/config';
import { colors, fonts, radius, shadow, spacing, tnum, type } from '../../theme';
import { SegmentedControl } from '../../components/SegmentedControl';
import { TrendChart } from '../../components/TrendChart';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Icon } from '../../components/Icon';
import { DateRangePicker, DateRange } from '../../components/DateRangePicker';
import { PressableScale } from '../../components/PressableScale';
import { useAuth } from '../../store/AuthContext';
import { UserChip } from '../../components/UserChip';

const PERIOD_OPTS = PERIODS.map((p) => ({ key: p.key, label: p.label }));

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function todayLabel() {
  const d = new Date();
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`;
}

/** El Resumen es solo del administrador: el empleado pasa directo a Vender. */
export default function DashboardGate() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Redirect href="/sell" />;
  return <Dashboard />;
}

function Dashboard() {
  const insets = useSafeAreaInsets();
  const { getMetrics, products, sales, getDailyBreakdown, getMetricsRange, getBreakdownRange, getFinance } = useStore();
  const [period, setPeriod] = useState<Period>('7d');
  const [range, setRange] = useState<DateRange | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const m = useMemo(
    () => (range ? getMetricsRange(range.start, range.end) : getMetrics(period)),
    [range, getMetricsRange, getMetrics, period]
  );
  const daily = useMemo(
    () => (range ? getBreakdownRange(range.start, range.end) : getDailyBreakdown(period)),
    [range, getBreakdownRange, getDailyBreakdown, period]
  );

  const win = useMemo(() => range ?? periodRange(period), [range, period]);
  const fin = useMemo(() => getFinance(win.start, win.end), [getFinance, win]);

  // Ventas por vendedor dentro del periodo
  const bySeller = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    sales
      .filter((s) => s.date >= win.start && s.date < win.end)
      .forEach((s) => {
        const k = s.sellerName || 'sin nombre';
        const cur = map.get(k) || { total: 0, count: 0 };
        cur.total += s.total;
        cur.count += 1;
        map.set(k, cur);
      });
    return [...map.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.total - a.total);
  }, [sales, win]);

  const periodLabel = range
    ? range.label
    : PERIODS.find((p) => p.key === period)!.label.toLowerCase();
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
  const noCost = products.filter((p) => p.cost <= 0).length;
  const outflow = fin.cogs + fin.expenses;
  const netDelta = fin.prevNet !== 0 ? (fin.net - fin.prevNet) / Math.abs(fin.prevNet) : null;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 130 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Marca */}
      <Animated.View entering={FadeIn.duration(450)} style={styles.topbar}>
        <Image source={require('../../assets/logo.png')} style={styles.logo} contentFit="contain" />
        <UserChip />
      </Animated.View>

      <Animated.View entering={FadeIn.duration(450).delay(40)} style={styles.block}>
        <Text style={styles.pageTitle}>Resumen</Text>
      </Animated.View>

      {/* Periodo */}
      <Animated.View entering={FadeInDown.duration(420).delay(80)} style={[styles.block, styles.periodRow]}>
        <View style={{ flex: 1, opacity: range ? 0.45 : 1 }}>
          <SegmentedControl
            options={PERIOD_OPTS}
            value={period}
            onChange={(p) => {
              setRange(null);
              setPeriod(p);
            }}
          />
        </View>
        <PressableScale
          style={[styles.calBtn, range && styles.calBtnActive]}
          onPress={() => setPickerOpen(true)}
          to={0.9}
        >
          <Icon name="calendar" size={20} color={range ? colors.onPrimary : colors.primary} />
        </PressableScale>
      </Animated.View>

      {/* Chip de periodo personalizado */}
      {range && (
        <Animated.View entering={FadeIn.duration(300)} style={styles.block}>
          <View style={styles.monthChip}>
            <Icon name="calendar" size={15} color={colors.primary} />
            <Text style={styles.monthChipTxt}>{periodLabel}</Text>
            <PressableScale onPress={() => setRange(null)} to={0.85} style={styles.monthChipClose}>
              <Icon name="x" size={15} color={colors.textMuted} />
            </PressableScale>
          </View>
        </Animated.View>
      )}

      <DateRangePicker
        visible={pickerOpen}
        value={range}
        onApply={(r) => {
          setRange(r);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />

      {/* ¿Cuánto entró, cuánto salió, cuánto queda? */}
      <Animated.View entering={FadeInDown.duration(480).delay(110)} style={styles.block}>
        <PressableScale onPress={() => router.push('/finanzas')} to={0.985}>
          <LinearGradient
            colors={[colors.primaryDark, colors.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={styles.cardTopRow}>
              <Text style={styles.heroOver}>TE QUEDA · {periodLabel.toUpperCase()}</Text>
              <View style={styles.heroPill}>
                <Icon name={fin.net >= 0 ? 'trendUp' : 'trendDown'} size={12} color="#fff" strokeWidth={2.4} />
                <Text style={styles.heroPillTxt}>
                  {netDelta === null ? 'utilidad neta' : `${netDelta >= 0 ? '+' : '−'}${Math.abs(Math.round(netDelta * 100))}%`}
                </Text>
              </View>
            </View>
            <AnimatedNumber
              value={fin.net}
              format={(n) => (n < 0 ? '−' : '') + formatMoney(Math.abs(n))}
              style={styles.heroValue}
            />
            <Text style={styles.heroNote}>
              {fin.net >= 0 ? 'Después de mercancía y gastos' : 'Estás perdiendo en este periodo'}
            </Text>

            <View style={styles.heroSplit}>
              <View style={styles.heroCol}>
                <View style={styles.heroColHead}>
                  <View style={[styles.heroArrow, { backgroundColor: 'rgba(120,230,170,0.22)' }]}>
                    <Icon name="arrowDown" size={13} color="#8EF0BC" strokeWidth={2.6} />
                  </View>
                  <Text style={styles.heroColLbl}>Entró</Text>
                </View>
                <Text style={styles.heroColVal}>{formatMoney(fin.revenue)}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroCol}>
                <View style={styles.heroColHead}>
                  <View style={[styles.heroArrow, { backgroundColor: 'rgba(255,150,120,0.22)' }]}>
                    <Icon name="arrowUp" size={13} color="#FFB09A" strokeWidth={2.6} />
                  </View>
                  <Text style={styles.heroColLbl}>Salió</Text>
                </View>
                <Text style={styles.heroColVal}>{formatMoney(outflow)}</Text>
              </View>
            </View>
            <View style={styles.heroLink}>
              <Text style={styles.heroLinkTxt}>Ver detalle en Finanzas</Text>
              <Icon name="chevronRight" size={14} color="rgba(255,255,255,0.8)" />
            </View>
          </LinearGradient>
        </PressableScale>
      </Animated.View>

      {/* Tarjeta analítica principal */}
      <Animated.View entering={FadeInDown.duration(480).delay(130)} style={styles.block}>
        <View style={styles.card}>
          <View style={styles.cardTopRow}>
            <Text style={styles.overline}>VENTAS · {periodLabel.toUpperCase()}</Text>
            <DeltaBadge delta={m.deltaPct} />
          </View>

          <AnimatedNumber value={m.revenue} format={formatMoney} style={styles.bigValue} />
          <Text style={styles.subtleNote}>
            {m.deltaPct === null
              ? 'sin datos del periodo anterior'
              : `${m.deltaPct >= 0 ? '+' : ''}${Math.round(m.deltaPct * 100)}% vs. periodo anterior`}
          </Text>

          <View style={styles.profitChip}>
            <Icon name="sparkle" size={14} color={colors.success} />
            <Text style={styles.profitTxt}>
              Ganancia <Text style={styles.profitVal}>{formatMoney(m.profit)}</Text>
            </Text>
            <View style={styles.profitDivider} />
            <Text style={styles.profitTxt}>
              margen <Text style={styles.profitVal}>{Math.round(m.marginPct * 100)}%</Text>
            </Text>
          </View>

          <View style={{ marginTop: spacing.lg }}>
            <TrendChart data={m.series} />
          </View>

          <View style={styles.hr} />

          <View style={styles.subMetrics}>
            <SubMetric label="Pedidos" value={String(m.orders)} />
            <View style={styles.vDivider} />
            <SubMetric label="Piezas" value={String(m.units)} />
            <View style={styles.vDivider} />
            <SubMetric label="Ticket prom." value={formatMoney(m.avgTicket)} />
          </View>
        </View>
      </Animated.View>

      {/* Productos sin costo (los crea el empleado: falta que definas el costo) */}
      {noCost > 0 && (
        <Animated.View entering={FadeInDown.duration(440).delay(180)} style={styles.block}>
          <Pressable style={styles.alert} onPress={() => router.push('/inventory')}>
            <Icon name="alert" size={15} color={colors.danger} />
            <Text style={styles.alertTxt}>
              {noCost} {noCost === 1 ? 'producto sin costo' : 'productos sin costo'}: sin el costo la ganancia no es real
            </Text>
            <Icon name="chevronRight" size={16} color={colors.textSubtle} />
          </Pressable>
        </Animated.View>
      )}

      {/* Stock bajo */}
      {lowStock > 0 && (
        <Animated.View entering={FadeInDown.duration(440).delay(190)} style={styles.block}>
          <Pressable style={styles.alert} onPress={() => router.push('/inventory')}>
            <View style={styles.alertDot} />
            <Text style={styles.alertTxt}>
              {lowStock} {lowStock === 1 ? 'producto' : 'productos'} con stock bajo
            </Text>
            <Icon name="chevronRight" size={16} color={colors.textSubtle} />
          </Pressable>
        </Animated.View>
      )}

      {/* Ganancia por día */}
      <Animated.View entering={FadeInDown.duration(460).delay(220)} style={styles.block}>
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Ganancia por día</Text>
          <Text style={styles.sectionHint}>{periodLabel}</Text>
        </View>
        <View style={styles.listCard}>
          {daily.map((d, i) => {
            const noSales = d.orders === 0;
            return (
              <View
                key={d.date}
                style={[styles.dayRow, i < daily.length - 1 && styles.topRowDivider]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.dayLabel, noSales && styles.dayMuted]}>{d.label}</Text>
                  <Text style={styles.daySub}>
                    {noSales ? 'sin ventas' : `${d.orders} ${d.orders === 1 ? 'venta' : 'ventas'}`}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.dayRevenue, noSales && styles.dayMuted]}>
                    {formatMoney(d.revenue)}
                  </Text>
                  <Text style={[styles.dayProfit, noSales && styles.dayMuted]}>
                    {noSales ? '—' : `+${formatMoney(d.profit)} · ${Math.round(d.marginPct * 100)}%`}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </Animated.View>

      {/* Ventas por vendedor */}
      {bySeller.length > 0 && (
        <Animated.View entering={FadeInDown.duration(460).delay(240)} style={styles.block}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Ventas por vendedor</Text>
            <Text style={styles.sectionHint}>{periodLabel}</Text>
          </View>
          <View style={styles.listCard}>
            {bySeller.map((v, i) => (
              <View key={v.name} style={[styles.sellerRow, i < bySeller.length - 1 && styles.topRowDivider]}>
                <View style={styles.sellerAvatar}>
                  <Text style={styles.sellerAvatarTxt}>{v.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topName}>{v.name}</Text>
                  <View style={styles.sellerTrack}>
                    <View
                      style={[styles.sellerFill, { width: `${Math.max(4, (v.total / (bySeller[0].total || 1)) * 100)}%` }]}
                    />
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.topRev}>{formatMoney(v.total)}</Text>
                  <Text style={styles.topMeta}>{v.count} {v.count === 1 ? 'venta' : 'ventas'}</Text>
                </View>
              </View>
            ))}
          </View>
        </Animated.View>
      )}

      {/* Más vendidos */}
      <Animated.View entering={FadeInDown.duration(460).delay(260)} style={styles.block}>
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Más vendidos</Text>
          <Text style={styles.sectionHint}>{periodLabel}</Text>
        </View>

        {m.topProducts.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.empty}>Aún no hay ventas en este periodo.</Text>
          </View>
        ) : (
          <View style={styles.listCard}>
            {m.topProducts.map((t, i) => (
              <View
                key={t.product.id}
                style={[styles.topRow, i < m.topProducts.length - 1 && styles.topRowDivider]}
              >
                <Text style={styles.rank}>{i + 1}</Text>
                {t.product.image ? (
                  <Image source={{ uri: t.product.image }} style={styles.topImg} contentFit="cover" />
                ) : (
                  <View style={[styles.topImg, styles.topImgEmpty]}>
                    <Icon name="image" size={16} color={colors.textSubtle} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.topName} numberOfLines={1}>
                    {t.product.name}
                  </Text>
                  <Text style={styles.topMeta}>{t.units} vendidos</Text>
                </View>
                <Text style={styles.topRev}>{formatMoney(t.revenue)}</Text>
              </View>
            ))}
          </View>
        )}
      </Animated.View>
    </ScrollView>
  );
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return (
      <View style={styles.deltaNeutral}>
        <Text style={styles.deltaNeutralTxt}>NUEVO</Text>
      </View>
    );
  }
  const up = delta >= 0;
  return (
    <View style={[styles.delta, { backgroundColor: up ? colors.successSoft : colors.dangerSoft }]}>
      <Icon name={up ? 'trendUp' : 'trendDown'} size={13} color={up ? colors.success : colors.danger} strokeWidth={2.4} />
      <Text style={[styles.deltaTxt, { color: up ? colors.success : colors.danger }]}>
        {Math.abs(Math.round(delta * 100))}%
      </Text>
    </View>
  );
}

function SubMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.subMetric}>
      <Text style={styles.subValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.subLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  topbar: {
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logo: { width: 104, height: 42 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dateTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textMuted, textTransform: 'capitalize' },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  hero: {
    borderRadius: radius.lg,
    padding: spacing.xl,
    ...shadow.floating,
  },
  heroOver: { ...type.overline, color: 'rgba(255,255,255,0.7)' },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  heroPillTxt: { fontFamily: fonts.bold, fontSize: 11.5, color: '#fff', ...tnum },
  heroValue: { fontFamily: fonts.extrabold, fontSize: 40, lineHeight: 46, letterSpacing: -1, color: '#fff', ...tnum },
  heroNote: { ...type.caption, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  heroSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  heroCol: { flex: 1, paddingHorizontal: spacing.lg },
  heroDivider: { width: 1, height: 34, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroColHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
  heroArrow: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  heroColLbl: { fontFamily: fonts.medium, fontSize: 12, color: 'rgba(255,255,255,0.78)' },
  heroColVal: { fontFamily: fonts.bold, fontSize: 17, color: '#fff', ...tnum },
  heroLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: spacing.md },
  heroLinkTxt: { fontFamily: fonts.semibold, fontSize: 12, color: 'rgba(255,255,255,0.85)' },

  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  sellerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellerAvatarTxt: { fontFamily: fonts.bold, fontSize: 14, color: colors.primary },
  sellerTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceSunken, marginTop: 6, overflow: 'hidden' },
  sellerFill: { height: '100%', borderRadius: 3, backgroundColor: colors.primaryTint },

  block: { paddingHorizontal: spacing.xl, marginBottom: spacing.lg },
  pageTitle: { ...type.h1, color: colors.text },
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  calBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  calBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  monthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: 7,
  },
  monthChipTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary, textTransform: 'capitalize' },
  monthChipClose: { padding: 2 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.soft,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  overline: { ...type.overline, color: colors.textMuted },
  bigValue: { ...type.display, color: colors.text, ...tnum },
  subtleNote: { ...type.caption, color: colors.textMuted, marginTop: 4 },
  profitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    backgroundColor: colors.successSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    marginTop: spacing.md,
  },
  profitTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.success },
  profitVal: { fontFamily: fonts.bold, ...tnum },
  profitDivider: { width: 1, height: 12, backgroundColor: 'rgba(31,138,91,0.3)' },

  hr: { height: 1, backgroundColor: colors.border, marginVertical: spacing.lg },
  subMetrics: { flexDirection: 'row', alignItems: 'center' },
  subMetric: { flex: 1, alignItems: 'center' },
  vDivider: { width: 1, height: 30, backgroundColor: colors.border },
  subValue: { fontFamily: fonts.bold, fontSize: 16, color: colors.text, ...tnum },
  subLabel: { ...type.caption, color: colors.textMuted, marginTop: 3 },

  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  alertDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.clay },
  alertTxt: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.text },

  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  sectionTitle: { ...type.h2, color: colors.text },
  sectionHint: { ...type.caption, color: colors.textSubtle },

  listCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadow.soft,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  topRowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rank: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSubtle, width: 16, textAlign: 'center', ...tnum },
  topImg: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.surfaceAlt },
  topImgEmpty: { alignItems: 'center', justifyContent: 'center' },
  topName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  topMeta: { ...type.caption, color: colors.textMuted, marginTop: 1 },
  topRev: { fontFamily: fonts.bold, fontSize: 14, color: colors.text, ...tnum },

  dayRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  dayLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, textTransform: 'capitalize' },
  daySub: { ...type.caption, color: colors.textMuted, marginTop: 1 },
  dayRevenue: { fontFamily: fonts.bold, fontSize: 14, color: colors.text, ...tnum },
  dayProfit: { fontFamily: fonts.semibold, fontSize: 12, color: colors.success, marginTop: 2, ...tnum },
  dayMuted: { color: colors.textSubtle },

  empty: { ...type.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },

  delta: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  deltaTxt: { fontFamily: fonts.bold, fontSize: 12, ...tnum },
  deltaNeutral: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
  deltaNeutralTxt: { fontFamily: fonts.bold, fontSize: 10, color: colors.textMuted, letterSpacing: 0.8 },
});
