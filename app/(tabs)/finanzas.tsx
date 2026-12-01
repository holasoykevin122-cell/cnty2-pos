import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { LedgerEntry, periodRange, useStore } from '../../store/StoreContext';
import { categoryColor, Period, PERIODS } from '../../data/types';
import { formatMoney } from '../../data/config';
import { colors, fonts, radius, shadow, spacing, tnum, type } from '../../theme';
import { SegmentedControl } from '../../components/SegmentedControl';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Icon } from '../../components/Icon';
import { PressableScale } from '../../components/PressableScale';
import { DateRangePicker, DateRange } from '../../components/DateRangePicker';
import { FlowChart } from '../../components/FlowChart';
import { DonutChart } from '../../components/DonutChart';
import { UserChip } from '../../components/UserChip';
import { useAuth } from '../../store/AuthContext';
import { confirmDialog } from '../../lib/dialog';

const PERIOD_OPTS = PERIODS.map((p) => ({ key: p.key, label: p.label }));
type LedgerFilter = 'all' | 'in' | 'out';
const FILTER_OPTS: { key: LedgerFilter; label: string }[] = [
  { key: 'all', label: 'Todo' },
  { key: 'in', label: 'Entradas' },
  { key: 'out', label: 'Salidas' },
];

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fmtDate(ts: number) {
  const d = new Date(ts);
  const dia = DIAS[d.getDay()];
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d.getDate()} ${MESES[d.getMonth()]}`;
}
function fmtTime(ts: number) {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** Finanzas es solo del administrador. */
export default function FinanzasGate() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Redirect href="/sell" />;
  return <Finanzas />;
}

function Finanzas() {
  const insets = useSafeAreaInsets();
  const { getFinance, getLedger, deleteExpense } = useStore();
  const [period, setPeriod] = useState<Period>('month');
  const [range, setRange] = useState<DateRange | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [cat, setCat] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [shown, setShown] = useState(12);

  const win = useMemo(() => range ?? periodRange(period), [range, period]);
  const fin = useMemo(() => getFinance(win.start, win.end), [getFinance, win]);
  const ledger = useMemo(() => getLedger(win.start, win.end), [getLedger, win]);
  const periodLabel = range ? range.label : PERIODS.find((p) => p.key === period)!.label.toLowerCase();

  const filtered = useMemo(
    () =>
      ledger.filter((e) =>
        filter === 'all' ? true : filter === 'in' ? e.kind === 'sale' : e.kind === 'expense'
      ),
    [ledger, filter]
  );

  const winning = fin.net >= 0;
  const outflow = fin.cogs + fin.expenses;
  // Reparto de cada peso vendido (se normaliza para que la barra siempre quepa)
  const base = Math.max(fin.revenue, outflow, 1);
  const segCogs = fin.cogs / base;
  const segExp = fin.expenses / base;
  const segNet = Math.max(0, fin.net) / base;

  const coverPct = fin.breakEvenRevenue ? fin.revenue / fin.breakEvenRevenue : null;

  const confirmDelete = async (e: LedgerEntry) => {
    if (await confirmDialog('Eliminar gasto', `¿Eliminar "${e.title}" por ${formatMoney(-e.amount)}?`, 'Eliminar', true)) {
      deleteExpense(e.id);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 150, paddingHorizontal: spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(450)} style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Finanzas</Text>
            <Text style={styles.subtitle}>Cuánto entra, cuánto sale y cuánto queda</Text>
          </View>
          <UserChip />
        </Animated.View>

        {/* Periodo */}
        <Animated.View entering={FadeInDown.duration(450).delay(70)} style={[styles.periodRow, { marginTop: spacing.lg }]}>
          <View style={{ flex: 1, opacity: range ? 0.45 : 1 }}>
            <SegmentedControl
              options={PERIOD_OPTS}
              value={period}
              onChange={(p) => {
                setRange(null);
                setPeriod(p);
                setShown(12);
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

        {range && (
          <Animated.View entering={FadeIn.duration(300)} style={{ marginTop: spacing.md }}>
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
            setShown(12);
          }}
          onClose={() => setPickerOpen(false)}
        />

        {/* Estado de resultados */}
        <Animated.View entering={FadeInDown.duration(500).delay(120)} style={[styles.card, { marginTop: spacing.lg }]}>
          <Text style={styles.overline}>UTILIDAD NETA · {periodLabel.toUpperCase()}</Text>
          <AnimatedNumber
            value={fin.net}
            format={(n) => (n < 0 ? '−' : '') + formatMoney(Math.abs(n))}
            style={[styles.netValue, { color: winning ? colors.success : colors.danger }]}
          />
          <View style={styles.pillRow}>
            <View style={[styles.statusPill, { backgroundColor: winning ? colors.successSoft : colors.dangerSoft }]}>
              <Icon name={winning ? 'trendUp' : 'trendDown'} size={14} color={winning ? colors.success : colors.danger} strokeWidth={2.4} />
              <Text style={[styles.statusTxt, { color: winning ? colors.success : colors.danger }]}>
                {winning ? 'Estás ganando' : 'Estás perdiendo'}
              </Text>
            </View>
            {fin.revenue > 0 && (
              <Text style={styles.marginTxt}>
                {Math.round(fin.netMarginPct * 100)}% de lo que vendes
              </Text>
            )}
          </View>

          <View style={styles.hr} />

          <PnlRow label="Ventas" hint="lo que entró" value={fin.revenue} sign="+" color={colors.text} />
          <PnlRow label="Costo de la mercancía vendida" hint="lo que te costaron las piezas" value={fin.cogs} sign="−" color={colors.danger} />
          <PnlRow
            label="Utilidad bruta"
            hint={`margen ${Math.round(fin.grossMarginPct * 100)}%`}
            value={fin.grossProfit}
            sign={fin.grossProfit >= 0 ? '' : '−'}
            color={colors.primary}
            strong
          />
          <PnlRow label="Gastos del negocio" hint="arriendo, nómina, servicios…" value={fin.expenses} sign="−" color={colors.danger} />
          <PnlRow label="Utilidad neta" hint="lo que realmente queda" value={Math.abs(fin.net)} sign={winning ? '' : '−'} color={winning ? colors.success : colors.danger} strong last />

          <View style={styles.hr} />
          <Text style={styles.miniTitle}>¿A dónde se va cada peso que vendes?</Text>
          <View style={styles.stack}>
            {segCogs > 0 && <View style={[styles.seg, { flex: segCogs, backgroundColor: colors.clay }]} />}
            {segExp > 0 && <View style={[styles.seg, { flex: segExp, backgroundColor: colors.danger }]} />}
            {segNet > 0 && <View style={[styles.seg, { flex: segNet, backgroundColor: colors.success }]} />}
            {segCogs + segExp + segNet === 0 && <View style={[styles.seg, { flex: 1, backgroundColor: colors.surfaceSunken }]} />}
          </View>
          <View style={styles.stackLegend}>
            <LegendDot color={colors.clay} label={`Mercancía ${fin.revenue ? Math.round((fin.cogs / fin.revenue) * 100) : 0}%`} />
            <LegendDot color={colors.danger} label={`Gastos ${fin.revenue ? Math.round((fin.expenses / fin.revenue) * 100) : 0}%`} />
            <LegendDot color={colors.success} label={`Queda ${fin.revenue ? Math.round((Math.max(0, fin.net) / fin.revenue) * 100) : 0}%`} />
          </View>
        </Animated.View>

        {/* Agregar gasto */}
        <Animated.View entering={FadeInDown.duration(460).delay(170)}>
          <PressableScale style={styles.addBtn} onPress={() => router.push('/expense/new')} to={0.97}>
            <Icon name="plus" size={18} color={colors.onPrimary} strokeWidth={2.6} />
            <Text style={styles.addTxt}>Agregar gasto</Text>
          </PressableScale>
        </Animated.View>

        {/* Punto de equilibrio */}
        <Animated.View entering={FadeInDown.duration(480).delay(210)} style={[styles.card, { marginTop: spacing.lg }]}>
          <View style={styles.cardHead}>
            <Text style={styles.sectionTitle}>Punto de equilibrio</Text>
            <Icon name="sparkle" size={16} color={colors.clay} />
          </View>
          {coverPct === null ? (
            <Text style={styles.muted}>
              {fin.expenses === 0
                ? 'Aún no hay gastos en este periodo, así que ya estás en positivo.'
                : 'Registra ventas para calcular cuánto necesitas vender.'}
            </Text>
          ) : (
            <>
              <Text style={styles.muted}>
                Para cubrir tus gastos de {formatMoney(fin.expenses)} necesitas vender{' '}
                <Text style={styles.bold}>{formatMoney(fin.breakEvenRevenue ?? 0)}</Text>.
              </Text>
              <View style={styles.beTrack}>
                <View
                  style={[
                    styles.beFill,
                    {
                      width: `${Math.max(3, Math.min(100, coverPct * 100))}%`,
                      backgroundColor: coverPct >= 1 ? colors.success : colors.clay,
                    },
                  ]}
                />
              </View>
              <View style={styles.beFoot}>
                <Text style={[styles.beTxt, { color: coverPct >= 1 ? colors.success : colors.clay }]}>
                  {coverPct >= 1 ? '¡Gastos cubiertos!' : `Llevas ${Math.round(coverPct * 100)}%`}
                </Text>
                <Text style={styles.beTxtMuted}>
                  {coverPct >= 1
                    ? `+${formatMoney(fin.revenue - (fin.breakEvenRevenue ?? 0))} de ventas extra`
                    : `faltan ${formatMoney((fin.breakEvenRevenue ?? 0) - fin.revenue)}`}
                </Text>
              </View>
            </>
          )}
        </Animated.View>

        {/* Flujo entradas vs salidas */}
        <Animated.View entering={FadeInDown.duration(480).delay(250)} style={[styles.card, { marginTop: spacing.lg }]}>
          <View style={styles.cardHead}>
            <Text style={styles.sectionTitle}>Entradas y salidas</Text>
            <Text style={styles.sectionHint}>{periodLabel}</Text>
          </View>
          <FlowChart data={fin.flow} />
        </Animated.View>

        {/* Gastos por categoría */}
        <Animated.View entering={FadeInDown.duration(480).delay(290)} style={[styles.card, { marginTop: spacing.lg }]}>
          <View style={styles.cardHead}>
            <Text style={styles.sectionTitle}>Gastos por categoría</Text>
            <Text style={styles.sectionHint}>{periodLabel}</Text>
          </View>
          {fin.byCategory.length === 0 ? (
            <View style={styles.empty}>
              <Icon name="wallet" size={28} color={colors.textSubtle} />
              <Text style={styles.emptyTxt}>Sin gastos en este periodo</Text>
            </View>
          ) : (
            <>
              <DonutChart
                data={fin.byCategory.map((c) => ({ key: c.category, value: c.amount, color: categoryColor(c.category) }))}
                selected={cat}
                onSelect={setCat}
                centerValue={formatMoney(fin.expenses)}
                centerLabel="en gastos"
                format={formatMoney}
              />
              <View style={{ marginTop: spacing.lg }}>
                {fin.byCategory.map((c) => {
                  const on = cat === c.category;
                  return (
                    <PressableScale
                      key={c.category}
                      style={[styles.catRow, on && styles.catRowOn]}
                      onPress={() => setCat(on ? null : c.category)}
                      to={0.98}
                    >
                      <View style={[styles.catDot, { backgroundColor: categoryColor(c.category) }]} />
                      <Text style={styles.catName}>{c.category}</Text>
                      <Text style={styles.catPct}>{Math.round(c.pct * 100)}%</Text>
                      <Text style={styles.catAmt}>{formatMoney(c.amount)}</Text>
                    </PressableScale>
                  );
                })}
              </View>
            </>
          )}
        </Animated.View>

        {/* Movimientos */}
        <Animated.View entering={FadeInDown.duration(480).delay(330)}>
          <View style={styles.listHead}>
            <Text style={styles.sectionTitle}>Movimientos</Text>
            <Text style={styles.sectionHint}>{filtered.length} en {periodLabel}</Text>
          </View>
          <SegmentedControl
            options={FILTER_OPTS}
            value={filter}
            onChange={(f) => {
              setFilter(f);
              setShown(12);
              setOpenId(null);
            }}
          />

          {filtered.length === 0 ? (
            <View style={styles.empty}>
              <Icon name="list" size={28} color={colors.textSubtle} />
              <Text style={styles.emptyTxt}>No hay movimientos</Text>
            </View>
          ) : (
            <View style={[styles.listCard, { marginTop: spacing.md }]}>
              {filtered.slice(0, shown).map((e, i, arr) => (
                <Animated.View key={e.id} layout={LinearTransition.springify()}>
                  <PressableScale
                    style={[styles.row, i < arr.length - 1 && styles.rowDivider]}
                    onPress={() => e.kind === 'sale' && setOpenId(openId === e.id ? null : e.id)}
                    to={0.99}
                  >
                    <View style={[styles.rowIcon, { backgroundColor: e.kind === 'sale' ? colors.successSoft : colors.dangerSoft }]}>
                      <Icon
                        name={e.kind === 'sale' ? 'arrowDown' : 'arrowUp'}
                        size={15}
                        color={e.kind === 'sale' ? colors.success : colors.danger}
                        strokeWidth={2.6}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.concept} numberOfLines={1}>{e.title}</Text>
                      <Text style={styles.date} numberOfLines={1}>
                        {fmtDate(e.date)}{e.kind === 'sale' ? ` · ${fmtTime(e.date)}` : ''} · {e.subtitle}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.amount, { color: e.amount >= 0 ? colors.success : colors.danger }]}>
                        {e.amount >= 0 ? '+' : '−'}{formatMoney(Math.abs(e.amount))}
                      </Text>
                      {e.kind === 'sale' && e.profit !== undefined && (
                        <Text style={styles.rowProfit}>gana {formatMoney(e.profit)}</Text>
                      )}
                    </View>
                    {e.kind === 'expense' && (
                      <PressableScale style={styles.del} onPress={() => confirmDelete(e)} to={0.85}>
                        <Icon name="trash" size={16} color={colors.textSubtle} />
                      </PressableScale>
                    )}
                  </PressableScale>
                  {openId === e.id && e.items && (
                    <Animated.View entering={FadeIn.duration(220)} style={styles.items}>
                      {e.items.map((it, k) => (
                        <View key={k} style={styles.itemLine}>
                          <Text style={styles.itemName} numberOfLines={1}>{it.qty} × {it.name}</Text>
                          <Text style={styles.itemVal}>{formatMoney(it.qty * it.unitPrice)}</Text>
                        </View>
                      ))}
                    </Animated.View>
                  )}
                </Animated.View>
              ))}
            </View>
          )}

          {filtered.length > shown && (
            <PressableScale style={styles.moreBtn} onPress={() => setShown((n) => n + 20)} to={0.97}>
              <Text style={styles.moreTxt}>Ver más ({filtered.length - shown})</Text>
              <Icon name="chevronDown" size={16} color={colors.primary} />
            </PressableScale>
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

function PnlRow({
  label,
  hint,
  value,
  sign,
  color,
  strong,
  last,
}: {
  label: string;
  hint: string;
  value: number;
  sign: string;
  color: string;
  strong?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.pnl, strong && styles.pnlStrong, !last && !strong && styles.pnlGap]}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={[styles.pnlLabel, strong && styles.pnlLabelStrong]}>{label}</Text>
        <Text style={styles.pnlHint}>{hint}</Text>
      </View>
      <Text style={[styles.pnlVal, { color }, strong && styles.pnlValStrong]}>
        {sign}
        {formatMoney(value)}
      </Text>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendTxt}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  title: { ...type.h1, color: colors.text },
  subtitle: { ...type.small, color: colors.textMuted, marginTop: 2 },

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
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  overline: { ...type.overline, color: colors.textMuted },
  netValue: { fontFamily: fonts.extrabold, fontSize: 38, letterSpacing: -1, marginTop: spacing.sm, ...tnum },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md, flexWrap: 'wrap' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  statusTxt: { fontFamily: fonts.bold, fontSize: 13 },
  marginTxt: { ...type.caption, color: colors.textMuted },
  hr: { height: 1, backgroundColor: colors.border, marginVertical: spacing.lg },

  pnl: { flexDirection: 'row', alignItems: 'center' },
  pnlGap: { marginBottom: spacing.md },
  pnlStrong: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginVertical: spacing.sm,
  },
  pnlLabel: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.text },
  pnlLabelStrong: { fontFamily: fonts.bold },
  pnlHint: { ...type.caption, color: colors.textSubtle, marginTop: 1 },
  pnlVal: { fontFamily: fonts.bold, fontSize: 14.5, ...tnum },
  pnlValStrong: { fontSize: 16 },

  miniTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, marginBottom: spacing.sm },
  stack: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2 },
  seg: { height: '100%' },
  stackLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendTxt: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted },

  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    height: 52,
    borderRadius: radius.lg,
    marginTop: spacing.lg,
    ...shadow.floating,
  },
  addTxt: { fontFamily: fonts.bold, fontSize: 16, color: colors.onPrimary },

  sectionTitle: { ...type.h2, color: colors.text },
  sectionHint: { ...type.caption, color: colors.textSubtle },
  muted: { ...type.small, color: colors.textMuted, lineHeight: 19 },
  bold: { fontFamily: fonts.bold, color: colors.text },

  beTrack: { height: 12, borderRadius: 6, backgroundColor: colors.surfaceSunken, overflow: 'hidden', marginTop: spacing.lg },
  beFill: { height: '100%', borderRadius: 6 },
  beFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  beTxt: { fontFamily: fonts.bold, fontSize: 13 },
  beTxtMuted: { ...type.caption, color: colors.textMuted },

  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  catRowOn: { backgroundColor: colors.surfaceAlt },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  catName: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  catPct: { ...type.caption, color: colors.textMuted, ...tnum },
  catAmt: { fontFamily: fonts.bold, fontSize: 14, color: colors.text, minWidth: 84, textAlign: 'right', ...tnum },

  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: spacing.xxl, marginBottom: spacing.md },
  listCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadow.soft,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  concept: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  date: { ...type.caption, color: colors.textMuted, marginTop: 1 },
  amount: { fontFamily: fonts.bold, fontSize: 14, ...tnum },
  rowProfit: { fontFamily: fonts.medium, fontSize: 11, color: colors.textSubtle, marginTop: 1, ...tnum },
  del: { padding: 4, marginLeft: 2 },
  items: { backgroundColor: colors.surfaceAlt, paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, gap: 4 },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  itemName: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: colors.textMuted },
  itemVal: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.text, ...tnum },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.lg,
  },
  moreTxt: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.primary },

  empty: { alignItems: 'center', paddingVertical: 36, gap: 10 },
  emptyTxt: { ...type.body, color: colors.textMuted },
});
