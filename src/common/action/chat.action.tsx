import { buildDerivedDataFromMessages, dedupeByMessageId, extractFilesFromMessage, extractLinksFromMessage, extractMediaFromMessage, normalizeMessage, uniqAttachments, uniqStrings, upsertIncomingMessage } from "../helpers/chat.helpers";
import { buildChatAttachmentsPayload } from "../helpers/chatAttachment.helpers";
import { cleanMessageBody, HIDDEN_BODY } from "../helpers/cleanBodyMedia";
import { sortConversations } from "../helpers/sortConservation";
import { ConversationDto, ConversationLastMessageDto, ReactionDto, UiMessage } from "../interface/chat-interface";
import { ChatAttachmentPayload, IUploadedMedia } from "../interface/media-interface";
import { chatService } from "../service/chat-service";
import { connectSocket, disconnectSocket, getSocket, sendSocketMessage, subscribeToConversation, unsubscribeFromConversation } from "../socket/socket";
import { initCallUser } from "./call.action";
import { useAuthStore } from "../store/useAuthStore";
import { useChatStore } from "../store/useChatStore";
import { usePresenceStore } from "../store/usePresenceStore";
import { useFriendStore } from "../store/useFriendStore";
import http from "../api/http";
import { toast } from "react-toastify";
import { canReadConversation, isUnreadMessage } from "../helpers/readState";
import { buildSystemMessageText } from "../helpers/systemMessage.helpers";
import { v4 as uuidv4 } from "uuid";
import { isDirectConversationBlocked } from "../helpers/messageBlock.helpers";

const lastReadMessages = new Map<string, string>();

export const markVisibleConversationRead = async (conversationId: string) => {
  const state = useChatStore.getState();
  const readerId = state.currentUserId;
  if (!readerId) return;
  if (!canReadConversation(conversationId, state.viewingConversationId, document.visibilityState, document.hasFocus())) return;
  const messages = state.messagesByConversation[conversationId] || [];
  const latest = [...messages].reverse().find((message) => !message.pending && !message.failed);
  if (!latest || lastReadMessages.get(conversationId) === latest.messageId) return;
  lastReadMessages.set(conversationId, latest.messageId);
  try {
    const res = await chatService.markConversationAsRead(conversationId, latest.messageId);
    if (!res.ok) throw new Error("Could not mark conversation as read");
    if (useChatStore.getState().currentUserId !== readerId) return;
    const readAt = Number(res.payload.readAt) || latest.createdAt;
    useChatStore.setState((current) => ({
      readReceiptsByConversation: { ...current.readReceiptsByConversation, [conversationId]: {
        ...current.readReceiptsByConversation[conversationId],
        [readerId]: Math.max(readAt, current.readReceiptsByConversation[conversationId]?.[readerId] || 0),
      } },
      listConversation: current.listConversation.map((conversation) => conversation.id === conversationId
        ? { ...conversation, unreadCount: (current.messagesByConversation[conversationId] || []).filter((message) =>
            isUnreadMessage(message, readerId, Math.max(readAt, current.readReceiptsByConversation[conversationId]?.[readerId] || 0))
          ).length }
        : conversation),
    }));
    sendSocketMessage("/app/message.read", { conversation_id: conversationId, message_id: latest.messageId, read_at: readAt });
  } catch {
    if (lastReadMessages.get(conversationId) === latest.messageId) lastReadMessages.delete(conversationId);
  }
};

const handleReadReceipt = (event: CustomEvent) => {
  const data = event.detail;
  const conversationId = data.conversationId ?? data.conversation_id;
  const userId = data.userId ?? data.user_id;
  const messageId = data.messageId ?? data.message_id;
  const state = useChatStore.getState();
  const message = state.messagesByConversation[conversationId]?.find((item) => item.messageId === messageId);
  const readAt = Math.max(Number(data.readAt ?? data.read_at) || message?.createdAt || 0,
    state.readReceiptsByConversation[conversationId]?.[userId] || 0);
  if (!readAt || !userId || !conversationId) return;
  useChatStore.setState((current) => ({
    listConversation: userId === current.currentUserId ? current.listConversation.map((conversation) => conversation.id === conversationId
      ? { ...conversation, unreadCount: (current.messagesByConversation[conversationId] || []).filter((item) =>
          isUnreadMessage(item, userId, readAt)).length }
      : conversation) : current.listConversation,
    readReceiptsByConversation: {
    ...current.readReceiptsByConversation,
    [conversationId]: { ...current.readReceiptsByConversation[conversationId],
      [userId]: readAt },
  } }));
};

// Registry for window event listeners so cleanupChat can remove them
const _windowListeners: Array<{ event: string; handler: any }> = [];
let _visibilityHandler: (() => void) | null = null;

const _registerWindowListener = (event: string, handler: any) => {
  _windowListeners.push({ event, handler });
  window.addEventListener(event, handler);
};

const _removeAllWindowListeners = () => {
  for (const { event, handler } of _windowListeners) {
    window.removeEventListener(event, handler);
  }
  _windowListeners.length = 0;
  if (_visibilityHandler && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", _visibilityHandler);
    _visibilityHandler = null;
  }
};

let _syncListTimer: ReturnType<typeof setTimeout> | null = null;
const _scheduleListSync = () => {
  if (_syncListTimer) clearTimeout(_syncListTimer);
  _syncListTimer = setTimeout(() => {
    _syncListTimer = null;
    fetchListConversation({ page: 1, limit: 20 });
  }, 500);
};

let _presenceSyncTimer: any = null;

export const syncOnlineUsers = async () => {
  try {
    const res = await http.get<{ success: boolean; data: string[] }>("/api/presence/online");
    if (res?.ok && Array.isArray(res.payload?.data)) {
      const currentUserId = useChatStore.getState().currentUserId;
      const onlineSet = new Set(res.payload.data);
      if (currentUserId && getSocket()?.connected) {
        onlineSet.add(currentUserId);
      }
      useChatStore.getState().setOnlineUserIds(Array.from(onlineSet));
    }
  } catch (err) {
    console.error("[syncOnlineUsers] failed:", err);
  }
};

const MESSAGE_SEND_WINDOW_MS = 5 * 1000;
const MESSAGE_SEND_MAX = 3;
const messageSendTimestamps: number[] = [];

const canSendMessageNow = () => {
  const now = Date.now();
  while (messageSendTimestamps.length > 0 && now - messageSendTimestamps[0] > MESSAGE_SEND_WINDOW_MS) {
    messageSendTimestamps.shift();
  }

  if (messageSendTimestamps.length >= MESSAGE_SEND_MAX) {
    return false;
  }

  messageSendTimestamps.push(now);
  return true;
};

export const rebuildConversationDerivedData = (conversationId: string) => {
  const state = useChatStore.getState();
  const messages = state.messagesByConversation[conversationId] || [];
  const derived = buildDerivedDataFromMessages(messages);

  state.setMediaByConversation(conversationId, derived.media);
  state.setFilesByConversation(conversationId, derived.files);
  state.setLinksByConversation(conversationId, derived.links);
};

