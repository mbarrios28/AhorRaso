import type * as SecureStoreModule from 'expo-secure-store';

type SecureStoreBindingApi = Pick<typeof SecureStoreModule, 'getItemAsync' | 'setItemAsync'>;

function loadSecureStore(): SecureStoreBindingApi | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as SecureStoreBindingApi;
  } catch {
    return null;
  }
}

const key = 'ahorraso.local-biometric.binding.v1';
const options = {
  requireAuthentication: true,
  keychainService: 'ahorraso.biometric',
  authenticationPrompt: 'Confirma tu identidad para AhorRaso',
} as const;

export const biometricBinding = {
  async enable() {
    const secureStore = loadSecureStore();
    if (!secureStore) {
      throw new Error('SecureStore native module is unavailable');
    }
    await secureStore.setItemAsync(key, 'authorized', options);
  },
  async verify() {
    const secureStore = loadSecureStore();
    if (!secureStore) return false;
    return (await secureStore.getItemAsync(key, options)) === 'authorized';
  },
};
