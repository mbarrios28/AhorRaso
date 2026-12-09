import type * as LocalAuthenticationModule from 'expo-local-authentication';
import type * as SecureStoreModule from 'expo-secure-store';

export type SecureStoreApi = Pick<
  typeof SecureStoreModule,
  'getItemAsync' | 'setItemAsync' | 'deleteItemAsync'
> &
  Partial<Pick<typeof SecureStoreModule, 'canUseBiometricAuthentication'>>;

export type LocalAuthenticationApi = Pick<
  typeof LocalAuthenticationModule,
  | 'hasHardwareAsync'
  | 'isEnrolledAsync'
  | 'supportedAuthenticationTypesAsync'
  | 'authenticateAsync'
>;

async function rejectUnavailableStorage(): Promise<never> {
  throw new Error('SecureStore native module is unavailable');
}

export const unavailableSecureStore: SecureStoreApi = {
  getItemAsync: rejectUnavailableStorage,
  setItemAsync: rejectUnavailableStorage,
  deleteItemAsync: rejectUnavailableStorage,
};

/**
 * Verifica de forma silenciosa si un módulo nativo de Expo está compilado en
 * el binario actual usando `requireOptionalNativeModule` de `expo`,
 * evitando que `require('expo-secure-store')` o `require('expo-local-authentication')`
 * disparen un error rojo en LogBox en Development Builds antiguos.
 */
function hasExpoNativeModule(moduleName: string): boolean {
  // En Jest (Node), expo-secure-store y expo-local-authentication se resuelven
  // a los mocks declarados en jest.config.js (moduleNameMapper).
  if (typeof process !== 'undefined' && process.env?.JEST_WORKER_ID) {
    return true;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo') as {
      requireOptionalNativeModule?: (name: string) => unknown;
    };
    if (typeof core.requireOptionalNativeModule === 'function') {
      return core.requireOptionalNativeModule(moduleName) != null;
    }
    return false;
  } catch {
    return false;
  }
}

export function isNativeSecureStoreAvailable(): boolean {
  return hasExpoNativeModule('ExpoSecureStore');
}

export function isNativeLocalAuthenticationAvailable(): boolean {
  return hasExpoNativeModule('ExpoLocalAuthentication');
}

export function loadOptionalSecureStore(): SecureStoreApi | null {
  if (!isNativeSecureStoreAvailable()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as SecureStoreApi;
  } catch {
    return null;
  }
}

export function loadOptionalLocalAuthentication(): LocalAuthenticationApi | null {
  if (!isNativeLocalAuthenticationAvailable()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-local-authentication') as LocalAuthenticationApi;
  } catch {
    return null;
  }
}
