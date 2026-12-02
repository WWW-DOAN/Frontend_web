"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import { styled } from "@mui/material/styles";
import BookmarkIcon from "@mui/icons-material/Bookmark";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import RefreshIcon from "@mui/icons-material/Refresh";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import AudiotrackOutlinedIcon from "@mui/icons-material/AudiotrackOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import {
  chatService,
  type SavedMessageDto,
} from "@/src/common/service/chat-service";

interface SavedMessagesPanelProps {
  onOpenConversation: (conversationId: string, messageId: string) => void;
}

const Root = styled(Box)({
  height: "100%",
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  backgroundColor: "var(--app-surface-2)",
});

const Header = styled(Box)({
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "16px 24px",
  backgroundColor: "var(--app-surface)",
  borderBottom: "1px solid var(--app-border)",
});

const ListWrap = styled(Box)({
  flex: 1,
  minHeight: 0,
  overflowY: "auto",
  padding: "12px 16px 24px",
  "&::-webkit-scrollbar": { width: 6 },
  "&::-webkit-scrollbar-thumb": {
    backgroundColor: "rgba(0,0,0,0.18)",
    borderRadius: 8,
  },
  "&::-webkit-scrollbar-track": { background: "transparent" },
});

const SavedRow = styled(Box)({
  display: "flex",
  alignItems: "flex-start",
  gap: 12,
  padding: "12px 14px",
  marginBottom: 8,
  backgroundColor: "var(--app-surface)",
  border: "1px solid var(--app-border)",
  borderRadius: 12,
  cursor: "pointer",
  transition: "border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease",
  "&:hover": {
    borderColor: "#B8D4FF",
    boxShadow: "0 4px 14px rgba(0, 104, 255, 0.08)",
  },
  "&:focus-visible": {
    outline: "2px solid #0068FF",
    outlineOffset: 1,
  },
});

const EmptyState = styled(Box)({
  height: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 12,
  color: "var(--app-text-secondary)",
  textAlign: "center",
  padding: 32,
});

