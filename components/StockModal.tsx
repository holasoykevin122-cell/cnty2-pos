import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import type { Product } from '../data/types';
import { colors, fonts, radius, shadow, spacing, tnum, type } from '../theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

type Props = {
  product: Product | null;
  onClose: () => void;
  /** Cantidad a sumar (puede ser negativa para corregir). */
  onConfirm: (id: string, delta: number) => void;
};

const QUICK = [1, 5, 10, 20];

/** Hoja para subir stock rápido: botones +1 / +5 / +10 o una cantidad exacta. */
export function StockModal({ product, onClose, onConfirm }: Props) {
  const [delta, setDelta] = useState(0);
  const [text, setText] = useState('');

  useEffect(() => {
    setDelta(0);
    setText('');
  }, [product?.id]);

  if (!product) return null;
  const next = Math.max(0, product.stock + delta);

  const setFromText = (v: string) => {
    const clean = v.replace(/[^\d-]/g, '');
    setText(clean);
    const n = parseInt(clean, 10);
    setDelta(Number.isFinite(n) ? n : 0);
  };
  const quick = (n: number) => {
    setText('');
    setDelta((d) => d + n);
  };

  const confirm = () => {
    if (!delta) return onClose();
    onConfirm(product.id, delta);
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
              {product.image ? (
                <Image source={{ uri: product.image }} style={styles.img} contentFit="cover" />
              ) : (
                <View style={[styles.img, styles.imgEmpty]}>
                  <Icon name="image" size={20} color={colors.textSubtle} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
                <Text style={styles.cur}>Ahora hay {product.stock} {product.stock === 1 ? 'pieza' : 'piezas'}</Text>
              </View>
              <PressableScale onPress={onClose} to={0.9} style={styles.close}>
                <Icon name="x" size={18} color={colors.textMuted} />
              </PressableScale>
            </View>

            <Text style={styles.label}>¿Cuántas piezas llegaron?</Text>
            <View style={styles.quickRow}>
              {QUICK.map((n) => (
                <PressableScale key={n} style={styles.quick} onPress={() => quick(n)} to={0.92}>
                  <Text style={styles.quickTxt}>+{n}</Text>
                </PressableScale>
              ))}
            </View>

            <View style={styles.exactRow}>
              <PressableScale style={styles.step} onPress={() => quick(-1)} to={0.88}>
                <Icon name="minus" size={18} color={colors.primary} strokeWidth={2.6} />
              </PressableScale>
              <TextInput
                value={text !== '' ? text : delta ? String(delta) : ''}
                onChangeText={setFromText}
                placeholder="0"
                placeholderTextColor={colors.textSubtle}
                keyboardType="numeric"
                style={styles.input}
                selectTextOnFocus
              />
              <PressableScale style={styles.step} onPress={() => quick(1)} to={0.88}>
                <Icon name="plus" size={18} color={colors.primary} strokeWidth={2.6} />
              </PressableScale>
            </View>

            <View style={styles.preview}>
              <Text style={styles.previewLbl}>Quedará en</Text>
              <View style={styles.previewVals}>
                <Text style={styles.previewOld}>{product.stock}</Text>
                <Icon name="chevronRight" size={14} color={colors.textSubtle} />
                <Text style={[styles.previewNew, delta !== 0 && { color: delta > 0 ? colors.success : colors.danger }]}>
                  {next}
                </Text>
              </View>
            </View>

            <PressableScale
              style={[styles.submit, !delta && { opacity: 0.45 }]}
              onPress={confirm}
              to={0.97}
              disabled={!delta}
            >
              <Text style={styles.submitTxt}>Guardar stock</Text>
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
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl },
  img: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  imgEmpty: { alignItems: 'center', justifyContent: 'center' },
  name: { ...type.title, color: colors.text },
  cur: { ...type.caption, color: colors.textMuted, marginTop: 2 },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { ...type.small, color: colors.textMuted, marginBottom: spacing.sm },
  quickRow: { flexDirection: 'row', gap: spacing.sm },
  quick: {
    flex: 1,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTxt: { fontFamily: fonts.bold, fontSize: 16, color: colors.primary },
  exactRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  step: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    textAlign: 'center',
    fontFamily: fonts.extrabold,
    fontSize: 24,
    color: colors.text,
    ...tnum,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  previewLbl: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  previewVals: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewOld: { fontFamily: fonts.semibold, fontSize: 15, color: colors.textSubtle, ...tnum },
  previewNew: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.text, ...tnum },
  submit: {
    backgroundColor: colors.primary,
    height: 54,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    ...shadow.floating,
  },
  submitTxt: { fontFamily: fonts.bold, fontSize: 16, color: colors.onPrimary },
});
