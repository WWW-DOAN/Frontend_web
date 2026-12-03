"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from "react";
import { Box, Typography, Button, ButtonBase, IconButton, Menu, MenuItem, Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions } from "@mui/material";
import { styled } from "@mui/material/styles";
import PollOutlinedIcon from "@mui/icons-material/PollOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import PhoneInTalkIcon from "@mui/icons-material/PhoneInTalk";
import VideocamIcon from "@mui/icons-material/Videocam";

import ChatHeader from "./ChatHeader";
import MessageList, { canSelectMessage } from "./MessageList";
import ChatInput from "./ChatInput";
import PollsListDialog from "./PollsListDialog";
import CreatePollModal from "./CreatePollModal";
import EditPollModal from "./EditPollModal";
import ShareContactModal from "./ShareContactModal";
import CreateReminderModal from "./CreateReminderModal";
import CreateNoteModal from "./CreateNoteModal";
import CreateTodoModal from "./CreateTodoModal";
import { chatService } from "@/src/common/service/chat-service";
import { watchActiveGroupCall, type ActiveGroupCall } from "@/src/common/helpers/activeGroupCall";
import { ConversationPoll } from "@/src/common/interface/conversation-interface";
import { useChatStore } from "@/src/common/store/useChatStore";
import { useShallow } from "zustand/react/shallow";
import { useCallStore } from "@/src/common/store/useCallStore";
import { markVisibleConversationRead } from "@/src/common/action/chat.action";
import { handleIncomingGroupCall } from "@/src/common/action/call.action";
import {
  deleteMessage,
  deleteMessagesForMe,
  editMessage,
  loadMoreMessages,
  openConversation,
  pinMessage,
  sendMessage,
  unpinMessage,
} from "@/src/common/action/chat.action";
import { UiMessage, AttachmentDto } from "@/src/common/interface/chat-interface";
import { ChatAttachmentPayload } from "@/src/common/interface/media-interface";
import PinnedMessageBarComponent from "./PinnedMessageBar";
import ForwardMessageDialog from "./ForwardMessageDialog";
import MediaPreviewModal from "@/src/common/components/MediaPreviewModal";
import { MediaPreviewItem } from "@/src/common/components/MediaPreviewModal";
import TypingIndicator from "./TypingIndicator";
import { useTrans } from "@/src/common/utilities/hook/trans";
import { buildPollTimeline } from "@/src/common/helpers/pollTimeline.helpers";
import { useFriendStore } from "@/src/common/store/useFriendStore";
import { isDirectConversationBlocked } from "@/src/common/helpers/messageBlock.helpers";

interface ChatPanelProps {
  accessToken: string;
  currentUserId: string;
  conversationId: string;
  title?: string;
  onToggleSearch?: () => void;
  onToggleInfo?: () => void;
  onBackClick?: () => void;
  focusRequest?: { conversationId: string; messageId: string; nonce?: number } | null;
}

const Root = styled(Box)({
  width: "100%",
  height: "100%",
  background: "var(--app-chat-bg)",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  minHeight: 0,
});

const HeaderWrap = styled(Box)({
  height: 70,
  minHeight: 70,
  maxHeight: 70,
  flexShrink: 0,
  borderBottom: "1px solid var(--app-border)",
  background: "var(--app-surface)",
});

const MessageListWrap = styled(Box)({
  flex: 1,
  minHeight: 0,
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
});

const InputWrap = styled(Box)({
  minHeight: 50,
  flexShrink: 0,
});

