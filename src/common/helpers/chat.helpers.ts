import type { ConversationDto, UiMessage, AttachmentDto } from "@/src/common/interface/chat-interface";

const LINK_REGEX = /(https?:\/\/[^\s]+)/g;

function normalizeAttachment(raw: any): AttachmentDto {
  if (!raw) return {} as AttachmentDto;
  const contentType = raw.contentType || raw.mimeType || raw.content_type || '';
  const inferredType = raw.type ||
    (contentType.startsWith('image/') ? 'image' :
     contentType.startsWith('video/') ? 'video' :
     contentType.startsWith('audio/') ? 'audio' : 'document');
  return {
    id: raw.id,
    key: raw.key || raw.publicId || '',
    type: inferredType,
    name: raw.name || raw.fileName || raw.originalName || 'file',
    size: raw.size || 0,
    contentType,
    thumbnailKey: raw.thumbnailKey,
    url: raw.url || undefined,
    thumbnailUrl: raw.thumbnailUrl || undefined,
    publicId: raw.publicId || raw.key || undefined,
    resourceType: raw.resourceType || undefined,
  };
}

function parseAttachments(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return []; }
  }
  return [];
}

export const uniqAttachments = <T extends Record<string, any>>(items: T[]) => {
  const map = new Map<string, T>();

  for (const item of items) {
    const key =
      item?.key ||
      item?.url ||
      item?.thumbnailUrl ||
      `${item?.name || "file"}-${item?.size || 0}`;

    if (!map.has(String(key))) {
      map.set(String(key), item);
    }
  }

  return Array.from(map.values());
};

export const uniqStrings = (items: string[]) => Array.from(new Set(items));

/**
 * A direct conversation is labelled with the alias the *current* user saved for
 * it (member.nickname). The backend stores that alias on the caller's own member
 * row, so reading the other member's nickname would only show their self-chosen
 * name and make "Đặt biệt danh" look broken.
 */
export const getDirectConversationName = (
  members: any[] | undefined,
  currentUserId: string | null | undefined,
  fallback?: string | null,
) => {
  const list = Array.isArray(members) ? members : [];
  const idOf = (m: any) => m?.userId ?? m?.id ?? m?.user_id;
  const myMember = currentUserId
    ? list.find((m) => idOf(m) === currentUserId)
    : undefined;
  const otherMember = currentUserId
    ? list.find((m) => idOf(m) !== currentUserId)
    : list[0];
  const pick = (...values: Array<string | null | undefined>) =>
    values.map((value) => value?.trim()).find(Boolean) || "";

  return pick(
    myMember?.nickname,
    otherMember?.displayName,
    otherMember?.fullName,
    otherMember?.username,
    otherMember?.nickname,
    fallback,
  ) || "Người dùng";
};

export const extractMediaFromMessage = (message: Partial<UiMessage>) => {
  const attachments = parseAttachments(message?.attachments);
  return attachments.filter(
    (att: any) => att?.type === "image" || att?.type === "video"
  ).map(normalizeAttachment);
};

export const extractFilesFromMessage = (message: Partial<UiMessage>) => {
  const attachments = parseAttachments(message?.attachments);
  return attachments.filter((att: any) => att?.type === "document" || att?.type === "file").map(normalizeAttachment);
};

export const extractLinksFromMessage = (message: Partial<UiMessage>) => {
  const body = message?.body || "";
  return body.match(LINK_REGEX) || [];
};

