'use client';

import * as React from 'react';
import Link from 'next/link';
import { Menu, Check, ChevronRight } from 'lucide-react';
import { BottomSheet } from '@urban-assist/ui';
import type { Subcategory } from '@/lib/services-data';
import { SubcategoryIcon } from '../subcategory-icon';

interface SubcategoryJumpMenuProps {
  categorySlug: string;
  categoryName: string;
  categoryColor?: string;
  currentSubSlug: string;
  subcategories: Subcategory[];
}

export function SubcategoryJumpMenu({
  categorySlug,
  categoryName,
  // 6-digit hex REQUIRED (not a token): consumers append hex-alpha suffixes
  // (`${categoryColor}14` below), which breaks on rgb()/var() values.
  categoryColor = '#004E72',
  currentSubSlug,
  subcategories,
}: SubcategoryJumpMenuProps) {
  const [isOpen, setIsOpen] = React.useState(false);

  if (subcategories.length <= 1) return null;

  return (
    <>
      {/* Floating Pill Trigger (Mobile only) */}
      <div className="fixed bottom-[calc(var(--tabbar-clearance)+env(safe-area-inset-bottom)+14px)] left-1/2 -translate-x-1/2 z-sticky lg:hidden animate-fade-in">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          aria-label="Open subcategory jump menu"
          className="tap flex min-h-12 items-center gap-2 rounded-full border border-hairline bg-ink/90 px-4 py-2.5 text-white shadow-hero backdrop-blur transition hover:bg-ink active:scale-95"
        >
          <Menu className="h-4 w-4 text-accent" aria-hidden="true" />
          <span className="text-[12px] font-extrabold tracking-wide">
            Menu <span className="text-footer-muted font-normal">({subcategories.length})</span>
          </span>
        </button>
      </div>

      {/* BottomSheet, not a hand-rolled overlay: this one had no focus trap, so
          a keyboard user tabbing through the menu fell out into the page behind
          it. The primitive is a native <dialog> and now drags to dismiss. */}
      <BottomSheet
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={`In ${categoryName}`}
        description="Jump directly to a service category"
      >
            {/* Subcategories List */}
            <ul className="mt-3 space-y-1.5 pb-6">
              {subcategories.map((sub) => {
                const isActive = sub.slug === currentSubSlug;
                return (
                  <li key={sub.id}>
                    <Link
                      href={`/services/${categorySlug}/${sub.slug}`}
                      onClick={() => setIsOpen(false)}
                      className={`flex items-center justify-between gap-3 rounded-2xl p-3 transition ${
                        isActive
                          ? 'bg-accent/10 border border-accent/30 font-bold text-accent-deep-hover'
                          : 'bg-bg/60 border border-hairline text-ink hover:bg-bg'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl overflow-hidden"
                          style={{ background: `${categoryColor}14` }}
                        >
                          <SubcategoryIcon
                            subSlug={sub.slug}
                            fallbackIcon={sub.icon}
                            imgClassName="h-full w-full object-cover"
                            iconClassName="h-5 w-5"
                            iconStyle={{ color: categoryColor }}
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-extrabold leading-tight">
                            {sub.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {sub.services.length} service{sub.services.length !== 1 ? 's' : ''} available
                          </p>
                        </div>
                      </div>

                      {isActive ? (
                        <Check className="h-4 w-4 shrink-0 text-accent-deep" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                      )}
                    </Link>
                  </li>
                );
              })}
        </ul>
      </BottomSheet>
    </>
  );
}
