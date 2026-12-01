import { Alert, Platform } from 'react-native';

/**
 * Diálogos que funcionan igual en el celular y en la web.
 * (Alert.alert de React Native NO hace nada en la web.)
 */

/** Mensaje informativo con un solo botón. */
export function notify(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

/** Pregunta de confirmación. Devuelve true si la persona acepta. */
export function confirmDialog(
  title: string,
  message: string,
  confirmText = 'Aceptar',
  destructive = false
): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
        {
          text: confirmText,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}
