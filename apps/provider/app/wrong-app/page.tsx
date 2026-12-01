import { safeInternalPath } from '@urban-assist/utils';
import { WrongAppForm } from './wrong-app-form';

export const dynamic = 'force-dynamic';

export default async function WrongAppPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] }>;
}) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.redirect) ? sp.redirect[0] : sp.redirect;
  const redirectTo = raw && raw.trim() ? safeInternalPath(raw, '/') : '';

  return (
    <WrongAppForm
      redirectTo={redirectTo}
      description="This account belongs to another Urban Assist portal. Signing out so you can sign in with your provider number."
    />
  );
}
