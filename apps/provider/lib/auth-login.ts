export const CUSTOMER_ACCOUNT_MESSAGE =
  'This account is registered as a customer. Use the customer app, or sign in with a different number.';

export function isProviderRoleAllowed(role: string | null | undefined): boolean {
  return !role || role === 'provider';
}