export const appendMessageDerivedData = (message: any) => {
  const state = useChatStore.getState();
  const msg = normalizeMessage(message);
  const conversationId = msg.conversationId;

  if (!conversationId || msg.isDeleted) return;

  const nextMedia = extractMediaFromMessage(msg);
  const nextFiles = extractFilesFromMessage(msg);
  const nextLinks = extractLinksFromMessage(msg);

  state.setMediaByConversation(
    conversationId,
    uniqAttachments([
      ...(state.mediaByConversation[conversationId] || []),
      ...nextMedia,
    ])
  );

  state.setFilesByConversation(
    conversationId,
    uniqAttachments([
      ...(state.filesByConversation[conversationId] || []),
      ...nextFiles,
    ])
  );

  state.setLinksByConversation(
    conversationId,
    uniqStrings([
      ...(state.linksByConversation[conversationId] || []),
      ...nextLinks,
    ])
  );
};
const applyDeletedMessage = (
  messages: UiMessage[],
  messageId: string,
  deletedAt: number
): UiMessage[] => {
  return messages.map((msg): UiMessage => {
    const isTargetMessage = msg.messageId === messageId;
    const replyTo = msg.replyTo;
    const isReplyToTarget = replyTo?.messageId === messageId;

    if (!isTargetMessage && !isReplyToTarget) return msg;

    return {
      ...msg,

      ...(isTargetMessage
        ? {
          body: "",
          isDeleted: true,
          deletedAt,
          attachments: [],
          pending: false,
          failed: false,
        }
        : {}),

      ...(replyTo && isReplyToTarget
        ? {
          replyTo: {
            ...replyTo,
            messageId: replyTo.messageId,
            senderId: replyTo.senderId,
            body: "",
            attachments: [],
            isDeleted: true,
          },
        }
        : {}),
    };
  });
};

const patchConversationPreviewWhenDeleted = (
  conversations: ConversationDto[],
  conversationId: string,
  messageId: string
): ConversationDto[] => {
  return conversations.map((cvs) => {
    if (cvs.id !== conversationId) return cvs;

    const lastMessage = cvs.lastMessage;
    if (!lastMessage || lastMessage.id !== messageId) return cvs;

    return {
      ...cvs,
      lastMessage: {
        ...lastMessage,
        content: "Tin nhắn đã được thu hồi",
      },
      lastMessageAt: Date.now(),
    };
  });
};
export const clearConversationDerivedData = (conversationId: string) => {
  const state = useChatStore.getState();
  state.setMediaByConversation(conversationId, []);
  state.setFilesByConversation(conversationId, []);
  state.setLinksByConversation(conversationId, []);
};

