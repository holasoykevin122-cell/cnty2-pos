import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, fonts, radius, spacing } from '../theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Recibe la foto tomada (URL local lista para subir). */
  onCapture: (uri: string) => void;
  /** Si no hay cámara o no hay permiso: elegir un archivo en su lugar. */
  onPickFile: () => void;
};

/**
 * Cámara dentro de la app para la versión web: vista en vivo, captura cuadrada,
 * vista previa y "Usar foto" / "Repetir". Funciona en el navegador del celular
 * (cámara trasera por defecto) y en el computador (webcam).
 */
export function WebCamera({ visible, onClose, onCapture, onPickFile }: Props) {
  const [videoEl, setVideoEl] = useState<any>(null);
  const streamRef = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [shot, setShot] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t: any) => t.stop());
    streamRef.current = null;
  };

  // Abre la cámara cuando el modal está visible (y no hay foto tomada)
  useEffect(() => {
    if (!visible || shot || !videoEl) return;
    let cancelled = false;
    setError(null);
    setReady(false);
    (async () => {
      try {
        const md = (navigator as any).mediaDevices;
        if (!md?.getUserMedia) throw new Error('unsupported');
        const stream = await md.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t: any) => t.stop());
          return;
        }
        stopStream();
        streamRef.current = stream;
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
        setReady(true);
      } catch (e: any) {
        if (cancelled) return;
        const denied = e?.name === 'NotAllowedError' || e?.name === 'SecurityError';
        setError(
          denied
            ? 'No hay permiso para usar la cámara. Actívalo en el navegador (ícono de candado junto a la dirección) o elige una foto de tu equipo.'
            : 'No se pudo abrir la cámara en este dispositivo. Puedes elegir una foto de tu equipo.'
        );
      }
    })();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [visible, shot, facing, videoEl]);

  // Al cerrar se limpia todo
  useEffect(() => {
    if (!visible) {
      stopStream();
      setShot(null);
      setError(null);
      setReady(false);
    }
  }, [visible]);

  const capture = () => {
    const v = videoEl;
    if (!v || !v.videoWidth) return;
    const w = v.videoWidth;
    const h = v.videoHeight;
    const side = Math.min(w, h); // recorte cuadrado centrado
    const out = Math.min(1024, side);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
    canvas.toBlob(
      (blob) => {
        if (blob) setShot(URL.createObjectURL(blob));
      },
      'image/jpeg',
      0.85
    );
  };

  const retake = () => {
    if (shot) URL.revokeObjectURL(shot);
    setShot(null);
  };

  const use = () => {
    if (!shot) return;
    const uri = shot;
    stopStream();
    setShot(null); // el blob se conserva: lo usa el formulario para subirlo
    onCapture(uri);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title}>{shot ? 'Vista previa' : 'Tomar foto'}</Text>
            <PressableScale style={styles.close} onPress={onClose} to={0.9}>
              <Icon name="x" size={18} color={colors.text} />
            </PressableScale>
          </View>

          <View style={styles.frame}>
            {shot ? (
              <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              React.createElement('video', {
                ref: setVideoEl,
                autoPlay: true,
                playsInline: true,
                muted: true,
                style: {
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  background: '#000',
                  transform: facing === 'user' ? 'scaleX(-1)' : 'none',
                },
              })
            )}
            {!shot && !ready && !error && (
              <View style={styles.overlay}>
                <Text style={styles.overlayTxt}>Abriendo la cámara…</Text>
              </View>
            )}
            {!shot && error && (
              <View style={[styles.overlay, { backgroundColor: colors.surface }]}>
                <Icon name="camera" size={30} color={colors.textSubtle} />
                <Text style={styles.errTxt}>{error}</Text>
                <PressableScale style={styles.fileBtn} onPress={onPickFile} to={0.96}>
                  <Icon name="image" size={16} color={colors.onPrimary} />
                  <Text style={styles.fileTxt}>Elegir foto del equipo</Text>
                </PressableScale>
              </View>
            )}
          </View>

          {shot ? (
            <View style={styles.row}>
              <PressableScale style={styles.secondary} onPress={retake} to={0.96}>
                <Text style={styles.secondaryTxt}>Repetir</Text>
              </PressableScale>
              <PressableScale style={styles.primary} onPress={use} to={0.96}>
                <Icon name="check" size={18} color={colors.onPrimary} strokeWidth={3} />
                <Text style={styles.primaryTxt}>Usar foto</Text>
              </PressableScale>
            </View>
          ) : (
            <View style={styles.shutterRow}>
              <View style={{ width: 56 }} />
              <Pressable
                onPress={capture}
                disabled={!ready}
                style={[styles.shutterOuter, !ready && { opacity: 0.35 }]}
                accessibilityLabel="Tomar foto"
              >
                <View style={styles.shutterInner} />
              </Pressable>
              <PressableScale
                style={styles.flip}
                onPress={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                to={0.9}
              >
                <Text style={styles.flipTxt}>Girar</Text>
              </PressableScale>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,18,36,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  title: { fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  overlayTxt: { fontFamily: fonts.medium, fontSize: 14, color: '#fff' },
  errTxt: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  fileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
    borderRadius: radius.pill,
  },
  fileTxt: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.onPrimary },

  shutterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg },
  shutterOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primary },
  flip: {
    width: 56,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flipTxt: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted },

  row: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  secondary: {
    flex: 1,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryTxt: { fontFamily: fonts.bold, fontSize: 15, color: colors.textMuted },
  primary: {
    flex: 1.4,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTxt: { fontFamily: fonts.bold, fontSize: 15, color: colors.onPrimary },
});
