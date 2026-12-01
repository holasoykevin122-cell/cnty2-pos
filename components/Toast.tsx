import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp, FadeOutDown } from 'react-native-reanimated';
import { colors, fonts, radius, shadow, spacing } from '../theme';
import { Icon } from './Icon';

type Kind = 'ok' | 'error';
type ToastApi = (message: string, kind?: Kind) => void;

const ToastContext = createContext<ToastApi>(() => {});

/** Aviso flotante que se cierra solo ("Venta registrada", "Stock actualizado"…). */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ id: number; message: string; kind: Kind } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback<ToastApi>((message, kind = 'ok') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message, kind });
    timer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <View style={[styles.host, { bottom: insets.bottom + 96 }]}>
          <Animated.View
            key={toast.id}
            entering={FadeInUp.duration(260)}
            exiting={FadeOutDown.duration(200)}
            style={[styles.toast, toast.kind === 'error' && styles.toastError]}
          >
            <View style={styles.iconWrap}>
              <Icon name={toast.kind === 'ok' ? 'check' : 'x'} size={14} color={colors.onPrimary} strokeWidth={3} />
            </View>
            <Text style={styles.txt}>{toast.message}</Text>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50, pointerEvents: 'none' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.text,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    ...shadow.floating,
  },
  toastError: { backgroundColor: colors.danger },
  iconWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  txt: { fontFamily: fonts.semibold, fontSize: 14, color: colors.onPrimary },
});
