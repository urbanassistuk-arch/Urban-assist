'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, ArrowRight } from 'lucide-react';
import type { FlatService } from '../../lib/catalog';

// The list comes from the server (getAllServices() on the DB-backed, cached
// tree) via the layout → SiteHeader → here. Since PR5 the DB is the catalogue's
// source of truth, so a SKU added in the admin app is searchable as soon as
// the tree cache turns over; the static taxonomy is no longer read here.
export type ServiceSearchItem = Pick<
  FlatService,
  'id' | 'slug' | 'name' | 'categorySlug' | 'categoryName' | 'subcategorySlug' | 'subcategoryName'
>;
type FlatServiceItem = ServiceSearchItem;

// UC-style rotating hint. Real taxonomy names only, so every hint is bookable.
const HINTS = [
  'End-of-tenancy cleaning',
  'Tap repair',
  'Flat-pack assembly',
  'Garden maintenance',
];

const hrefFor = (s: FlatServiceItem) =>
  `/services/${s.categorySlug}/${s.subcategorySlug}/${s.slug}`;

export function ServiceSearch({
  services,
  inputClassName = 'bg-white',
}: {
  services: FlatServiceItem[];
  inputClassName?: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [hint, setHint] = useState(0);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  // Cycle the placeholder while the field is empty. A placeholder swap is not
  // a CSS animation, so the global reduced-motion clamp can't catch it —
  // check the preference directly and hold the first hint.
  useEffect(() => {
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 3500);
    return () => clearInterval(t);
  }, []);

  const term = q.trim();
  const results = useMemo(() => {
    const needle = term.toLowerCase();
    if (needle.length < 2) return [];
    return services.filter(
      (s) =>
        s.name.toLowerCase().includes(needle) ||
        s.categoryName.toLowerCase().includes(needle) ||
        s.subcategoryName.toLowerCase().includes(needle),
    ).slice(0, 8);
  }, [term, services]);

  // Close on outside click — the popup used to stay open over whatever the
  // customer tapped next until the query changed.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const showList = open && results.length > 0;
  const showEmpty = open && term.length >= 2 && results.length === 0;
  const activeId = showList && activeIdx >= 0 ? `${listId}-${activeIdx}` : undefined;

  const go = (href: string) => {
    setOpen(false);
    setActiveIdx(-1);
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        if (results.length === 0) return;
        e.preventDefault();
        setOpen(true);
        setActiveIdx((i) => (i + 1) % results.length);
        return;
      case 'ArrowUp':
        if (results.length === 0) return;
        e.preventDefault();
        setOpen(true);
        setActiveIdx((i) => (i <= 0 ? results.length - 1 : i - 1));
        return;
      case 'Escape':
        if (open) {
          e.preventDefault();
          setOpen(false);
          setActiveIdx(-1);
        }
        return;
      case 'Enter': {
        const picked = activeIdx >= 0 ? results[activeIdx] : undefined;
        if (picked) {
          e.preventDefault();
          go(hrefFor(picked));
        } else if (term) {
          go(`/browse?q=${encodeURIComponent(term)}`);
        }
        return;
      }
      default:
        return;
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActiveIdx(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        // A placeholder is not an accessible name: it disappears on input and
        // several screen readers skip it. type=search also gets iOS the search
        // keyboard and its clear affordance.
        type="search"
        // Combobox pattern (WAI-ARIA 1.2): focus stays in the input; the
        // arrow keys move aria-activedescendant through the listbox below.
        role="combobox"
        aria-label="Search services"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        autoComplete="off"
        placeholder={`Search for '${HINTS[hint]}'`}
        // 16px below lg: any smaller and iOS Safari auto-zooms the page on focus.
        // Slim pill: visual padding shrinks, but minHeight holds the 44px tap floor.
        className={`w-full rounded-full border border-hairline bg-white py-2 pl-10 pr-4 text-base text-ink placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none transition ${inputClassName}`}
        style={{ minHeight: 44 }}
      />
      {showEmpty && (
        <div className="absolute z-40 mt-2 w-full rounded-xl border border-hairline bg-white p-5 shadow-lg">
          <p className="text-body-sm text-ink font-medium">No services match &quot;{term}&quot;</p>
          {/* Carries the query into the full list, which also matches on
              descriptions — the static list here only matches names. */}
          <Link
            href={`/browse?q=${encodeURIComponent(term)}`}
            onClick={() => setOpen(false)}
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-accent-deep hover:text-accent-deep-hover transition"
          >
            See all services <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      )}
      <ul
        id={listId}
        role="listbox"
        aria-label="Matching services"
        hidden={!showList}
        className="absolute z-40 mt-2 w-full overflow-hidden rounded-xl border border-hairline bg-white shadow-lg"
      >
        {results.map((s, idx) => (
          <li key={`${s.categorySlug}-${s.id}`} role="presentation" className={idx > 0 ? 'border-t border-hairline/50' : ''}>
            <Link
              id={`${listId}-${idx}`}
              role="option"
              aria-selected={idx === activeIdx}
              href={hrefFor(s)}
              onClick={() => setOpen(false)}
              onMouseEnter={() => setActiveIdx(idx)}
              className={`flex items-center justify-between px-4 py-3 text-body-sm transition group ${
                idx === activeIdx ? 'bg-accent/5' : 'hover:bg-accent/5'
              }`}
            >
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-ink block">{s.name}</span>
                <span className="text-caption text-muted">{s.categoryName}</span>
              </div>
              <ArrowRight
                className={`ml-3 shrink-0 h-4 w-4 text-muted transition ${
                  idx === activeIdx ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
