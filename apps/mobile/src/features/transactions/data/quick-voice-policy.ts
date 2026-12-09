import { loadOptionalSecureStore, unavailableSecureStore } from '@/features/security/data/native-modules';
import { assertCredentialKdfAvailable } from '@/features/security/data/pin-kdf';
import { pinService } from '@/features/security/data/pin.service';

const CONSENT_KEY = 'ahorraso.quick-voice.enabled.v1';
const storage = loadOptionalSecureStore() ?? unavailableSecureStore;

export async function isQuickVoiceAllowed(): Promise<boolean> {
  assertCredentialKdfAvailable();
  return (await storage.getItemAsync(CONSENT_KEY)) === '1' && await pinService.hasPin();
}

export async function setQuickVoiceAllowed(allowed: boolean, isAuthenticated: () => boolean): Promise<void> {
  if (!isAuthenticated()) throw new Error('Authentication required');
  if (allowed) {
    await storage.setItemAsync(CONSENT_KEY, '1');
  } else {
    await storage.deleteItemAsync(CONSENT_KEY);
  }
}
