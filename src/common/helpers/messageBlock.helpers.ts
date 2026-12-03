import type { ConversationDto } from "../interface/chat-interface";

export function isDirectConversationBlocked(
  conversation: Pick<ConversationDto, "type" | "members"> | undefined,
  currentUserId: string | null,
  blockedUsers: ReadonlyArray<{ id: string }>
): boolean {
  if (conversation?.type?.toUpperCase() !== "DIRECT" || !currentUserId) return false;
  return (conversation.members || []).some(member =>
    member.userId !== currentUserId && blockedUsers.some(user => user.id === member.userId)
  );
}
