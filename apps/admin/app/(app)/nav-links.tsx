'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { navSections, mobileNav, isActive } from '@/components/nav-sections';

export function DesktopNav({ kycPending, chefNew = 0 }: { kycPending: number; chefNew?: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin primary navigation" className="space-y-1">
      {navSections.map((section) => (
        <div key={section.label}>
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted px-3 mt-4 mb-1.5 first:mt-0">
            {section.label}
          </p>
          <div className="space-y-0.5">
            {section.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`tap group flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-all focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-inset ${
                    active
                      ? 'bg-accent/10 font-bold text-ink border border-accent/30 shadow-xs'
                      : 'text-ink/80 border border-transparent hover:bg-hairline/50 hover:text-ink'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${active ? 'text-accent-deep stroke-[2.25]' : 'text-muted group-hover:text-ink'}`}
                  />
                  <span className="flex-1 truncate">{label}</span>
                  {href === '/kyc' && kycPending > 0 && (
                    <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-bold text-accent-deep shrink-0">
                      {kycPending}
                    </span>
                  )}
                  {href === '/chef-enquiries' && chefNew > 0 && (
                    <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-bold text-accent-deep shrink-0">
                      {chefNew}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function MobileNav({ kycPending }: { kycPending: number }) {
  const pathname = usePathname();
  return (
    <ul className="flex justify-around items-center">
      {mobileNav.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              className={`tap relative flex flex-col items-center justify-center gap-0.5 px-3 text-[11px] font-mono ${
                active ? 'text-accent-deep' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" />
              {href === '/kyc' && kycPending > 0 && (
                <span className="absolute -top-1 right-0.5 rounded-full bg-accent-deep px-1 text-[11px] font-bold leading-4 text-white">
                  {kycPending}
                </span>
              )}
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
