// Which statuses each quote-builder intent may move a chef booking FROM.
// The action applies these as a conditional update (`.in('status', from)`),
// so the check and the write are one statement and cannot race a concurrent
// customer accept. 'save' never touches status, so it is absent here.
export type ChefStatus = 'requested' | 'quoted' | 'confirmed' | 'completed' | 'cancelled';
export type StatusIntent = 'send_quote' | 'confirm' | 'complete' | 'cancel' | 'reopen' | 'requote';

export const TRANSITIONS: Record<StatusIntent, { to: ChefStatus; from: readonly ChefStatus[] }> = {
  // Re-quoting is allowed until the customer accepts; after that a price
  // change must not silently drag a confirmed booking back to 'quoted'.
  send_quote: { to: 'quoted', from: ['requested', 'quoted'] },
  // 'requested' is allowed: the admin can confirm a price agreed on the call.
  confirm: { to: 'confirmed', from: ['requested', 'quoted'] },
  complete: { to: 'completed', from: ['confirmed'] },
  cancel: { to: 'cancelled', from: ['requested', 'quoted', 'confirmed'] },
  reopen: { to: 'requested', from: ['cancelled'] },
  requote: { to: 'quoted', from: ['confirmed'] },
};

export function canTransition(intent: StatusIntent, current: ChefStatus): boolean {
  return TRANSITIONS[intent].from.includes(current);
}
