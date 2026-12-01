import React, { useEffect } from 'react';
import { View, ActivityIndicator, Platform, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { DancingScript_700Bold } from '@expo-google-fonts/dancing-script';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { StoreProvider } from '../store/StoreContext';
import { AuthProvider, useAuth } from '../store/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { LoginScreen, NoRoleScreen } from '../components/LoginScreen';
import { ToastProvider } from '../components/Toast';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { colors } from '../theme';

function LoadingView() {
  return (
    <View style={styles.loading}>
      <Image source={require('../assets/logo.png')} style={styles.brandLogo} contentFit="contain" />
      <ActivityIndicator color={colors.textSubtle} style={{ marginTop: 26 }} />
    </View>
  );
}

/** Decide qué mostrar: carga, login (si hay Supabase y no hay sesión) o la app. */
function RootNavigator() {
  const { loading, session, role } = useAuth();

  if (isSupabaseConfigured && loading) return <LoadingView />;
  if (isSupabaseConfigured && !session) return <LoginScreen />;
  if (isSupabaseConfigured && !role) return <NoRoleScreen />;

  return (
    <ErrorBoundary>
    <ToastProvider>
    <StoreProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="product/new"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen name="product/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen
          name="product/edit/[id]"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="fixed"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="expense/new"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
      </Stack>
    </StoreProvider>
    </ToastProvider>
    </ErrorBoundary>
  );
}

/**
 * Solo web: hace que el navegador recuerde la sesión y permite instalar la app.
 * - Pide almacenamiento permanente (el navegador no borra la sesión por falta de espacio).
 * - Agrega manifest e íconos para "Agregar a pantalla de inicio" (la app instalada
 *   no pierde la sesión como una pestaña normal).
 */
function useWebInstallSetup() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    try {
      (navigator as any).storage?.persist?.();
    } catch {}
    const add = (tag: string, attrs: Record<string, string>) => {
      const key = attrs.rel ?? attrs.name;
      if (document.head.querySelector(`${tag}[${attrs.rel ? 'rel' : 'name'}="${key}"]`)) return;
      const el = document.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      document.head.appendChild(el);
    };
    add('link', { rel: 'manifest', href: '/manifest.webmanifest' });
    add('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' });
    add('meta', { name: 'theme-color', content: '#2E4A7A' });
    add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'apple-mobile-web-app-title', content: 'CNTY2' });
    add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'default' });
    document.title = 'CNTY2 POS';
  }, []);
}

export default function RootLayout() {
  useWebInstallSetup();
  const [loaded] = useFonts({
    DancingScript_700Bold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  if (!loaded) return <LoadingView />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* En la web la app se muestra como una columna de celular centrada */}
        <View style={styles.webOuter}>
          <View style={styles.webInner}>
            <AuthProvider>
              <RootNavigator />
            </AuthProvider>
          </View>
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  webOuter: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#E6E9EE' : colors.bg,
  },
  webInner: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 560 : undefined,
    alignSelf: 'center',
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  loading: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogo: {
    width: 200,
    height: 80,
  },
});
