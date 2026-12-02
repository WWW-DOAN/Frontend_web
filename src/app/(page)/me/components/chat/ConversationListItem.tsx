"use client";

import { memo, useMemo, useState } from "react";
import { Badge, Box, IconButton, Stack, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import AppAvatar from "@/src/shared/component/Avatar";
import { resolveMediaUrl } from "@/src/common/helpers/displayMedia.helpers";
import type { ConversationDto } from "@/src/common/interface/chat-interface";
import { getConversationLastMessageText } from "@/src/common/helpers/conversation.helpers";
import { getDirectConversationName } from "@/src/common/helpers/chat.helpers";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import MoreHorizOutlinedIcon from "@mui/icons-material/MoreHorizOutlined";
import GroupsIcon from "@mui/icons-material/Groups";
import { chatService } from "@/src/common/service/chat-service";
import { useChatStore } from "@/src/common/store/useChatStore";
import MenuPopover from "@/src/shared/component/MenuPopover";
import { useTrans } from "@/src/common/utilities/hook/trans";

interface ConversationListItemProps {
  item: ConversationDto;
  active?: boolean;
  currentUserId?: string | null;
  onOpen: (conversationId: string) => void;
}

const Item = styled(Box, {
  shouldForwardProp: (prop) => prop !== "active",
})<{ active?: boolean }>(({ active }) => ({
  position: "relative",
  padding: "11px 14px",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  cursor: "pointer",
  borderRadius: "8px",
  marginBottom: 2,
  background: active ? "var(--app-item-active)" : "var(--app-surface)",
  transition: "background 0.2s ease",
  "&:hover": {
    background: active ? "var(--app-item-active)" : "var(--app-item-hover)",
  },
}));

const ItemRow = styled(Box)({
  display: "flex",
  alignItems: "center",
  gap: 12,
  maxWidth: 336,
});

const Content = styled(Box)({
  flex: 1,
  minWidth: 0,
});

const Row = styled(Box)({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
});

const NameWrap = styled(Box)({
  display: "flex",
  alignItems: "center",
  gap: 6,
  minWidth: 0,
  flex: 1,
});

const GroupBadge = styled(Box)({
  display: "flex",
  alignItems: "center",
  gap: 2,
  background: "var(--app-success-bg)",
  color: "var(--app-success-text)",
  padding: "2px 6px",
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 500,
});

const Name = styled(Typography, {
  shouldForwardProp: (prop) => prop !== "isGroup",
})<{ isGroup?: boolean }>(({ isGroup }: { isGroup?: boolean }) => ({
  fontSize: 14,
  fontWeight: isGroup ? 500 : 600,
  color: "var(--app-text)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  minWidth: 0,
}));

const LastMessage = styled(Typography)({
  fontSize: 12,
  color: "var(--app-text-secondary)",
  marginTop: 4,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

const UnreadCountBadge = styled(Box)({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "#0068ff",
  color: "#fff",
  minWidth: 20,
  height: 20,
  borderRadius: 10,
  padding: "0 6px",
  fontSize: 11,
  fontWeight: 600,
  lineHeight: 1,
});

function ConversationListItem({
  item,
  active,
  currentUserId,
  onOpen,
}: ConversationListItemProps) {
  const updateConversationPinStatus = useChatStore(
    (s) => s.updateConversationPinStatus
  );

  const t = useTrans();

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const openMenu = Boolean(anchorEl);

  const lastMessageText = useMemo(
    () => getConversationLastMessageText(item, currentUserId),
    [item, currentUserId]
  );

  const handleOpenMenuConversationPopover = (
    event: React.MouseEvent<HTMLElement>
  ) => {
    setAnchorEl(event.currentTarget);
  };

  const handleCloseMenuConversationPopover = () => {
    setAnchorEl(null);
  };

  const handleTogglePinConversation = async () => {
    try {
      if (item.isPinned) {
        await chatService.unpinConversation(item.id);
        updateConversationPinStatus(item.id, false);
      } else {
        await chatService.pinConversation(item.id);
        updateConversationPinStatus(item.id, true);
      }

      handleCloseMenuConversationPopover();
    } catch (error) {
      console.error("Pin/unpin conversation failed", error);
    }
  };
  const onlineUserIds = useChatStore((s) => s.onlineUserIds);
  const isGroup = item.type === "group" || item.type === "GROUP";

  const otherMember = !isGroup
    ? item.members?.find((m: any) => (m.userId || m.id || m.user_id) !== currentUserId)
    : null;
  const otherUserId = otherMember?.userId || (otherMember as any)?.id || (otherMember as any)?.user_id;
  const isOnline = !isGroup && otherUserId ? onlineUserIds.includes(otherUserId) : false;

  const displayName = isGroup
    ? item.title
    : getDirectConversationName(item.members, currentUserId, item.title);

  const displaySrc = isGroup
    ? resolveMediaUrl(item.avatarUrl) || undefined
    : resolveMediaUrl(otherMember?.avatarUrl || item.avatarUrl) || undefined;

  return (
    <>
      <Item
        data-testid="conversation"
        active={active}
        onClick={() => onOpen(item.id)}
      >
        <ItemRow>
          <Box sx={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
            <AppAvatar
              src={displaySrc}
              name={displayName ?? null}
              size={44}
              isGroup={isGroup}
            />
            {isOnline && (
              <Box
                sx={{
                  position: "absolute",
                  bottom: 1,
                  right: 1,
                  width: 11,
                  height: 11,
                  borderRadius: "50%",
                  bgcolor: "#22C55E",
                  border: "2px solid #FFFFFF",
                  boxShadow: "0 0 0 1px rgba(0,0,0,0.06)",
                }}
              />
            )}
          </Box>

          <Content>
            <Row>
              <NameWrap>
                {isGroup && (
                  <GroupsIcon sx={{ fontSize: 16, color: "#1565C0", flexShrink: 0 }} />
                )}
                <Name isGroup={isGroup}>{displayName}</Name>
                {isGroup && item.memberCount && (
                  <GroupBadge>
                    {t("CHAT.MEMBER_COUNT", { count: item.memberCount })}
                  </GroupBadge>
                )}
              </NameWrap>
            </Row>

            <LastMessage>{lastMessageText}</LastMessage>
          </Content>
        </ItemRow>
        
        <Stack alignItems="flex-end" justifyContent="space-between" sx={{ height: 44, minWidth: 40, flexShrink: 0 }}>
          <IconButton
            size="small"
            sx={{
              p: 0.25,
              mt: -0.5,
              mr: -0.5,
            }}
            onClick={(e) => {
              e.stopPropagation();
              handleOpenMenuConversationPopover(e);
            }}
          >
            <MoreHorizOutlinedIcon sx={{ fontSize: "16px" }} />
          </IconButton>

          <Stack direction="row" alignItems="center" spacing={0.5}>
            {item.isPinned && (
              <PushPinOutlinedIcon
                sx={{ fontSize: 14, color: "var(--app-text-secondary)", rotate: "45deg" }}
              />
            )}
            {!!item.unreadCount && (
              <UnreadCountBadge>{item.unreadCount}</UnreadCountBadge>
            )}
          </Stack>
        </Stack>

      </Item>

      <MenuPopover
        anchorEl={anchorEl}
        open={openMenu}
        onClose={handleCloseMenuConversationPopover}
        items={[
          {
            key: "pin-toggle",
            label: item.isPinned ? t("COMMON.UNPIN_CHAT") : t("COMMON.PIN_CHAT"),
            onClick: handleTogglePinConversation,
          },
        ]}
      />
    </>
  );
}

export default memo(ConversationListItem);
