import { Timestamp, getFirestore, type Query } from 'firebase-admin/firestore';
import { getFirebaseAdminApp } from './status-admin';

/**
 * Delete Firestore realtime docs older than `olderThanDays`.
 *
 * Firestore here is only a live mirror — Supabase keeps every status change and
 * message permanently — so old docs are pure cost against the Spark plan's 1 GiB
 * storage and slow every listener's first read. Age-based on the doc's own timestamp.
 *
 * `maxDeletes` keeps one run well inside the 20k/day free delete quota.
 * status_stream is a subcollection, so it is queried as a collection group; that needs
 * the COLLECTION_GROUP index on occurred_at declared in infra/firebase/firestore.indexes.json.
 */
export async function pruneFirestoreRealtime(
  olderThanDays = 30,
  maxDeletes = 5000,
): Promise<{ statusEvents: number; chatMessages: number } | null> {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  const db = getFirestore(app);
  const cutoff = new Date(Date.now() - olderThanDays * 86_400_000);

  const statusEvents = await deleteAll(
    db.collectionGroup('status_stream').where('occurred_at', '<', Timestamp.fromDate(cutoff)),
    maxDeletes,
  );
  // chat created_at is the ISO string copied from Supabase; ISO strings sort by time.
  const chatMessages = await deleteAll(
    db.collection('chat_messages').where('created_at', '<', cutoff.toISOString()),
    maxDeletes - statusEvents,
  );
  return { statusEvents, chatMessages };
}

async function deleteAll(q: Query, budget: number): Promise<number> {
  let deleted = 0;
  while (deleted < budget) {
    const snap = await q.limit(Math.min(400, budget - deleted)).get();
    if (snap.empty) break;
    const batch = snap.docs[0].ref.firestore.batch();
    for (const doc of snap.docs) batch.delete(doc.ref);
    await batch.commit();
    deleted += snap.size;
  }
  return deleted;
}
