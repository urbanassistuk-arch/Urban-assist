import { createServiceRole } from '@urban-assist/db/server';

const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function randomCode(): string {
  let code = 'URBAN-';
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export async function getOrCreateReferralCode(ownerId: string): Promise<string> {
  const admin = createServiceRole();
  const { data: existing } = await admin
    .from('referrals')
    .select('code')
    .eq('owner_id', ownerId)
    .limit(1);

  if (existing?.[0]?.code) return existing[0].code;

  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await admin
      .from('referrals')
      .insert({ owner_id: ownerId, code: randomCode() })
      .select('code')
      .single();
    if (!error && data?.code) return data.code;
  }

  throw new Error('could_not_create_code');
}
