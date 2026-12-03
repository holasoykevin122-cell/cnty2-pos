import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Role } from '../data/types';

/** Dominio que se agrega cuando se escribe solo el usuario (sin @). */
export const USER_DOMAIN = 'cnty2.app';

type AuthValue = {
  session: Session | null;
  /** true mientras se revisa la sesión y el rol. */
  loading: boolean;
  /** Rol de la cuenta (null = cuenta sin rol asignado). En modo demo es el elegido. */
  role: Role | null;
  username: string;
  isAdmin: boolean;
  /** Solo en modo demo (sin Supabase): cambia entre admin y empleado para probar. */
  demoMode: boolean;
  setDemoRole: (r: Role) => void;
  signIn: (user: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

const LAST_USER_KEY = 'cnty2:lastUser';
const roleKey = (uid: string) => `cnty2:role:${uid}`;

/** Último usuario que inició sesión (para no volver a escribirlo). */
export async function getLastUser(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(LAST_USER_KEY)) ?? '';
  } catch {
    return '';
  }
}

/** "empleado" → "empleado@cnty2.app"; un correo completo se deja igual. */
function toEmail(user: string) {
  const u = user.trim().toLowerCase();
  return u.includes('@') ? u : `${u}@${USER_DOMAIN}`;
}

function friendlyError(msg?: string) {
  if (!msg) return undefined;
  if (/invalid login credentials/i.test(msg)) return 'Usuario o contraseña incorrectos.';
  if (/email not confirmed/i.test(msg)) return 'La cuenta aún no está confirmada.';
  if (/network|fetch/i.test(msg)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  return msg;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(isSupabaseConfigured);
  const [role, setRole] = useState<Role | null>(null);
  const [profileName, setProfileName] = useState('');
  const [roleLoading, setRoleLoading] = useState(false);
  // Solo modo demo: el rol elegido se recuerda mientras dure la pestaña (sirve para probar).
  const [demoRole, setDemoRoleState] = useState<Role>(() => {
    try {
      const v = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('cnty2:demoRole') : null;
      return v === 'employee' ? 'employee' : 'admin';
    } catch {
      return 'admin';
    }
  });
  const setDemoRole = useCallback((r: Role) => {
    setDemoRoleState(r);
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem('cnty2:demoRole', r);
    } catch {}
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setSessionLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Cada vez que cambia el usuario, se consulta su rol en la tabla profiles.
  const userId = session?.user?.id;
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    if (!userId) {
      setRole(null);
      setProfileName('');
      setRoleLoading(false);
      return;
    }
    let active = true;
    setRoleLoading(true);
    (async () => {
      const { data, error } = await supabase!
        .from('profiles')
        .select('role, username')
        .eq('id', userId)
        .maybeSingle();
      if (!active) return;
      if (error) {
        // La tabla aún no existe (falta correr supabase/roles.sql): modo
        // anterior a los roles. La base de datos sigue protegiendo los datos
        // con sus políticas, así que se trata la cuenta como administrador.
        const missingTable = error.code === '42P01' || error.code === 'PGRST205';
        console.warn('Perfil no disponible:', error.message);
        // Si falló la conexión, se usa el último rol conocido para no sacar a la
        // persona de la app por un corte momentáneo de internet.
        let cached: string | null = null;
        try {
          cached = await AsyncStorage.getItem(roleKey(userId));
        } catch {}
        if (!active) return;
        setRole(missingTable ? 'admin' : cached === 'admin' || cached === 'employee' ? cached : null);
        setProfileName(session?.user?.email?.split('@')[0] ?? '');
      } else if (data && (data.role === 'admin' || data.role === 'employee')) {
        setRole(data.role);
        setProfileName(data.username ?? '');
        AsyncStorage.setItem(roleKey(userId), data.role).catch(() => {});
      } else {
        setRole(null); // cuenta sin rol asignado
        setProfileName(session?.user?.email?.split('@')[0] ?? '');
      }
      setRoleLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const signIn = useCallback(async (user: string, password: string) => {
    if (!supabase) return { error: 'Supabase no está configurado.' };
    const { error } = await supabase.auth.signInWithPassword({ email: toEmail(user), password });
    if (!error) AsyncStorage.setItem(LAST_USER_KEY, user.trim().toLowerCase()).catch(() => {});
    return { error: friendlyError(error?.message) };
  }, []);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
  }, []);

  const value = useMemo<AuthValue>(() => {
    if (!isSupabaseConfigured) {
      return {
        session: null,
        loading: false,
        role: demoRole,
        username: demoRole === 'admin' ? 'viviana' : 'sara',
        isAdmin: demoRole === 'admin',
        demoMode: true,
        setDemoRole,
        signIn,
        signOut,
      };
    }
    return {
      session,
      loading: sessionLoading || (!!session && roleLoading),
      role,
      username: profileName,
      isAdmin: role === 'admin',
      demoMode: false,
      setDemoRole,
      signIn,
      signOut,
    };
  }, [session, sessionLoading, roleLoading, role, profileName, demoRole, setDemoRole, signIn, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
