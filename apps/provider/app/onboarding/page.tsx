import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSupabaseServer } from '@urban-assist/db/server';
import { Card, Button, AnimatedIcon } from '@urban-assist/ui';
import { OnboardingClient } from '../../components/onboarding-client';
import { loadProviderDocuments, stepLabel, ONBOARDING_STEPS } from '../../lib/provider-data';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';

export const dynamic = 'force-dynamic';

export default async function Onboarding() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const { profile, docs } = await loadProviderDocuments(db, user.id);

  const required = ['id', 'selfie'];
  const have = new Set(docs.map((d: any) => d.doc_type));
  const missing = required.filter((r) => !have.has(r));

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 pb-24 lg:pb-10">
      <header className="space-y-1">
        <p className="font-mono-utility text-xs font-semibold uppercase tracking-wider text-muted">
          {stepLabel(ONBOARDING_STEPS.identity, 'Identity Verification')}
        </p>
        <h1 className="font-display text-2xl font-bold text-ink">Complete your profile</h1>
        <p className="text-sm text-muted">
          To ensure platform safety, we require a valid Government ID and a selfie.
        </p>
      </header>

      <OnboardingClient profile={profile} initialDocs={docs as any} />

      {/* Next step card */}
      <Card className="!p-5 space-y-3 bg-white border border-hairline rounded-xl shadow-card">
        <h3 className="font-display font-semibold text-ink">Next step: Services &amp; pricing</h3>
        <p className="text-sm text-charcoal">
          Once your identity and insurance are verified, you can select the service categories you cover and configure your pricing.
        </p>
        {missing.length > 0 ? (
          <Button disabled className="w-full flex items-center justify-center gap-2">
            Complete verification first
          </Button>
        ) : (
          <Link href="/onboarding/services" className="tap group block w-full">
            <Button className="w-full flex items-center justify-center gap-2">
              Set up services <AnimatedIcon icon={ArrowRight01Icon} size={18} strokeWidth={2.25} variant="slide-right" />
            </Button>
          </Link>
        )}
      </Card>
    </div>
  );
}
