import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Path,
  Defs,
  LinearGradient,
  Stop,
  Circle,
  Line,
  ClipPath,
  Rect,
  G,
} from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { colors, fonts, radius, shadow, tnum } from '../theme';
import { formatMoney } from '../data/config';
import type { SeriesPoint } from '../store/StoreContext';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

type Props = {
  data: SeriesPoint[];
  height?: number;
  /** Formato del valor en el tooltip (por defecto dinero). */
  format?: (n: number) => string;
};

/** Convierte puntos en una curva suave (Catmull-Rom → Bézier). */
function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

const TIP_W = 124;

/**
 * Gráfica de línea INTERACTIVA: toca o arrastra el dedo (o el mouse) sobre
 * ella para ver el valor exacto de cada día.
 */
export function TrendChart({ data, height = 150, format = formatMoney }: Props) {
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const reveal = useSharedValue(0);

  useEffect(() => {
    reveal.value = 0;
    reveal.value = withTiming(1, { duration: 1000, easing: Easing.out(Easing.cubic) });
    setSel(null);
  }, [data, w]);

  const padX = 6;
  const padTop = 12;
  const padBottom = 6;
  const chartH = height - padTop - padBottom;
  const max = Math.max(1, ...data.map((d) => d.value));
  const n = data.length;

  const pts = useMemo(
    () =>
      w > 0
        ? data.map((d, i) => ({
            x: padX + (i * (w - padX * 2)) / Math.max(1, n - 1),
            y: padTop + chartH - (d.value / max) * chartH,
          }))
        : [],
    [data, w, max, n, chartH]
  );

  const linePath = smoothPath(pts);
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x} ${height - padBottom} L ${pts[0].x} ${height - padBottom} Z`
      : '';

  // Punto activo: el seleccionado o, por defecto, el último.
  const activeIdx = sel ?? (pts.length ? pts.length - 1 : null);
  const active = activeIdx !== null ? pts[activeIdx] : undefined;

  const clipProps = useAnimatedProps(() => ({
    width: Math.max(0.01, (w + 2) * reveal.value),
  }));

  // Toque / arrastre → índice más cercano
  const wRef = useRef(0);
  const nRef = useRef(0);
  wRef.current = w;
  nRef.current = n;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => pick(e.nativeEvent.locationX),
      onPanResponderMove: (e) => pick(e.nativeEvent.locationX),
    })
  ).current;
  function pick(x: number) {
    const ww = wRef.current;
    const nn = nRef.current;
    if (ww <= 0 || nn <= 0) return;
    const ratio = (x - padX) / Math.max(1, ww - padX * 2);
    setSel(Math.max(0, Math.min(nn - 1, Math.round(ratio * (nn - 1)))));
  }

  const point = activeIdx !== null ? data[activeIdx] : undefined;
  const tipLeft = active ? Math.max(0, Math.min(w - TIP_W, active.x - TIP_W / 2)) : 0;

  return (
    <View>
      <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <>
            <View style={styles.noTouch}>
              <Svg width={w} height={height}>
                <Defs>
                  <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={colors.primary} stopOpacity={0.16} />
                    <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
                  </LinearGradient>
                  <ClipPath id="reveal">
                    <AnimatedRect x={-1} y={0} height={height} animatedProps={clipProps} />
                  </ClipPath>
                </Defs>

                {/* línea base sutil */}
                <Line
                  x1={padX}
                  y1={height - padBottom}
                  x2={w - padX}
                  y2={height - padBottom}
                  stroke={colors.border}
                  strokeWidth={1}
                />

                {/* guía vertical del punto activo */}
                {sel !== null && active && (
                  <Line
                    x1={active.x}
                    y1={padTop - 6}
                    x2={active.x}
                    y2={height - padBottom}
                    stroke={colors.borderStrong}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )}

                <G clipPath="url(#reveal)">
                  <Path d={areaPath} fill="url(#area)" />
                  <Path
                    d={linePath}
                    stroke={colors.primary}
                    strokeWidth={2.5}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {active && (
                    <>
                      <Circle cx={active.x} cy={active.y} r={7} fill={colors.primary} fillOpacity={0.14} />
                      <Circle cx={active.x} cy={active.y} r={5.5} fill={colors.surface} />
                      <Circle cx={active.x} cy={active.y} r={4} fill={colors.primary} />
                    </>
                  )}
                </G>
              </Svg>
            </View>

            {/* tooltip */}
            {sel !== null && point && active && (
              <View style={[styles.tip, styles.noTouch, { left: tipLeft, top: Math.max(0, active.y - 50) }]}>
                <Text style={styles.tipDate} numberOfLines={1}>
                  {point.tip ?? point.label}
                </Text>
                <Text style={styles.tipVal} numberOfLines={1}>
                  {format(point.value)}
                </Text>
              </View>
            )}

            {/* capa que recibe el toque / arrastre */}
            <View style={StyleSheet.absoluteFill} {...pan.panHandlers} />
          </>
        )}
      </View>

      <View style={styles.labels}>
        {data.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Text
              style={[styles.label, styles.labelW, d.isToday && styles.labelToday, sel === i && styles.labelSel]}
            >
              {d.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  noTouch: { pointerEvents: 'none' },
  labels: { flexDirection: 'row', marginTop: 8 },
  label: { fontFamily: fonts.medium, fontSize: 10.5, color: colors.textSubtle },
  labelW: { width: 28, textAlign: 'center' },
  labelToday: { color: colors.primary, fontFamily: fonts.bold },
  labelSel: { color: colors.text, fontFamily: fonts.bold },
  tip: {
    position: 'absolute',
    width: TIP_W,
    backgroundColor: colors.text,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    ...shadow.floating,
  },
  tipDate: { fontFamily: fonts.medium, fontSize: 10.5, color: 'rgba(255,255,255,0.7)', textTransform: 'capitalize' },
  tipVal: { fontFamily: fonts.bold, fontSize: 14, color: '#fff', ...tnum },
});
