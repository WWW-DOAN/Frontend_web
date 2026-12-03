import http from "../api/http";
import { API } from "../api/path";
import { v4 as uuidv4 } from "uuid";
import type { IApiResponse } from "../interface/auth-interface";
import type {
  ConversationListResponse,
  MessagePageDto,
  ReactionDto,
  UiMessage,
  ConversationDto,
  ConversationMemberDto,
} from "../interface/chat-interface";

export type ScheduledMessageStatus = "PENDING" | "SENT" | "CANCELLED" | "FAILED";

export interface ScheduledMessageDto {
  id: string;
  content: string;
  scheduledAt: string;
  status: ScheduledMessageStatus;
  sentAt: string | null;
}

type RawConversationMember = {
  userId: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string | null;
  role: string;
}

type RawConversation = {
  id: string;
  title?: string;
  name?: string;
  avatarUrl?: string | null;
  type?: string;
  memberCount?: number;
  memberIds?: string[];
  members?: RawConversationMember[];
  unreadCount?: number;
  isMuted?: boolean;
  isPinned?: boolean;
  settings?: ConversationDto["settings"];
  lastMessage?: any;
  lastMessageAt?: string | number | null;
  createdAt?: string | null;
};

type RawMessage = {
  id?: string;
  messageId?: string;
  conversationId?: string;
  conversation_id?: string;
  senderId?: string;
  sender_id?: string;
  content?: string;
  body?: string;
  createdAt?: string | number | Date;
  created_at?: string | number | Date;
  attachments?: any[];
  replyToId?: string | null;
  reply_to_id?: string | null;
  editedAt?: string | number | Date;
  deletedAt?: string | number | Date;
  isDeleted?: boolean;
};

const toMillis = (value: any) => {
  if (!value) return Date.now();
  if (typeof value === "number") return value;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? Date.now() : t;
};

const normalizeConversation = (item: RawConversation): ConversationDto => {
  const memberCount = item.memberCount ?? item.memberIds?.length ?? 0;
  const members = item.members?.map((m: RawConversationMember) => ({
    userId: m.userId,
    displayName: m.displayName,
    nickname: (m as any).nickname ?? null,
    avatarUrl: m.avatarUrl ?? null,
    role: m.role
  })) || (item.memberIds?.map((id: string) => ({
    userId: id,
    role: "",
  } as ConversationMemberDto)) || []);

  let conversationName = item.title || item.name || "Cuộc trò chuyện";
  // Với GROUP: ưu tiên title (tên nhóm), không dùng name (tên user)
  if ((item.type || '').toUpperCase() === 'GROUP') {
    conversationName = item.title || "Cuộc trò chuyện";
  } else if ((item.type || '').toUpperCase() === 'DIRECT' && members.length > 0) {
    const otherMember = members.find((m: any) => m.displayName);
    if (otherMember?.displayName) {
      conversationName = otherMember.displayName;
    }
  }

  return {
    id: item.id,
    name: conversationName,
    title: item.title,
    avatarUrl: item.avatarUrl ?? null,
    type: (item.type || "DIRECT").toLowerCase(),
    memberCount,
    unreadCount: item.unreadCount ?? 0,
    isMuted: Boolean(item.isMuted),
    isPinned: Boolean(item.isPinned),
    settings: item.settings,
    lastMessage: item.lastMessage
      ? {
          id: item.lastMessage.id ?? "",
          content: item.lastMessage.content ?? "",
          createdAt: item.lastMessage.createdAt ?? null,
          senderId: item.lastMessage.senderId ?? "",
          senderName: item.lastMessage.senderName ?? "",
        }
      : null,
    lastMessageAt: item.lastMessageAt ?? item.lastMessage?.createdAt ?? null,
    createdAt: item.createdAt ?? null,
    members
  };
};