export default function ChatPanel({
  accessToken,
  currentUserId,
  conversationId,
  title,
  onToggleSearch,
  onToggleInfo,
  onBackClick,
  focusRequest,
}: ChatPanelProps) {
  const t = useTrans();
  const listRef = useRef<HTMLDivElement | null>(null);

  const isAutoScrollingRef = useRef(false);
  const wasAtBottomRef = useRef(true);
  const scrollHideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const prevConversationIdRef = useRef<string | null>(null);
  const prevFirstMessageIdRef = useRef<string | null>(null);
  const prevLastMessageIdRef = useRef<string | null>(null);

  const isLoadingMoreRef = useRef(false);
  const prevScrollHeightRef = useRef(0);

  const scrollIntentRef = useRef<"none" | "open" | "load-more">("none");
  const consumedFocusRef = useRef<string | null>(null);

  const [showScrollbar, setShowScrollbar] = useState(false);
  const [replyMessageId, setReplyMessageId] = useState<string | null>(null);
  const [replyMessageData, setReplyMessageData] = useState<{ messageId: string; body: string; senderName?: string } | null>(null);
  const [forwardTarget, setForwardTarget] = useState<{
    messageIds: string[];
    conversationId: string;
    fromSelection?: boolean;
  } | null>(null);
  const [selection, setSelection] = useState<{ conversationId: string; ids: Set<string> } | null>(null);
  const [savingSelection, setSavingSelection] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ conversationId: string; ids: string[] } | null>(null);
  const [deletingMessages, setDeletingMessages] = useState(false);
  const [mediaPreview, setMediaPreview] = useState<{ open: boolean; mediaList: MediaPreviewItem[]; initialIndex: number }>({
    open: false,
    mediaList: [],
    initialIndex: 0,
  });

  const [polls, setPolls] = useState<ConversationPoll[]>([]);
  const [pollNow, setPollNow] = useState(() => Date.now());
  const [showPollsList, setShowPollsList] = useState(false);
  const [selectedPinnedPollId, setSelectedPinnedPollId] = useState<string | null>(null);
  const [pollMenuAnchor, setPollMenuAnchor] = useState<HTMLElement | null>(null);
  const [showCreatePollModal, setShowCreatePollModal] = useState(false);
  const [editingPoll, setEditingPoll] = useState<ConversationPoll | null>(null);
  const [showShareContactModal, setShowShareContactModal] = useState(false);
  const [showCreateReminderModal, setShowCreateReminderModal] = useState(false);
  const [showCreateNoteModal, setShowCreateNoteModal] = useState(false);
  const [showCreateTodoModal, setShowCreateTodoModal] = useState(false);
  const [activeGroupCall, setActiveGroupCall] = useState<ActiveGroupCall | null>(null);
  const [savedMessageIds, setSavedMessageIds] = useState<Set<string>>(() => new Set());
  const [saveToast, setSaveToast] = useState<{ open: boolean; message: string; severity: "success" | "error" }>({
    open: false,
    message: "",
    severity: "success",
  });
  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null);
  const callActive = useCallStore((s) => s.active);
  const callStatus = useCallStore((s) => s.status);

  const {
    socketConnected,
    messagesByConversation,
    paginationByConversation,
    pinnedMessagesByConversation,
    typingUsersByConversation,
    listConversation,
    error,
  } = useChatStore(useShallow((s) => ({
    socketConnected: s.socketConnected,
    messagesByConversation: s.messagesByConversation,
    paginationByConversation: s.paginationByConversation,
    pinnedMessagesByConversation: s.pinnedMessagesByConversation,
    typingUsersByConversation: s.typingUsersByConversation,
    listConversation: s.listConversation,
    error: s.error,
  })));

  const conversation = useMemo(
    () => listConversation.find((c) => c.id === conversationId),
    [listConversation, conversationId]
  );
  const conversationDetail = useChatStore(
    (s) => s.conversationDetailById?.[conversationId]
  );
  const isGroup = conversation?.type === "group" || conversation?.type === "GROUP";
  const members = (conversation?.members || []) as any[];
  const blockedUsers = useFriendStore(s => s.blockedUsers);
  const isBlocked = isDirectConversationBlocked(conversationDetail || conversation, currentUserId, blockedUsers);

  const groupPermissions = useMemo(() => {
    const fromDetail = conversationDetail?.settings ?? conversation?.settings;
    return fromDetail?.permissions ?? {};
  }, [conversationDetail?.settings, conversation?.settings]);

  const isGroupAdmin = useMemo(() => {
    const memberList = (conversationDetail?.members?.length
      ? conversationDetail.members
      : members) as any[];
    const me = memberList.find(
      (m: any) => (m.userId || m.id) === currentUserId
    );
    return me?.role === "OWNER" || me?.role === "ADMIN";
  }, [conversationDetail, members, currentUserId]);

  const canSend = !isGroup || isGroupAdmin || groupPermissions.canSendMessage !== false;
  const canSendMedia = !isGroup || isGroupAdmin || groupPermissions.canSendMedia !== false;
  const canCreatePoll = !isGroup || isGroupAdmin || groupPermissions.canCreatePolls !== false;
  const activePolls = polls.filter(poll => poll.status === "OPEN"
    && (!poll.expiresAt || new Date(poll.expiresAt).getTime() > pollNow));
  const pinnedPoll = activePolls.find(poll => poll.id === selectedPinnedPollId) || activePolls[0];

  const showPollInChat = (pollId: string) => {
    setSelectedPinnedPollId(pollId);
    setPollMenuAnchor(null);
    const wrap = listRef.current;
    const card = wrap?.querySelector<HTMLElement>(`[data-poll-id="${pollId}"]`);
    if (!wrap || !card) return;
    wasAtBottomRef.current = false;
    const top = wrap.scrollTop + card.getBoundingClientRect().top - wrap.getBoundingClientRect().top
      - Math.max(0, (wrap.clientHeight - card.offsetHeight) / 2);
    wrap.scrollTo({ top, behavior: "smooth" });
  };

  const fetchPolls = useCallback(async () => {
    if (!conversationId) return;
    try {
      const responses = await Promise.all([
        chatService.getPolls(conversationId),
        chatService.getPolls(conversationId, "open"),
      ]);
      const lists = responses.flatMap(res => {
        const list = res?.data?.data || res?.data || [];
        return Array.isArray(list) ? list : [];
      });
      setPolls([...new Map(lists.map(poll => [poll.id, poll])).values()]);
      setPollNow(Date.now());
    } catch {
      // silently ignore
    }
  }, [conversationId]);

  useEffect(() => {
    const timer = setInterval(() => setPollNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setPolls([]);
    setShowPollsList(false);
    setSelectedPinnedPollId(null);
    setPollMenuAnchor(null);
    void fetchPolls();
    if (!isGroup) {
      setShowPollsList(false);
      setActiveGroupCall(null);
    }
  }, [conversationId, isGroup, fetchPolls]);

  useEffect(() => {
    const handlePollUpdate = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.conversationId === conversationId) void fetchPolls();
    };
    window.addEventListener("chat:poll-updated", handlePollUpdate);
    return () => window.removeEventListener("chat:poll-updated", handlePollUpdate);
  }, [conversationId, fetchPolls]);

  useEffect(() => {
    setActiveGroupCall(null);
    if (!isGroup || !conversationId) return;
    return watchActiveGroupCall(conversationId, setActiveGroupCall);
  }, [conversationId, isGroup, callStatus]);

  useEffect(() => {
    const handleOpenModal = (e: Event) => {
      const modalType = (e as CustomEvent).detail;
      if (modalType === "poll") setShowCreatePollModal(true);
      else if (modalType === "note") setShowCreateNoteModal(true);
      else if (modalType === "reminder") setShowCreateReminderModal(true);
      else if (modalType === "todo") setShowCreateTodoModal(true);
      else if (modalType === "contact") setShowShareContactModal(true);
      else if (modalType === "view_polls") setShowPollsList(true);
    };
    window.addEventListener("chat:open_modal", handleOpenModal);
    return () => window.removeEventListener("chat:open_modal", handleOpenModal);
  }, []);

  const handleShareContact = (contact: { userId: string; displayName: string; avatarUrl?: string; phone?: string }) => {
    const contactAttachment: ChatAttachmentPayload = {
      key: contact.userId,
      name: contact.displayName,
      url: contact.avatarUrl,
      size: contact.phone ? Number(contact.phone.replace(/\D/g, "")) : 0,
      type: "contact",
      contentType: "application/contact",
      content_type: "application/contact",
      visibility: "public",
    };
    sendMessage(conversationId, `[Danh thiếp] ${contact.displayName}`, [contactAttachment]);
  };

  const messages = useMemo(
    () => buildPollTimeline(messagesByConversation[conversationId] || [], polls),
    [messagesByConversation, conversationId, polls]
  );
  const activeSelection = selection?.conversationId === conversationId ? selection : null;
  const eligibleMessages = useMemo(() => messages.filter(canSelectMessage), [messages]);
  const selectedIds = activeSelection
    ? new Set(eligibleMessages.filter((message) => activeSelection.ids.has(message.messageId)).map((message) => message.messageId))
    : undefined;
  const unsavedSelectedIds = [...(selectedIds ?? [])].filter((id) => !savedMessageIds.has(id));

  useEffect(() => {
    setSelection(null);
    setForwardTarget(null);
    setDeleteTarget(null);
  }, [conversationId]);

  const toggleMessageSelection = (messageId: string) => {
    setSelection((previous) => {
      const ids = new Set(previous?.conversationId === conversationId ? previous.ids : []);
      if (ids.has(messageId)) ids.delete(messageId);
      else ids.add(messageId);
      return { conversationId, ids };
    });
  };

  const removeCompletedSelection = (completed: ReadonlySet<string>) => {
    setSelection((previous) => {
      if (previous !== activeSelection || !previous) return previous;
      const ids = new Set([...previous.ids].filter((id) => !completed.has(id)));
      return { ...previous, ids };
    });
  };

  const pagination = paginationByConversation[conversationId];
  const loadingMore = pagination?.loadingMore;
  const loading = pagination?.loading;

  const pinnedMessages = useMemo(
    () => pinnedMessagesByConversation[conversationId] || [],
    [pinnedMessagesByConversation, conversationId]
  );

  useEffect(() => {
    const handleScrollPinned = () => {
      if (pinnedMessages.length > 0) {
        const firstPinned = pinnedMessages[0];
        const el = document.getElementById(`msg-${firstPinned.messageId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.style.backgroundColor = "var(--app-message-highlight)";
          setTimeout(() => {
            el.style.backgroundColor = "";
          }, 2000);
        }
      }
    };
    window.addEventListener("chat:scroll_to_pinned", handleScrollPinned);
    return () => window.removeEventListener("chat:scroll_to_pinned", handleScrollPinned);
  }, [pinnedMessages]);

  const firstMessageId = messages[0]?.messageId ?? null;
  const lastMessageId = messages[messages.length - 1]?.messageId ?? null;

  useEffect(() => {
    useChatStore.setState({ viewingConversationId: conversationId });
    const acknowledgeVisibleMessages = () => {
      const wrap = listRef.current;
      if (!wrap || useChatStore.getState().paginationByConversation[conversationId]?.loading) return;
      if (wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight <= 80) {
        void markVisibleConversationRead(conversationId);
      }
    };
    // Run after the initial scroll has placed the newest messages in view.
    const frame = requestAnimationFrame(() => requestAnimationFrame(acknowledgeVisibleMessages));
    window.addEventListener("focus", acknowledgeVisibleMessages);
    document.addEventListener("visibilitychange", acknowledgeVisibleMessages);
    const wrap = listRef.current;
    wrap?.addEventListener("scroll", acknowledgeVisibleMessages);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("focus", acknowledgeVisibleMessages);
      document.removeEventListener("visibilitychange", acknowledgeVisibleMessages);
      wrap?.removeEventListener("scroll", acknowledgeVisibleMessages);
      if (useChatStore.getState().viewingConversationId === conversationId) {
        useChatStore.setState({ viewingConversationId: null });
      }
    };
  }, [conversationId, lastMessageId, loading]);

  const scrollToBottomStable = () => {
    const wrap = listRef.current;
    if (!wrap) return;
    isAutoScrollingRef.current = true;

    requestAnimationFrame(() => {
      const node1 = listRef.current;
      if (!node1) {
        isAutoScrollingRef.current = false;
        return;
      }

      node1.scrollTop = node1.scrollHeight;

      requestAnimationFrame(() => {
        const node2 = listRef.current;
        if (!node2) {
          isAutoScrollingRef.current = false;
          return;
        }

        node2.scrollTop = node2.scrollHeight;

        requestAnimationFrame(() => {
          isAutoScrollingRef.current = false;
        });
      });
    });
  };

  const tryLoadMore = async () => {
    const wrap = listRef.current;
    if (!wrap || !conversationId || loading || loadingMore || !pagination?.hasMore) {
      return;
    }
    prevScrollHeightRef.current = wrap.scrollHeight;
    isLoadingMoreRef.current = true;
    scrollIntentRef.current = "load-more";
    await loadMoreMessages(conversationId);
  };

  const handleScroll = () => {
    if (isAutoScrollingRef.current) return;
    const wrap = listRef.current;
    if (!wrap) return;
    wasAtBottomRef.current = wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight <= 80;

    setShowScrollbar(true);
    if (scrollHideTimeoutRef.current) clearTimeout(scrollHideTimeoutRef.current);
    scrollHideTimeoutRef.current = setTimeout(() => setShowScrollbar(false), 800);

    if (scrollIntentRef.current === "none" && wrap.scrollTop <= 80) {
      void tryLoadMore();
    }
  };
  const handleReplyMessage = (msg: UiMessage) => {
    setReplyMessageId(msg.messageId);
    setReplyMessageData({
      messageId: msg.messageId,
      body: msg.body || "",
      senderName: msg.senderName,
    });
  };

  const handleCancelReply = () => {
    setReplyMessageId(null);
    setReplyMessageData(null);
  };

  const refreshSavedMessageIds = useCallback(async () => {
    try {
      const response = await chatService.fetchSavedMessages({ limit: 100 });
      const page = (response.data as any)?.data ?? response.data;
      const items = Array.isArray(page?.items) ? page.items : [];
      setSavedMessageIds(new Set(items.map((item: any) => item.messageId)));
    } catch (err) {
      console.warn("[ChatPanel] Cannot load saved message ids:", err);
    }
  }, []);

  useEffect(() => {
    void refreshSavedMessageIds();
  }, [refreshSavedMessageIds]);

  const saveMessages = useCallback(async (messageIds: string[]) => {
    const saved = new Set<string>();
    for (const id of messageIds) {
      try {
        const response = await chatService.saveMessage(id);
        if (response.ok) saved.add(id);
      } catch {
        // Keep failed messages selected so the user can retry.
      }
    }
    const failed = messageIds.length - saved.size;
    setSavedMessageIds((prev) => new Set([...prev, ...saved]));
    setSaveToast({
      open: true,
      severity: failed ? "error" : "success",
      message: failed
        ? `Đã lưu ${saved.size}/${messageIds.length} tin nhắn. Vui lòng thử lại các tin chưa lưu.`
        : `Đã lưu ${saved.size} tin nhắn`,
    });
    return saved;
  }, []);

  const handleSaveSelection = async () => {
    if (savingSelection || unsavedSelectedIds.length === 0) return;
    setSavingSelection(true);
    try {
      const saved = await saveMessages(unsavedSelectedIds);
      if (saved.size === unsavedSelectedIds.length) {
        setSelection((previous) => previous === activeSelection ? null : previous);
      } else {
        removeCompletedSelection(new Set([...saved, ...savedMessageIds]));
      }
    } finally {
      setSavingSelection(false);
    }
  };

  const confirmDeleteMessages = async () => {
    if (!deleteTarget || deleteTarget.conversationId !== conversationId || deletingMessages) return;
    setDeletingMessages(true);
    try {
      const hidden = await deleteMessagesForMe(conversationId, deleteTarget.ids);
      const complete = hidden.size === deleteTarget.ids.length;
      if (complete && activeSelection) {
        setSelection((previous) => previous === activeSelection ? null : previous);
      } else if (hidden.size) {
        removeCompletedSelection(hidden);
      }
      if (replyMessageId && hidden.has(replyMessageId)) {
        setReplyMessageId((previous) => previous === replyMessageId ? null : previous);
        setReplyMessageData((previous) => previous?.messageId === replyMessageId ? null : previous);
      }
      setSaveToast({
        open: true,
        severity: complete ? "success" : "error",
        message: complete
          ? `Đã xóa ${hidden.size} tin nhắn ở phía bạn.`
          : `Đã xóa ${hidden.size}/${deleteTarget.ids.length} tin nhắn. Vui lòng thử lại các tin chưa xóa.`,
      });
    } finally {
      setDeleteTarget((previous) => previous === deleteTarget ? null : previous);
      setDeletingMessages(false);
    }
  };

  const handleUnsaveMessage = useCallback(async (messageId: string) => {
    try {
      const response = await chatService.unsaveMessage(messageId);
      if (!response.ok) throw new Error("unsave failed");
      setSavedMessageIds((prev) => {
        const next = new Set(prev);
        next.delete(messageId);
        return next;
      });
      setSaveToast({ open: true, message: "Đã bỏ lưu tin nhắn", severity: "success" });
    } catch (err) {
      console.error("[ChatPanel] unsave message failed:", err);
      setSaveToast({ open: true, message: "Không thể bỏ lưu tin nhắn. Vui lòng thử lại.", severity: "error" });
    }
  }, []);

  useEffect(() => {
    if (!focusedMessageId) return;
    const timer = setTimeout(() => setFocusedMessageId(null), 2400);
    return () => clearTimeout(timer);
  }, [focusedMessageId]);

  useEffect(() => {
    if (!focusRequest || focusRequest.conversationId !== conversationId) return;
    const key = `${focusRequest.conversationId}:${focusRequest.messageId}:${focusRequest.nonce ?? ""}`;
    if (consumedFocusRef.current === key) return;

    let cancelled = false;
    const attempt = () => {
      const element = document.getElementById(`msg-${focusRequest.messageId}`);
      if (!element) return false;
      consumedFocusRef.current = key;
      setFocusedMessageId(focusRequest.messageId);
      element.scrollIntoView({ behavior: "smooth", block: "center" });
      return true;
    };

    if (attempt()) return;

    const timers = [250, 600, 1200, 2000].map((delay) =>
      setTimeout(() => {
        if (!cancelled) attempt();
      }, delay)
    );

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [focusRequest, conversationId, messages]);

  useEffect(() => {
    if (!conversationId) return;
    prevConversationIdRef.current = conversationId;
    wasAtBottomRef.current = true;
    scrollIntentRef.current = "open";
    isLoadingMoreRef.current = false;
    prevScrollHeightRef.current = 0;
    prevFirstMessageIdRef.current = null;
    prevLastMessageIdRef.current = null;

    openConversation(conversationId);
  }, [conversationId]);

  useLayoutEffect(() => {
    const wrap = listRef.current;
    if (!wrap) return;

    const intent = scrollIntentRef.current;
    // Case 1: Vào conversation / đổi conversation
    if (intent === "open" && !loading && !loadingMore && messages.length > 0) {
      console.log("[layoutEffect:open -> scroll bottom]");
      scrollToBottomStable();
      scrollIntentRef.current = "none";
      prevFirstMessageIdRef.current = firstMessageId;
      prevLastMessageIdRef.current = lastMessageId;
      return;
    }

    // Case 2: Load more xong -> giữ vị trí đọc
    if (intent === "load-more" && !loadingMore) {
      console.log("[layoutEffect:load-more -> keep current position]", {
        scrollTopCurrent: wrap.scrollTop,
        scrollHeightCurrent: wrap.scrollHeight,
      });

      isLoadingMoreRef.current = false;
      scrollIntentRef.current = "none";

      prevFirstMessageIdRef.current = firstMessageId;
      prevLastMessageIdRef.current = lastMessageId;
      return;
    }
    // Case 3: Tin nhắn mới append (intent = "none", lastMessageId thay đổi)
    if (intent === "none" && !isLoadingMoreRef.current) {
      const prevLastMessageId = prevLastMessageIdRef.current;
      const isAppendedNewMessage =
        !!prevLastMessageId &&
        !!lastMessageId &&
        prevLastMessageId !== lastMessageId;

      if (isAppendedNewMessage && !loading && !loadingMore && wasAtBottomRef.current) {
        requestAnimationFrame(() => scrollToBottomStable());
      }

      prevFirstMessageIdRef.current = firstMessageId;
      prevLastMessageIdRef.current = lastMessageId;
    }
  }, [conversationId, messages, firstMessageId, lastMessageId, loading, loadingMore]);

  const typingUsers = (conversationId ? typingUsersByConversation[conversationId] : undefined) || [];
  useEffect(() => {
    if (typingUsers.length > 0 && !loading && !loadingMore) {
      scrollToBottomStable();
    }
  }, [typingUsers.length, loading, loadingMore]);
  useEffect(() => {
    return () => {
      if (scrollHideTimeoutRef.current) {
        clearTimeout(scrollHideTimeoutRef.current);
      }
    };
  }, []);

  return (
    <Root>
      <HeaderWrap>
        <ChatHeader
          conversationId={conversationId}
          socketConnected={socketConnected}
          error={error}
          onToggleSearch={onToggleSearch}
          onToggleInfo={onToggleInfo}
          selectingMessages={Boolean(activeSelection)}
          onSelectMessages={!savingSelection && (activeSelection || eligibleMessages.length)
            ? () => setSelection(activeSelection ? null : { conversationId, ids: new Set() })
            : undefined}
          onBackClick={onBackClick}
        />
      </HeaderWrap>

      {isGroup && activeGroupCall && !callActive && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: 2,
            py: 1,
            bgcolor: "var(--app-success-bg)",
            borderBottom: "1px solid var(--app-border)",
            gap: 1.5,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {activeGroupCall.type === "VIDEO" ? (
              <VideocamIcon sx={{ fontSize: 20, color: "var(--app-success-text)" }} />
            ) : (
              <PhoneInTalkIcon sx={{ fontSize: 20, color: "var(--app-success-text)" }} />
            )}
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: "var(--app-success-text)" }}>
              {activeGroupCall.type === "VIDEO"
                ? "Cuộc gọi video nhóm đang diễn ra"
                : "Cuộc gọi thoại nhóm đang diễn ra"}
            </Typography>
          </Box>
          <Button
            size="small"
            variant="contained"
            onClick={() => {
              useCallStore.getState().receiveCall({
                callId: activeGroupCall.sessionId,
                conversationId,
                callerId: "",
                callerName: title || conversation?.name || t("CHAT.CALL_GROUP"),
                type: "GROUP",
                groupCallType: activeGroupCall.type,
                sfuRoomId: activeGroupCall.sfuRoomId,
                sessionId: activeGroupCall.sessionId,
              });
              void handleIncomingGroupCall(
                conversationId,
                activeGroupCall.sessionId,
                activeGroupCall.sfuRoomId,
                activeGroupCall.type
              );
            }}
            sx={{
              bgcolor: "#10B981",
              textTransform: "none",
              fontWeight: 600,
              fontSize: 12,
              px: 2,
              borderRadius: "16px",
              boxShadow: "none",
              "&:hover": { bgcolor: "#059669", boxShadow: "none" },
            }}
          >
            Tham gia
          </Button>
        </Box>
      )}

      {pinnedMessages.length > 0 && (
        <PinnedMessageBarComponent
          messages={pinnedMessages.map((m: any) => {
            const nestedMsg = m.message;
            return {
              messageId: m.messageId || m.id,
              body: nestedMsg?.body || m.body || m.content || "",
              content: nestedMsg?.body || m.body || m.content || "",
              senderId: nestedMsg?.senderId || m.senderId,
              senderName: m.senderName || "",
              createdAt: nestedMsg?.createdAt || m.createdAt,
              attachments: nestedMsg?.attachments || m.attachments || [],
              pinnedBy: m.pinnedBy,
              pinnedAt: m.pinnedAt ? new Date(m.pinnedAt).getTime() : undefined,
              timestamp: (nestedMsg?.createdAt || m.createdAt)
                ? new Date(nestedMsg?.createdAt || m.createdAt).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
                : "",
            };
          })}
          currentUserId={currentUserId}
          onUnpin={(messageId) => {
            const msg = pinnedMessages.find(
              (m: any) => m.messageId === messageId || m.id === messageId
            );
            if (msg) {
              unpinMessage(conversationId, messageId, msg.createdAt ?? Date.now());
            }
          }}
          onMessageClick={(messageId) => {
            const element = document.getElementById(`msg-${messageId}`);
            if (element) {
              element.scrollIntoView({ behavior: "smooth", block: "center" });
              element.style.transition = "background-color 0.3s ease";
              element.style.backgroundColor = "var(--app-message-highlight)";
              setTimeout(() => {
                element.style.backgroundColor = "transparent";
              }, 1500);
            }
          }}
        />
      )}

      {isGroup && pinnedPoll && (
        <Box
          component="section"
          aria-label="Bình chọn đã ghim"
          sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0, minWidth: 0, mx: 1, my: 0.75, px: 1.5, height: 62, boxSizing: "border-box", bgcolor: "var(--app-surface)", border: "1px solid var(--app-border)", borderRadius: 1 }}
        >
          <ButtonBase
            onClick={() => showPollInChat(pinnedPoll.id)}
            aria-label={`Xem bình chọn: ${pinnedPoll.question}`}
            sx={{ display: "flex", justifyContent: "flex-start", gap: 1.25, flex: 1, minWidth: 0, height: "100%", textAlign: "left", borderRadius: 1 }}
          >
            <PollOutlinedIcon sx={{ fontSize: 23, color: "#22C55E", flexShrink: 0 }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 600, color: "var(--app-text)" }}>Bình chọn</Typography>
              <Typography noWrap sx={{ fontSize: 13, color: "var(--app-text-secondary)", mt: 0.25 }}>{pinnedPoll.question}</Typography>
            </Box>
          </ButtonBase>
          {activePolls.length > 1 && (
            <Button
              size="small"
              variant="outlined"
              endIcon={<ExpandMoreIcon sx={{ fontSize: "16px !important" }} />}
              onClick={event => setPollMenuAnchor(event.currentTarget)}
              aria-haspopup="menu"
              aria-expanded={Boolean(pollMenuAnchor)}
              sx={{ textTransform: "none", flexShrink: 0, color: "var(--app-text-secondary)", borderColor: "#CBD5E1", py: 0, px: 1, fontSize: 13 }}
            >
              +{activePolls.length - 1} ghim
            </Button>
          )}
          <IconButton size="small" aria-label="Xem tất cả bình chọn" onClick={() => setShowPollsList(true)}><MoreHorizIcon fontSize="small" /></IconButton>
          <Menu anchorEl={pollMenuAnchor} open={Boolean(pollMenuAnchor)} onClose={() => setPollMenuAnchor(null)} slotProps={{ paper: { sx: { maxWidth: 340 } } }}>
            {activePolls.slice(0, 5).map(poll => (
              <MenuItem key={poll.id} selected={poll.id === pinnedPoll.id} onClick={() => showPollInChat(poll.id)} sx={{ gap: 1, maxWidth: "100%" }}>
                <PollOutlinedIcon sx={{ fontSize: 18, color: "#22C55E", flexShrink: 0 }} />
                <Typography noWrap sx={{ fontSize: 14 }}>{poll.question}</Typography>
              </MenuItem>
            ))}
          </Menu>
        </Box>
      )}

      <MessageListWrap>
        <MessageList
          listRef={listRef}
          messages={messages}
          onReplyMessage={handleReplyMessage}
          currentUserId={currentUserId}
          conversationId={conversationId}
          pagination={pagination}
          polls={polls}
          onRefreshPolls={fetchPolls}
          onEditPoll={setEditingPoll}
          onOpenPoll={showPollInChat}
          onLoadMore={loadMoreMessages}
          onDeleteMessage={(conversationId, messageId) => { const msg = messages.find((m) => m.messageId === messageId); return deleteMessage(conversationId, messageId, msg?.createdAt ?? Date.now()); }}
          onDeleteForMe={(id) => setDeleteTarget({ conversationId, ids: [id] })}
          onScroll={handleScroll}
          showScrollbar={showScrollbar}
          onForwardMessage={(msgId, convId) => setForwardTarget({ messageIds: [msgId], conversationId: convId })}
          selectedMessageIds={selectedIds}
          selectionBusy={savingSelection}
          onSelectMessage={toggleMessageSelection}
          savedMessageIds={savedMessageIds}
          onSaveMessage={(id) => void saveMessages([id])}
          onUnsaveMessage={handleUnsaveMessage}
          focusedMessageId={focusedMessageId}
          onEditMessage={editMessage}
          onImageClick={(url, mediaList, index) => {
            const items: MediaPreviewItem[] = (mediaList || []).map((att) => {
              const contentType = (att.contentType || (att as any).content_type || "").toLowerCase();
              const isVideo = att.type?.toLowerCase() === "video" || contentType.startsWith("video/");
              return {
                key: att.url || att.thumbnailUrl || att.key || "",
                name: att.name || t("CHAT.FILE"),
                type: isVideo ? "video" : "image",
              };
            });
            if (items.length > 0) {
              setMediaPreview({ open: true, mediaList: items, initialIndex: index || 0 });
            } else if (url) {
              const isVideoUrl = url.toLowerCase().endsWith(".mp4") || url.toLowerCase().endsWith(".webm");
              setMediaPreview({
                open: true,
                mediaList: [{ key: url, name: t("CHAT.FILE"), type: isVideoUrl ? "video" : "image" }],
                initialIndex: 0,
              });
            }
          }}
        />
      </MessageListWrap>

      {typingUsersByConversation[conversationId]?.length > 0 && (
        <TypingIndicator
          names={typingUsersByConversation[conversationId]
            .slice(0, 2)
            .map((u) => u.displayName || t("CHAT.SOMEONE"))}
          count={typingUsersByConversation[conversationId].length}
          isBot={typingUsersByConversation[conversationId].some((u) => u.isBot || u.displayName === "ZAi")}
        />
      )}

      {selectedIds && (
        <Box
          role="group"
          aria-label="Thao tác với tin nhắn đã chọn"
          sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, p: 1.5, bgcolor: "background.paper", borderTop: 1, borderColor: "divider", flexShrink: 0 }}
        >
          <Typography role="status" variant="body2" sx={{ flexGrow: 1 }}>
            Đã chọn {selectedIds.size} tin nhắn
          </Typography>
          <Button size="small" disabled={savingSelection} onClick={() => setSelection(null)}>Hủy chọn</Button>
          <Button size="small" disabled={unsavedSelectedIds.length === 0 || savingSelection} onClick={handleSaveSelection}>
            {savingSelection ? "Đang lưu…" : "Lưu"}
          </Button>
          <Button
            size="small"
            color="error"
            disabled={selectedIds.size === 0 || savingSelection}
            onClick={() => setDeleteTarget({ conversationId, ids: [...selectedIds] })}
          >
            Xóa ở phía tôi
          </Button>
          <Button
            size="small"
            variant="contained"
            disabled={selectedIds.size === 0 || savingSelection}
            onClick={() => setForwardTarget({ messageIds: [...selectedIds], conversationId, fromSelection: true })}
          >
            Chuyển tiếp
          </Button>
        </Box>
      )}
      <InputWrap sx={{ display: selectedIds ? "none" : undefined }}>
        {isBlocked ? (
          <Typography role="status" sx={{ p: 2, textAlign: "center", color: "text.secondary" }}>
            {t("CHAT.BLOCKED_BY_ME")}
          </Typography>
        ) : <ChatInput
          disabled={!canSend}
          canSendMedia={canSendMedia}
          canCreatePoll={canCreatePoll}
          conversationId={conversationId}
          isGroup={isGroup}
          onOpenCreatePoll={() => setShowCreatePollModal(true)}
          onOpenShareContact={() => setShowShareContactModal(true)}
          onOpenCreateReminder={() => setShowCreateReminderModal(true)}
          onOpenCreateNote={() => setShowCreateNoteModal(true)}
          onOpenCreateTodo={() => setShowCreateTodoModal(true)}
          onSend={async (text, attachments) => {
            const replyMsg = messages.find((m) => m.messageId === replyMessageId);
            const sent = await sendMessage(conversationId, text, attachments, replyMsg);
            if (sent) handleCancelReply();
            return Boolean(sent);
          }}
          replyMessage={replyMessageData}
          onCancelReply={handleCancelReply}
        />}
      </InputWrap>

      <Dialog
        open={deleteTarget?.conversationId === conversationId}
        onClose={deletingMessages ? undefined : () => setDeleteTarget(null)}
      >
        <DialogTitle>Xóa {deleteTarget?.ids.length} tin nhắn ở phía tôi?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Các tin nhắn sẽ bị xóa khỏi cuộc trò chuyện của bạn. Người khác trong cuộc trò chuyện vẫn xem được các tin này.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button autoFocus disabled={deletingMessages} onClick={() => setDeleteTarget(null)}>Hủy</Button>
          <Button color="error" variant="contained" disabled={deletingMessages} onClick={confirmDeleteMessages}>
            {deletingMessages ? "Đang xóa…" : "Xóa"}
          </Button>
        </DialogActions>
      </Dialog>

      {forwardTarget?.conversationId === conversationId && (
        <ForwardMessageDialog
          open={true}
          onClose={() => setForwardTarget((previous) => previous === forwardTarget ? null : previous)}
          messageIds={forwardTarget.messageIds}
          conversationId={forwardTarget.conversationId}
          onForwarded={forwardTarget.fromSelection ? (completed, done) => {
            if (done) {
              setSelection((previous) => previous === activeSelection ? null : previous);
            } else {
              removeCompletedSelection(completed);
            }
          } : undefined}
        />
      )}

      <CreatePollModal
        open={showCreatePollModal}
        conversationId={conversationId}
        onClose={() => setShowCreatePollModal(false)}
        onCreated={fetchPolls}
        openPollCount={activePolls.length}
      />

      <PollsListDialog
        open={showPollsList}
        conversationId={conversationId}
        polls={polls}
        canCreatePoll={canCreatePoll && activePolls.length < 5}
        onClose={() => setShowPollsList(false)}
        onRefresh={fetchPolls}
        onEditPoll={setEditingPoll}
        onOpenCreatePoll={() => setShowCreatePollModal(true)}
      />

      <EditPollModal
        open={Boolean(editingPoll)}
        poll={editingPoll}
        conversationId={conversationId}
        onClose={() => setEditingPoll(null)}
        onUpdated={fetchPolls}
      />

      <ShareContactModal
        open={showShareContactModal}
        onClose={() => setShowShareContactModal(false)}
        onShare={handleShareContact}
      />

      <CreateReminderModal
        open={showCreateReminderModal}
        onClose={() => setShowCreateReminderModal(false)}
        onCreated={async (content, attachments, pin = true) => {
          const sent: any = await sendMessage(conversationId, content, attachments);
          if (pin && sent?.messageId && sent?.createdAt) {
            await pinMessage(conversationId, sent.messageId, sent.createdAt);
          }
        }}
      />

      <CreateNoteModal
        open={showCreateNoteModal}
        onClose={() => setShowCreateNoteModal(false)}
        onCreated={async (content, attachments, pin = true) => {
          const sent: any = await sendMessage(conversationId, content, attachments);
          if (pin && sent?.messageId && sent?.createdAt) {
            await pinMessage(conversationId, sent.messageId, sent.createdAt);
          }
        }}
      />

      <CreateTodoModal
        open={showCreateTodoModal}
        members={members}
        onClose={() => setShowCreateTodoModal(false)}
        onCreated={(content, attachments) => {
          sendMessage(conversationId, content, attachments);
        }}
      />

      <MediaPreviewModal
        open={mediaPreview.open}
        media={mediaPreview.mediaList[0] || null}
        mediaList={mediaPreview.mediaList}
        initialIndex={mediaPreview.initialIndex}
        onClose={() => setMediaPreview({ open: false, mediaList: [], initialIndex: 0 })}
      />

      <Snackbar
        open={saveToast.open}
        autoHideDuration={2200}
        onClose={() => setSaveToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity={saveToast.severity}
          variant="filled"
          onClose={() => setSaveToast((prev) => ({ ...prev, open: false }))}
          sx={{ borderRadius: 2 }}
        >
          {saveToast.message}
        </Alert>
      </Snackbar>

    </Root>
  );
}