export const fetchListConversation = async (params: { page?: number; limit?: number } = {}) => {
  const state = useChatStore.getState();

  state.setConversationLoading(true);
  state.setError(null);

  try {
    const res = await chatService.fetchListConversations({
      limit: params.limit ?? 10,
      offset: params.page ? (params.page - 1) * (params.limit ?? 10) : 0,
    } as any);

    const payload = res?.payload as any;
    // Backend returns { data: [], meta: {} }
    const items = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.conversations)
        ? payload.conversations
        : [];
    const meta = payload?.meta ?? null;

    state.setListConversation(sortConversations(items));
    state.setConversationMeta(meta);
    state.setConversationLoading(false);
    state.setConversationFetched(true);
  } catch (err: any) {
    state.setListConversation([]);
    state.setConversationMeta(null);
    state.setConversationLoading(false);
    state.setConversationFetched(true);
    state.setError(err?.message || "Không lấy được danh sách cuộc trò chuyện");
  }
};
const hydrateReplyMessages = (messages: UiMessage[]): UiMessage[] => {
  const messageMap = new Map(messages.map((msg) => [msg.messageId, msg]));

  return messages.map((msg) => {
    if (msg.replyTo || !msg.replyToMessageId) return msg;

    const repliedMessage = messageMap.get(msg.replyToMessageId);
    if (!repliedMessage) return msg;

    return {
      ...msg,
      replyTo: {
        messageId: repliedMessage.messageId,
        senderId: repliedMessage.senderId,
        senderName: repliedMessage.senderName || "Người dùng",
        body: repliedMessage.body ?? "",
        attachments: repliedMessage.attachments ?? [],
        isDeleted: Boolean(repliedMessage.isDeleted),
      },
    };
  });
};
export const initChat = (accessToken: string, currentUserId: string) => {
  if (!accessToken || !currentUserId) return;

  initCallUser();
  const state = useChatStore.getState();
  if (state.currentUserId !== currentUserId) {
    state.setCurrentUserId(currentUserId);
  }
  const socket = connectSocket(accessToken, currentUserId);

  // Event cleanup is handled by window.removeEventListener in cleanupChat

  const handleDeletedMessage = (raw: any) => {
    const messageId = raw?.message_id ?? raw?.messageId;
    const conversationId = raw?.conversation_id ?? raw?.conversationId;
    const deletedAt = raw?.deleted_at ?? raw?.deletedAt ?? Date.now();

    if (!messageId || !conversationId) return;

    const state = useChatStore.getState();

    useChatStore.setState((prev) => {
      const messages = prev.messagesByConversation[conversationId] || [];
      return {
        messagesByConversation: {
          ...prev.messagesByConversation,
          [conversationId]: applyDeletedMessage(messages, messageId, deletedAt),
        },
        listConversation: patchConversationPreviewWhenDeleted(
          prev.listConversation,
          conversationId,
          messageId,
        ),
      };
    });

    if (state.isMessagePinned(conversationId, messageId)) {
      state.removePinnedMessage(conversationId, messageId);
    }
  };

  const handleSystemMessage = (raw: any) => {
    console.log("[chat:system-message raw full]", raw);
    console.log("[chat:system-message raw json]", JSON.stringify(raw, null, 2));

    const conversationId = raw?.conversation_id ?? raw?.conversationId;
    const messageId = raw?.message_id ?? raw?.messageId;

    if (!conversationId || !messageId) {
      console.log("[chat:system-message] missing ids", raw);
      return;
    }

    const rawEventType = raw?.system_event_type ?? raw?.systemEventType;
    const isPollActivity = ["POLL_VOTED", "POLL_VOTE_CHANGED", "POLL_VOTE_WITHDRAWN"].includes(rawEventType);
    if (rawEventType === "POLL_CREATED" || rawEventType === "POLL_UPDATED" || isPollActivity) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("chat:poll-updated", {
            detail: {
              conversationId,
              pollId: raw?.metadata?.poll_id,
              action: raw?.metadata?.action,
            },
          })
        );
      }
      if (!isPollActivity) return;
    }

    const systemMessage: UiMessage = {
      messageId,
      conversationId,
      senderId: raw?.sender_id ?? raw?.senderId ?? "SYSTEM",
      body: raw?.body ?? "",
      createdAt: normalizeMessage(raw).createdAt,
      attachments: [],
      type: "system",
      message_type: raw?.message_type ?? raw?.messageType ?? "system",
      system_event_type: raw?.system_event_type ?? raw?.systemEventType,
      metadata: raw?.metadata ?? undefined,
      replyTo: null,
      replyToMessageId: null,
      isDeleted: false,
      pending: false,
      failed: false,
    };
    if (isPollActivity) systemMessage.body = buildSystemMessageText(systemMessage);

    console.log("[chat:system-message mapped]", systemMessage);

    useChatStore.setState((state) => {
      const currentMessages =
        state.messagesByConversation[conversationId] || [];

      const nextMessages = upsertIncomingMessage(currentMessages, systemMessage);
      console.log("[systemMessage before upsert]", systemMessage);
      console.log(
        "[systemMessage after upsert]",
        nextMessages.find((m) => m.messageId === systemMessage.messageId)
      );
      let nextConversations = state.listConversation.some(
        (cvs) => cvs.id === conversationId
      )
        ? moveConversationToTopWithLastMessage(
          state.listConversation,
          conversationId,
          systemMessage
        )
        : state.listConversation;

      if (isPollActivity) {
        const alreadyReceived = currentMessages.some(message => message.messageId === messageId)
          || state.listConversation.some(conversation => conversation.id === conversationId && conversation.lastMessage?.id === messageId);
        const readAt = state.readReceiptsByConversation[conversationId]?.[state.currentUserId || ""] || 0;
        if (!alreadyReceived && isUnreadMessage(systemMessage, state.currentUserId || "", readAt)) {
          nextConversations = nextConversations.map(conversation => conversation.id === conversationId
            ? { ...conversation, unreadCount: (conversation.unreadCount || 0) + 1 } : conversation);
        }
      }

      return {
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: nextMessages,
        },
        listConversation: nextConversations,
      };
    });

    const st = useChatStore.getState();
    const currentUserId = st.currentUserId;
    const eventType = systemMessage.system_event_type;

    switch (eventType) {
      case 'MEMBER_ADDED':
      case 'ROLE_CHANGED':
      case 'OWNER_TRANSFERRED':
      case 'CONVERSATION_UPDATED':
        st.fetchConversationDetail(conversationId, true);
        break;
      case 'MEMBER_REMOVED': {
        const removedUserId = systemMessage.metadata?.removed_user_id as string | undefined;
        if (removedUserId && removedUserId === currentUserId) {
          st.removeConversationLocally(conversationId);
        } else {
          st.fetchConversationDetail(conversationId, true);
        }
        break;
      }
      case 'MEMBER_LEFT': {
        const leftUserId = systemMessage.metadata?.user_id as string | undefined;
        if (leftUserId && leftUserId === currentUserId) {
          st.removeConversationLocally(conversationId);
        } else {
          st.fetchConversationDetail(conversationId, true);
        }
        break;
      }
      case 'GROUP_DISBANDED':
        st.removeConversationLocally(conversationId);
        break;
      case 'GROUP_SETTINGS_UPDATED': {
        const nextSettings = (systemMessage.metadata as any)?.settings;
        if (nextSettings) {
          useChatStore.setState((state) => {
            const detail = state.conversationDetailById[conversationId];
            return {
              listConversation: state.listConversation.map((cvs) =>
                cvs.id === conversationId ? { ...cvs, settings: nextSettings } : cvs
              ),
              conversationDetailById: detail
                ? {
                  ...state.conversationDetailById,
                  [conversationId]: { ...detail, settings: nextSettings },
                }
                : state.conversationDetailById,
            };
          });
        }
        st.fetchConversationDetail(conversationId, true);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('chat:group-settings-updated', {
              detail: { conversationId, settings: nextSettings },
            })
          );
        }
        break;
      }
      case 'JOIN_REQUEST_CREATED':
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('chat:join-request-created', {
              detail: { conversationId },
            })
          );
        }
        break;
    }

    fetchListConversation({ page: 1, limit: 20 });
  };

  const handlePinnedMessage = async (raw: any) => {
    const conversationId = raw?.conversation_id ?? raw?.conversationId;
    const messageId = raw?.message_id ?? raw?.messageId;
    const pinnedAt = raw?.pinned_at ?? raw?.pinnedAt ?? Date.now();

    if (!conversationId || !messageId) return;

    const state = useChatStore.getState();

    // Update message in local state if loaded
    const messages = state.messagesByConversation[conversationId] || [];
    const messageExists = messages.some((msg) => msg.messageId === messageId);

    if (messageExists) {
      state.addPinnedMessage(conversationId, messageId);
      state.updateMessage(conversationId, messageId, {
        isPinned: true,
        pinnedAt,
      });
    } else {
      // Message not in local cache — refresh pinned list from server
      await fetchPinnedMessages(conversationId);
    }
  };

  const handleUnpinnedMessage = async (raw: any) => {
    const conversationId = raw?.conversation_id ?? raw?.conversationId;
    const messageId = raw?.message_id ?? raw?.messageId;

    if (!conversationId || !messageId) return;

    const state = useChatStore.getState();
    const messages = state.messagesByConversation[conversationId] || [];
    const messageExists = messages.some((msg) => msg.messageId === messageId);

    state.removePinnedMessage(conversationId, messageId);

    if (messageExists) {
      state.updateMessage(conversationId, messageId, {
        isPinned: false,
        pinnedAt: undefined,
      });
    } else {
      await fetchPinnedMessages(conversationId);
    }
  };

  const handleWindowPinnedMessage = (event: any) => {
    handlePinnedMessage(event.detail);
  };

  const handleWindowUnpinnedMessage = (event: any) => {
    handleUnpinnedMessage(event.detail);
  };

  const handleWindowSystemMessage = (event: any) => {
    handleSystemMessage(event.detail);
  };

  const handleConversationCreated = (event: any) => {
    const data = event.detail;
    const conversationId = data?.conversation_id ?? data?.conversationId;
    const memberIds = data?.member_ids ?? data?.memberIds;
    const currentUserId = useChatStore.getState().currentUserId;
    console.log("[conversation:created CALLED]", { conversationId, memberIds, currentUserId, data });
    if (!conversationId) return;
    if (memberIds && Array.isArray(memberIds) && !memberIds.includes(currentUserId)) return;
    console.log("[conversation:created] New conversation notification:", conversationId);
    fetchListConversation({ page: 1, limit: 20 });
  };

  const handleConversationRemoved = (event: any) => {
    const data = event.detail;
    const conversationId = data?.conversation_id ?? data?.conversationId;
    if (!conversationId) return;
    console.log("[conversation:removed] Conversation removed notification:", conversationId, data);
    unsubscribeFromConversation(conversationId);
    useChatStore.getState().removeConversationLocally(conversationId);
  };

  // Removed legacy socket.on calls because stompClient does not support them.
  // Window event listeners below (chat:new, presence:update, etc.) should handle events now.

  // Remove any previously registered listeners (including closures from an earlier initChat call)
  _removeAllWindowListeners();

  // Add event listeners for STOMP events dispatched from socket.ts
  _registerWindowListener('chat:new', handleWindowIncomingMessage);
  _registerWindowListener('message:read', handleReadReceipt);
  _registerWindowListener('presence:update', handlePresenceUpdate);
  _registerWindowListener('user:updated', handleWindowUserUpdated);
  _registerWindowListener('socket:connect', handleSocketConnect);
  _registerWindowListener('socket:error', handleSocketError);
  _registerWindowListener('socket:disconnect', handleSocketDisconnect);
  _registerWindowListener('chat:deleted', handleWindowDeletedMessage);
  _registerWindowListener('chat:pinned', handleWindowPinnedMessage);
  _registerWindowListener('chat:unpinned', handleWindowUnpinnedMessage);
  _registerWindowListener('chat:system-message', handleWindowSystemMessage);
  _registerWindowListener('chat:reaction', handleWindowReactionEvent);
  _registerWindowListener('conversation:created', handleConversationCreated);
  _registerWindowListener('conversation:removed', handleConversationRemoved);
  _registerWindowListener('chat:typing', handleWindowTyping);
  _registerWindowListener('chat:stop_typing', handleWindowStopTyping);

  // Load initial online users & start sync
  syncOnlineUsers();
  if (_presenceSyncTimer) clearInterval(_presenceSyncTimer);
  _presenceSyncTimer = setInterval(syncOnlineUsers, 15000);

  _visibilityHandler = () => {
    if (!document.hidden) {
      syncOnlineUsers();
    }
  };
  document.addEventListener('visibilitychange', _visibilityHandler);

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => { });
  }

  state.setInitialized(true);
  state.setCurrentUserId(currentUserId);
};

