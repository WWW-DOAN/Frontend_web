"use client";

import { useChatStore } from "@/src/common/store/useChatStore";
import { useTrans } from "@/src/common/utilities/hook/trans";
import AppAvatar from "@/src/shared/component/Avatar";
import { resolveMediaUrl } from "@/src/common/helpers/displayMedia.helpers";
import { getDirectConversationName } from "@/src/common/helpers/chat.helpers";
import { Box, IconButton, Typography, useMediaQuery, Tooltip } from "@mui/material";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import { styled } from "@mui/material/styles";
import PhoneIcon from "@mui/icons-material/Phone";
import VideoCallIcon from "@mui/icons-material/VideoCall";
import ViewSidebarOutlinedIcon from "@mui/icons-material/ViewSidebarOutlined";
import SearchIcon from "@mui/icons-material/Search";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { startCall, startGroupCall } from "@/src/common/action/call.action";
import { useFriendStore } from "@/src/common/store/useFriendStore";
import { isDirectConversationBlocked } from "@/src/common/helpers/messageBlock.helpers";
import { useState } from "react";
import UserProfileDialog from "@/src/shared/component/UserProfileDialog";

interface ChatHeaderProps {
  socketConnected: boolean;
  error?: string | null;
  conversationId: string | null;
  onToggleSearch?: () => void;
  onToggleInfo?: () => void;
  onSelectMessages?: () => void;
  selectingMessages?: boolean;
  onBackClick?: () => void;
}

const HeaderRoot = styled(Box)({
  height: 64,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "0 14px",
  background: "var(--app-surface)",
  borderBottom: "1px solid var(--app-border)",
});

const HeaderLeft = styled(Box)({
  display: "flex",
  alignItems: "center",
  gap: 10,
  flex: 1,
  minWidth: 0,
});

const ConvInfo = styled(Box)({
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  flex: 1,
});

const ConvName = styled(Typography)({
  fontSize: 16,
  fontWeight: 600,
  color: "var(--app-text)",
  lineHeight: 1.3,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
});

const ConvStatus = styled(Box)({
  fontSize: 12,
  color: "var(--app-text-secondary)",
  lineHeight: 1.2,
  display: "flex",
  alignItems: "center",
  gap: 5,
});

const StatusDot = styled(Box, {
  shouldForwardProp: (prop) => prop !== "online",
})<{ online?: boolean }>(({ online }) => ({
  width: 7,
  height: 7,
  borderRadius: "50%",
  backgroundColor: online ? "#22C55E" : "#9CA3AF",
  flexShrink: 0,
}));

const Actions = styled(Box)({
  display: "flex",
  alignItems: "center",
  gap: 2,
});

const ActionBtn = styled(IconButton)({
  width: 34,
  height: 34,
  borderRadius: 8,
  color: "var(--app-text-secondary)",
  "&:hover": {
    backgroundColor: "var(--app-surface-3)",
    color: "var(--app-accent)",
  },
});

const StyledAvatar = styled(Box)({
  width: 40,
  height: 40,
  borderRadius: "50%",
  background: "var(--app-item-active)",
  color: "#0A56CC",
  fontWeight: 700,
  fontSize: 16,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
});

