import React, { useRef } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, fonts, tnum } from '../theme';

export type DonutSlice = { key: string; value: number; color: string };

type Props = {
  data: DonutSlice[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  size?: number;
  /** Texto grande al centro cuando no hay nada seleccionado. */
  centerValue: string;
  centerLabel: string;
  /** Formato del valor de la porción seleccionada. */
  format: (n: number) => string;
};

/** Dona interactiva: toca una porción para ver su monto. */
export function DonutChart({ data, selected, onSelect, size = 168, centerValue, centerLabel, format }: Props) {
  const stroke = 22;
  const r = (size - stroke) / 2 - 4;
  const circ = 2 * Math.PI * r;
  const total = data.reduce((a, d) => a + d.value, 0);
  const gap = data.length > 1 ? 3 : 0;

  let acc = 0;
  const sel = data.find((d) => d.key === selected);

  // Toque sobre el anillo → porción correspondiente (parte desde las 12 en punto, sentido horario)
  const latest = useRef({ data, selected, onSelect, size, r, stroke, total });
  latest.current = { data, selected, onSelect, size, r, stroke, total };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderRelease: (e) => {
        const { data: d, selected: cur, onSelect: pick, size: sz, r: rr, stroke: st, total: tot } = latest.current;
        const dx = e.nativeEvent.locationX - sz / 2;
        const dy = e.nativeEvent.locationY - sz / 2;
        const dist = Math.hypot(dx, dy);
        if (tot <= 0 || dist < rr - st / 2 - 8 || dist > rr + st / 2 + 10) return;
        const theta = (Math.atan2(dy, dx) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
        let from = 0;
        for (const s of d) {
          const to = from + (s.value / tot) * 2 * Math.PI;
          if (theta >= from && theta < to) {
            pick(cur === s.key ? null : s.key);
            return;
          }
          from = to;
        }
      },
    })
  ).current;

  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size}>
        <>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceSunken} strokeWidth={stroke} fill="none" />
          {total > 0 &&
            data.map((d) => {
              const len = (d.value / total) * circ;
              const dash = Math.max(0, len - gap);
              const offset = circ * 0.25 - acc; // arranca a las 12 en punto
              acc += len;
              const isSel = d.key === selected;
              return (
                <Circle
                  key={d.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={d.color}
                  strokeWidth={isSel ? stroke + 6 : stroke}
                  strokeOpacity={selected && !isSel ? 0.35 : 1}
                  strokeDasharray={`${dash} ${circ - dash}`}
                  strokeDashoffset={offset}
                  fill="none"
                />
              );
            })}
        </>
      </Svg>
      <View style={styles.center}>
        {sel ? (
          <>
            <Text style={[styles.cVal, fit(format(sel.value))]} numberOfLines={1}>
              {format(sel.value)}
            </Text>
            <Text style={styles.cLbl}>{sel.key}</Text>
          </>
        ) : (
          <>
            <Text style={[styles.cVal, fit(centerValue)]} numberOfLines={1}>
              {centerValue}
            </Text>
            <Text style={styles.cLbl}>{centerLabel}</Text>
          </>
        )}
      </View>
      <View style={styles.touch} {...pan.panHandlers} />
    </View>
  );
}

/** Achica la letra cuando la cifra es larga (adjustsFontSizeToFit no existe en la web). */
function fit(t: string) {
  return { fontSize: t.length > 10 ? 14 : t.length > 8 ? 16 : 18 };
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34, pointerEvents: 'none' },
  touch: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  cVal: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.text, ...tnum },
  cLbl: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted, marginTop: 1 },
});