export const openConversation = async (conversationId: string) => {
  const state = useChatStore.getState();
  const socket = getSocket();

  state.setActiveConversationId(conversationId);
  state.setError(null);

  subscribeToConversation(conversationId);
  if (socket?.connected) {
    sendSocketMessage("/app/chat/join", { conversation_id: conversationId });
  }

  state.setPagination(conversationId, {
    loading: true,
    loadingMore: false,
  });

  try {
    const res = await chatService.fetchMessages(conversationId, { limit: 50 });
    const payloadData = (res?.payload as any)?.data;
    const messages = Array.isArray(payloadData?.items) ? payloadData.items : (Array.isArray(payloadData) ? payloadData : []);

    const normalizedItems = dedupeByMessageId(messages.map(normalizeMessage));
    const hydratedItems = hydrateReplyMessages(normalizedItems);
    if (payloadData?.readReceipts) {
      useChatStore.setState((current) => ({ readReceiptsByConversation: {
        ...current.readReceiptsByConversation,
        [conversationId]: { ...current.readReceiptsByConversation[conversationId], ...Object.fromEntries(Object.entries(payloadData.readReceipts).map(([userId, readAt]) =>
          [userId, Math.max(Number(readAt), current.readReceiptsByConversation[conversationId]?.[userId] || 0)]
        )) },
      } }));
    }

    const oldItems =
      useChatStore.getState().messagesByConversation[conversationId] || [];
    const merged = dedupeByMessageId([...oldItems, ...hydratedItems]);

    state.setMessages(conversationId, merged);
    useChatStore.setState((state) => ({
      reactionsByConversation: {
        ...state.reactionsByConversation,
        [conversationId]: {},
      },
    }));

    const hasNext = payloadData?.hasMore ?? false;
    const nextCursor = payloadData?.nextCursor ?? (messages.length > 0 ? messages[messages.length - 1].createdAt : null);

    state.setPagination(conversationId, {
      nextCursor: nextCursor,
      hasMore: hasNext,
      loading: false,
      loadingMore: false,
    });

    rebuildConversationDerivedData(conversationId);
    fetchPinnedMessages(conversationId);
    fetchConversationReactions(conversationId);
  } catch (err: any) {
    state.setError(err?.message || "Không lấy được tin nhắn");
    state.setMessages(conversationId, []);
    state.setPagination(conversationId, {
      nextCursor: null,
      hasMore: false,
      loading: false,
      loadingMore: false,
    });
    clearConversationDerivedData(conversationId);
  }
};
export const loadMoreMessages = async (conversationId: string) => {
  const state = useChatStore.getState();
  const pagination = state.paginationByConversation[conversationId];

  if (
    !pagination?.hasMore ||
    pagination.loadingMore ||
    !pagination.nextCursor
  ) {
    return;
  }

  state.setPagination(conversationId, {
    loadingMore: true,
  });

  try {
    const res = await chatService.fetchMessages(conversationId, {
      before: pagination.nextCursor,
      limit: 50,
    });

    const payloadData = (res?.payload as any)?.data;
    const messagesData = Array.isArray(payloadData?.items) ? payloadData.items : (Array.isArray(payloadData) ? payloadData : []);
    const fetchedMessages = messagesData.map(normalizeMessage);

    const oldMessages = hydrateReplyMessages(
      dedupeByMessageId(fetchedMessages)
    );

    const latestState = useChatStore.getState();
    const currentMessages =
      latestState.messagesByConversation[conversationId] || [];

    const mergedMessages = dedupeByMessageId([
      ...oldMessages,
      ...currentMessages,
    ]);

    const nextCursor = payloadData?.nextCursor ?? (messagesData.length > 0 ? messagesData[messagesData.length - 1].createdAt : null);

    useChatStore.setState((state) => ({
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: mergedMessages,
      },
      paginationByConversation: {
        ...state.paginationByConversation,
        [conversationId]: {
          ...state.paginationByConversation[conversationId],
          nextCursor: nextCursor,
          hasMore: payloadData?.hasMore ?? false,
          loading: false,
          loadingMore: false,
        },
      },
    }));

    rebuildConversationDerivedData(conversationId);
  } catch (err: any) {
    useChatStore.getState().setPagination(conversationId, {
      loadingMore: false,
    });
    useChatStore.getState().setError(
      err?.message || "Không lấy được tin nhắn"
    );
  }
};


export const sendMessageHttp = async (
  conversationId: string,
  body: string,
  attachments: any[] = [],
  replyMessage?: any
) => {
  const state = useChatStore.getState();
  const currentUserId = state.currentUserId;
  const displayBody = cleanMessageBody(body);

  const conversation = state.conversationDetailById[conversationId]
    || state.listConversation.find(item => item.id === conversationId);
  if (isDirectConversationBlocked(conversation, currentUserId, useFriendStore.getState().blockedUsers)) {
    const message = "Bạn đã chặn người này. Hãy bỏ chặn để gửi tin nhắn.";
    state.setError(message);
    toast.error(message, { toastId: "message-send-error" });
    return;
  }

  if (!displayBody && attachments.length === 0) {
    state.setError("Nội dung tin nhắn không được để trống");
    return;
  }

  if (!canSendMessageNow()) {
    const message = "Bạn đang gửi tin nhắn quá nhanh. Vui lòng thử lại sau.";
    toast.warning(message, { toastId: "message-rate-limit" });
    state.setError(message);
    return;
  }

  const clientMessageId = uuidv4();
  const now = Date.now();

  // Optimistic UI - Add message immediately
  const optimisticMessage = normalizeMessage({
    messageId: clientMessageId,
    conversationId,
    senderId: currentUserId,
    body: displayBody,
    attachments,
    createdAt: now,
    pending: true,
    failed: false,
    replyTo: replyMessage
      ? {
        messageId: replyMessage.messageId,
        senderId: replyMessage.senderId,
        body: replyMessage.body ?? "",
        attachments: replyMessage.attachments ?? [],
        isDeleted: Boolean(replyMessage.isDeleted),
      }
      : null,
    replyToMessageId: replyMessage?.messageId ?? null,
  });

  state.appendRealtimeMessage(conversationId, optimisticMessage);
  appendMessageDerivedData(optimisticMessage);

  if (/@zai\b/i.test(displayBody)) {
    addTypingUser(conversationId, {
      userId: "00000000-0000-0000-0000-000000000001",
      displayName: "ZAi",
      isBot: true,
      avatarUrl: "https://res.cloudinary.com/dokskn4kz/image/upload/v1794724426/zalo-chat/zai_bot_avatar.png",
    });
  }

  // Send via HTTP API
  try {
    const response = await chatService.sendMessage(conversationId, displayBody, 'TEXT', attachments, replyMessage?.messageId ?? null, clientMessageId);

    if (response.ok && response.payload) {
      // Success - Update optimistic message with server data
      const serverMessage = normalizeMessage(response.payload);
      const currentMessages = useChatStore.getState().messagesByConversation[conversationId] || [];
      const alreadyDelivered = currentMessages.some(m => m.messageId === serverMessage.messageId);

      if (alreadyDelivered) {
        // STOMP already added the server message (without replyTo).
        // Preserve replyTo from the optimistic message before removing it.
        const optimisticMsg = currentMessages.find(m => m.messageId === clientMessageId);
        state.setMessages(
          conversationId,
          currentMessages.map(m => {
            if (m.messageId === serverMessage.messageId && optimisticMsg?.replyTo && !m.replyTo) {
              return { ...m, replyTo: optimisticMsg.replyTo };
            }
            return m;
          }).filter(m => m.messageId !== clientMessageId)
        );
      } else {
        state.updateMessage(conversationId, clientMessageId, {
          pending: false,
          failed: false,
          messageId: serverMessage.messageId,
          createdAt: serverMessage.createdAt,
        });
      }

      // Update conversation list with last message info
      const conversation = useChatStore.getState().listConversation.find(c => c.id === conversationId);
      if (conversation) {
        const senderMember = conversation.members?.find(
          (member) => member.userId === serverMessage.senderId
        );
        const authUser = useAuthStore.getState().authData?.data?.user;
        const senderName =
          senderMember?.displayName ||
          senderMember?.username ||
          (authUser?.id === serverMessage.senderId
            ? authUser.displayName || authUser.fullName || authUser.username
            : undefined) ||
          serverMessage.senderName ||
          "Tôi";

        state.upsertConversationToTop({
          ...conversation,
          lastMessage: {
            id: serverMessage.messageId,
            content: serverMessage.body,
            createdAt: serverMessage.createdAt,
            senderId: serverMessage.senderId,
            senderName,
          },
        });
      }

      return serverMessage;
    } else {
      const errorMessage =
        response.statusCode === 429
          ? "Bạn đang gửi tin nhắn quá nhanh. Vui lòng thử lại sau."
          : (response.payload as any)?.message || "Gửi tin nhắn thất bại";

      if (response.statusCode === 429) {
        toast.warning(errorMessage, { toastId: "message-rate-limit" });
      } else {
        toast.error(errorMessage, { toastId: "message-send-error" });
      }

      // Mark as failed
      state.setMessages(
        conversationId,
        (useChatStore.getState().messagesByConversation[conversationId] || []).map((msg) =>
          msg.messageId === clientMessageId ? { ...msg, pending: false, failed: true, errorMessage } : msg
        )
      );
      state.setError(errorMessage);
    }
  } catch (error) {
    toast.error("Không thể gửi tin nhắn. Vui lòng thử lại sau.", {
      toastId: "message-send-error",
    });

    // Mark as failed
    state.setMessages(
      conversationId,
      (useChatStore.getState().messagesByConversation[conversationId] || []).map((msg) =>
        msg.messageId === clientMessageId ? { ...msg, pending: false, failed: true } : msg
      )
    );
    state.setError("Không thể gửi tin nhắn - Lỗi kết nối");
  }
};