export default function ChatHeader({
  socketConnected,
  conversationId,
  onToggleSearch,
  onToggleInfo,
  onSelectMessages,
  selectingMessages,
  onBackClick,
}: ChatHeaderProps) {
  const isMobile = useMediaQuery('(max-width:767px)');
  const listConversation = useChatStore((s) => s.listConversation);
  const conversationDetailById = useChatStore((s) => s.conversationDetailById);
  const onlineUserIds = useChatStore((s) => s.onlineUserIds);
  const currentUserId = useChatStore((s) => s.currentUserId);
  const convDetail = conversationId ? conversationDetailById[conversationId] : null;
  const listedConversation = listConversation.find((item) => item.id === conversationId);
  const conversation = convDetail || listedConversation;
  const blockedUsers = useFriendStore(s => s.blockedUsers);
  const isBlocked = isDirectConversationBlocked(conversation, currentUserId, blockedUsers);
  const t = useTrans();
  const [profileUserId, setProfileUserId] = useState<string | null>(null);

  const isDirect = conversation?.type !== "group" && conversation?.type !== "GROUP" && conversation?.type !== undefined;
  const members = (convDetail?.members?.length ? convDetail.members : listedConversation?.members) || [];
  const otherMember = isDirect && currentUserId
    ? members.find((m: any) => (m.userId || m.id || m.user_id) !== currentUserId)
    : null;
  const otherUserId = otherMember?.userId || (otherMember as any)?.id || (otherMember as any)?.user_id;
  const directName = isDirect
    ? getDirectConversationName(members, currentUserId, conversation?.name)
    : (conversation?.name || t("CHAT.DEFAULT_NAME"));
  const isOtherOnline = otherUserId ? onlineUserIds.includes(otherUserId) : false;
  const statusOnline = isDirect ? isOtherOnline : socketConnected;

  const typingMap = useChatStore((s) => s.typingUsersByConversation);
  const typingUsers = (conversationId ? typingMap[conversationId] : undefined) || [];
  const isTyping = typingUsers.length > 0;

  const memberAvatars = isDirect
    ? []
    : ((members || [])
        .map((m: any) => resolveMediaUrl(m.avatarUrl))
        .filter(Boolean) as string[]);

  const totalMembers = conversation?.members?.length || conversation?.memberCount || 0;

  const statusText = isDirect
    ? isOtherOnline ? t("CHAT.STATUS_ONLINE") : t("CHAT.INACTIVE")
    : t("CHAT.MEMBER_COUNT", { count: totalMembers });

  return (
    <HeaderRoot>
      <HeaderLeft>
        {isMobile && onBackClick && (
          <IconButton size="small" onClick={onBackClick} sx={{ color: "var(--app-text-secondary)", mr: 0.5 }}>
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        )}
        {!isDirect ? (
          <AppAvatar
            src={resolveMediaUrl(conversation?.avatarUrl) || undefined}
            name={conversation?.name || "Group"}
            size={40}
            isGroup={true}
            memberAvatars={memberAvatars}
          />
        ) : (
          <IconButton
            onClick={() => otherUserId && setProfileUserId(otherUserId)}
            disabled={!otherUserId}
            aria-label={t("PROFILE.VIEW_USER")}
            title={t("PROFILE.VIEW_USER")}
            sx={{ p: 0, flexShrink: 0 }}
          >
            <AppAvatar
              src={resolveMediaUrl(otherMember?.avatarUrl || conversation?.avatarUrl) || undefined}
              name={directName || "C"}
              size={40}
              isGroup={false}
            />
          </IconButton>
        )}
        <ConvInfo>
          <ConvName>
            {directName}
          </ConvName>
          <ConvStatus>
            {isTyping ? (
              <>
                <StatusDot
                  online={true}
                  sx={{
                    bgcolor: typingUsers[0]?.isBot ? "#7C3AED" : "#0068FF",
                    animation: "pulse 1.2s infinite",
                  }}
                />
                <Typography
                  sx={{
                    fontSize: 12,
                    color: typingUsers[0]?.isBot ? "#7C3AED" : "#0068FF",
                    fontWeight: 600,
                    fontStyle: "italic",
                  }}
                >
                  {typingUsers[0]?.isBot
                    ? "ZAi đang suy nghĩ..."
                    : typingUsers.length > 1
                    ? `${typingUsers[0]?.displayName} và ${typingUsers.length - 1} người khác đang nhập...`
                    : `${typingUsers[0]?.displayName || "Thành viên"} đang nhập...`}
                </Typography>
              </>
            ) : (
              <>
                {!isDirect && <StatusDot online={socketConnected} />}
                {isDirect && <StatusDot online={statusOnline} />}
                <span>{statusText}</span>
              </>
            )}
          </ConvStatus>
        </ConvInfo>
      </HeaderLeft>

      <Actions>
        {isDirect ? (
          <>
            <ActionBtn disabled={isBlocked} aria-label={t("CHAT.CALL_AUDIO")} onClick={() => conversationId && startCall(conversationId, "AUDIO")}><PhoneIcon fontSize="small" /></ActionBtn>
            <ActionBtn disabled={isBlocked} aria-label={t("CHAT.CALL_VIDEO")} onClick={() => conversationId && startCall(conversationId, "VIDEO")}><VideoCallIcon fontSize="small" /></ActionBtn>
          </>
        ) : (
          <>
            <Tooltip title="Tóm tắt đoạn chat với ZAi">
              <ActionBtn
                aria-label="Tóm tắt với ZAi"
                onClick={() => {
                  window.dispatchEvent(
                    new CustomEvent("chat:insert_mention", {
                      detail: { text: "@ZAi tóm tắt đoạn chat gần đây" },
                    })
                  );
                }}
                sx={{
                  color: "#7C3AED",
                  "&:hover": { color: "#6D28D9", bgcolor: "rgba(124, 58, 237, 0.08)" },
                }}
              >
                <AutoAwesomeIcon fontSize="small" />
              </ActionBtn>
            </Tooltip>
            <ActionBtn aria-label={t("CHAT.CALL_GROUP")} onClick={() => conversationId && startGroupCall(conversationId, "AUDIO")}><PhoneIcon fontSize="small" /></ActionBtn>
            <ActionBtn aria-label="Gọi video nhóm" onClick={() => conversationId && startGroupCall(conversationId, "VIDEO")}><VideoCallIcon fontSize="small" /></ActionBtn>
          </>
        )}
         {onSelectMessages && (
           <Tooltip title="Chọn nhiều tin nhắn">
             <ActionBtn aria-label="Chọn nhiều tin nhắn" aria-pressed={Boolean(selectingMessages)} onClick={onSelectMessages}>
               <CheckBoxOutlinedIcon fontSize="small" />
             </ActionBtn>
           </Tooltip>
         )}
         <ActionBtn aria-label={t("CHAT.SEARCH")} onClick={onToggleSearch}><SearchIcon fontSize="small" /></ActionBtn>
        <ActionBtn aria-label={t("CHAT.INFO")} onClick={onToggleInfo}><ViewSidebarOutlinedIcon fontSize="small" /></ActionBtn>
      </Actions>
      {profileUserId && (
        <UserProfileDialog key={profileUserId} userId={profileUserId} onClose={() => setProfileUserId(null)} />
      )}
    </HeaderRoot>
  );
}