function timeAgo(timestamp: number) {
  const diff = Math.max(0, Date.now() - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return "Vừa xong";
  if (diff < hour) return `${Math.floor(diff / minute)} phút trước`;
  if (diff < day) return `${Math.floor(diff / hour)} giờ trước`;

  const date = new Date(timestamp);
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function previewText(item: SavedMessageDto) {
  const message = item.message;
  if (!message) return "Tin nhắn không còn tồn tại trong cuộc trò chuyện";
  if (message.isDeleted) return "Tin nhắn đã được thu hồi";

  const body = (message.body || "").trim();
  if (body) return body;

  const attachments = message.attachments || [];
  if (attachments.length === 0) return "(Không có nội dung)";

  const first = attachments[0] as any;
  const contentType = String(first?.contentType || first?.content_type || "").toLowerCase();
  const type = String(first?.type || "").toLowerCase();

  if (type === "image" || contentType.startsWith("image/")) return "[Hình ảnh]";
  if (type === "video" || contentType.startsWith("video/")) return "[Video]";
  if (type === "audio" || contentType.startsWith("audio/")) return "[Tin nhắn thoại]";
  if (type === "contact") return "[Danh thiếp]";
  return "[Tệp đính kèm]";
}

function AttachmentIcon({ item }: { item: SavedMessageDto }) {
  const first = (item.message?.attachments || [])[0] as any;
  const type = String(first?.type || "").toLowerCase();
  const contentType = String(first?.contentType || first?.content_type || "").toLowerCase();

  if (type === "image" || contentType.startsWith("image/")) {
    return <ImageOutlinedIcon sx={{ fontSize: 15 }} />;
  }
  if (type === "video" || contentType.startsWith("video/")) {
    return <VideocamOutlinedIcon sx={{ fontSize: 15 }} />;
  }
  if (type === "audio" || contentType.startsWith("audio/")) {
    return <AudiotrackOutlinedIcon sx={{ fontSize: 15 }} />;
  }
  return <InsertDriveFileOutlinedIcon sx={{ fontSize: 15 }} />;
}

export default function SavedMessagesPanel({ onOpenConversation }: SavedMessagesPanelProps) {
  const [items, setItems] = useState<SavedMessageDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const load = useCallback(async (cursor?: string) => {
    if (cursor) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setError(null);
    }

    try {
      const response = await chatService.fetchSavedMessages({ cursor, limit: 20 });
      const page = (response.data as any)?.data ?? response.data;
      const pageItems: SavedMessageDto[] = Array.isArray(page?.items) ? page.items : [];

      setItems((prev) => (cursor ? [...prev, ...pageItems] : pageItems));
      setNextCursor(page?.nextCursor ?? null);
      setHasMore(Boolean(page?.hasMore));
      setTotal(Number(page?.total ?? pageItems.length));
    } catch (err) {
      console.error("[SavedMessagesPanel] load failed:", err);
      setError("Không thể tải danh sách tin nhắn đã lưu. Vui lòng thử lại.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUnsave = async (item: SavedMessageDto) => {
    setRemovingId(item.messageId);
    try {
      const response = await chatService.unsaveMessage(item.messageId);
      if (response.ok) {
        setItems((prev) => prev.filter((saved) => saved.messageId !== item.messageId));
        setTotal((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      console.error("[SavedMessagesPanel] unsave failed:", err);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Root>
      <Header>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "var(--app-item-active)",
            color: "var(--app-accent)",
            flexShrink: 0,
          }}
        >
          <BookmarkIcon />
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: 18, fontWeight: 700, color: "var(--app-text)" }}>
            Tin nhắn đã lưu
          </Typography>
          <Typography sx={{ fontSize: 13, color: "var(--app-text-secondary)", mt: 0.25 }}>
            {total > 0 ? `${total} tin nhắn được lưu riêng cho bạn` : "Những tin nhắn bạn muốn xem lại sau"}
          </Typography>
        </Box>

        <Tooltip title="Làm mới">
          <span>
            <IconButton
              size="small"
              aria-label="Làm mới danh sách tin nhắn đã lưu"
              disabled={loading}
              onClick={() => void load()}
              sx={{ color: "var(--app-text-secondary)" }}
            >
              <RefreshIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Header>

      <ListWrap>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "60%", gap: 1.5 }}>
            <CircularProgress size={24} />
            <Typography sx={{ fontSize: 14, color: "var(--app-text-secondary)" }}>Đang tải tin nhắn đã lưu...</Typography>
          </Box>
        ) : error ? (
          <EmptyState>
            <Typography sx={{ fontSize: 15, fontWeight: 600, color: "#B91C1C" }}>{error}</Typography>
            <Button variant="outlined" size="small" onClick={() => void load()} sx={{ textTransform: "none" }}>
              Thử lại
            </Button>
          </EmptyState>
        ) : items.length === 0 ? (
          <EmptyState>
            <Box
              sx={{
                width: 72,
                height: 72,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "var(--app-item-active)",
                color: "var(--app-accent)",
              }}
            >
              <BookmarkBorderIcon sx={{ fontSize: 38 }} />
            </Box>
            <Typography sx={{ fontSize: 16, fontWeight: 600, color: "var(--app-text-secondary)" }}>
              Chưa có tin nhắn nào được lưu
            </Typography>
            <Typography sx={{ fontSize: 13.5, maxWidth: 360, lineHeight: 1.6 }}>
              Mở một cuộc trò chuyện, nhấn nút <strong>...</strong> trên tin nhắn rồi chọn
              <strong> Lưu tin nhắn</strong> để xem lại tại đây.
            </Typography>
          </EmptyState>
        ) : (
          <>
            {items.map((item) => {
              const conversation = item.conversation;
              const title = conversation?.title || (conversation?.type === "GROUP" ? "Nhóm" : "Cuộc trò chuyện");
              const sender = item.message?.senderName || "Người dùng";
              const isGroup = conversation?.type === "GROUP";
              const unavailable = !item.available || !item.message;

              return (
                <SavedRow
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenConversation(item.conversationId, item.messageId)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onOpenConversation(item.conversationId, item.messageId);
                    }
                  }}
                >
                  <Avatar
                    src={conversation?.avatarUrl || undefined}
                    sx={{
                      width: 44,
                      height: 44,
                      flexShrink: 0,
                      bgcolor: "var(--app-accent)",
                      fontSize: 17,
                      fontWeight: 600,
                    }}
                  >
                    {title.charAt(0).toUpperCase()}
                  </Avatar>

                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
                      <Typography
                        noWrap
                        sx={{ fontSize: 14.5, fontWeight: 700, color: "var(--app-text)", minWidth: 0 }}
                      >
                        {title}
                      </Typography>
                      {isGroup && (
                        <Box
                          component="span"
                          sx={{
                            fontSize: 10,
                            fontWeight: 700,
                            px: 0.6,
                            py: 0.1,
                            borderRadius: "4px",
                            backgroundColor: "var(--app-item-active)",
                            color: "#4F46E5",
                            flexShrink: 0,
                          }}
                        >
                          NHÓM
                        </Box>
                      )}
                      <Typography sx={{ fontSize: 11.5, color: "var(--app-text-muted)", ml: "auto", flexShrink: 0 }}>
                        {timeAgo(item.savedAt)}
                      </Typography>
                    </Box>

                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.5 }}>
                      <ChatBubbleOutlineIcon sx={{ fontSize: 14, color: "var(--app-text-muted)", flexShrink: 0 }} />
                      <Typography sx={{ fontSize: 12.5, color: "var(--app-text-secondary)", flexShrink: 0 }}>
                        {sender}
                      </Typography>
                      {!unavailable && item.message?.attachments?.length ? (
                        <Box sx={{ display: "flex", alignItems: "center", color: "var(--app-text-muted)", ml: 0.5 }}>
                          <AttachmentIcon item={item} />
                        </Box>
                      ) : null}
                    </Box>

                    <Typography
                      sx={{
                        mt: 0.4,
                        fontSize: 13.5,
                        lineHeight: 1.5,
                        color: unavailable || item.message?.isDeleted ? "var(--app-text-muted)" : "var(--app-text-secondary)",
                        fontStyle: unavailable || item.message?.isDeleted ? "italic" : "normal",
                        overflow: "hidden",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        wordBreak: "break-word",
                      }}
                    >
                      {previewText(item)}
                    </Typography>
                  </Box>

                  <Tooltip title="Bỏ lưu">
                    <span>
                      <IconButton
                        size="small"
                        aria-label={`Bỏ lưu tin nhắn trong ${title}`}
                        disabled={removingId === item.messageId}
                        onClick={(event) => {
                          event.stopPropagation();
                          void handleUnsave(item);
                        }}
                        sx={{
                          color: "var(--app-text-muted)",
                          flexShrink: 0,
                          "&:hover": { color: "var(--app-danger-text)", backgroundColor: "var(--app-danger-bg)" },
                        }}
                      >
                        {removingId === item.messageId ? (
                          <CircularProgress size={16} />
                        ) : (
                          <DeleteOutlineIcon sx={{ fontSize: 20 }} />
                        )}
                      </IconButton>
                    </span>
                  </Tooltip>
                </SavedRow>
              );
            })}

            {hasMore && (
              <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                <Button
                  variant="outlined"
                  size="small"
                  disabled={loadingMore}
                  onClick={() => void load(nextCursor || undefined)}
                  sx={{ textTransform: "none", borderRadius: 999, px: 3 }}
                  startIcon={loadingMore ? <CircularProgress size={14} /> : undefined}
                >
                  {loadingMore ? "Đang tải..." : "Xem thêm"}
                </Button>
              </Box>
            )}
          </>
        )}
      </ListWrap>
    </Root>
  );
}
