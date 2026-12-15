'use client';
import * as React from 'react';
import Link from 'next/link';
import { Card, Button, Badge, Field, Input, Spinner, toast, useConfirm, PageSkeleton } from '@urban-assist/ui';
import { getSupabaseBrowser as supabase, getOwnProfile } from '@urban-assist/db/browser';
import { signOutFirebase } from '@urban-assist/integrations/firebase/client-app';
import { customerAppUrl, downscaleImage, extensionForMime, formatUkPhone, normaliseMobile, pence, ukDate } from '@urban-assist/utils';
import {
  User,
  Gift,
  MapPin,
  Shield,
  Plus,
  CreditCard,
  Tag,
  ChevronRight,
  LogOut,
  ArrowLeft,
  Bell,
  CalendarDays,
  Home,
  Briefcase
} from 'lucide-react';
import { AddressForm } from '../../../components/address-form';
import { clearSessionVault, isNativePlatform, unregisterNativePushNotifications } from '@urban-assist/native';
import { nativePushEnabled } from '../../../lib/native-shell';

/**
 * Native shell only: drop the vaulted refresh token (or the next cold boot
 * restores the session) and the FCM registration, while the session is still
 * valid. unregister() crashes without google-services.json, so it follows the
 * same flag as registration. Never blocks signOut.
 */
async function teardownNativeSession(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await clearSessionVault();
    if (nativePushEnabled()) await unregisterNativePushNotifications();
  } catch {
    /* best effort */
  }
}

interface Address {
  id: string;
  label: string;
  line1: string;
  line2?: string | null;
  city: string;
  postcode: string;
  is_default?: boolean;
}

export interface AccountPromo {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  expires_at: string | null;
  status: 'available' | 'redeemed';
}

const NOTIF_DEFAULTS: Record<string, boolean> = {
  booking_updates: true,
  offers: true,
  provider_messages: true,
};

const GiftIllustration = () => (
  <div className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-2xl bg-accent/10 border border-accent/20">
    <div className="relative h-14 w-14 bg-accent rounded-lg shadow-lg flex items-center justify-center">
      {/* Ribbon */}
      <div className="absolute inset-y-0 w-3.5 bg-white" />
      <div className="absolute inset-x-0 h-3.5 bg-white" />
      {/* Bow */}
      <div className="absolute -top-2.5 left-2 h-4 w-5 border-4 border-white rounded-full bg-accent" />
      <div className="absolute -top-2.5 right-2 h-4 w-5 border-4 border-white rounded-full bg-accent" />
    </div>
  </div>
);