export const sendMessage = async (
  conversationId: string,
  body: string,
  attachments: (ChatAttachmentPayload | IUploadedMedia | any)[] = [],
  replyMessage?: UiMessage | null
) => {
  return sendMessageHttp(conversationId, body, attachments, replyMessage);
};

export const deleteMessage = async (
  conversationId: string,
  messageId: string,
  createdAt: number
) => {
  const state = useChatStore.getState();

  try {
    const res = await chatService.deleteMessage(conversationId, createdAt, messageId);
    if (res?.ok) {
      const deletedAt = Date.now();

      useChatStore.setState((prev) => {
        const msgs = prev.messagesByConversation[conversationId] || [];
        const updatedMessages = msgs.map((msg) =>
          msg.messageId === messageId
            ? {
              ...msg,
              isDeleted: true,
              deletedAt,
              failed: false,
            }
            : msg
        );

        const pinned = prev.pinnedMessagesByConversation[conversationId] || [];
        const updatedPinned = pinned.filter(
          (p: any) => p.messageId !== messageId && (p as any).id !== messageId
        );

        return {
          messagesByConversation: {
            ...prev.messagesByConversation,
            [conversationId]: updatedMessages,
          },
          pinnedMessagesByConversation: {
            ...prev.pinnedMessagesByConversation,
            [conversationId]: updatedPinned,
          },
        };
      });

      const socket = getSocket();
      if (socket?.connected) {
        sendSocketMessage("/app/chat/delete", {
          conversation_id: conversationId,
          message_id: messageId,
          created_at: createdAt,
        });
      }
    } else {
      state.setError((res as any)?.payload?.message || "Xóa tin nhắn thất bại");
    }
  } catch (error: any) {
    console.error("[deleteMessage] error:", error);
    state.setError(error?.message || "Lỗi xóa tin nhắn");
  }
};

export const deleteMessagesForMe = async (conversationId: string, messageIds: string[]) => {
  const hidden = new Set<string>();
  for (let offset = 0; offset < messageIds.length; offset += 100) {
    try {
      const batch = messageIds.slice(offset, offset + 100);
      const response = await chatService.hideMessages(conversationId, batch);
      if (!response.ok) continue;
      for (const id of response.data?.data?.messageIds ?? []) hidden.add(id);
    } catch {
      // IDs outside successful batches remain selected for retry.
    }
  }
  if (hidden.size) {
    useChatStore.setState((prev) => ({
      messagesByConversation: {
        ...prev.messagesByConversation,
        [conversationId]: (prev.messagesByConversation[conversationId] ?? [])
          .filter((message) => !hidden.has(message.messageId)),
      },
      pinnedMessagesByConversation: {
        ...prev.pinnedMessagesByConversation,
        [conversationId]: (prev.pinnedMessagesByConversation[conversationId] ?? [])
          .filter((message) => !hidden.has(message.messageId)),
      },
    }));
  }
  return hidden;
};

export const pinMessage = async (conversationId: string, messageId: string, createdAt: number) => {
  try {
    const state = useChatStore.getState();
    const pinned = state.pinnedMessagesByConversation[conversationId] || [];

    if (pinned.some((m: any) => m.messageId === messageId)) {
      console.warn("[pinMessage] Message already pinned");
      return { ok: true, payload: {} };
    }

    const res = await chatService.pinMessage(conversationId, createdAt, messageId);
    if (res?.ok) {
      const payload = res.payload as any;
      const data = payload?.data || payload;
      const pinnedMsg = {
        id: data?.id || data?.messageId || messageId,
        messageId: data?.messageId || messageId,
        body: data?.message?.content || data?.content || "",
        content: data?.message?.content || data?.content || "",
        senderId: data?.message?.senderId || data?.senderId || "",
        createdAt: data?.message?.createdAt || data?.createdAt || createdAt,
        attachments: data?.message?.attachments || data?.attachments || [],
        isPinned: true,
      };
      state.setPinnedMessages(conversationId, [...pinned, pinnedMsg]);

      const socket = getSocket();
      if (socket?.connected) {
        sendSocketMessage("/app/chat/pin", {
          conversation_id: conversationId,
          message_id: messageId,
        });
      }
    }
    return res;
  } catch (error: any) {
    console.error("[pinMessage] error:", error);
    return null;
  }
};

export const unpinMessage = async (conversationId: string, messageId: string, createdAt: number) => {
  try {
    console.log("[unpinMessage] Called:", { conversationId, messageId, createdAt });

    const ts = typeof createdAt === 'number' ? createdAt : Date.now();
    const res = await chatService.unpinMessage(conversationId, ts, messageId);
    console.log("[unpinMessage] Response:", res);

    if (res?.ok) {
      const state = useChatStore.getState();
      const pinned = state.pinnedMessagesByConversation[conversationId] || [];
      const filtered = pinned.filter((m: any) => {
        const mId = m.messageId || m.id;
        return mId !== messageId;
      });
      console.log("[unpinMessage] Filtered pinned:", filtered.length);
      state.setPinnedMessages(conversationId, filtered);

      const socket = getSocket();
      if (socket?.connected) {
        sendSocketMessage("/app/chat/unpin", {
          conversation_id: conversationId,
          message_id: messageId,
        });
      }
    } else {
      console.warn("[unpinMessage] Failed:", res?.payload);
    }
    return res;
  } catch (error: any) {
    console.error("[unpinMessage] Error:", error);
    return null;
  }
};

export const fetchPinnedMessages = async (conversationId: string) => {
  try {
    const res = await chatService.getPinnedMessages(conversationId);
    if (res?.ok) {
      const data = (res?.payload as any)?.data ?? res?.payload ?? [];
      const items = Array.isArray(data) ? data : [];
      useChatStore.getState().setPinnedMessages(conversationId, items);
    }
  } catch (error: any) {
    console.error("[fetchPinnedMessages] error:", error);
  }
};

export const fetchConversationReactions = async (conversationId: string) => {
  try {
    const res = await chatService.getConversationReactions(conversationId);
    if (res?.ok) {
      const data = (res?.payload as any)?.data ?? res?.payload ?? {};
      const state = useChatStore.getState();
      Object.entries(data).forEach(([messageId, reactions]: [string, any]) => {
        state.setMessageReactions(conversationId, messageId, reactions as ReactionDto[]);
      });
    }
  } catch (error: any) {
    console.error("[fetchConversationReactions] error:", error);
  }
};

