export function canReadConversation(
  conversationId: string,
  viewingConversationId: string | null,
  visibility: string,
  focused: boolean,
) {
  return conversationId === viewingConversationId && visibility === "visible" && focused;
}

export function isUnreadMessage(
  message: { senderId: string; createdAt: number; pending?: boolean; failed?: boolean; type?: string; message_type?: string; system_event_type?: string; metadata?: Record<string, unknown> },
  currentUserId: string,
  readAt = 0,
) {
  if (message.pending || message.failed || message.senderId === currentUserId || message.createdAt <= readAt) return false;
  const isSystem = message.type === "system" || message.message_type === "system";
  return !isSystem || ["POLL_VOTED", "POLL_VOTE_CHANGED", "POLL_VOTE_WITHDRAWN"].includes(message.system_event_type || "")
    || (message.system_event_type === "CALL_LOG" && message.metadata?.isGroup === false);
}

export function messageDeliveryStatus(
  message: { pending?: boolean; failed?: boolean; createdAt: number },
  currentUserId: string,
  receipts: Record<string, number> = {},
): "sending" | "failed" | "sent" | "read" {
  if (message.failed) return "failed";
  if (message.pending) return "sending";
  return Object.entries(receipts).some(([userId, readAt]) =>
    userId !== currentUserId && readAt >= message.createdAt
  ) ? "read" : "sent";
}

export function messageReaders<T extends { userId: string }>(
  message: { pending?: boolean; failed?: boolean; createdAt: number },
  currentUserId: string,
  members: T[],
  receipts: Record<string, number> = {},
): T[] {
  if (message.pending || message.failed) return [];
  return members.filter((member) => member.userId !== currentUserId && receipts[member.userId] >= message.createdAt);
}

export function unreadCountAfterRefresh(
  conversation: { unreadCount?: number; lastMessageAt?: string | number | null; lastMessage?: { createdAt?: string | number | null } | null },
  readAt?: number,
  knownMessageCreatedAt?: number,
) {
  const lastMessageAt = knownMessageCreatedAt ?? conversation.lastMessage?.createdAt ?? conversation.lastMessageAt;
  if (!readAt || !lastMessageAt) return conversation.unreadCount ?? 0;
  const timestamp = new Date(lastMessageAt).getTime();
  // The sidebar API stores times to the second. Use the loaded message time
  // when available so a later vote in that same second is not marked read.
  const covered = typeof lastMessageAt === "number" ? timestamp <= readAt
    : Math.floor(timestamp / 1000) < Math.floor(readAt / 1000);
  return covered ? 0 : conversation.unreadCount ?? 0;
}
