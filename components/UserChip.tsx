import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing } from '../theme';
import { useAuth } from '../store/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { confirmDialog } from '../lib/dialog';

/**
 * Quién está conectado (usuario + rol) y el botón de salir.
 * En modo demo, al tocarlo cambia entre administrador y empleado para probar.
 */
export function UserChip() {
  const { username, isAdmin, role, signOut, demoMode, setDemoRole } = useAuth();
  const rawName = username || (isAdmin ? 'viviana' : 'sara');
  const name = rawName.charAt(0).toUpperCase() + rawName.slice(1);

  const logout = async () => {
    if (await confirmDialog('Cerrar sesión', '¿Quieres salir de tu cuenta?', 'Salir', true)) {
      signOut();
    }
  };

  return (
    <View style={styles.row}>
      <PressableScale
        style={styles.chip}
        to={0.95}
        onPress={demoMode ? () => setDemoRole(role === 'admin' ? 'employee' : 'admin') : undefined}
      >
        <View style={[styles.avatar, !isAdmin && styles.avatarEmp]}>
          <Text style={styles.avatarTxt}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <View>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          <Text style={[styles.role, isAdmin ? styles.roleAdmin : styles.roleEmp]}>
            {isAdmin ? 'Administrador' : 'Vendedora'}
            {demoMode ? ' · demo' : ''}
          </Text>
        </View>
      </PressableScale>
      {isSupabaseConfigured && (
        <PressableScale style={styles.logout} onPress={logout} to={0.9}>
          <Icon name="logout" size={18} color={colors.textMuted} />
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 14,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmp: { backgroundColor: colors.clay },
  avatarTxt: { fontFamily: fonts.bold, fontSize: 13, color: colors.onPrimary },
  name: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.text, maxWidth: 110 },
  role: { fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 0.3 },
  roleAdmin: { color: colors.primary },
  roleEmp: { color: colors.clay },
  logout: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
