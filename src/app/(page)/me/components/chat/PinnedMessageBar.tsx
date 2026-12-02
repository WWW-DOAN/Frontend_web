"use client";

import React, { useState } from "react";
import { Box, Typography, IconButton, Paper, List, ListItem, ListItemText, ListItemIcon, Avatar } from "@mui/material";
import { styled } from "@mui/material/styles";
import PushPinIcon from "@mui/icons-material/PushPin";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import ImageIcon from "@mui/icons-material/Image";
import AudiotrackIcon from "@mui/icons-material/Audiotrack";
import VideocamIcon from "@mui/icons-material/Videocam";
import AlarmIcon from "@mui/icons-material/Alarm";
import DescriptionIcon from "@mui/icons-material/Description";
import AssignmentTurnedInIcon from "@mui/icons-material/AssignmentTurnedIn";
import { useTrans } from "@/src/common/utilities/hook/trans";

const PinnedBar = styled(Box)({
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 12px",
  background: "linear-gradient(90deg, #E3F2FD 0%, #BBDEFB 100%)",
  minHeight: 36,
  flexShrink: 0,
  cursor: "pointer",
  position: "relative",
  "&:hover": {
    background: "linear-gradient(90deg, #BBDEFB 0%, #90CAF9 100%)",
  },
});

const PinIcon = styled(PushPinIcon)({
  fontSize: 14,
  color: "#1976D2",
  transform: "rotate(45deg)",
});

const PinnedContent = styled(Box)({
  flex: 1,
  minWidth: 0,
  display: "flex",
  alignItems: "center",
  gap: 6,
});

const PinnedText = styled(Typography)({
  fontSize: 13,
  color: "#1565C0",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
});

const PinnedCount = styled(Box)({
  fontSize: 12,
  color: "#1565C0",
  fontWeight: 500,
});

const ExpandIcon = styled(ExpandMoreIcon)({
  fontSize: 18,
  color: "#1976D2",
  transition: "transform 0.2s",
});

const DropdownContainer = styled(Paper)({
  position: "absolute",
  top: "100%",
  left: 0,
  right: 0,
  maxHeight: 250,
  overflow: "auto",
  zIndex: 1000,
  boxShadow: "0 4px 12px rgba(25, 118, 210, 0.2)",
  background: "var(--app-surface)",
  borderRadius: "0 0 8px 8px",
});

const DropdownItem = styled(ListItem)({
  padding: "8px 12px",
  borderBottom: "1px solid var(--app-border)",
  cursor: "pointer",
  "&:hover": {
    background: "var(--app-surface-2)",
  },
});

const FileIcon = styled(InsertDriveFileOutlinedIcon)({
  fontSize: 18,
  color: "#1565C0",
  flexShrink: 0,
});

const UnpinButton = styled(IconButton)({
  padding: 4,
  "&:hover": {
    backgroundColor: "rgba(25, 118, 210, 0.1)",
  },
});

interface Attachment {
  type?: string;
  name?: string;
  url?: string;
  thumbnailUrl?: string;
}

interface PinnedMessage {
  messageId: string;
  content?: string;
  body?: string;
  senderName?: string;
  senderId?: string;
  timestamp?: string;
  createdAt?: number;
  attachments?: Attachment[];
  pinnedBy?: string;
  pinnedAt?: number;
  message?: {
    body?: string;
    senderId?: string;
    createdAt?: number;
    attachments?: Attachment[];
  };
}

interface PinnedMessageBarProps {
  messages: PinnedMessage[];
  onUnpin?: (messageId: string, createdAt?: number) => void;
  onMessageClick?: (messageId: string) => void;
  currentUserId?: string;
}

function getAttachments(msg: PinnedMessage): Attachment[] {
  return msg.attachments || msg.message?.attachments || [];
}

function getFirstImageAttachment(attachments: Attachment[]): Attachment | null {
  return attachments.find(a => a.type?.startsWith?.("image") || a.type === "image") || null;
}

function hasOnlyImages(attachments: Attachment[]): boolean {
  return attachments.length > 0 && attachments.every(a => a.type?.startsWith?.("image") || a.type === "image");
}

function getAttachmentTypeIcon(type?: string) {
  if (type === "reminder") return <AlarmIcon sx={{ fontSize: 18, color: "#D97706", flexShrink: 0 }} />;
  if (type === "note") return <DescriptionIcon sx={{ fontSize: 18, color: "#2563EB", flexShrink: 0 }} />;
  if (type === "todo") return <AssignmentTurnedInIcon sx={{ fontSize: 18, color: "#7C3AED", flexShrink: 0 }} />;
  if (type?.startsWith?.("image")) return <ImageIcon sx={{ fontSize: 18, color: "#1565C0", flexShrink: 0 }} />;
  if (type?.startsWith?.("video")) return <VideocamIcon sx={{ fontSize: 18, color: "#1565C0", flexShrink: 0 }} />;
  if (type?.startsWith?.("audio")) return <AudiotrackIcon sx={{ fontSize: 18, color: "#1565C0", flexShrink: 0 }} />;
  return <FileIcon />;
}

