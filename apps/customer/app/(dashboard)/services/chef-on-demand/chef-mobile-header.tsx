'use client';

import * as React from 'react';
import Link from 'next/link';
import { Menu, X, PhoneCall, ShieldCheck, ChevronRight } from 'lucide-react';
import { Logo } from '@urban-assist/ui';
import { BOOK_PATH } from './data';

export function ChefMobileHeader() {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  // Escape closes; body scroll locks while open; focus returns to the trigger
  // on close (the cleanup runs when `open` flips back to false).
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      triggerRef.current?.focus();
    };
  }, [open]);

  return (
    <>
      <header aria-label="Chef on Demand mobile header" className="sticky top-0 z-header border-b border-white/10 bg-black/90 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:hidden">
        <div className="flex h-[52px] items-center justify-between px-4">
          {/* Brand Left */}
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] rounded-lg"
            aria-label="Urban Assist Home"
          >
            <div className="h-8 w-8 shrink-0">
              <Logo alt="" className="h-8 w-8 rounded-lg object-contain" />
            </div>
            <div className="flex flex-col">
              <span className="text-[13px] font-bold tracking-tight text-white leading-none">
                Urban Assist
              </span>
              <span className="mt-0.5 text-[11px] font-medium tracking-wide text-[#C9A227] uppercase">
                Chef on Demand
              </span>
            </div>
          </Link>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <Link
              href="#register"
              className="tap inline-flex min-h-[44px] items-center rounded-full bg-gradient-to-r from-[#C9A227] to-[#a87f1c] px-4 text-[13px] font-semibold text-black shadow-sm transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Enquire
            </Link>

            <button
              ref={triggerRef}
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={open ? 'chef-mobile-drawer' : undefined}
              aria-label={open ? 'Close menu' : 'Open navigation menu'}
              className="tap flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/80 transition hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>


      {/* Drawer Overlay & Panel (sibling to header to prevent backdrop-filter containing block trapping) */}
      {open && (
        <div
          id="chef-mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-x-0 bottom-0 top-[calc(52px+env(safe-area-inset-top))] z-[70] flex flex-col bg-[#0b0b0b] px-5 py-6 sm:hidden animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <nav className="flex flex-col space-y-1" aria-label="Mobile Chef Navigation">
            {[
              { href: '/', label: 'Home' },
              { href: '/services', label: 'All Services' },
              { href: '/bookings', label: 'My Bookings' },
              { href: '/messages', label: 'Chat & Support' },
              { href: '/account', label: 'Account' },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between rounded-xl px-4 py-3.5 text-[15px] font-medium text-white/85 transition hover:bg-white/[0.06] hover:text-white"
              >
                <span>{item.label}</span>
                <ChevronRight className="h-4 w-4 text-white/30" aria-hidden="true" />
              </Link>
            ))}
          </nav>

          <div className="mt-auto border-t border-white/10 pt-6">
            <Link
              href={BOOK_PATH}
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C9A227] to-[#a87f1c] py-3.5 text-[14px] font-semibold text-black shadow-md transition active:scale-[0.99]"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              Request a free callback
            </Link>

            <div className="mt-4 flex items-center justify-center gap-2 text-center text-[12px] text-white/55">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C9A227]" aria-hidden="true" />
              <span>Hand-matched chefs · London & South East · Free to enquire</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
