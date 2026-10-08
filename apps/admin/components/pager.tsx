import Link from 'next/link';

const linkClass =
  'inline-flex min-h-[40px] items-center rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink transition-colors hover:bg-bg';
const disabledClass =
  'inline-flex min-h-[40px] cursor-not-allowed items-center rounded-xl border border-hairline px-4 py-2 text-sm text-muted opacity-50';
const activeSizeClass =
  'inline-flex min-h-[40px] items-center rounded-xl border border-ink bg-ink px-4 py-2 text-sm text-bg';

export function Pager(props: {
  page: number;
  pageCount: number;
  pageSize: number;
  count: number;
  href: (overrides: { page?: number; limit?: number }) => string;
}) {
  const { page, pageCount, pageSize, href } = props;
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        {page <= 1 ? (
          <span aria-disabled="true" className={disabledClass}>
            Previous
          </span>
        ) : (
          <Link href={href({ page: page - 1 })} className={linkClass}>
            Previous
          </Link>
        )}
        <span aria-live="polite" className="px-2 text-sm text-muted">
          Page {page} of {pageCount}
        </span>
        {page >= pageCount ? (
          <span aria-disabled="true" className={disabledClass}>
            Next
          </span>
        ) : (
          <Link href={href({ page: page + 1 })} className={linkClass}>
            Next
          </Link>
        )}
      </div>
      <div className="flex items-center gap-2" role="group" aria-label="Page size">
        {[25, 50, 100].map((size) =>
          size === pageSize ? (
            <span key={size} aria-current="true" className={activeSizeClass}>
              {size}
            </span>
          ) : (
            <Link key={size} href={href({ page: 1, limit: size })} className={linkClass}>
              {size}
            </Link>
          ),
        )}
      </div>
    </nav>
  );
}