const normalizeMessage = (item: RawMessage, conversationId: string): UiMessage => ({
  messageId: item.messageId || item.id || uuidv4(),
  conversationId: item.conversationId || item.conversation_id || conversationId,
  senderId: item.senderId || item.sender_id || "",
  body: item.body || item.content || "",
  createdAt: toMillis(item.createdAt ?? item.created_at),
  attachments: Array.isArray(item.attachments) ? item.attachments : [],
  replyToMessageId: item.replyToId || item.reply_to_id || null,
  editedAt: item.editedAt ? toMillis(item.editedAt) : undefined,
  deletedAt: item.deletedAt ? toMillis(item.deletedAt) : undefined,
  isDeleted: Boolean(item.isDeleted),
});

export interface SavedConversationDto {
  id: string;
  type: string;
  title: string | null;
  avatarUrl: string | null;
}

export interface SavedMessageDto {
  id: string;
  messageId: string;
  conversationId: string;
  savedAt: number;
  conversation: SavedConversationDto | null;
  message: (UiMessage & { senderName?: string; contentType?: string }) | null;
  available: boolean;
}

export interface SavedMessagePageDto {
  items: SavedMessageDto[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
}

export interface SavedMessageMutationDto {
  id: string;
  messageId: string;
  conversationId: string;
  savedAt: number;
  duplicated: boolean;
}

// Types for new conversation features
export interface CreateGroupRequest {
  name: string;
  memberIds: string[];
  avatarUrl?: string;
  description?: string;
}

export interface CreateDirectRequest {
  participantId: string;
}

export interface UpdateConversationRequest {
  name?: string;
  avatarUrl?: string;
}

export interface AddMembersRequest {
  memberIds: string[];
}

export interface UpdateRoleRequest {
  role: 'ADMIN' | 'MEMBER';
}

export interface UpdateSettingsRequest {
  nickname?: string;
  isMuted?: boolean;
}

export interface SendInviteRequest {
  userIds: string[];
  message?: string;
  expiresInHours?: number;
}

export interface CreatePollRequest {
  question: string;
  options: string[];
  allow_multiple?: boolean;
  allow_add_option?: boolean;
  is_anonymous?: boolean;
  expires_in_hours?: number;
}

export interface VotePollRequest {
  option_ids: string[];
}

export interface AddPollOptionRequest {
  label: string;
}

export interface EndCallRequest {
  reason?: string;
}
export interface MessageSearchParams {
  q?: string;
  senderId?: string;
  from?: number;
  to?: number;
  fileType?: "images" | "video" | "files";
}

export interface UpdateGroupSettingsRequest {
  permissions?: {
    canAddMembers?: boolean;
    canRemoveMembers?: boolean;
    canCreatePolls?: boolean;
    canStartCall?: boolean;
    canSendMessage?: boolean;
    canSendMedia?: boolean;
    canPinMessage?: boolean;
    canUpdateGroupInfo?: boolean;
  };
  policies?: {
    maxMembers?: number;
    inviteApproval?: boolean;
    messageRetention?: number;
    allowJoinViaLink?: boolean;
    allowViewPastMessages?: boolean;
    hideMemberList?: boolean;
  };
  features?: {
    polls?: boolean;
    calls?: boolean;
    fileSharing?: boolean;
    reactions?: boolean;
  };
}

export const chatService = {
  fetchListConversations(params: { page?: number; limit?: number }) {
    const page = params.page || 1;
    const limit = params.limit || 20;
    return http.get<ConversationListResponse>(`${API.API_CONVERSATIONS_LIST}?page=${page}&limit=${limit}`);
  },

  createConversation(type: 'DIRECT' | 'GROUP', participantIds: string[], title?: string) {
    return http.post(API.API_CONVERSATIONS_CREATE, {
      type,
      participantIds,
      title
    });
  },

  fetchMessages(conversationId: string, params: { limit?: number; before?: string | null } = {}) {
    const urlParams = new URLSearchParams();
    if (params.limit) urlParams.set("limit", String(params.limit));
    if (params.before) urlParams.set("cursor", params.before);
    
    return http.get<IApiResponse<any>>(
      `${API.API_MESSAGES_LIST(conversationId)}?${urlParams.toString()}`
    );
  },

  fetchSavedMessages(params: { cursor?: string | null; limit?: number } = {}) {
    const urlParams = new URLSearchParams();
    if (params.cursor) urlParams.set("cursor", params.cursor);
    if (params.limit) urlParams.set("limit", String(params.limit));
    const query = urlParams.toString();
    return http.get<IApiResponse<SavedMessagePageDto>>(
      `${API.API_SAVED_MESSAGES}${query ? `?${query}` : ""}`
    );
  },

  saveMessage(messageId: string) {
    return http.post<IApiResponse<SavedMessageMutationDto>>(
      API.API_SAVED_MESSAGES,
      { messageId }
    );
  },

  unsaveMessage(messageId: string) {
    return http.delete<IApiResponse<{ messageId: string; removed: boolean }>>(
      API.API_SAVED_MESSAGE(messageId)
    );
  },

  fetchSavedMessageStatus(messageId: string) {
    return http.get<IApiResponse<{ messageId: string; saved: boolean; savedAt: number | null }>>(
      API.API_SAVED_MESSAGE_STATUS(messageId)
    );
  },


  fetchMessageDetail(
    conversationId: string,
    createdAt: number,
    messageId: string
  ) {
    return http.get<IApiResponse<UiMessage>>(
      API.API_MESSAGE_DETAIL(conversationId, createdAt, messageId)
    );
  },

  fetchMessageReactions(messageId: string) {
    return http.get<IApiResponse<any[]>>(
      API.API_MESSAGE_REACTIONS(messageId)
    );
  },

  addReaction(conversationId: string, createdAt: number, messageId: string, emoji: string) {
    return http.post<IApiResponse<any>>(
      API.API_MESSAGE_REACTION_ADD(conversationId, createdAt, messageId),
      { emoji }
    );
  },

  removeReaction(conversationId: string, createdAt: number, messageId: string, emoji: string) {
    return http.deleteBody<IApiResponse<any>>(
      API.API_MESSAGE_REACTION_DELETE(conversationId, createdAt, messageId),
      { emoji }
    );
  },

  getConversationReactions(conversationId: string) {
    return http.get<IApiResponse<Record<string, ReactionDto[]>>>(
      API.API_CONVERSATION_REACTIONS(conversationId)
    );
  },

  searchMessages(conversationId: string, params: MessageSearchParams) {
    const searchParams = new URLSearchParams();
    if (params.q) searchParams.set("q", params.q);
    if (params.senderId) searchParams.set("senderId", params.senderId);
    if (params.from) searchParams.set("from", String(params.from));
    if (params.to) searchParams.set("to", String(params.to));
    if (params.fileType) searchParams.set("fileType", params.fileType);
    return http.get<IApiResponse<UiMessage[]>>(
      `${API.API_MESSAGES_SEARCH(conversationId)}?${searchParams.toString()}`
    );
  },

  forwardMessage(data: {
    forward_id: string;
    source_message_id: string;
    targets: Array<{ message_id: string; conversation_id: string }>;
  }) {
    return http.post<IApiResponse<any>>(API.API_MESSAGES_FORWARD, data);
  },

  forwardMessages(requests: Array<{
    forward_id: string;
    source_message_id: string;
    targets: Array<{ message_id: string; conversation_id: string }>;
  }>) {
    return http.post<IApiResponse<{ completed: string[] }>>(API.API_MESSAGES_FORWARD_BATCH, { requests });
  },

  hideMessages(conversationId: string, messageIds: string[]) {
    return http.post<IApiResponse<{ messageIds: string[] }>>(API.API_MESSAGES_HIDE(conversationId), { messageIds });
  },

  scheduleMessage(conversationId: string, content: string, scheduledAt: string, requestId: string) {
    return http.post<IApiResponse<ScheduledMessageDto>>(
      API.API_SCHEDULED_MESSAGES(conversationId),
      { content, scheduledAt },
      { headers: { "Idempotency-Key": requestId } },
    );
  },

  listScheduledMessages(conversationId: string, offset: number, limit: number, status?: ScheduledMessageStatus) {
    const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
    if (status) query.set("status", status);
    return http.get<IApiResponse<{ items: ScheduledMessageDto[]; nextOffset: number | null }>>(
      `${API.API_SCHEDULED_MESSAGES(conversationId)}?${query}`,
      { cache: "no-store" },
    );
  },

  cancelScheduledMessage(conversationId: string, id: string) {
    return http.delete<IApiResponse<ScheduledMessageDto>>(`${API.API_SCHEDULED_MESSAGES(conversationId)}/${id}`);
  },

  pinMessage(conversationId: string, createdAt: number, messageId: string) {
    return http.post<IApiResponse<any>>(
      API.API_MESSAGE_PIN(conversationId, createdAt, messageId)
    );
  },

  unpinMessage(conversationId: string, createdAt: number, messageId: string) {
    return http.delete<IApiResponse<any>>(
      API.API_MESSAGE_PIN(conversationId, createdAt, messageId)
    );
  },

  editMessageContent(conversationId: string, createdAt: number, messageId: string, content: string) {
    return http.patch<IApiResponse<any>>(
      API.API_MESSAGE_DETAIL(conversationId, createdAt, messageId),
      { content }
    );
  },

  getPinnedMessages(conversationId: string, limit: number = 20) {
    return http.get<IApiResponse<any[]>>(
      `${API.API_MESSAGE_PINS(conversationId)}?limit=${limit}`
    );
  },

  // New conversation management functions
  getConversationById(conversationId: string) {
    return http.get<IApiResponse<ConversationDto>>(
      API.API_CONVERSATIONS_DETAIL(conversationId)
    );
  },

  createGroupConversation(data: CreateGroupRequest) {
    return http
      .post<any>(API.API_CONVERSATIONS_CREATE_GROUP, {
        name: data.name,
        memberIds: data.memberIds,
        avatarUrl: data.avatarUrl,
        description: data.description,
      })
      .then((res) => {
        console.log("[chat-service] createGroupConversation response:", res);
        
        if (!res.ok) {
          console.error("[chat-service] createGroupConversation failed:", res.payload);
          throw new Error(res.payload?.message || "Failed to create group");
        }
        
        const raw = res?.payload || {};
        console.log("[chat-service] createGroupConversation raw:", raw);
        const normalized = normalizeConversation(raw);
        return {
          ...res,
          payload: {
            success: true,
            data: normalized,
          },
        };
      });
  },

  createDirectConversation(data: CreateDirectRequest) {
    return http
      .post<any>(API.API_CONVERSATIONS_DIRECT, {
        participantId: data.participantId,
      })
      .then((res) => {
        if (!res.ok) {
          console.error("[chat-service] createDirectConversation failed:", res.payload);
          return res;
        }

        const raw = res?.payload?.data || res?.payload || {};
        const normalized = normalizeConversation(raw);
        return {
          ...res,
          payload: {
            success: true,
            data: normalized,
          },
        };
      });
  },

  updateConversation(conversationId: string, data: UpdateConversationRequest) {
    return http.patch<IApiResponse<ConversationDto>>(
      API.API_CONVERSATIONS_UPDATE(conversationId),
      data
    );
  },

  // Member management
  addMembers(conversationId: string, data: AddMembersRequest) {
    return http.post<IApiResponse<any>>(
      API.API_CONVERSATIONS_ADD_MEMBER(conversationId),
      data
    );
  },

  sendMessage(conversationId: string, content: string, contentType = 'TEXT', attachments: any[] = [], replyToId?: string | null, clientMessageId?: string) {
    return http.post(API.API_CONVERSATIONS_SEND_MESSAGE(conversationId), {
      content,
      contentType,
      attachments,
      reply_to_id: replyToId || undefined,
      client_message_id: clientMessageId || undefined,
    }, clientMessageId ? {
      headers: {
        "Idempotency-Key": clientMessageId,
      },
    } : undefined);
  },

  fetchConversationById(conversationId: string) {
    return http.get(API.API_CONVERSATIONS_DETAIL(conversationId));
  },

  markConversationAsRead(conversationId: string, messageId: string) {
    return http.post<{ readAt: number; messageId: string; unreadCount: number }>(API.API_CONVERSATIONS_READ(conversationId), { messageId });
  },

  pinConversation(conversationId: string) {
    return http.post(API.API_CONVERSATIONS_PIN(conversationId));
  },

  unpinConversation(conversationId: string) {
    return http.delete(API.API_CONVERSATIONS_UNPIN(conversationId));
  },

  fetchPinnedMessages(conversationId: string) {
    return http.get<{ data?: { items?: unknown[] } }>(API.API_MESSAGE_PINS(conversationId));
  },



  updateConversationSettings(conversationId: string, body: UpdateSettingsRequest | UpdateGroupSettingsRequest) {
    return http.patch(API.API_CONVERSATIONS_SETTINGS(conversationId), body);
  },

  updateGroupSettings(conversationId: string, data: UpdateGroupSettingsRequest) {
    return http.patch<IApiResponse<any>>(API.API_CONVERSATIONS_GROUP_SETTINGS(conversationId), data);
  },

  getGroupSettings(conversationId: string) {
    return http.get<IApiResponse<{ conversationId: string; type: string; settings: Required<NonNullable<ConversationDto["settings"]>> }>>(
      API.API_CONVERSATIONS_GROUP_SETTINGS(conversationId)
    );
  },

  getJoinRequests(conversationId: string) {
    return http.get<IApiResponse<{ data: any[] }>>(
      API.API_GROUP_JOIN_REQUESTS(conversationId)
    );
  },

  approveJoinRequest(conversationId: string, requestId: string) {
    return http.post<IApiResponse<any>>(
      API.API_GROUP_JOIN_REQUEST_APPROVE(conversationId, requestId)
    );
  },

  rejectJoinRequest(conversationId: string, requestId: string) {
    return http.post<IApiResponse<any>>(
      API.API_GROUP_JOIN_REQUEST_REJECT(conversationId, requestId)
    );
  },

  sendInvites(conversationId: string, body: SendInviteRequest | AddMembersRequest) {
    return http.post(API.API_CONVERSATIONS_INVITES_SEND(conversationId), body);
  },

  getPendingInvites(status?: string, page = 1, limit = 20) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status) params.append('status', status);
    return http.get(`${API.API_CONVERSATIONS_INVITES_PENDING}?${params.toString()}`);
  },

  acceptInvite(conversationId: string, inviteId: string) {
    return http.post(API.API_CONVERSATIONS_INVITES_ACCEPT(conversationId, inviteId));
  },

  rejectInvite(conversationId: string, inviteId: string) {
    return http.post(API.API_CONVERSATIONS_INVITES_REJECT(conversationId, inviteId));
  },

  cancelInvite(conversationId: string, inviteId: string) {
    return http.post(API.API_CONVERSATIONS_INVITES_CANCEL(conversationId, inviteId));
  },

  getPolls(conversationId: string, status?: "open" | "closed") {
    const query = status ? `?status=${status}&limit=100` : "?limit=100";
    return http.get<IApiResponse<any>>(`${API.API_CONVERSATIONS_POLLS_LIST(conversationId)}${query}`);
  },

  async createPoll(conversationId: string, body: CreatePollRequest) {
    const response = await http.post<{ message?: string }>(API.API_CONVERSATIONS_POLLS_CREATE(conversationId), body);
    if (!response.ok) throw new Error(response.payload?.message || "Không thể tạo bình chọn");
    return response;
  },

  async votePoll(conversationId: string, pollId: string, body: VotePollRequest) {
    const response = await http.post<{ message?: string }>(API.API_CONVERSATIONS_POLLS_VOTE(conversationId, pollId), body);
    if (!response.ok) throw new Error(response.payload?.message || "Không thể gửi bình chọn");
    return response;
  },

  async withdrawVote(conversationId: string, pollId: string) {
    const response = await http.delete<{ message?: string }>(API.API_CONVERSATIONS_POLLS_WITHDRAW(conversationId, pollId));
    if (!response.ok) throw new Error(response.payload?.message || "Không thể hủy bình chọn");
    return response;
  },

  closePoll(conversationId: string, pollId: string) {
    return http.post(API.API_CONVERSATIONS_POLLS_CLOSE(conversationId, pollId));
  },

  async deletePoll(conversationId: string, pollId: string) {
    const response = await http.delete<{ message?: string; messageIds?: string[] }>(API.API_CONVERSATIONS_POLLS_DELETE(conversationId, pollId));
    if (!response.ok) throw new Error(response.payload?.message || "Không thể xóa cuộc bình chọn");
    return response;
  },

  updatePoll(conversationId: string, pollId: string, body: { question?: string }) {
    return http.patch(API.API_CONVERSATIONS_POLLS_UPDATE(conversationId, pollId), body);
  },

  addPollOption(conversationId: string, pollId: string, label: string) {
    return http.post(API.API_CONVERSATIONS_POLLS_ADD_OPTION(conversationId, pollId), { label });
  },

  removePollOption(conversationId: string, pollId: string, optionId: string) {
    return http.delete(API.API_CONVERSATIONS_POLLS_REMOVE_OPTION(conversationId, pollId, optionId));
  },

  getGroupInviteLink(conversationId: string) {
    return http.get<IApiResponse<{ inviteCode: string; inviteLink: string }>>(
      API.API_GROUP_INVITE_LINK(conversationId)
    );
  },

  resetGroupInviteLink(conversationId: string) {
    return http.post<IApiResponse<{ inviteCode: string; inviteLink: string }>>(
      API.API_GROUP_INVITE_LINK_RESET(conversationId)
    );
  },

  joinGroupByCode(inviteCode: string) {
    return http.post<IApiResponse<{ conversationId: string; status?: string; message?: string }>>(
      API.API_JOIN_GROUP_BY_CODE(inviteCode)
    );
  },

