import Link from 'next/link';
import { Flame } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import type { ServiceItem } from '../../lib/services-data';
import { SubcategoryIcon } from '../subcategory-icon';

interface ServiceCardProps {
  service: ServiceItem;
  categorySlug: string;
  subcategorySlug?: string;
  /** Icon name to render (usually the parent subcategory's icon). */
  icon?: string;
}

export function ServiceCard({ service, categorySlug, subcategorySlug, icon }: ServiceCardProps) {
  const href = subcategorySlug
    ? `/services/${categorySlug}/${subcategorySlug}/${service.slug}`
    : `/services/${categorySlug}/${service.slug}`;
  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero"
    >
      <div className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden bg-surface-sunk">
        <SubcategoryIcon
          serviceSlug={service.slug}
          subSlug={subcategorySlug}
          fallbackIcon={service.icon ?? icon ?? 'sparkles'}
          imgClassName="h-full w-full object-cover"
          iconClassName="h-12 w-12 text-accent-deep"
        />
      </div>

      <div className="flex flex-col flex-1 p-4">
        <h3 className="line-clamp-1 text-[13px] font-extrabold leading-tight text-ink group-hover:text-accent-deep">
          {service.name}
        </h3>
        <p className="mt-1 line-clamp-1 text-[11px] leading-snug text-muted">
          {service.description}
        </p>

        {/* flex-wrap + nowrap price: at two columns on a 390px screen the badge
            crowds the price and "From £30.00" used to break across two lines.
            The price stays whole; the badge drops beneath it instead. */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
          <span className="whitespace-nowrap font-mono-utility text-[12px] font-extrabold tabular-nums text-ink">
            From {pence(service.minPricePence)}
          </span>
          {service.isPopular ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-accent/10 px-2 py-1 text-[11px] font-extrabold uppercase text-accent-deep-hover">
              <Flame className="h-3 w-3" aria-hidden="true" />
              Popular
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