export const editMessage = async (conversationId: string, messageId: string, newBody: string, createdAt: number) => {
  const trimmed = newBody.trim();
  if (!trimmed) return;
  try {
    const res = await chatService.editMessageContent(conversationId, createdAt, messageId, trimmed);
    if (res?.ok) {
      const state = useChatStore.getState();
      const messages = state.messagesByConversation[conversationId] || [];
      state.setMessages(
        conversationId,
        messages.map((msg: UiMessage) =>
          msg.messageId === messageId
            ? { ...msg, body: trimmed, editedAt: Date.now() }
            : msg
        )
      );
    }
  } catch (error: any) {
    console.error("[editMessage] error:", error);
  }
};

let typingTimeout: ReturnType<typeof setTimeout> | null = null;
const _typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

const _clearTypingTimer = (conversationId: string, userId: string) => {
  const key = `${conversationId.toLowerCase()}:${userId.toLowerCase()}`;
  const timer = _typingTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    _typingTimers.delete(key);
  }
};

export const addTypingUser = (
  conversationId: string,
  user: { userId: string; displayName?: string; avatarUrl?: string; isBot?: boolean }
) => {
  if (!conversationId || !user.userId) return;
  const state = useChatStore.getState();
  const currentUserId = (state.currentUserId || "").trim().toLowerCase();
  if (user.userId.trim().toLowerCase() === currentUserId) return;

  const currentUsers = state.typingUsersByConversation[conversationId] || [];
  const exists = currentUsers.some((u) => u.userId.toLowerCase() === user.userId.toLowerCase());
  const updated = exists
    ? currentUsers.map((u) => (u.userId.toLowerCase() === user.userId.toLowerCase() ? { ...u, ...user } : u))
    : [...currentUsers, user];

  state.setTypingUsers(conversationId, updated);

  _clearTypingTimer(conversationId, user.userId);
  const timeoutMs = user.isBot ? 25000 : 6000;
  const timer = setTimeout(() => {
    removeTypingUser(conversationId, user.userId);
  }, timeoutMs);
  _typingTimers.set(`${conversationId.toLowerCase()}:${user.userId.toLowerCase()}`, timer);
};

export const removeTypingUser = (conversationId: string, userId: string) => {
  if (!conversationId || !userId) return;
  _clearTypingTimer(conversationId, userId);
  const state = useChatStore.getState();
  const currentUsers = state.typingUsersByConversation[conversationId] || [];
  const updated = currentUsers.filter((u) => u.userId.toLowerCase() !== userId.toLowerCase());
  if (updated.length !== currentUsers.length) {
    state.setTypingUsers(conversationId, updated);
  }
};

export const sendTyping = (conversationId: string, displayName?: string) => {
  const socket = getSocket();
  if (!socket?.connected) return;
  const state = useChatStore.getState();
  const currentUserId = state.currentUserId;
  sendSocketMessage("/app/chat/typing", {
    conversation_id: conversationId,
    user_id: currentUserId,
    display_name: displayName || "Thành viên",
  });
  if (typingTimeout) clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    sendSocketMessage("/app/chat/stop_typing", {
      conversation_id: conversationId,
      user_id: currentUserId,
      display_name: displayName || "Thành viên",
    });
  }, 3500);
};

export const sendStopTyping = (conversationId: string, displayName?: string) => {
  const socket = getSocket();
  if (!socket?.connected) return;
  const state = useChatStore.getState();
  const currentUserId = state.currentUserId;
  sendSocketMessage("/app/chat/stop_typing", {
    conversation_id: conversationId,
    user_id: currentUserId,
    display_name: displayName || "Thành viên",
  });
  if (typingTimeout) {
    clearTimeout(typingTimeout);
    typingTimeout = null;
  }
};

export const toggleReaction = async (
  conversationId: string,
  messageId: string,
  createdAt: number,
  emoji: string
) => {
  const state = useChatStore.getState();
  const reactions = state.reactionsByConversation[conversationId]?.[messageId] || [];
  const existing = reactions.find((r) => r.emoji === emoji);
  const currentUserId = state.currentUserId;
  const alreadyReacted = existing?.userIds.includes(currentUserId || '') ?? false;

  if (alreadyReacted) {
    await removeReaction(conversationId, messageId, createdAt, emoji);
  } else {
    await addReaction(conversationId, messageId, createdAt, emoji);
  }
};

export const addReaction = async (
  conversationId: string,
  messageId: string,
  createdAt: number,
  emoji: string
) => {
  try {
    const res = await chatService.addReaction(conversationId, createdAt, messageId, emoji);
    if (res?.ok) {
      const state = useChatStore.getState();
      const uid = state.currentUserId;
      // Skip local update if currentUserId not ready — STOMP broadcast will handle it
      if (!uid) return res;

      const current = state.reactionsByConversation[conversationId]?.[messageId] || [];
      const existing = current.find((r) => r.emoji === emoji);
      if (existing) {
        if (existing.userIds.includes(uid)) return res;
        const updated = current.map((r) =>
          r.emoji === emoji
            ? { ...r, count: r.count + 1, userIds: [...r.userIds, uid] }
            : r
        );
        state.setMessageReactions(conversationId, messageId, updated);
      } else {
        state.setMessageReactions(conversationId, messageId, [
          ...current,
          { emoji, count: 1, userIds: [uid] },
        ]);
      }

    }
    return res;
  } catch (error: any) {
    console.error("[addReaction] error:", error);
    return null;
  }
};

export const removeReaction = async (
  conversationId: string,
  messageId: string,
  createdAt: number,
  emoji: string
) => {
  try {
    const res = await chatService.removeReaction(conversationId, createdAt, messageId, emoji);
    if (res?.ok) {
      const state = useChatStore.getState();
      const uid = state.currentUserId;
      if (!uid) return res;

      const current = state.reactionsByConversation[conversationId]?.[messageId] || [];
      const updated = current
        .map((r) =>
          r.emoji === emoji
            ? { ...r, count: r.count - 1, userIds: r.userIds.filter((id) => id !== uid) }
            : r
        )
        .filter((r) => r.count > 0);
      state.setMessageReactions(conversationId, messageId, updated);
    }
    return res;
  } catch (error: any) {
    console.error("[removeReaction] error:", error);
    return null;
  }
};

const handleReactionEvent = (raw: any) => {
  const conversationId = raw?.conversation_id ?? raw?.conversationId;
  const messageId = raw?.message_id ?? raw?.messageId;
  const userId = raw?.user_id ?? raw?.userId;
  const emoji = raw?.emoji;
  const action = raw?.action;

  if (!conversationId || !messageId || !userId || !emoji || !action) return;

  const state = useChatStore.getState();
  // Skip own events — already handled by HTTP response callback
  if (userId === state.currentUserId) return;
  const current = state.reactionsByConversation[conversationId]?.[messageId] || [];

  if (action === "added") {
    const existing = current.find((r) => r.emoji === emoji);
    if (existing) {
      if (!existing.userIds.includes(userId)) {
        const updated = current.map((r) =>
          r.emoji === emoji
            ? { ...r, count: r.count + 1, userIds: [...r.userIds, userId] }
            : r
        );
        state.setMessageReactions(conversationId, messageId, updated);
      }
    } else {
      state.setMessageReactions(conversationId, messageId, [
        ...current,
        { emoji, count: 1, userIds: [userId] },
      ]);
    }
  } else if (action === "removed") {
    const updated = current
      .map((r) =>
        r.emoji === emoji
          ? { ...r, count: r.count - 1, userIds: r.userIds.filter((id) => id !== userId) }
          : r
      )
      .filter((r) => r.count > 0);
    state.setMessageReactions(conversationId, messageId, updated);
  }
};

