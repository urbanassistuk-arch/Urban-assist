// Single ceiling on any single admin goodwill credit. Both write paths must
// agree: the ticket macro API (/api/tickets/[id]/actions 'credit') and the
// customer detail page's Grant credit server action share this constant, so a
// typo on either surface cannot mint five figures of spendable balance.
export const WALLET_GRANT_MAX_PENCE = 500_00;
