import type { ModuleKey } from '@lsp/shared';
import type { EntitlementResult } from '@lsp/api-contracts';

export type EntitlementState = {
  moduleEnabled: boolean;
  planActive: boolean;
  entitlementEnabled: boolean;
  subscriptionActive: boolean;
  paymentRequired: boolean;
  paymentVerified: boolean;
  periodValid: boolean;
};

export function resolveEntitlement(module: ModuleKey, state: EntitlementState): EntitlementResult {
  if (!state.moduleEnabled) return { module, allowed: false, reason: 'module_disabled' };
  if (!state.planActive || !state.subscriptionActive || !state.periodValid) {
    return { module, allowed: false, reason: 'subscription_inactive' };
  }
  if (!state.entitlementEnabled || (state.paymentRequired && !state.paymentVerified)) {
    return { module, allowed: false, reason: 'plan_not_entitled' };
  }
  return { module, allowed: true, reason: 'allowed' };
}
