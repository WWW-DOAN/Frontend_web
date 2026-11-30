export function canReadConversation(
  conversationId: string,
  viewingConversationId: string | null,
  visibility: string,
  focused: boolean,
) {
  return conversationId === viewingConversationId && visibility === "visible" && focused;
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
) {
  const lastMessageAt = conversation.lastMessage?.createdAt ?? conversation.lastMessageAt;
  return readAt && lastMessageAt && new Date(lastMessageAt).getTime() <= readAt ? 0 : conversation.unreadCount ?? 0;
}
