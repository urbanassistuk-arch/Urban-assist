/**
 * Client-side chat thread helpers: message merging for the realtime panes and
 * the pending/skeleton render decision.
 *
 * Lives in its own dependency-free module because 'use client' components import
 * it (customer messages-client, booking-detail, provider job page). Importing
 * via `@urban-assist/domain/messages` would pull message-service, which pulls
 * firebase-admin and breaks client bundles on grpc's node builtins — the same
 * constraint that forced job-status.ts to be standalone. Import via
 * `@urban-assist/domain/chat-thread` instead.
 */
import type { ChatMessage } from '@urban-assist/types';

export type DisplayMessage = Pick<
  ChatMessage,
  'id' | 'booking_id' | 'sender_id' | 'content' | 'created_at'
>;

/**
 * Merge an incoming set of messages into the current list: dedupe by id
 * (incoming wins — it is the fresher snapshot) and return the union sorted by
 * created_at ascending.
 *
 * Previously copied into three chat panes, so a fix to one (e.g. preserving
 * history while a realtime snapshot resolves) silently missed the others.
 */
export function mergeMessages(
  current: DisplayMessage[],
  incoming: DisplayMessage[],
): DisplayMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return Array.from(byId.values()).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/**
 * Whether a chat pane should render its loading skeleton instead of content.
 *
 * True only while a thread fetch is pending AND nothing has arrived yet. A
 * thread whose messages are already in history must never flash a skeleton over
 * real content, and a resolved fetch with no messages shows the empty state —
 * so `pending && messages.length === 0` is the rule, never `pending` alone.
 */
export function shouldShowThreadSkeleton(
  pending: boolean,
  messages: readonly DisplayMessage[],
): boolean {
  return pending && messages.length === 0;
}