deleteMessage(conversationId: string, createdAt: number, messageId: string) {
    return http.delete(`/api/messages/${conversationId}/${createdAt}/${messageId}`);
  },

  leaveConversation(conversationId: string) {
    return http.post(API.API_CONVERSATIONS_LEAVE(conversationId));
  },

  disbandGroup(conversationId: string) {
    return http.post(API.API_CONVERSATIONS_DISBAND(conversationId));
  },

  removeMember(conversationId: string, memberId: string) {
    return http.delete(API.API_CONVERSATIONS_REMOVE_MEMBER(conversationId, memberId));
  },

  updateMemberRole(conversationId: string, memberId: string, role: 'ADMIN' | 'MEMBER') {
    return http.patch(API.API_CONVERSATIONS_UPDATE_ROLE(conversationId, memberId), { role: role.toLowerCase() });
  },

  transferOwnership(conversationId: string, newOwnerId: string) {
    return http.post(API.API_CONVERSATIONS_TRANSFER_OWNERSHIP(conversationId), { newOwnerId });
  },

  getLinkPreview(url: string) {
    return http.get<IApiResponse<{
      title?: string;
      description?: string;
      image?: string;
      siteName?: string;
      url: string;
    }>>(`${API.API_CONVERSATIONS_LINK_PREVIEW}?url=${encodeURIComponent(url)}`);
  },
};
