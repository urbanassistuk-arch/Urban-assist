'use client';
import * as React from 'react';
import { Card, Button, Badge, Field, Input, useConfirm, AnimatedIcon } from '@urban-assist/ui';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { signOutFirebase } from '@urban-assist/integrations/firebase/client-app';
import { ukDate } from '@urban-assist/lib';
import { downscaleImage, extensionForMime, normaliseMobile, SUPPORT_EMAIL } from '@urban-assist/utils';
import Link from 'next/link';
import { clearSessionVault } from '@urban-assist/native';
import { purgeSavedPages } from '../../../lib/saved-pages';
import { enRouteTracker } from '../../../lib/native/enroute-tracking';
import {
  StarIcon,
  Alert02Icon,
  UserIcon,
  Briefcase01Icon,
  File01Icon,
  InboxIcon,
  Mortarboard01Icon,
  Settings02Icon,
  CustomerSupportIcon,
  ArrowRight01Icon,
} from '@hugeicons/core-free-icons';

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  author: { full_name: string } | null;
}

interface SupportTicket {
  id: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
}

export function AccountClient({
  user,
  profile: initialProfile,
  reviews,
  tickets: initialTickets,
}: {
  /** Only the two fields the page actually reads, not the whole auth object. */
  user: { id: string; email: string | undefined };
  profile: any;
  reviews: Review[];
  tickets: SupportTicket[];
}) {
  // Both local so the optimistic updates after a save still show: profile after
  // an edit or avatar upload, tickets after raising one.
  const [profile, setProfile] = React.useState<any>(initialProfile);
  const [tickets, setTickets] = React.useState<SupportTicket[]>(initialTickets);

  // Editing profile states, seeded from the server-rendered profile.
  const [fullName, setFullName] = React.useState(initialProfile?.full_name ?? '');
  const [phone, setPhone] = React.useState(initialProfile?.phone ?? '');
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [profileOk, setProfileOk] = React.useState<string | null>(null);
  const [profileBusy, setProfileBusy] = React.useState(false);

  // Dispute ticket states
  const [ticketCat, setTicketCat] = React.useState('billing');
  const [ticketDesc, setTicketDesc] = React.useState('');
  const [ticketError, setTicketError] = React.useState<string | null>(null);
  const [ticketOk, setTicketOk] = React.useState<string | null>(null);
  const [ticketBusy, setTicketBusy] = React.useState(false);

  // profile, reviews and tickets arrive from the server render — see
  // loadAccount() in lib/provider-data.

  async function updateProfile(e: React.FormEvent) {
    e.preventDefault();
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
      setPhone(normalisedPhone ?? '');
      setProfileOk('Profile updated.');
      setProfile({ ...profile, full_name: fullName.trim(), phone: normalisedPhone });
    } catch (err: any) {
      setProfileError(err.message);
    } finally {
      setProfileBusy(false);
    }
  }

  async function submitSupportTicket(e: React.FormEvent) {
    e.preventDefault();
    setTicketError(null);
    setTicketOk(null);
    setTicketBusy(true);

    try {
      if (ticketDesc.trim().length < 10) {
        throw new Error('Please describe your issue in more detail (min 10 characters)');
      }

      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          category: ticketCat,
          description: ticketDesc.trim(),
        }),
      });

      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? 'Failed to submit ticket');
      }

      const newTicket = await res.json();
      setTickets([newTicket, ...tickets]);
      setTicketOk('Support ticket raised. We will review and contact you.');
      setTicketDesc('');
    } catch (err: any) {
      setTicketError(err.message);
    } finally {
      setTicketBusy(false);
    }
  }

  const [confirm, confirmDialog] = useConfirm();
  const [gdprProgress, setGdprProgress] = React.useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = React.useState(false);

  async function handleAvatarUpload(file: File) {
    if (!file || !user) return;
    // Extension from MIME, never filename (see customer account-client).
    const ext = extensionForMime(file.type);
    if (!ext) {
      setProfileError('Choose a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Image too large (max 5 MB).');
      return;
    }
    setAvatarBusy(true);
    setProfileError(null);
    try {
      // Downscale before upload — mirrors the customer app; see
      // packages/utils/src/image.ts for why this lives at the source.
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

  async function handleLogout() {
    // signOut only emits SIGNED_OUT on success; a failed call must not leave the
    // APK vault able to silently re-login on next cold boot.
    // Saved job pages hold customer addresses/phones: never leave them behind.
    purgeSavedPages();
    // Never keep tracking a signed-out provider.
    await enRouteTracker().stop();
    await clearSessionVault();
    await signOutFirebase(); await supabase().auth.signOut();
    window.location.href = '/login';
  }

  async function exportData() {
    setGdprProgress('Preparing your data export…');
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
      setGdprProgress('Your data has been downloaded.');
    } catch (err: any) {
      setGdprProgress(err.message ?? 'Export failed. Please try again.');
    } finally {
      setTimeout(() => setGdprProgress(null), 4000);
    }
  }

  async function deleteAccount() {
    const ok = await confirm({
      title: 'Delete your account permanently?',
      description:
        'This erases your profile, addresses, uploaded documents and messages. Financial, booking and anonymised review records required by law are retained without your contact details.',
      confirmLabel: 'Delete permanently',
      destructive: true,
    });
    if (!ok) return;
    setGdprProgress('Deleting your account…');
    try {
      const res = await fetch('/api/account/delete', { method: 'POST' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error ?? 'Deletion failed');
      purgeSavedPages();
      await clearSessionVault();
      await signOutFirebase(); await supabase().auth.signOut();
      window.location.href = '/login';
    } catch (err: any) {
      setGdprProgress(err.message ?? 'Deletion failed. Please try again.');
      setTimeout(() => setGdprProgress(null), 6000);
    }
  }

  return (
    <div className="space-y-5 py-2">
      {confirmDialog}
      <header>
        <h1 className="font-display text-2xl font-bold text-ink">Account</h1>
      </header>

      {/* Entry point for every screen without its own tab — the bottom nav caps
          at five, so Documents and friends route through here. */}
      <nav className="rounded-xl border border-hairline bg-white divide-y divide-hairline shadow-card overflow-hidden">
        {[
          { href: '/profile', label: 'Public profile', icon: <AnimatedIcon icon={UserIcon} size={16} variant="bounce" /> },
          { href: '/performance', label: 'Performance', icon: <AnimatedIcon icon={StarIcon} size={16} variant="pop" /> },
          { href: '/jobs', label: 'All jobs', icon: <AnimatedIcon icon={Briefcase01Icon} size={16} variant="bounce" /> },
          { href: '/offers', label: 'Job offers', icon: <AnimatedIcon icon={InboxIcon} size={16} variant="bounce" /> },
          { href: '/documents', label: 'Documents', icon: <AnimatedIcon icon={File01Icon} size={16} variant="slide-up" /> },
          { href: '/training', label: 'Training', icon: <AnimatedIcon icon={Mortarboard01Icon} size={16} variant="tilt" /> },
          { href: '/settings', label: 'Settings', icon: <AnimatedIcon icon={Settings02Icon} size={16} variant="spin" /> },
          { href: '/help', label: 'Help & support', icon: <AnimatedIcon icon={CustomerSupportIcon} size={16} variant="wiggle" /> },
        ].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="tap group flex items-center justify-between px-4 py-3.5 transition hover:bg-hairline/40"
          >
            <span className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-hairline/50 text-muted">
                {l.icon}
              </span>
              <span className="text-sm font-medium text-ink">{l.label}</span>
            </span>
            <AnimatedIcon icon={ArrowRight01Icon} size={18} strokeWidth={2.25} variant="slide-right" className="text-ink/60 group-hover:text-ink transition-colors" />
          </Link>
        ))}
      </nav>

      {/* Edit Profile details card */}
      <Card>
        <form onSubmit={updateProfile} className="space-y-3">
          <h3 className="font-display text-sm font-semibold flex items-center gap-1.5">
            <AnimatedIcon icon={UserIcon} size={16} variant="bounce" className="text-muted" /> Profile details
          </h3>
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 overflow-hidden rounded-full bg-accent/10 flex items-center justify-center text-lg font-bold text-accent">
              {profile?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Full name">
              <Input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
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
          <Field label="Email Address">
            <Input disabled value={user.email} />
          </Field>
          {profileError && <p className="text-xs text-danger">{profileError}</p>}
          {profileOk && <p className="text-xs text-success-deep">{profileOk}</p>}
          <Button type="submit" disabled={profileBusy}>
            {profileBusy ? 'Saving…' : 'Save profile'}
          </Button>
        </form>
      </Card>

      {/* Support / Disputes tickets uploader */}
      <Card className="space-y-3">
        <h3 className="font-display text-sm font-semibold flex items-center gap-1.5">
          <AnimatedIcon icon={Alert02Icon} size={16} variant="wiggle" className="text-muted" /> Raise a support ticket
        </h3>
        <p className="text-xs text-muted">
          Need help with a dispute or payment? Report your issue below and our team will get in touch.
        </p>
        <form onSubmit={submitSupportTicket} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Category">
              <select
                value={ticketCat}
                onChange={(e) => setTicketCat(e.target.value)}
                className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-ink focus:outline-none"
              >
                <option value="billing">Payment & billing</option>
                <option value="dispute">Customer dispute</option>
                <option value="kyc">KYC verification</option>
                <option value="other">Other issue</option>
              </select>
            </Field>
          </div>
          <Field label="Describe your issue">
            <textarea
              rows={2}
              className="w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-ink focus:outline-none"
              placeholder="What happened? Include booking codes if applicable."
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              required
            />
          </Field>
          {ticketError && <p className="text-xs text-danger">{ticketError}</p>}
          {ticketOk && <p className="text-xs text-success-deep">{ticketOk}</p>}
          <Button type="submit" disabled={ticketBusy}>
            {ticketBusy ? 'Submitting…' : 'Raise ticket'}
          </Button>
        </form>

        {/* Existing tickets list */}
        {tickets.length > 0 && (
          <div className="border-t border-hairline pt-3 mt-3 space-y-2">
            <span className="font-mono-utility text-xs text-muted">Your tickets</span>
            <ul tabIndex={0} aria-label="Your tickets" className="space-y-1.5 max-h-40 overflow-y-auto">
              {tickets.map((t) => (
                <li key={t.id} className="flex justify-between items-center text-xs">
                  <span className="truncate max-w-[200px] text-muted">{t.description}</span>
                  <Badge tone={t.status === 'open' ? 'accent' : 'success'}>
                    {t.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* Reviews feed */}
      <Card className="space-y-3">
        <h3 className="font-display text-sm font-semibold flex items-center gap-1.5">
          <AnimatedIcon icon={StarIcon} size={16} variant="pop" className="text-muted" /> Reviews received
        </h3>
        {!reviews.length ? (
          <p className="text-xs text-muted">You haven't received any customer reviews yet.</p>
        ) : (
          <ul tabIndex={0} aria-label="Reviews received" className="space-y-2.5 divide-y divide-hairline max-h-60 overflow-y-auto pr-1">
            {reviews.map((r) => (
              <li key={r.id} className="pt-2.5 first:pt-0">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold">{r.author?.full_name ?? 'Customer'}</span>
                    <span className="text-caption text-muted ml-2">{ukDate(r.created_at)}</span>
                  </div>
                  <div className="flex items-center gap-0.5 text-xs text-accent-deep">
                    ★ {r.rating.toFixed(1)}
                  </div>
                </div>
                {r.comment && <p className="text-xs text-muted mt-1 italic">"{r.comment}"</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* GDPR Data Controls */}
      <Card className="space-y-2">
        <div className="text-xs font-mono-utility text-muted">Data & privacy (GDPR)</div>
        <p className="text-xs text-muted">
          Under UK GDPR, you have the right to request a data export or account deletion. We process all requests within 30 days. Questions? Email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="underline hover:text-ink">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="text-xs" onClick={exportData}>
            Export My Data
          </Button>
          <Button variant="ghost" size="sm" className="text-xs text-danger" onClick={deleteAccount}>
            Delete Account
          </Button>
        </div>
        {gdprProgress && <p className="text-xs font-medium text-muted">{gdprProgress}</p>}
      </Card>

      {/* Logout button */}
      <Button variant="outline" size="block" onClick={handleLogout} className="flex items-center justify-center gap-1.5">
        Logout
      </Button>
    </div>
  );
}