function renderAttachmentPreview(attachments: Attachment[], t: (key: string, opts?: any) => string) {
  if (attachments.length === 0) return null;

  if (hasOnlyImages(attachments)) {
    const first = attachments[0];
    const imgUrl = first?.thumbnailUrl || first?.url;
    if (imgUrl) {
      return (
        <Avatar
          src={imgUrl}
          alt=""
          sx={{ width: 28, height: 28, borderRadius: 1 }}
          variant="rounded"
        />
      );
    }
    return getAttachmentTypeIcon("image");
  }

  const first = attachments[0];
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
      {getAttachmentTypeIcon(first?.type)}
      <Typography
        sx={{
          fontSize: 12,
          color: "#1565C0",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {first?.name || t("CHAT.FILE")}
      </Typography>
    </Box>
  );
}

export default function PinnedMessageBar({
  messages,
  onUnpin,
  onMessageClick,
  currentUserId,
}: PinnedMessageBarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const t = useTrans();

  if (messages.length === 0) return null;

  const handleClick = () => {
    if (messages.length > 1) {
      setIsOpen(!isOpen);
    } else if (onMessageClick) {
      onMessageClick(messages[0].messageId);
    }
  };

  const handleUnpin = (e: React.MouseEvent, msg: PinnedMessage) => {
    e.stopPropagation();
    if (onUnpin) {
      onUnpin(msg.messageId, msg.createdAt);
    }
    if (messages.length === 2) {
      setIsOpen(false);
    }
  };

  const handleItemClick = (msgId: string) => {
    if (onMessageClick) {
      onMessageClick(msgId);
    }
    setIsOpen(false);
  };

  const renderSinglePreview = (msg: PinnedMessage) => {
    const text = msg.content || msg.body || msg.message?.body || "";
    const attachments = getAttachments(msg);

    const reminder = attachments.find((a: any) => a.type === "reminder" || (a as any).content_type === "reminder");
    if (reminder) {
      const meta = (reminder as any).metadata || {};
      return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.8, minWidth: 0 }}>
          <AlarmIcon sx={{ fontSize: 16, color: "#D97706", flexShrink: 0 }} />
          <PinnedText sx={{ color: "#B45309", fontWeight: 600 }}>
            Nhắc hẹn: {meta.title || reminder.name || text} {meta.dateTime ? `(${meta.dateTime})` : ""}
          </PinnedText>
        </Box>
      );
    }

    const note = attachments.find((a: any) => a.type === "note" || (a as any).content_type === "note");
    if (note) {
      const meta = (note as any).metadata || {};
      return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.8, minWidth: 0 }}>
          <DescriptionIcon sx={{ fontSize: 16, color: "#2563EB", flexShrink: 0 }} />
          <PinnedText sx={{ color: "#1D4ED8", fontWeight: 600 }}>
            Ghi chú: {meta.title || note.name || text}
          </PinnedText>
        </Box>
      );
    }

    const todo = attachments.find((a: any) => a.type === "todo" || (a as any).content_type === "todo");
    if (todo) {
      const meta = (todo as any).metadata || {};
      return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.8, minWidth: 0 }}>
          <AssignmentTurnedInIcon sx={{ fontSize: 16, color: "#7C3AED", flexShrink: 0 }} />
          <PinnedText sx={{ color: "#6D28D9", fontWeight: 600 }}>
            Việc cần làm: {meta.title || todo.name || text}
          </PinnedText>
        </Box>
      );
    }

    if (text) {
      return <PinnedText>{text}</PinnedText>;
    }

    if (attachments.length > 0) {
      return renderAttachmentPreview(attachments, t);
    }

    return <PinnedText>{t("CHAT.PINNED_MESSAGE")}</PinnedText>;
  };

  const firstMsg = messages[0];

  return (
    <Box sx={{ position: "relative" }}>
      <PinnedBar onClick={handleClick}>
        <PinIcon />
        <PinnedContent>
          {messages.length === 1 ? (
            renderSinglePreview(firstMsg)
          ) : (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
              {renderSinglePreview(firstMsg)}
              <PinnedCount>
                {" "}+{messages.length - 1}
              </PinnedCount>
            </Box>
          )}
        </PinnedContent>
        {messages.length > 1 && (
          <ExpandIcon sx={{ transform: isOpen ? "rotate(180deg)" : "rotate(0deg)" }} />
        )}
        {messages.length === 1 && (
          <UnpinButton 
            size="small" 
            onClick={(e) => handleUnpin(e, firstMsg)}
            sx={{ color: "#1976D2" }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </UnpinButton>
        )}
      </PinnedBar>

      {isOpen && messages.length > 1 && (
        <DropdownContainer>
          <Box sx={{ padding: "6px 12px", borderBottom: "1px solid var(--app-border)", background: "var(--app-surface-2)" }}>
            <Typography sx={{ fontSize: 12, fontWeight: 600, color: "#1565C0" }}>
              {t("CHAT.PINNED_HEADER", { count: messages.length })}
            </Typography>
          </Box>
          <List dense disablePadding>
            {messages.map((msg, index) => (
              <DropdownItem
                key={msg.messageId || index}
                onClick={() => handleItemClick(msg.messageId)}
                secondaryAction={
                  <UnpinButton
                    edge="end"
                    size="small"
                    onClick={(e) => handleUnpin(e, msg)}
                    sx={{ color: "#757575" }}
                  >
                    <CloseIcon sx={{ fontSize: 14 }} />
                  </UnpinButton>
                }
              >
                <ListItemIcon sx={{ minWidth: 28 }}>
                  <PushPinIcon sx={{ fontSize: 12, color: "#1976D2", transform: "rotate(45deg)" }} />
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                      {renderAttachmentPreview(getAttachments(msg), t) || (
                        <Typography sx={{ fontSize: 13, color: "var(--app-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {msg.content || msg.body || msg.message?.body || t("CHAT.PINNED_MESSAGE")}
                        </Typography>
                      )}
                    </Box>
                  }
                />
              </DropdownItem>
            ))}
          </List>
        </DropdownContainer>
      )}
    </Box>
  );
}