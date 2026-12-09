import { loadOptionalSecureStore } from './native-modules';

const key = 'ahorraso.local-biometric.binding.v1';
const options = {
  requireAuthentication: true,
  keychainService: 'ahorraso.biometric',
  authenticationPrompt: 'Confirma tu identidad para AhorRaso',
} as const;

export const biometricBinding = {
  async enable() {
    const secureStore = loadOptionalSecureStore();
    if (!secureStore) {
      throw new Error('SecureStore native module is unavailable');
    }
    await secureStore.setItemAsync(key, 'authorized', options);
  },
  async verify() {
    const secureStore = loadOptionalSecureStore();
    if (!secureStore) return false;
    return (await secureStore.getItemAsync(key, options)) === 'authorized';
  },
};
