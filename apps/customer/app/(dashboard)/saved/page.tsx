import { getSupabaseServer } from '@urban-assist/db/server';
import Link from 'next/link';
import { Button, Card, Badge, EmptyState } from '@urban-assist/ui';
import { pence, ukDate } from '@urban-assist/lib';

export default async function SavedPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;

  const { data: promoRows } = await db
    .from('promo_codes')
    .select('*')
    .gt('expires_at', new Date().toISOString())
    .order('expires_at', { ascending: true });
  const promos = promoRows ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl">Offers</h1>
        <p className="text-sm text-muted mt-1">Your active promo codes</p>
      </div>

      <div>
        <div className="grid gap-4 sm:grid-cols-2">
            {promos.length === 0 ? (
              <div className="col-span-full">
                <EmptyState
                  title="No active offers"
                  description="There are no live promo codes available right now."
                  action={
                    <Link href="/browse">
                      <Button size="sm">Browse services</Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              promos.map((promo) => (
                <Card key={promo.id} className="relative overflow-hidden border-accent/20 bg-accent/5">
                  <div className="absolute -right-4 -top-4 h-16 w-16 rounded-full bg-accent/20 blur-2xl" />
                  <div className="relative">
                    <div className="flex items-center justify-between">
                      <Badge tone="success" className="font-mono-utility text-xs">
                        {promo.code}
                      </Badge>
                      <span className="text-[11px] text-muted">
                        Expires {ukDate(promo.expires_at)}
                      </span>
                    </div>
                    <div className="mt-3 font-display text-2xl font-bold">
                      {promo.discount_type === 'percent'
                        ? `${promo.discount_value}% OFF`
                        : `${pence(promo.discount_value)} OFF`}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      Use code at checkout on your next booking.
                    </p>
                  </div>
                </Card>
              ))
            )}
        </div>
      </div>
    </div>
  );
}
