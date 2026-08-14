import Link from 'next/link';
import {
  Search,
  ChevronRight,
  KeyRound,
  Settings,
} from 'lucide-react';
import { PageHeader, TableTile } from '@/components/bento';
import { navSections } from '@/components/nav-sections';

const utilityLinks = [
  { href: '/search', label: 'Search', icon: Search },
  { href: '/settings/account', label: 'Account & password', icon: KeyRound },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function MorePage() {
  return (
    <div>
      <PageHeader title="More" subtitle="All admin sections, grouped." />

      <div className="space-y-8">
        {navSections.map((section) => (
          <section key={section.label} aria-label={section.label}>
            <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {section.label}
            </h2>
            <TableTile>
              {section.items.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center justify-between gap-3 px-5 py-3 min-h-[44px] hover:bg-bg/60 transition-colors"
                >
                  <span className="flex items-center gap-3 text-sm font-medium text-ink">
                    <Icon className="h-4 w-4 text-muted" aria-hidden />
                    {label}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
                </Link>
              ))}
            </TableTile>
          </section>
        ))}

        <section aria-label="Admin">
          <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Admin
          </h2>
          <TableTile>
            {utilityLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center justify-between gap-3 px-5 py-3 min-h-[44px] hover:bg-bg/60 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-ink">
                  <Icon className="h-4 w-4 text-muted" aria-hidden />
                  {label}
                </span>
                <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
              </Link>
            ))}
          </TableTile>
        </section>
      </div>
    </div>
  );
}
