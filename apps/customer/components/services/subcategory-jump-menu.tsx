'use client';

import * as React from 'react';
import Link from 'next/link';
import { Menu, X, Check, ChevronRight } from 'lucide-react';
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

  // Close on escape key
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Lock body scroll when drawer is open
  React.useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (subcategories.length <= 1) return null;

  return (
    <>
      {/* Floating Pill Trigger (Mobile only) */}
      <div className="fixed bottom-[calc(var(--tabbar-clearance)+14px)] left-1/2 -translate-x-1/2 z-40 lg:hidden animate-fade-in">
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

      {/* Modal / Bottom Sheet Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="jump-menu-title"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm lg:hidden animate-fade-in"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="max-h-[80vh] w-full overflow-y-auto rounded-t-3xl border-t border-hairline bg-white p-5 shadow-hero animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet Handle & Header */}
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" />
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <h2 id="jump-menu-title" className="text-[17px] font-extrabold text-ink">
                  In {categoryName}
                </h2>
                <p className="text-[12px] text-muted">Jump directly to a service category</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close menu"
                className="grid h-12 w-12 place-items-center rounded-full bg-bg text-muted transition hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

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
          </div>
        </div>
      )}
    </>
  );
}
