import { EmptyState, LinkButton } from '@urban-assist/ui';

// Next resolves metadata from the not-found module when it renders a 404, so
// the tab no longer reads as the site default title.
export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="grid min-h-[60vh] place-items-center px-6">
      {/* The empty state IS this page, so its title has to be the h1 —
          otherwise /404 ships with no heading at all. */}
      <EmptyState
        art="not-found"
        as="h1"
        title="Page not found"
        description="The page you're looking for doesn't exist or has moved."
        action={
          <div className="flex gap-2">
            <LinkButton href="/">Back to home</LinkButton>
            <LinkButton href="/services" variant="outline">Browse services</LinkButton>
          </div>
        }
      />
    </main>
  );
}