export const cleanupChat = () => {
  lastReadMessages.clear();
  const state = useChatStore.getState();
  const socket = getSocket();

  if (_syncListTimer) clearTimeout(_syncListTimer);
  if (_presenceSyncTimer) {
    clearInterval(_presenceSyncTimer);
    _presenceSyncTimer = null;
  }

  disconnectSocket();

  _removeAllWindowListeners();
  for (const timer of _typingTimers.values()) {
    clearTimeout(timer);
  }
  _typingTimers.clear();
  state.resetChatState();
};

// Event handlers for window events
const handleWindowReactionEvent = (event: any) => {
  handleReactionEvent(event.detail);
};

const handleWindowTyping = (event: any) => {
  const data = event.detail;
  const conversationId = data?.conversationId || data?.conversation_id;
  const userId = data?.userId || data?.user_id;
  let displayName = data?.displayName || data?.display_name;

  if (!conversationId || !userId) return;

  const state = useChatStore.getState();
  const currentUserId = (state.currentUserId || "").trim().toLowerCase();
  if (userId.trim().toLowerCase() === currentUserId) return;

  const isBot =
    userId === "00000000-0000-0000-0000-000000000001" ||
    (displayName && displayName.toLowerCase().includes("zai"));

  if (isBot) {
    displayName = "ZAi";
  }

  const conversation = state.listConversation.find(
    (c) => (c.id || "").toLowerCase() === conversationId.toLowerCase()
  );
  const member = conversation?.members?.find(
    (m: any) => (m.userId || m.id || m.user_id)?.toLowerCase() === userId.toLowerCase()
  );

  const resolvedName =
    displayName ||
    member?.displayName ||
    member?.fullName ||
    member?.username ||
    (isBot ? "ZAi" : "Thành viên");

  const resolvedAvatar =
    isBot
      ? "https://res.cloudinary.com/dokskn4kz/image/upload/v1794724426/zalo-chat/zai_bot_avatar.png"
      : member?.avatarUrl;

  addTypingUser(conversationId, {
    userId,
    displayName: resolvedName,
    avatarUrl: resolvedAvatar || undefined,
    isBot,
  });
};

const handleWindowStopTyping = (event: any) => {
  const data = event.detail;
  const conversationId = data?.conversationId || data?.conversation_id;
  const userId = data?.userId || data?.user_id;
  if (!conversationId || !userId) return;

  removeTypingUser(conversationId, userId);
};

const handleWindowUserUpdated = (event: any) => {
  const data = event?.detail || {};
  const userId = data.user_id ?? data.userId;
  const changes = data.changes || {};
  if (!userId || !changes || Object.keys(changes).length === 0) return;

  // Patch the same user record wherever it is cached so avatars and names
  // refresh live after another client saves a profile change.
  const patchMember = (member: any) => {
    const id = member?.userId ?? member?.id ?? member?.user_id;
    if (id !== userId) return member;
    const next = { ...member };
    if (changes.displayName !== undefined) {
      next.displayName = changes.displayName;
      next.fullName = changes.displayName;
    }
    if (changes.username !== undefined) next.username = changes.username;
    if (changes.avatarUrl !== undefined) next.avatarUrl = changes.avatarUrl;
    if (changes.bio !== undefined) next.bio = changes.bio;
    if (changes.phone !== undefined) next.phone = changes.phone;
    return next;
  };

  useChatStore.setState((state) => {
    const nextMessages = changes.displayName === undefined
      ? state.messagesByConversation
      : Object.fromEntries(
          Object.entries(state.messagesByConversation).map(([conversationId, items]) => [
            conversationId,
            (items as UiMessage[]).map((message) =>
              message.senderId === userId
                ? { ...message, senderName: changes.displayName }
                : message,
            ),
          ]),
        );

    return {
      listConversation: state.listConversation.map((conversation) => ({
        ...conversation,
        members: (conversation.members || []).map(patchMember),
      })),
      conversationDetailById: Object.fromEntries(
        Object.entries(state.conversationDetailById).map(([conversationId, detail]) => [
          conversationId,
          detail
            ? { ...(detail as any), members: ((detail as any).members || []).map(patchMember) }
            : detail,
        ]),
      ),
      messagesByConversation: nextMessages,
    };
  });

  if (changes.displayName !== undefined || changes.avatarUrl !== undefined || changes.bio !== undefined) {
    useAuthStore.setState((state) => {
      const authUser = (state.authData as any)?.data?.user;
      if (!authUser || authUser.id !== userId) return state;
      return {
        authData: {
          ...(state.authData as any),
          data: {
            ...(state.authData as any).data,
            user: {
              ...authUser,
              ...(changes.displayName !== undefined ? { displayName: changes.displayName, fullName: changes.displayName } : {}),
              ...(changes.avatarUrl !== undefined ? { avatarUrl: changes.avatarUrl } : {}),
              ...(changes.bio !== undefined ? { bio: changes.bio } : {}),
            },
          },
        },
      };
    });
  }

  useFriendStore.setState((state) => ({
    friends: state.friends.map((friend) =>
      friend.id === userId
        ? {
            ...friend,
            ...(changes.displayName !== undefined ? { fullName: changes.displayName } : {}),
            ...(changes.avatarUrl !== undefined ? { avatarUrl: changes.avatarUrl ?? null } : {}),
          }
        : friend,
    ),
  }));
};

