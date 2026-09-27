// One resolver for links that point customers at the customer app, so the
// admin UI and the customer email can never disagree about the host.
// CUSTOMER_APP_URL wins (server-only), NEXT_PUBLIC_ as the fallback, then a
// sane default per environment. A localhost link in a production email is the
// failure this guards against.
export function customerAppUrl(path = ''): string {
  const base =
    process.env.CUSTOMER_APP_URL ||
    process.env.NEXT_PUBLIC_CUSTOMER_APP_URL ||
    (process.env.NODE_ENV === 'production' ? 'https://urbanassist.co.uk' : 'http://localhost:3000');
  return `${base.replace(/\/+$/, '')}${path}`;
}
