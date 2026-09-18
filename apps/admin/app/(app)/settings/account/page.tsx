import {
  AdminHoldingKeyIcon,
  TwoFactorAuthIcon,
  PersonChangingPasswordIcon,
} from '@/components/icons/koboyo';

import { PageHeader, BentoTile, BentoGrid } from '@/components/bento';
import { PasswordChangeForm } from './password-form';

export const dynamic = 'force-dynamic';

export default function AccountSettingsPage() {
  return (
    <div>
      <PageHeader
        title="Account & Security"
        subtitle="Manage your admin authentication credentials, password, and two-factor assurance."
        action={<AdminHoldingKeyIcon className="h-6 w-auto text-accent-deep" aria-hidden />}
      />

      <BentoGrid className="mb-6">
        {/* MFA AAL2 Status Banner */}
        <div className="col-span-2 md:col-span-6 lg:col-span-12">
          <BentoTile static className="!justify-start bg-emerald-50/50 border-emerald-200/60 dark:bg-emerald-950/10">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-emerald-500/10 p-2 text-emerald-700 dark:text-emerald-400 shrink-0">
                <TwoFactorAuthIcon className="h-7 w-auto" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-ink">Two-Factor Authentication (AAL2)</p>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    Enforced & Active
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted leading-relaxed">
                  Every administrator session requires TOTP authenticator or hardware security key verification.
                  MFA credentials cannot be disabled for administrative accounts.
                </p>
              </div>
            </div>
          </BentoTile>
        </div>
      </BentoGrid>

      <BentoTile static className="!justify-start">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-sm font-semibold text-ink">Change Password</p>
            <p className="mt-1 text-xs text-muted">
              Use at least 12 characters. You’ll need your current password to confirm the change.
            </p>
          </div>
          <PersonChangingPasswordIcon className="h-10 w-auto text-accent-deep/60 hidden sm:block shrink-0" />
        </div>
        <PasswordChangeForm />
      </BentoTile>
    </div>
  );
}
