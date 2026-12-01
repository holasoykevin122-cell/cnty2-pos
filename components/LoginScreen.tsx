import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { getLastUser, useAuth } from '../store/AuthContext';
import { colors, fonts, radius, shadow, spacing, type } from '../theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<'user' | 'pass' | null>(null);
  const passRef = useRef<TextInput>(null);

  // Recuerda el último usuario: solo hay que escribir la contraseña
  useEffect(() => {
    getLastUser().then((u) => u && setUser((cur) => cur || u));
  }, []);

  // Sacudida del formulario cuando hay error
  const shakeX = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shakeX.value }] }));
  const shake = () => {
    shakeX.value = withSequence(
      withTiming(-9, { duration: 60 }),
      withTiming(9, { duration: 90 }),
      withTiming(-6, { duration: 80 }),
      withTiming(0, { duration: 70 })
    );
  };

  const submit = async () => {
    if (busy) return;
    setError(null);
    if (!user.trim() || !password) {
      setError('Escribe tu usuario y tu contraseña.');
      shake();
      return;
    }
    setBusy(true);
    const res = await signIn(user, password);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      shake();
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={[colors.primaryDark, colors.primary, colors.primaryTint]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + 36 }]}
        >
          <Animated.View entering={FadeInDown.duration(500)} style={styles.logoCard}>
            <Image source={require('../assets/logo.png')} style={styles.logo} contentFit="contain" />
          </Animated.View>
          <Animated.Text entering={FadeInDown.duration(500).delay(100)} style={styles.tagline}>
            Punto de venta e inventario
          </Animated.Text>
        </LinearGradient>

        <View style={styles.formWrap}>
          <Animated.View entering={FadeInDown.duration(500).delay(160)} style={[styles.card, shakeStyle]}>
            <Text style={styles.title}>Bienvenido</Text>
            <Text style={styles.sub}>Entra con tu usuario para continuar</Text>

            <Text style={styles.label}>Usuario</Text>
            <View style={[styles.field, focus === 'user' && styles.fieldFocus]}>
              <Icon name="user" size={18} color={focus === 'user' ? colors.primary : colors.textSubtle} />
              <TextInput
                value={user}
                onChangeText={setUser}
                placeholder="viviana o sara"
                placeholderTextColor={colors.textSubtle}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onFocus={() => setFocus('user')}
                onBlur={() => setFocus(null)}
                onSubmitEditing={() => passRef.current?.focus()}
                style={styles.input}
              />
            </View>

            <Text style={styles.label}>Contraseña</Text>
            <View style={[styles.field, focus === 'pass' && styles.fieldFocus]}>
              <Icon name="lock" size={18} color={focus === 'pass' ? colors.primary : colors.textSubtle} />
              <TextInput
                ref={passRef}
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.textSubtle}
                secureTextEntry={!show}
                autoCapitalize="none"
                returnKeyType="go"
                onFocus={() => setFocus('pass')}
                onBlur={() => setFocus(null)}
                onSubmitEditing={submit}
                style={styles.input}
              />
              <PressableScale onPress={() => setShow((s) => !s)} to={0.85} style={styles.eye}>
                <Icon name={show ? 'eyeOff' : 'eye'} size={18} color={colors.textMuted} />
              </PressableScale>
            </View>

            {error && (
              <Animated.View entering={FadeInDown.duration(220)} style={styles.errorBox}>
                <Icon name="alert" size={15} color={colors.danger} />
                <Text style={styles.errorTxt}>{error}</Text>
              </Animated.View>
            )}

            <PressableScale style={styles.submit} onPress={submit} to={0.97} disabled={busy}>
              {busy ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.submitTxt}>Entrar</Text>
              )}
            </PressableScale>
          </Animated.View>

          <Text style={styles.foot}>Acceso solo para el personal de la tienda{'\n'}Tu sesión se mantiene en este dispositivo</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** La cuenta existe pero el administrador aún no le asignó un rol. */
export function NoRoleScreen() {
  const { signOut, username } = useAuth();
  return (
    <View style={[styles.screen, styles.centerBox]}>
      <View style={styles.noRoleIcon}>
        <Icon name="lock" size={26} color={colors.clay} />
      </View>
      <Text style={styles.noRoleTitle}>Cuenta sin permisos</Text>
      <Text style={styles.noRoleTxt}>
        {username ? `“${username}” ` : 'Tu cuenta '}
        todavía no tiene un rol asignado. Pídele al administrador que la active.
      </Text>
      <PressableScale style={[styles.submit, { alignSelf: 'stretch', marginTop: spacing.xl }]} onPress={() => signOut()} to={0.97}>
        <Text style={styles.submitTxt}>Salir</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  hero: {
    alignItems: 'center',
    paddingBottom: 96,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  logoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    ...shadow.floating,
  },
  logo: { width: 170, height: 68 },
  tagline: { ...type.small, color: 'rgba(255,255,255,0.82)', marginTop: spacing.lg, letterSpacing: 0.4 },

  formWrap: { alignItems: 'center', paddingHorizontal: spacing.xl, marginTop: -64, paddingBottom: 40 },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.floating,
  },
  title: { ...type.h1, color: colors.text },
  sub: { ...type.small, color: colors.textMuted, marginTop: 2, marginBottom: spacing.sm },
  label: { ...type.small, color: colors.textMuted, marginBottom: 7, marginTop: spacing.md },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    height: 54,
  },
  fieldFocus: { borderColor: colors.primary, backgroundColor: colors.surface },
  input: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.text,
    padding: 0,
    // quita el contorno azul del navegador (el borde del campo ya indica el foco)
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null),
  },
  eye: { padding: 6 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  errorTxt: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.danger },
  submit: {
    backgroundColor: colors.primary,
    height: 54,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xl,
    ...shadow.floating,
  },
  submitTxt: { fontFamily: fonts.bold, fontSize: 16, color: colors.onPrimary },
  foot: { ...type.caption, color: colors.textSubtle, marginTop: spacing.xl, textAlign: 'center' },

  centerBox: { alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  noRoleIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.claySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  noRoleTitle: { ...type.h1, color: colors.text, textAlign: 'center' },
  noRoleTxt: { ...type.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm, maxWidth: 360 },
});
