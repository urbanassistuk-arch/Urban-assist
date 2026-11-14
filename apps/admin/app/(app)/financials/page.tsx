import type { AdminFinancialDashboard } from '@urban-assist/types';
import { redirect } from 'next/navigation';
import { requireAdminPermission } from '../../../lib/admin-auth';
import { FinancialsClient } from './financials-client';

export const dynamic = 'force-dynamic';

export default async function FinancialsPage() {
  try {
    const { db } = await requireAdminPermission('can_manage_payments');
    const { data, error } = await db.rpc('get_admin_financial_dashboard');
    if (error) throw error;

    // Cash-commission receivable (20261116090000). Not in the generated types yet.
    const { data: ledger, error: ledgerError } = await (db as any).rpc('provider_ledger_balances');
    // Logged, not thrown: the payouts ledger must still load before the migration is applied.
    if (ledgerError) console.error('[financials] provider_ledger read failed', ledgerError.message);
    const cashCommission = ((ledger ?? []) as Array<{ provider_id: string; full_name: string | null; owed_pence: number }>)
      .map((p) => ({ ...p, full_name: p.full_name ?? 'Unnamed Provider', owed_pence: Number(p.owed_pence) }))
      .filter((p) => p.owed_pence > 0)
      .sort((a, b) => b.owed_pence - a.owed_pence);

    return (
      <FinancialsClient
        dashboard={data as unknown as AdminFinancialDashboard}
        cashCommission={cashCommission}
      />
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'financial_dashboard_failed';
    if (message === 'unauthorized') redirect('/login');

    if (message === 'forbidden') {
      return (
        <div className="flex h-[50vh] flex-col items-center justify-center gap-2">
          <h2 className="font-display text-xl font-bold text-ink">Access denied</h2>
          <p className="max-w-sm text-center text-sm text-muted">
            You need payment-management permission to view the financial ledger.
          </p>
        </div>
      );
    }

    throw error;
  }
}
