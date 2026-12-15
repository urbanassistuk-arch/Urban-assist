'use client';
import { Button } from '@urban-assist/ui';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { signOutFirebase } from '@urban-assist/integrations/firebase/client-app';
import { useRouter } from 'next/navigation';

export function LogoutButton() {
  const router = useRouter();
  return (
    <Button
      variant="outline"
      onClick={async () => {
        await signOutFirebase(); await supabase().auth.signOut();
        router.replace('/login');
      }}
    >
      Sign out
    </Button>
  );
}