export const normalizeMessage = (raw: any): UiMessage & {
  clientMessageId?: string | null;
  errorMessage?: string | null;
} => {
  const senderId =
    raw?.senderId ??
    raw?.sender_id ??
    "";

  const messageId =
    raw?.messageId ??
    raw?.message_id ??
    raw?.id ??
    `msg-${Date.now()}-${Math.random()}`;

  const conversationId =
    raw?.conversationId ??
    raw?.conversation_id ??
    "";

  const rawCreatedAt =
    raw?.createdAt ??
    raw?.created_at ??
    raw?.sent_at ??
    Date.now();

  const createdAt =
    typeof rawCreatedAt === "string"
      ? new Date(rawCreatedAt).getTime()
      : Number(rawCreatedAt);

  // Map replyTo object if it exists in the raw data (from API response or optimistic)
  const rawReply = raw?.replyTo;
  const replyTo = rawReply
    ? {
        messageId: rawReply.messageId || rawReply.id || "",
        senderId: rawReply.senderId || rawReply.sender?.id || "",
        senderName:
          rawReply.senderName ||
          rawReply.sender?.displayName ||
          rawReply.sender?.fullName ||
          rawReply.sender?.name ||
          "Người dùng",
        body: rawReply.body || rawReply.content || "",
        attachments: parseAttachments(rawReply.attachments).map(normalizeAttachment),
        isDeleted: Boolean(rawReply.isDeleted),
      }
    : null;

  return {
    messageId: String(messageId),
    clientMessageId: raw?.clientMessageId ?? raw?.client_message_id ?? null,
    conversationId: String(conversationId),
    senderId: String(senderId),
    senderName: raw?.senderName ?? raw?.sender_name ?? raw?.senderName ?? undefined,
    body: raw?.body ?? raw?.content ?? "",
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    attachments: parseAttachments(raw?.attachments).map(normalizeAttachment),
    replyTo,
    replyToMessageId:
      raw?.replyToMessageId ??
      raw?.reply_to_message_id ??
      raw?.reply_to_id ??
      raw?.replyToId ??
      rawReply?.messageId ??
      rawReply?.id ??
      null,
    editedAt: raw?.editedAt ?? raw?.edited_at ?? null,
    deletedAt: raw?.deletedAt ?? raw?.deleted_at ?? null,
    isDeleted: Boolean(raw?.isDeleted ?? raw?.is_deleted ?? false),
    type: raw?.type ?? raw?.messageType ?? ((raw?.contentType ?? raw?.content_type) === "CALL" ? "system" : undefined),
    message_type: raw?.message_type ?? raw?.messageType ?? ((raw?.contentType ?? raw?.content_type) === "CALL" ? "system" : undefined),
    system_event_type: raw?.system_event_type ?? raw?.systemEventType ?? ((raw?.contentType ?? raw?.content_type) === "CALL" ? "CALL_LOG" : undefined),
    metadata: raw?.metadata ?? undefined,
    pending: Boolean(raw?.pending ?? false),
    failed: Boolean(raw?.failed ?? false),
    errorMessage: raw?.errorMessage ?? null,
  };
};

export const sortMessages = (items: UiMessage[]) =>
  [...items].sort((a, b) => Number(a.createdAt) - Number(b.createdAt));

export const dedupeByMessageId = (items: any[]) => {
  const map = new Map<string, any>();

  for (const item of items) {
    const msg = normalizeMessage(item);
    const key = String(msg.messageId);
    map.set(key, {
      ...(map.get(key) || {}),
      ...msg,
    });
  }

  return sortMessages(Array.from(map.values()));
};

export const upsertIncomingMessage = (items: any[], raw: any) => {
  const incoming = normalizeMessage(raw);

  const existedIndex = items.findIndex(
    (msg: any) =>
      msg.messageId === incoming.messageId ||
      (incoming.clientMessageId &&
        msg.clientMessageId === incoming.clientMessageId)
  );

  if (existedIndex === -1) {
    return dedupeByMessageId([...items, incoming]);
  }

  const next = [...items];
  next[existedIndex] = {
    ...next[existedIndex],
    ...incoming,
    pending: false,
    failed: false,
  };

  return dedupeByMessageId(next);
};

export const buildDerivedDataFromMessages = (messages: any[]) => {
  const media: any[] = [];
  const files: any[] = [];
  const links: string[] = [];

  for (const raw of messages) {
    const msg = normalizeMessage(raw);
    if (msg?.isDeleted) continue;

    media.push(...extractMediaFromMessage(msg));
    files.push(...extractFilesFromMessage(msg));
    links.push(...extractLinksFromMessage(msg));
  }

  return {
    media: uniqAttachments(media),
    files: uniqAttachments(files),
    links: uniqStrings(links),
  };
};
