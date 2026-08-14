'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { navSections, mobileNav, isActive } from '@/components/nav-sections';

export function DesktopNav({ kycPending }: { kycPending: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin primary navigation" className="space-y-1">
      {navSections.map((section) => (
        <div key={section.label}>
          <p className="text-[11px] uppercase tracking-wider text-muted px-2 mt-4 mb-1 first:mt-0">
            {section.label}
          </p>
          <div className="space-y-0.5">
            {section.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`tap flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors ${
                    active
                      ? 'bg-accent/10 font-semibold text-ink'
                      : 'text-ink hover:bg-hairline/40'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-accent-deep' : 'text-muted'}`}
                  />
                  <span className="flex-1">{label}</span>
                  {href === '/kyc' && kycPending > 0 && (
                    <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[11px] font-bold text-accent-deep">
                      {kycPending}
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
