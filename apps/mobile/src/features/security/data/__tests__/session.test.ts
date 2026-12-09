import { canRenderFinancialRoutes, LocalSession, LOCK_AFTER_MS } from '../session';

const credentials = { pin: true, password: true };

function locked() {
  const session = new LocalSession();
  session.initialize(credentials);
  session.setAppState('active', 0, 1_000_000);
  return session;
}

function unlocked() {
  const session = locked();
  expect(session.finish(session.begin()!, true, 0)).toBe(true);
  return session;
}

describe('LocalSession', () => {
  it('starts without an authorized session even when credentials persist', () => {
    expect(new LocalSession().getSnapshot().status).toBe('initializing');
    expect(locked().getSnapshot().status).toBe('locked');
  });

  it('fails closed when credential initialization fails', () => {
    const session = locked();
    session.initialize(null);
    expect(session.begin()).toBeNull();
    expect(session.getSnapshot().status).toBe('error');
  });

  it('allows only one authentication and keeps access locked on rejection or cancellation', () => {
    const session = locked();
    const attempt = session.begin()!;
    expect(session.begin()).toBeNull();
    expect(session.finish(attempt, false, 10)).toBe(false);
    expect(session.getSnapshot().status).toBe('locked');
  });

  it('uses foreground activity for the inactivity deadline', () => {
    const session = unlocked();
    session.activity(59_000);
    session.checkInactivity(59_000 + LOCK_AFTER_MS - 1);
    expect(session.getSnapshot().status).toBe('unlocked');
    session.checkInactivity(59_000 + LOCK_AFTER_MS);
    expect(session.getSnapshot().status).toBe('locked');
  });

  it('ignores voice interactions after leaving the restricted screen', () => {
    const session = unlocked();
    session.setRestrictedInteraction(true, 50_000);
    session.checkInactivity(58_000, 100);
    session.setRestrictedInteraction(false, 58_100);
    session.checkInactivity(59_000, 1_050);
    session.checkInactivity(LOCK_AFTER_MS, 2_050);
    expect(session.getSnapshot().status).toBe('locked');
  });

  it('invalidates an in-progress biometric prompt when entering restricted voice capture', () => {
    const session = locked();
    const attempt = session.begin('automatic')!;
    session.setRestrictedInteraction(true, 1);
    expect(session.finish(attempt, true, 2, undefined, true)).toBe(false);
    expect(session.begin()).toBeNull();
    session.setRestrictedInteraction(false, 3);
    expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
    expect(session.begin()).not.toBeNull();
  });

  it('keeps a short interruption and locks after 60 seconds in the background, even with the JS clock paused', () => {
    const session = unlocked();
    session.setAppState('background', 1, 1_000_000);
    session.setAppState('active', 2, 1_059_998);
    expect(session.getSnapshot().status).toBe('unlocked');
    session.activity(2);
    session.setAppState('background', 3, 1_060_000);
    session.setAppState('active', 4, 1_120_000);
    expect(session.getSnapshot().status).toBe('locked');
  });

  it('does not reset the foreground inactivity budget on a short app switch', () => {
    const session = unlocked();
    session.setAppState('background', 55_000, 1_055_000);
    session.setAppState('active', 55_100, 1_059_999);
    expect(session.getSnapshot().status).toBe('unlocked');
    session.checkInactivity(55_101);
    expect(session.getSnapshot().status).toBe('locked');
  });

  it('accepts a confirmed biometric result after the OS dialog returns to the foreground', () => {
    const session = locked();
    const attempt = session.begin('automatic')!;
    session.setAppState('inactive', 1, 1_000_001);
    expect(session.finish(attempt, true, 2, undefined, true)).toBe(false);
    expect(canRenderFinancialRoutes(session.getSnapshot(), false)).toBe(false);
    session.setAppState('active', 3, 1_000_003);
    expect(session.getSnapshot().status).toBe('unlocked');
  });

  it('discards a deferred biometric result if the app enters the background', () => {
    const session = locked();
    const attempt = session.begin('automatic')!;
    session.setAppState('inactive', 1, 1_000_001);
    session.finish(attempt, true, 2, undefined, true);
    session.setAppState('background', 3, 1_000_003);
    session.setAppState('active', 4, 1_000_004);
    expect(session.getSnapshot().status).toBe('locked');
    expect(session.begin('automatic')).toBeNull();
  });

  it('keeps a manual lock until the user explicitly requests authentication', () => {
    const session = unlocked();
    session.lockManually();
    expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
    expect(session.begin('automatic')).toBeNull();
    const attempt = session.begin('manual')!;
    expect(session.finish(attempt, true, 5)).toBe(true);
  });

  it('does not authorize stale responses after a fast app switch or explicit lock', () => {
    const session = locked();
    const first = session.begin()!;
    session.setAppState('background', 1, 1_000_000);
    session.setAppState('active', 2, 1_000_003);
    const second = session.begin()!;
    expect(session.finish(first, true, 3)).toBe(false);
    session.lock();
    expect(session.finish(second, true, 4)).toBe(false);
    expect(session.getSnapshot().status).toBe('locked');
  });
});

it('keeps the complete financial navigator unavailable until foreground authentication', () => {
  const session = locked();
  expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
  const attempt = session.begin()!;
  expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
  session.finish(attempt, true, 0);
  expect(canRenderFinancialRoutes(session.getSnapshot(), false)).toBe(false);
  expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(true);
  session.lock();
  expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
});

it('does not extend an expired session with a late native interaction', () => {
  const session = unlocked();
  session.checkInactivity(60_100, 20);
  expect(session.getSnapshot().status).toBe('locked');
});

it('does not show finance until setup has actually persisted a PIN', () => {
  const session = locked();
  session.initialize({ password: true, pin: false });
  expect(session.finish(session.begin()!, true, 0)).toBe(false);
  expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
  expect(session.finish(session.begin()!, true, 1, { password: true, pin: true })).toBe(true);
});

it('offers one automatic prompt per lock and allows PIN or explicit retry after cancellation', () => {
  const session = locked();
  const prompt = session.begin('automatic')!;
  expect(session.begin('automatic')).toBeNull();
  expect(session.finish(prompt, false, 1)).toBe(false);
  session.setAppState('inactive', 2, 1_000_002);
  session.setAppState('active', 3, 1_000_003);
  expect(session.begin('automatic')).toBeNull();
  expect(session.finish(session.begin('manual')!, false, 4)).toBe(false);
  expect(session.finish(session.begin()!, true, 5)).toBe(true);
  session.lock();
  expect(session.begin('automatic')).not.toBeNull();
});