export function AccountClient({
  initialNotificationPrefs,
  promos,
  walletBalancePence,
  profile: initialProfile,
}: {
  initialNotificationPrefs: Record<string, boolean>;
  promos: AccountPromo[];
  walletBalancePence: number;
  /** Server-rendered profile row so the skeleton never flashes after hydration. */
  profile: any;
}) {
  const [loading, setLoading] = React.useState(!initialProfile);
  const [user, setUser] = React.useState<any>(null);
  const [profile, setProfile] = React.useState<any>(initialProfile);
  const [addresses, setAddresses] = React.useState<Address[]>([]);
  const [addingAddress, setAddingAddress] = React.useState(false);
  const [referralCode, setReferralCode] = React.useState<string | null>(null);

  // Tab selections
  const [activeTab, setActiveTab] = React.useState<string>('profile');
  const [activeMobileView, setActiveMobileView] = React.useState<string | null>(null);

  // Profile Form States — seeded from the server-rendered profile so the form
  // never paints empty over a saved value (typing into a blank field was then
  // clobbered/merged when the client refetch landed).
  const [fullName, setFullName] = React.useState<string>(initialProfile?.full_name ?? '');
  const [phone, setPhone] = React.useState<string>(initialProfile?.phone ?? '');
  const [email, setEmail] = React.useState<string>(initialProfile?.email ?? '');
  const [profileBusy, setProfileBusy] = React.useState(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [profileOk, setProfileOk] = React.useState<string | null>(null);

  // GDPR action states
  const [confirm, confirmDialog] = useConfirm();
  const [pushState, setPushState] = React.useState<
    'default' | 'granted' | 'denied' | 'unsupported'
  >('default');
  const [pushBusy, setPushBusy] = React.useState(false);

  React.useEffect(() => {
    setPushState(
      typeof Notification === 'undefined' ? 'unsupported' : (Notification.permission as any),
    );
  }, []);

  async function enablePush() {
    setPushBusy(true);
    try {
      const { registerForPush } = await import('@urban-assist/integrations/firebase/push-client');
      await registerForPush();
      setPushState(Notification.permission as any);
      if (Notification.permission === 'granted') toast.success('Push notifications enabled');
      else toast('Notifications were not enabled');
    } catch {
      toast.error('Could not enable notifications on this device');
    } finally {
      setPushBusy(false);
    }
  }

  const [gdprProgress, setGdprProgress] = React.useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = React.useState(false);

  const [notifPrefs, setNotifPrefs] = React.useState<Record<string, boolean>>({
    ...NOTIF_DEFAULTS,
    ...initialNotificationPrefs,
  });

  async function toggleNotifPref(key: string) {
    const previous = notifPrefs;
    const next = { ...previous, [key]: !previous[key] };
    setNotifPrefs(next);
    const { error } = await supabase()
      .from('profiles')
      .update({ notification_prefs: next })
      .eq('id', user.id);
    if (error) {
      setNotifPrefs(previous);
      console.error('Failed to save notification preferences', error.message);
    }
  }

  React.useEffect(() => {
    async function loadData() {
      try {
        const sb = supabase();
        const { data: { user: authUser } } = await sb.auth.getUser();
        if (!authUser) return;
        setUser(authUser);

        // Fetch profile
        // No email column: it left the authenticated grant in #98, and
        // select('*') fails outright on a column-granted table. The server
        // render supplies email via initialProfile; authUser.email covers the
        // cold-start fallback below.
        const { data: p } = await getOwnProfile(sb, authUser.id);
        if (p) {
          // Merge, don't replace: phone and email are outside the session grant
          // (audit #9 / #98), so this refetch carries neither and must not wipe the
          // values the server render supplied.
          setProfile((prev: any) => ({ ...(prev ?? {}), ...p }));
          // Only seed the form fields when the server render had no profile —
          // otherwise this refetch would overwrite in-progress edits.
          if (!initialProfile) {
            setFullName(p.full_name ?? '');
            const { data: ownPhone } = await sb.rpc('my_profile_phone');
            setPhone((ownPhone as string | null) ?? authUser.phone ?? '');
            // p carries no email (#98) — the auth user is the only client-side source.
            setEmail(authUser.email ?? '');
          }
        }

        // Fetch addresses
        const { data: addr } = await sb.from('addresses').select('*').eq('profile_id', authUser.id);
        setAddresses(addr ?? []);

        // Fetch or create referral code (service-role route: client inserts are blocked by RLS)
        try {
          const res = await fetch('/api/referrals/code', { method: 'POST' });
          if (res.ok) {
            const j = await res.json().catch(() => ({}));
            setReferralCode(typeof j.code === 'string' ? j.code : null);
          }
        } catch (err) {
          console.error('Failed to load referral code', err instanceof Error ? err.message : err);
        }
      } catch (err) {
        console.error(
          'Failed to load customer account details',
          err instanceof Error ? err.message : err,
        );
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  async function handleProfileUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setProfileError('Still loading your account — try again in a moment.');
      return;
    }
    setProfileError(null);
    setProfileOk(null);
    setProfileBusy(true);

    try {
      const cleanPhone = phone.trim();
      const normalisedPhone = cleanPhone ? normaliseMobile(cleanPhone) : '';
      if (cleanPhone && !normalisedPhone) {
        throw new Error('Enter a valid UK or Indian mobile number');
      }

      const sb = supabase();
      const { error } = await sb
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone: normalisedPhone,
        })
        .eq('id', user.id);

      if (error) throw error;

      // Email is service-role only (the client UPDATE grant excludes it), so it
      // saves through its own route.
      let savedEmail = profile?.email ?? '';
      if (email.trim() && email.trim() !== savedEmail) {
        const res = await fetch('/api/account/email', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(typeof j.error === 'string' ? j.error : 'Could not save email');
        }
        savedEmail = (await res.json()).email ?? savedEmail;
      }

      setPhone(normalisedPhone ?? '');
      setProfileOk('Profile saved.');
      setProfile({ ...profile, full_name: fullName.trim(), phone: normalisedPhone, email: savedEmail });
    } catch (err: any) {
      setProfileError(err.message ?? 'Could not save profile. Check your connection and try again.');
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleAvatarUpload(file: File) {
    if (!file || !user) return;
    // Extension comes from the MIME type, never the filename: a renamed
    // `.html` keeps its real type and is rejected here (the bucket allowlist
    // is the backstop). downscaleImage re-encodes real images to JPEG.
    const ext = extensionForMime(file.type);
    if (!ext) {
      setProfileError('Choose a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Image too large. Choose an image under 5 MB.');
      return;
    }
    setAvatarBusy(true);
    setProfileError(null);
    try {
      // Downscale before upload: a raw phone photo renders in a 40px circle,
      // and message lists render many of these. Fix it at the source.
      const toUpload = await downscaleImage(file, 256, 0.82);
      // downscaleImage re-encodes to JPEG, so the extension follows the bytes.
      const finalExt = extensionForMime(toUpload.type) ?? ext;
      const sb = supabase();
      const path = `${user.id}/avatar-${Date.now()}.${finalExt}`;
      const { error: upErr } = await sb.storage
        .from('avatars')
        .upload(path, toUpload, { upsert: true, contentType: toUpload.type });
      if (upErr) throw upErr;
      const { data } = sb.storage.from('avatars').getPublicUrl(path);
      const { error } = await sb.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', user.id);
      if (error) throw error;
      setProfile({ ...profile, avatar_url: data.publicUrl });
    } catch (err: any) {
      setProfileError(err.message ?? 'Could not update photo.');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function triggerGdprExport() {
    setGdprProgress('Preparing your export…');
    try {
      const res = await fetch('/api/account/export', { method: 'POST' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error ?? 'Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'urban-assist-data.json';
      a.click();
      URL.revokeObjectURL(url);
      setGdprProgress('Export ready. Download started.');
    } catch (err: any) {
      setGdprProgress(err.message ?? 'Could not export. Check your connection and try again.');
    } finally {
      setTimeout(() => setGdprProgress(null), 4000);
    }
  }

  async function triggerGdprDeletion() {
    const ok = await confirm({
      title: 'Delete account?',
      description:
        'This permanently deletes your account, profile, addresses and messages. Financial, booking and anonymised review records required by law are retained without your contact details.',
      confirmLabel: 'Delete account',
      destructive: true,
    });
    if (!ok) return;
    setGdprProgress('Deleting account…');
    try {
      const res = await fetch('/api/account/delete', { method: 'POST' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error ?? 'Could not delete account');
      await teardownNativeSession();
      await signOutFirebase(); await supabase().auth.signOut();
      window.location.href = '/login';
    } catch (err: any) {
      setGdprProgress(err.message ?? 'Could not delete account. Check your connection and try again.');
      setTimeout(() => setGdprProgress(null), 6000);
    }
  }

  async function handleLogout() {
    await teardownNativeSession();
    await signOutFirebase(); await supabase().auth.signOut();
    window.location.href = '/login';
  }

  if (loading) {
    return <PageSkeleton variant="profile" />;
  }

  const renderProfileSettings = () => (
    <Card className="border border-hairline bg-white p-5 rounded-xl shadow-card">
      <form onSubmit={handleProfileUpdate} className="space-y-4">
        <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
          <User className="h-5 w-5 text-muted" /> Profile
        </h3>
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 overflow-hidden rounded-full bg-accent/10 flex items-center justify-center text-xl font-bold text-accent-deep-hover">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar_url} width={96} height={96} decoding="async" alt="" className="h-full w-full object-cover" />
            ) : (
              (fullName || 'U')[0].toUpperCase()
            )}
          </div>
          <label className="cursor-pointer text-xs font-semibold text-accent-deep hover:underline">
            {avatarBusy ? 'Uploading…' : 'Change photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={avatarBusy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleAvatarUpload(f);
              }}
            />
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Full name">
            <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="Phone number">
            <Input
              type="tel"
              placeholder="e.g. +44 7123 456789"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Email address">
          <Input
            type="email"
            placeholder="e.g. you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        {profileError && <p className="text-xs text-danger font-medium">{profileError}</p>}
        {profileOk && <p className="text-xs text-success-deep font-medium">{profileOk}</p>}
        <Button type="submit" disabled={profileBusy}>
          {profileBusy ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </Card>
  );

  const renderAddresses = () => (
    <div className="space-y-4 md:max-w-3xl pb-20 md:pb-0">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg flex items-center gap-2">
          <MapPin className="h-5 w-5 text-muted" /> Saved Addresses
        </h2>
        <div className="hidden lg:block">
          {!addingAddress && (
            <Button variant="outline" onClick={() => setAddingAddress(true)} className="flex items-center gap-1.5 text-xs">
              <Plus className="h-4 w-4" /> Add address
            </Button>
          )}
        </div>
      </div>

      {addresses.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((a) => (
            <div key={a.id} className="p-4 border border-hairline rounded-xl flex flex-col justify-between bg-white shadow-card">
              <div className="flex items-start gap-2">
                {a.label.toLowerCase().includes('home') ? (
                   <Home className="h-4 w-4 text-muted mt-0.5" />
                ) : a.label.toLowerCase().includes('office') || a.label.toLowerCase().includes('work') ? (
                   <Briefcase className="h-4 w-4 text-muted mt-0.5" />
                ) : (
                   <MapPin className="h-4 w-4 text-muted mt-0.5" />
                )}
                <div>
                  <div className="font-bold text-sm text-ink">{a.label} {a.is_default && <span className="font-normal text-muted">(Default)</span>}</div>
                  <div className="text-xs text-muted mt-1 leading-normal">
                    {a.line1}
                    {a.line2 ? `, ${a.line2}` : ''}
                    <br />
                    {a.city}, {a.postcode}
                  </div>
                </div>
              </div>
              <div className="flex gap-2 mt-4 pt-3 border-t border-hairline">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs flex-1 text-danger hover:bg-danger/10"
                  onClick={async () => {
                    const { error } = await supabase().from('addresses').delete().eq('id', a.id);
                    if (!error) setAddresses((cur) => cur.filter((x) => x.id !== a.id));
                  }}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">No saved addresses yet. Add one to speed up checkout.</p>
      )}

      {addingAddress && (
        <div className="mt-6 border-t border-hairline pt-6">
          <h3 className="font-display text-base mb-3">Add address</h3>
          <AddressForm
            onAdded={async () => {
              setAddingAddress(false);
              const { data: { user: u } } = await supabase().auth.getUser();
              if (!u) return;
              const { data: addr } = await supabase().from('addresses').select('*').eq('profile_id', u.id);
              setAddresses(addr ?? []);
            }}
            onCancel={() => setAddingAddress(false)}
          />
        </div>
      )}

      {/* Sticky Bottom CTA for Mobile */}
      {!addingAddress && (
        <>
          {/* In-flow clearance so the fixed bar never covers the last address row. */}
          <div aria-hidden className="h-24 lg:hidden" />
          <div className="lg:hidden fixed above-tabbar left-0 right-0 p-4 bg-white border-t border-hairline z-sticky">
            <Button className="w-full shadow-lg" onClick={() => setAddingAddress(true)}>
              Add address
            </Button>
          </div>
        </>
      )}
    </div>
  );

  const renderPayments = () => (
    <Card className="space-y-2 border border-hairline bg-white p-5 rounded-xl shadow-card">
      <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
        <CreditCard className="h-5 w-5 text-muted" /> Credit
      </h3>
      <div className="font-mono-utility font-display text-3xl font-bold text-ink">{pence(walletBalancePence)}</div>
      <p className="text-xs text-muted">Applied at checkout when available.</p>
    </Card>
  );

  const renderCoupons = () => (
    <Card className="space-y-4 border border-hairline bg-white p-5 rounded-xl shadow-card">
      <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
        <Tag className="h-5 w-5 text-muted" /> Promos & Coupons
      </h3>
      {promos.length ? (
      <ul className="space-y-3">
        {promos.map((promo) => (
          <li key={promo.code} className="border border-dashed border-accent/40 bg-accent/5 p-4 rounded-xl">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono-utility text-sm font-bold text-accent-deep-hover">{promo.code}</span>
              <Badge tone={promo.status === 'available' ? 'accent' : 'muted'}>
                {promo.status}
              </Badge>
            </div>
            <p className="text-xs text-ink font-medium mt-1.5">
              {promo.discount_type === 'percent'
                ? `${promo.discount_value}% off`
                : `${pence(promo.discount_value)} off`}
            </p>
            <p className="text-caption text-muted font-mono-utility mt-1">
              {promo.expires_at ? `Expires ${ukDate(promo.expires_at)}` : 'No expiry'}
            </p>
          </li>
        ))}
      </ul>
      ) : (
        <p className="text-xs text-muted">No promo codes available. Enter a code at checkout to save.</p>
      )}
    </Card>
  );

  const renderReferrals = () => (
    <Card className="space-y-4 border border-hairline bg-white p-5 rounded-xl shadow-card text-center">
      <h3 className="font-display text-base font-bold text-ink flex items-center justify-center gap-2 mb-2">
        <Gift className="h-5 w-5 text-accent-deep-hover animate-spin" style={{ animationDuration: '6s' }} /> Refer a friend
      </h3>
      <GiftIllustration />
      <div className="space-y-2 mt-4 max-w-sm mx-auto">
        <h4 className="font-display text-xl font-bold text-ink">Invite friends to Urban Assist</h4>
        <p className="text-xs text-muted leading-relaxed">
          Share your code. When a friend's first booking completes, you get £5 credit towards your next one.
        </p>
      </div>
      {referralCode && (
        <div className="flex items-center justify-between gap-3 bg-bg/25 border border-hairline p-3.5 rounded-xl max-w-sm mx-auto mt-4">
          <span className="font-mono-utility text-sm font-bold text-ink select-all">{referralCode}</span>
              <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(referralCode);
                  toast.success('Code copied');
                } catch {
                  toast.error('Could not copy. Select the code and copy it manually.');
                }
              }}
            >
              Copy code
            </Button>
        </div>
      )}
      <div className="flex gap-2 justify-center max-w-sm mx-auto mt-4">
        <Button
          className="w-full py-2.5 text-xs"
          onClick={() => {
            // Written from the friend's side: they are the one reading it.
            const msg = `Use my code ${referralCode ?? ''} for £5 off your first Urban Assist booking. ${customerAppUrl()}`;
            window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
          }}
        >
          Share via WhatsApp
        </Button>
        <Button
          variant="outline"
          className="w-full py-2.5 text-xs"
          onClick={() => {
            const msg = `Use my code ${referralCode ?? ''} for £5 off your first Urban Assist booking. ${customerAppUrl()}`;
            window.location.href = `mailto:?subject=${encodeURIComponent('£5 off your first Urban Assist booking')}&body=${encodeURIComponent(msg)}`;
          }}
        >
          Share via email
        </Button>
      </div>
      <p className="text-caption text-muted leading-relaxed max-w-sm mx-auto">
        Credit is added once your friend's first booking is completed and paid. One reward per new customer; credit applies to future bookings and cannot be withdrawn as cash.
      </p>
    </Card>
  );

  const renderNotifications = () => (
    <Card className="space-y-4 border border-hairline bg-white p-5 rounded-xl shadow-card">
      <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
        <Bell className="h-5 w-5 text-muted" /> Notifications
      </h3>
      <ul className="divide-y divide-hairline">
        {[
          { key: 'booking_updates', label: 'Booking updates' },
          { key: 'offers', label: 'Offers & promotions' },
          { key: 'provider_messages', label: 'Provider messages' },
        ].map(({ key, label }) => (
          <li key={key} className="flex items-center justify-between py-3">
            <span className="text-sm font-medium text-ink">{label}</span>
            <button
              type="button"
              role="switch"
              aria-checked={!!notifPrefs[key]}
              aria-label={label}
              onClick={() => toggleNotifPref(key)}
              className={`tap relative h-6 w-11 rounded-full transition ${
                notifPrefs[key] ? 'bg-accent' : 'bg-hairline'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                  notifPrefs[key] ? 'left-[22px]' : 'left-0.5'
                }`}
              />
            </button>
          </li>
        ))}
      </ul>

      {/* Browser push is opt-in behind a real tap: the permission prompt used to
          fire on page load, which Safari and Firefox ignore outright. */}
      <div className="space-y-2 border-t border-hairline pt-4">
        <p className="text-sm font-medium text-ink">Push notifications on this device</p>
        <p className="text-xs text-muted">
          Get booking updates even when Urban Assist is closed.
        </p>
        {pushState === 'granted' ? (
              <p className="text-xs font-medium text-success-deep">Enabled on this device</p>
        ) : pushState === 'denied' ? (
          <p className="text-xs text-muted">
            Blocked in your browser settings. Allow notifications for this site to turn them on.
          </p>
        ) : pushState === 'unsupported' ? (
          <p className="text-xs text-muted">This browser cannot show push notifications.</p>
        ) : (
          <Button size="sm" variant="outline" onClick={enablePush} disabled={pushBusy}>
            {pushBusy && <Spinner />}
            {pushBusy ? 'Enabling…' : 'Enable notifications'}
          </Button>
        )}
      </div>
    </Card>
  );

  const renderGdpr = () => (
    <Card className="space-y-4 border border-hairline bg-white p-5 rounded-xl shadow-card">
      <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
        <Shield className="h-5 w-5 text-muted" /> GDPR Data Controls
      </h3>
      <p className="text-xs text-muted leading-relaxed">
        Download your data or delete your account. Deleting removes your profile, addresses and booking history — financial records are retained without contact details as required by law.
      </p>
      <div className="flex gap-3">
        <Button variant="outline" size="sm" onClick={triggerGdprExport}>
          Export data
        </Button>
        <Button variant="ghost" size="sm" className="text-danger" onClick={triggerGdprDeletion}>
          Delete account
        </Button>
      </div>
      {gdprProgress && <p className="text-xs text-accent-deep font-semibold mt-2">{gdprProgress}</p>}
    </Card>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'profile':
        return renderProfileSettings();
      case 'addresses':
        return renderAddresses();
      case 'payments':
        return renderPayments();
      case 'coupons':
        return renderCoupons();
      case 'referrals':
        return renderReferrals();
      case 'notifications':
        return renderNotifications();
      case 'gdpr':
        return renderGdpr();
      default:
        return renderProfileSettings();
    }
  };

  return (
    <div className="space-y-5 py-2">
      {confirmDialog}
      {/* Title */}
      <header>
        <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
          Your account
        </p>
        <h1 className="mt-2 text-title font-extrabold tracking-tight text-ink">Account</h1>
        <p className="mt-1 text-sm text-muted">Manage profile, addresses, payments and preferences.</p>
      </header>

      {/* DESKTOP SPLIT-PANE VIEW */}
      <div className="hidden lg:grid grid-cols-[280px_1fr] gap-6 items-start">
        {/* Sidebar Nav */}
        <aside className="border border-hairline bg-white rounded-xl shadow-card overflow-hidden">
          {/* User profile summary */}
          <div className="p-5 border-b border-hairline bg-bg/20 flex items-center gap-4">
            <div className="h-12 w-12 rounded-full bg-accent text-on-accent flex items-center justify-center font-display text-base font-bold">
              {profile?.full_name ? profile.full_name[0].toUpperCase() : 'U'}
            </div>
            <div className="min-w-0">
              <div className="truncate font-display font-bold text-ink">
                {profile?.full_name ?? 'User'}
              </div>
              <div className="text-caption text-muted mt-0.5">
                {profile?.phone ?? 'No phone added'}
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            <Link
              href="/bookings"
              className="tap w-full flex items-center gap-3 px-3 py-2 text-sm rounded-xl font-medium text-ink hover:bg-bg/40 transition"
            >
              <CalendarDays className="h-4 w-4" /> My Bookings
            </Link>
            {[
              { id: 'profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
              { id: 'addresses', label: 'Addresses', icon: <MapPin className="h-4 w-4" /> },
              { id: 'payments', label: 'Credit', icon: <CreditCard className="h-4 w-4" /> },
              { id: 'coupons', label: 'Promos', icon: <Tag className="h-4 w-4" /> },
              { id: 'referrals', label: 'Refer a friend', icon: <Gift className="h-4 w-4" /> },
              { id: 'gdpr', label: 'Privacy', icon: <Shield className="h-4 w-4" /> },
              { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
            ].map((link) => (
              <button
                key={link.id}
                onClick={() => setActiveTab(link.id)}
                className={`tap w-full flex items-center gap-3 px-3 py-2 text-sm rounded-xl font-medium transition ${
                  activeTab === link.id
                    ? 'bg-accent/10 text-accent-deep-hover font-bold'
                    : 'text-ink hover:bg-bg/40'
                }`}
              >
                {link.icon} {link.label}
              </button>
            ))}

            <hr className="border-hairline my-2" />

            <button
              onClick={handleLogout}
              className="tap w-full flex items-center gap-3 px-3 py-2 text-sm text-danger font-medium rounded-xl hover:bg-danger/10 transition"
            >
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </nav>
        </aside>

        {/* Dynamic Detail Content Panel */}
        <div>{renderContent()}</div>
      </div>

      {/* MOBILE STACKED LIST MENU VIEW */}
      <div className="lg:hidden space-y-4">
        {activeMobileView ? (
          /* Mobile Sub-view Overlay */
          <div className="space-y-4">
            <button
              onClick={() => setActiveMobileView(null)}
              className="tap flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink pb-2"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Account
            </button>
            {activeMobileView === 'profile' && renderProfileSettings()}
            {activeMobileView === 'addresses' && renderAddresses()}
            {activeMobileView === 'payments' && renderPayments()}
            {activeMobileView === 'coupons' && renderCoupons()}
            {activeMobileView === 'referrals' && renderReferrals()}
            {activeMobileView === 'gdpr' && renderGdpr()}
            {activeMobileView === 'notifications' && renderNotifications()}
          </div>
        ) : (
          /* Main Mobile Profile Menu Options List */
          <div className="space-y-6">
            {/* Header User Card */}
            <div className="flex items-center justify-between border border-hairline p-4 rounded-xl bg-white shadow-card">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-accent text-on-accent flex items-center justify-center font-display text-sm font-bold">
                  {profile?.full_name ? profile.full_name[0].toUpperCase() : 'U'}
                </div>
                <div>
                  <div className="font-display text-base font-bold text-ink">
                    {profile?.full_name ?? 'User'}
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    {profile?.phone ? formatUkPhone(profile.phone) : 'No phone number'}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setActiveMobileView('profile')}
                aria-label="Edit profile"
                className="tap -m-2 flex min-w-11 items-center justify-center p-2 text-xs font-bold text-accent-deep hover:text-accent-deep-hover"
              >
                Edit
              </button>
            </div>

            {/* Menu Group: Account */}
            <div className="space-y-2">
              <div className="text-caption font-bold text-muted uppercase tracking-wider pl-1">
                Account
              </div>
              <Card className="divide-y divide-hairline p-0 bg-white border border-hairline rounded-xl shadow-card overflow-hidden">
                <Link
                  href="/bookings"
                  className="tap w-full flex items-center justify-between px-4 py-3.5 text-sm text-ink transition hover:bg-bg/20"
                >
                  <span className="flex items-center gap-3">
                    <CalendarDays className="h-4 w-4" /> My Bookings
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted" />
                </Link>
                {[
                  { id: 'addresses', label: 'Addresses', icon: <MapPin className="h-4 w-4" /> },
                  { id: 'payments', label: 'Credit', icon: <CreditCard className="h-4 w-4" /> },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setActiveMobileView(item.id)}
                    className="tap w-full flex items-center justify-between px-4 py-3.5 text-sm text-ink transition hover:bg-bg/20"
                  >
                    <span className="flex items-center gap-3">
                      {item.icon} {item.label}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted" />
                  </button>
                ))}
              </Card>
            </div>

            {/* Menu Group: Offers & Savings */}
            <div className="space-y-2">
              <div className="text-caption font-bold text-muted uppercase tracking-wider pl-1">
                Offers & Savings
              </div>
              <Card className="divide-y divide-hairline p-0 bg-white border border-hairline rounded-xl shadow-card overflow-hidden">
                {[
                  { id: 'coupons', label: 'Promos & Coupons', icon: <Tag className="h-4 w-4" /> },
                  { id: 'referrals', label: 'Refer a friend', icon: <Gift className="h-4 w-4" /> },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setActiveMobileView(item.id)}
                    className="tap w-full flex items-center justify-between px-4 py-3.5 text-sm text-ink transition hover:bg-bg/20"
                  >
                    <span className="flex items-center gap-3">
                      {item.icon} {item.label}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted" />
                  </button>
                ))}
              </Card>
            </div>

            {/* Menu Group: Privacy */}
            <div className="space-y-2">
              <div className="text-caption font-bold text-muted uppercase tracking-wider pl-1">
                Privacy
              </div>
              <Card className="divide-y divide-hairline p-0 bg-white border border-hairline rounded-xl shadow-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setActiveMobileView('gdpr')}
                  className="tap w-full flex items-center justify-between px-4 py-3.5 text-sm text-ink transition hover:bg-bg/20"
                >
                  <span className="flex items-center gap-3">
                    <Shield className="h-4 w-4" /> GDPR Data Controls
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted" />
                </button>
                {/* Was desktop-only: push and email preferences had no mobile
                    entry point at all. */}
                <button
                  type="button"
                  onClick={() => setActiveMobileView('notifications')}
                  className="tap w-full flex items-center justify-between px-4 py-3.5 text-sm text-ink transition hover:bg-bg/20"
                >
                  <span className="flex items-center gap-3">
                    <Bell className="h-4 w-4" /> Notifications
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted" />
                </button>
              </Card>
            </div>

            {/* Log Out */}
            <Button variant="outline" size="block" onClick={handleLogout} className="mt-4">
              Log out
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