const handleWindowIncomingMessage = (event: any) => {
  console.log('Window event - chat:new:', event.detail);
  const raw = event.detail;
  const systemEventType = raw?.system_event_type ?? raw?.systemEventType ?? raw?.metadata?.system_event_type;
  if ((raw?.content_type ?? raw?.contentType) === "SYSTEM"
    && ["POLL_VOTED", "POLL_VOTE_CHANGED", "POLL_VOTE_WITHDRAWN"].includes(systemEventType)) {
    // Personal notifications also reach members who have not opened this chat.
    // Route them through the system handler so duplicate deliveries share one
    // ID and update the unread count only once.
    window.dispatchEvent(new CustomEvent("chat:system-message", { detail: { ...raw, system_event_type: systemEventType } }));
    return;
  }
  const normalized = normalizeMessage(event.detail);

  if (!normalized.conversationId || !normalized.messageId) return;

  // Clear typing state for sender and bot
  if (normalized.senderId) {
    removeTypingUser(normalized.conversationId, normalized.senderId);
  }
  if (normalized.senderId === "00000000-0000-0000-0000-000000000001" || normalized.type === "bot") {
    removeTypingUser(normalized.conversationId, "00000000-0000-0000-0000-000000000001");
  }

  useChatStore.setState((state) => {
    const currentMessages =
      state.messagesByConversation[normalized.conversationId] || [];

    let msg = normalized;

    if (!msg.replyTo && msg.replyToMessageId) {
      const repliedMessage = currentMessages.find(
        (item) => item.messageId === msg.replyToMessageId
      );

      if (repliedMessage) {
        msg = {
          ...msg,
          replyTo: {
            messageId: repliedMessage.messageId,
            senderId: repliedMessage.senderId,
            senderName: repliedMessage.senderName || "Người dùng",
            body: repliedMessage.body ?? "",
            attachments: repliedMessage.attachments ?? [],
            isDeleted: Boolean(repliedMessage.isDeleted),
          },
          replyToMessageId: null,
        };
      }
    }

    const nextMessages = [...currentMessages];
    const existingIndex = nextMessages.findIndex(
      (item) => item.messageId === msg.messageId
    );

    if (existingIndex >= 0) {
      nextMessages[existingIndex] = msg;
    } else {
      // STOMP broadcast may arrive before HTTP response — replace pending
      const pendingIndex = nextMessages.findIndex(
        (item) => item.pending &&
          item.senderId === msg.senderId &&
          item.body === (msg.body ?? "") &&
          Math.abs(item.createdAt - msg.createdAt) < 10000
      );
      if (pendingIndex >= 0) {
        nextMessages[pendingIndex] = msg;
      } else {
        nextMessages.push(msg);
      }
    }

    const convId = (normalized.conversationId || "").trim();
    const activeConvId = (state.activeConversationId || "").trim();
    const conversationExists = state.listConversation.some(
      (cvs) => (cvs.id || "").trim().toLowerCase() === convId.toLowerCase()
    );
    const isOwnMessage = Boolean(
      state.currentUserId &&
      normalized.senderId &&
      state.currentUserId.trim().toLowerCase() === normalized.senderId.trim().toLowerCase()
    );
    const alreadyRead = (state.readReceiptsByConversation[normalized.conversationId]?.[state.currentUserId || ""] || 0) >= msg.createdAt;
    const alreadyInSummary = state.listConversation.some((conversation) =>
      conversation.id.toLowerCase() === convId.toLowerCase() && conversation.lastMessage?.id === msg.messageId
    );

    if (!isOwnMessage && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      if (document.hidden) {
        const title = normalized.senderName || "Zalo Chat";
        const body = normalized.body || (normalized.attachments?.length ? "[Tệp đính kèm]" : "Bạn có tin nhắn mới");
        try {
          const n = new Notification(title, {
            body,
            icon: "/favicon.ico",
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          // ignore notification error
        }
      }
    }

    if (!conversationExists) {
      setTimeout(() => fetchListConversation({ page: 1, limit: 20 }), 0);
    }

    let nextConversations = conversationExists
      ? moveConversationToTopWithLastMessage(
        state.listConversation,
        normalized.conversationId,
        msg
      )
      : state.listConversation;

    nextConversations = nextConversations.map((conversation) => {
      const cId = (conversation.id || "").trim().toLowerCase();
      if (cId !== convId.toLowerCase()) return conversation;
      return {
        ...conversation,
        unreadCount: (conversation.unreadCount ?? 0) + (isOwnMessage || alreadyRead || alreadyInSummary || existingIndex >= 0 ? 0 : 1),
      };
    });

    if (!isOwnMessage && existingIndex < 0) {
      _scheduleListSync();
    }

    const nextMessagesMap: Record<string, UiMessage[]> = {
      ...state.messagesByConversation,
      [normalized.conversationId]: nextMessages,
    };
    if (activeConvId && activeConvId.toLowerCase() === convId.toLowerCase()) {
      nextMessagesMap[state.activeConversationId!] = nextMessages;
    }
    if (msg.conversationId) {
      nextMessagesMap[msg.conversationId] = nextMessages;
    }

    return {
      messagesByConversation: nextMessagesMap,
      listConversation: nextConversations,
    };
  });
};

const handlePresenceUpdate = (event: any) => {
  const detail = event.detail;
  console.log('[presence:update] raw event detail:', JSON.stringify(detail));
  const userId = detail?.user_id ?? detail?.userId;
  const rawEvent = String(detail?.event ?? detail?.status ?? '').toUpperCase();
  if (!userId || !rawEvent) {
    console.warn('[presence:update] missing userId or event', { userId, rawEvent, detail });
    return;
  }

  const isOnline = rawEvent === 'USER_ONLINE' || rawEvent === 'ONLINE';
  console.log('[presence:update]', userId, isOnline ? 'ONLINE' : 'OFFLINE');

  usePresenceStore.getState().updatePresence(userId, {
    user_id: userId,
    status: isOnline ? 'online' : 'offline',
    last_seen_at: Date.now(),
  });

  useChatStore.setState((state) => {
    const set = new Set(state.onlineUserIds);
    if (isOnline) {
      set.add(userId);
    } else {
      set.delete(userId);
    }
    return { onlineUserIds: Array.from(set) };
  });
};

const handleSocketError = (event: any) => {
  console.log('Window event - socket:error:', event.detail);
  const state = useChatStore.getState();
  state.setSocketConnected(false);
  state.setError(event.detail?.message || "Socket connection failed");
};

const handleSocketConnect = () => {
  useChatStore.getState().setSocketConnected(true);
  syncOnlineUsers();
  const activeId = useChatStore.getState().activeConversationId;
  if (activeId) {
    subscribeToConversation(activeId);
    sendSocketMessage("/app/chat/join", { conversation_id: activeId });
  }
};

const handleSocketDisconnect = (event: any) => {
  console.log('Window event - socket:disconnect:', event.detail);
  useChatStore.getState().setSocketConnected(false);
};

const handleWindowDeletedMessage = (event: any) => {
  console.log('Window event - chat:deleted:', event.detail);
  const raw = event.detail;
  const messageId = raw?.message_id ?? raw?.messageId;
  const conversationId = raw?.conversation_id ?? raw?.conversationId;
  const deletedAt = raw?.deleted_at ?? raw?.deletedAt ?? Date.now();

  if (!messageId || !conversationId) return;

  useChatStore.setState((prev) => {
    const messages = prev.messagesByConversation[conversationId] || [];
    return {
      messagesByConversation: {
        ...prev.messagesByConversation,
        [conversationId]: applyDeletedMessage(messages, messageId, deletedAt),
      },
      listConversation: patchConversationPreviewWhenDeleted(
        prev.listConversation,
        conversationId,
        messageId,
      ),
    };
  });

  const state = useChatStore.getState();
  if (state.isMessagePinned(conversationId, messageId)) {
    state.removePinnedMessage(conversationId, messageId);
  }
};

const detectPreviewTypeFromMessage = (message: UiMessage) => {
  const cleanBody = (message.body ?? "").replace(/\u200B/g, "").trim();
  const lowerContent = cleanBody.toLowerCase();

  if (lowerContent.match(/\.(mp4|mov|avi|mkv|webm)$/)) return "video";
  if (lowerContent.match(/\.(jpg|jpeg|png|gif|webp)$/)) return "image";
  if (lowerContent.match(/\.(pdf|doc|docx|xls|xlsx|txt|zip)$/)) return "file";
  if (lowerContent.match(/\.(mp3|wav|ogg|m4a)$/)) return "voice";

  if (message.attachments?.some((att) => att.type === "image")) return "image";
  if (message.attachments?.some((att) => att.type === "video")) return "video";
  if (message.attachments?.some((att) => att.type === "audio")) return "voice";
  if (message.attachments?.some((att) => att.type === "document")) return "file";

  if (cleanBody) return "text";
  return "deleted";
};

export const moveConversationToTopWithLastMessage = (
  conversations: ConversationDto[],
  conversationId: string,
  message: UiMessage
): ConversationDto[] => {
  const cleanBody = (message.body ?? "").replace(/\u200B/g, "").trim();
  const previewType = detectPreviewTypeFromMessage(message);

  let previewContent = cleanBody;

  switch (previewType) {
    case "image":
      previewContent = "Đã gửi 1 ảnh";
      break;
    case "video":
      previewContent = "Đã gửi 1 video";
      break;
    case "file":
      previewContent = "Đã gửi 1 tệp đính kèm";
      break;
    case "voice":
      previewContent = "__VOICE__";
      break;
    case "deleted":
      previewContent = "";
      break;
    default:
      previewContent = cleanBody;
      break;
  }

  const tempData: ConversationLastMessageDto = {
    id: message.messageId,
    content: previewContent,
    createdAt: message.createdAt,
    senderId: message.senderId,
    senderName: "",
  };

  const updatedList = conversations.map((cvs) =>
    cvs.id === conversationId
      ? {
        ...cvs,
        lastMessage: tempData,
        lastMessageAt: message.createdAt,
      }
      : cvs
  );
  return sortConversations(updatedList);
};
