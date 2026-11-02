import { describe, expect, it } from 'vitest';
import { resolveEntitlement, type EntitlementState } from './entitlements';

const activeFree: EntitlementState = {
  moduleEnabled: true,
  planActive: true,
  entitlementEnabled: true,
  subscriptionActive: true,
  paymentRequired: false,
  paymentVerified: true,
  periodValid: true,
};

describe('module entitlement resolution', () => {
  it('allows a free feature when every server state is valid', () => {
    expect(resolveEntitlement('finance', activeFree).allowed).toBe(true);
  });

  it('denies disabled modules and unverified paid plans', () => {
    expect(resolveEntitlement('fitness', { ...activeFree, moduleEnabled: false }).reason).toBe(
      'module_disabled',
    );
    expect(
      resolveEntitlement('finance', {
        ...activeFree,
        paymentRequired: true,
        paymentVerified: false,
      }).allowed,
    ).toBe(false);
  });

  it('denies expired subscriptions', () => {
    expect(resolveEntitlement('finance', { ...activeFree, periodValid: false }).reason).toBe(
      'subscription_inactive',
    );
  });
});
