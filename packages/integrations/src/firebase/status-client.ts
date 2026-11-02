'use client';

import {
  collection,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { BookingStatusEvent, BookingStatusEventInput } from '@urban-assist/types';
import { authenticateFirebase } from './client-app';

type FirestoreStatusEvent = Omit<BookingStatusEvent, 'id' | 'occurred_at'> & {
  occurred_at?: { toDate?: () => Date } | null;
};

function normalizeEvent(id: string, data: FirestoreStatusEvent): BookingStatusEvent {
  return {
    ...(data as BookingStatusEventInput),
    id,
    occurred_at: data.occurred_at?.toDate?.()?.toISOString() ?? new Date(0).toISOString(),
  };
}

export async function subscribeToBookingStatus(options: {
  bookingId: string;
  customToken: string;
  participant: 'customer_id' | 'provider_id';
  onEvents: (events: BookingStatusEvent[]) => void;
  /** Listener terminated (e.g. expired auth, permission-denied). Network blips do not fire this: the SDK reconnects on its own. */
  onError?: (error: Error) => void;
}): Promise<Unsubscribe> {
  const { app, uid } = await authenticateFirebase(options.customToken);
  const db = getFirestore(app);
  // The booking_id filter looks redundant (the path already scopes the
  // subcollection) but the security rule checks resource.data.booking_id, and
  // Firestore only grants a query when its filters prove every rule condition —
  // without it the listener fails with permission-denied.
  const statusQuery = query(
    collection(db, 'bookings', options.bookingId, 'status_stream'),
    where('booking_id', '==', options.bookingId),
    where(options.participant, '==', uid),
    orderBy('occurred_at', 'asc'),
  );
  return onSnapshot(statusQuery, (snapshot) => {
    options.onEvents(snapshot.docs.map((doc) => normalizeEvent(doc.id, doc.data() as FirestoreStatusEvent)));
  }, (error) => options.onError?.(error));
}
