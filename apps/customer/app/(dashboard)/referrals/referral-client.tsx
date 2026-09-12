'use client';
import * as React from 'react';
import Link from 'next/link';
import { Card, Button } from '@urban-assist/ui';
import { Gift, Copy, Check, Share2, Mail, MessageCircle } from 'lucide-react';

// lucide-react 1.x removed every brand icon, `Twitter` included, so there is nothing to import
// here any more. Inline glyph rather than a second icon dependency for one mark. Sized in `em`
// so it tracks the surrounding text like the lucide icons beside it.
function TwitterIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

interface ReferralRow {
  id: string;
  name: string;
  status: 'Booked' | 'Pending';
  reward: string;
}

export function ReferralClient({
  referralCode,
  history,
}: {
  referralCode: string;
  history: ReferralRow[];
}) {
  const [copied, setCopied] = React.useState(false);

  // Two voices: what the referrer reads on this page, and what the friend
  // reads when the message lands — "you get £5" sent to the friend told them
  // the wrong thing.
  const rewardCopy =
    "Share your code. When a friend's first booking completes, you get £5 credit towards your next one.";
  const shareText = `Use my code ${referralCode} for £5 off your first Urban Assist booking.`;
  const shareUrl = 'https://urbanassist.co.uk';
  const [copyError, setCopyError] = React.useState(false);

  const handleCopy = async () => {
    if (!referralCode || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopied(true);
      setCopyError(false);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Urban Assist Referral',
          text: shareText,
          url: shareUrl,
        });
      } catch (err) {
        console.log('Share failed', err);
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto py-2">
      {/* Page Header */}
      <div>
        <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
          Referrals
        </p>
        <h1 className="mt-2 text-title font-extrabold tracking-tight text-ink">Refer a friend</h1>
        <p className="text-sm text-muted mt-1">{rewardCopy}</p>
      </div>

      {/* Hero Gift Section */}
      <Card className="isolate overflow-hidden border border-hairline text-bg p-8 relative rounded-3xl flex flex-col md:flex-row items-center gap-6">
        {/* Two neighbours over a garden fence, gift and two-way arrows. The
            art is drawn 21:9 with a deliberately quiet left third, which is
            exactly where this card already puts its copy. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/infographics/referral-reward.webp"
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
        {/* Ink wash, not decoration: the copy below is text-bg (light), so the
            ground under it has to stay dark enough to hold AA. Near-solid on
            the left where the text sits, thinner right so the photo reads.
            Phones stack the copy full-width and centred, so they keep a
            heavier wash across the whole card than md+ does. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/95 to-ink/85 md:via-ink/92 md:to-ink/55"
        />
        {/* md:w-3/5 is load-bearing, not styling. Removing the gift circle left
            this as the only in-flow child, so `flex-1` stretched it across the
            whole card and the last of the copy landed on the thin end of the
            wash at 2.3:1. Capping the column keeps every line of text over
            alpha >= 0.85 (>= 9:1 even against a pure-white pixel) and gives the
            photograph the right-hand two fifths, which is what it was framed for. */}
        <div className="w-full md:w-3/5 space-y-4 text-center md:text-left z-10">
          <h2 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight">
            Invite friends to Urban Assist
          </h2>
          <p className="text-sm text-bg/85 max-w-md leading-relaxed">{rewardCopy}</p>

          <div className="pt-2 flex flex-col sm:flex-row gap-2 max-w-md justify-center md:justify-start">
            {/* Referral Code Bar */}
            <div className="flex-1 bg-white/10 border border-white/20 rounded-2xl flex items-center justify-between px-4 py-3 select-all">
              <span className="font-mono text-sm font-bold tracking-widest text-bg uppercase select-all">
                {referralCode}
              </span>
              <button
                onClick={handleCopy}
                className="tap text-bg/75 hover:text-bg transition p-1"
                aria-label="Copy referral code"
                title="Copy Code"
              >
                {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
            <Button
              variant="outline"
              onClick={handleCopy}
              className="bg-white hover:bg-bg text-ink border-none hover:text-ink font-bold px-6 py-3 rounded-2xl"
            >
              {copied ? 'Copied' : 'Copy code'}
            </Button>
          </div>
          {/* Announced for screen readers; the icon swap alone is silent. */}
          <p aria-live="polite" className="text-xs text-bg/75 min-h-4">
            {copied && 'Code copied to clipboard.'}
            {copyError && 'Could not copy — select the code and copy it manually.'}
          </p>
        </div>

        {/* The gift-in-a-circle that used to sit here is gone: the banner
            behind already carries a gift motif, and two gifts in one card read
            as a mistake. The right half is now the photograph itself. */}
      </Card>

      {/* Share Triggers (Desktop) */}
      <div className="hidden md:grid grid-cols-3 gap-3">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 border border-hairline hover:bg-bg/40 transition rounded-2xl p-4 font-semibold text-ink text-sm cursor-pointer"
        >
          <MessageCircle className="h-5 w-5 text-success" aria-hidden="true" /> Share via WhatsApp
        </a>
        <a
          href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 border border-hairline hover:bg-bg/40 transition rounded-2xl p-4 font-semibold text-ink text-sm cursor-pointer"
        >
          <TwitterIcon className="h-5 w-5 text-accent-deep" /> Share on X
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent('Take a look at Urban Assist')}&body=${encodeURIComponent(shareText + '\n\nVisit: ' + shareUrl)}`}
          className="flex items-center justify-center gap-2 border border-hairline hover:bg-bg/40 transition rounded-2xl p-4 font-semibold text-ink text-sm cursor-pointer"
        >
          <Mail className="h-5 w-5 text-muted" aria-hidden="true" /> Share via email
        </a>
      </div>

      {/* Referral terms — the page promised a reward without saying when it
          arrives, how many, or what it can be spent on. */}
      <Card className="border border-hairline bg-white p-5">
        <h2 className="font-display text-base font-bold text-ink">Referral terms</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted">
          <li>Your friend gets £5 off their first booking when they use your code at checkout.</li>
          <li>You get £5 credit once that first booking is completed and paid.</li>
          <li>One reward per new customer. Credit applies to future bookings and cannot be withdrawn as cash.</li>
          <li>We may withhold rewards where codes are shared publicly or used against our Acceptable Use policy.</li>
        </ul>
        <Link href="/terms" className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-accent-deep underline underline-offset-2">
          Full referral terms
        </Link>
      </Card>

      {/* Referral History Ledger */}
      <div className="space-y-3">
        <h3 className="font-display font-bold text-md text-ink">Your referral history</h3>

        {history.length === 0 ? (
          <Card className="flex flex-col items-center py-10 gap-2 border border-hairline text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-amber/10">
              <Gift className="h-7 w-7 text-amber-deep" />
            </div>
            <p className="text-sm font-semibold text-ink">No referrals yet</p>
            <p className="text-xs text-muted">
              Codes shared will list here as soon as friends sign up.
            </p>
          </Card>
        ) : (
          <div className="border border-hairline rounded-2xl overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-bg/30 border-b border-hairline font-bold text-ink uppercase font-mono-utility">
                    <th className="px-5 py-3">Friend</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Reward Earned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline text-ink">
                  {history.map((row) => (
                    <tr key={row.id} className="hover:bg-bg/10 transition">
                      <td className="px-5 py-4">
                        <div className="font-semibold">{row.name}</div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-caption font-bold ${
                            row.status === 'Booked'
                              ? 'bg-success/10 text-success-deep'
                              : 'bg-accent/10 text-accent-deep-hover'
                          }`}
                        >
                          {row.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right font-mono-utility font-bold text-sm">
                        {row.reward}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Sticky Bottom CTA */}
      <div className="fixed inset-x-0 bottom-[var(--tabbar-clearance)] z-30 border-t border-hairline bg-white/95 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur md:hidden flex gap-2">
        <Button
          variant="primary"
          className="w-full flex items-center justify-center gap-2"
          onClick={handleNativeShare}
        >
          <Share2 className="h-4 w-4" aria-hidden="true" /> Share
        </Button>
      </div>
    </div>
  );
}
