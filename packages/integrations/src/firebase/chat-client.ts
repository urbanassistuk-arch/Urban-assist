'use client';

import {
  collection,
  getFirestore,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { ChatMessage } from '@urban-assist/types';
import { authenticateFirebase } from './client-app';

/** Messages the live Firestore listener reads per subscribe (older ones come from Supabase). */
export const CHAT_TAIL = 50;

export async function subscribeToBookingChat(options: {
  bookingId: string;
  customToken: string;
  participant: 'customer_id' | 'provider_id';
  onMessages: (messages: ChatMessage[]) => void;
  /** Listener terminated (e.g. expired auth, permission-denied). Network blips do not fire this: the SDK reconnects on its own. */
  onError?: (error: Error) => void;
}): Promise<Unsubscribe> {
  const { app, uid } = await authenticateFirebase(options.customToken);
  const messagesQuery = query(
    collection(getFirestore(app), 'chat_messages'),
    where('booking_id', '==', options.bookingId),
    where(options.participant, '==', uid),
    orderBy('created_at', 'asc'),
    // Free-tier quota: every subscribe reads the whole result set. Callers merge this
    // with the full history they already load from Supabase (the system of record), so
    // only the live tail needs to come from Firestore.
    limitToLast(CHAT_TAIL),
  );
  return onSnapshot(messagesQuery, (snapshot) => {
    options.onMessages(snapshot.docs.map((doc) => doc.data() as ChatMessage));
  }, (error) => options.onError?.(error));
}
