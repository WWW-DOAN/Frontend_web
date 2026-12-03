"use client";

import { useState, useEffect } from "react";
import { v4 as uuidv4 } from "uuid";
import { toast } from "react-toastify";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  List,
  ListItemButton,
  ListItemAvatar,
  Avatar,
  ListItemText,
  Button,
  CircularProgress,
  Box,
  Typography,
  Alert,
} from "@mui/material";
import { styled } from "@mui/material/styles";
import { useChatStore } from "@/src/common/store/useChatStore";
import { chatService } from "@/src/common/service/chat-service";
import { useTrans } from "@/src/common/utilities/hook/trans";

const StyledDialog = styled(Dialog)({
  "& .MuiDialog-paper": {
    width: 420,
    maxHeight: 520,
    borderRadius: 12,
  },
});

const SearchField = styled(TextField)({
  "& .MuiOutlinedInput-root": {
    borderRadius: 8,
    fontSize: 14,
  },
});

interface ForwardMessageDialogProps {
  open: boolean;
  onClose: () => void;
  messageIds: string[];
  conversationId: string;
  onForwarded?: (completed: ReadonlySet<string>, done: boolean) => void;
}

type ForwardRequest = Parameters<typeof chatService.forwardMessage>[0];
const MAX_TARGETS = 20;

export default function ForwardMessageDialog({
  open,
  onClose,
  messageIds,
  conversationId,
  onForwarded,
}: ForwardMessageDialogProps) {
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pending, setPending] = useState<ForwardRequest[] | null>(null);
  const t = useTrans();

  const listConversation = useChatStore((s) => s.listConversation);

  const filtered = listConversation.filter(
    (c) => c.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const handleToggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) :
        prev.length < MAX_TARGETS ? [...prev, id] : prev
    );
  };

  const handleForward = async () => {
    if (selectedIds.length === 0 || sending) return;
    const requests = pending ?? messageIds.map((id): ForwardRequest => ({
      forward_id: uuidv4(),
      source_message_id: id,
      targets: selectedIds.map((cid) => ({
        message_id: uuidv4(),
        conversation_id: cid,
      })),
    }));
    const failed: ForwardRequest[] = [];
    const completed = new Set<string>();
    setSending(true);
    try {
      for (let offset = 0; offset < requests.length; offset += 10) {
        const batch = requests.slice(offset, offset + 10);
        try {
          const response = await chatService.forwardMessages(batch);
          if (!response.ok) throw new Error("Forward failed");
          const completedIds = new Set(response.data?.data?.completed ?? []);
          for (const request of batch) {
            if (completedIds.has(request.forward_id)) completed.add(request.source_message_id);
            else failed.push(request);
          }
        } catch {
          // Reuse the same request IDs when retrying, including after a lost response.
          failed.push(...batch);
        }
      }
      setPending(failed.length ? failed : null);
      if (completed.size) onForwarded?.(completed, failed.length === 0);
      if (failed.length === 0) {
        toast.success(`Đã chuyển tiếp ${messageIds.length} tin nhắn`);
        onClose();
      }
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedIds([]);
      setPending(null);
    }
  }, [open]);

  return (
    <StyledDialog open={open} onClose={sending ? undefined : onClose}>
      <DialogTitle sx={{ fontSize: 16, fontWeight: 700, pb: 1 }}>
        {messageIds.length > 1 ? `Chuyển tiếp ${messageIds.length} tin nhắn` : t("FORWARD.TITLE")}
      </DialogTitle>

      <DialogContent sx={{ px: 2, py: 1 }}>
        {pending && (
          <Alert severity="warning" sx={{ mb: 1 }}>
            Đã chuyển tiếp {messageIds.length - pending.length}/{messageIds.length} tin nhắn.
            Bạn có thể thử lại các tin chưa gửi.
          </Alert>
        )}
        <SearchField
          fullWidth
          size="small"
          placeholder={t("FORWARD.PLACEHOLDER")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {filtered.length === 0 ? (
          <Box sx={{ textAlign: "center", py: 4 }}>
            <Typography variant="body2" color="text.secondary">
              {t("FORWARD.NO_RESULTS")}
            </Typography>
          </Box>
        ) : (
          <List sx={{ mt: 1, maxHeight: 300, overflow: "auto" }}>
            {filtered.map((c) => (
              <ListItemButton
                key={c.id}
                selected={selectedIds.includes(c.id)}
                aria-pressed={selectedIds.includes(c.id)}
                disabled={sending || Boolean(pending) || (selectedIds.length >= MAX_TARGETS && !selectedIds.includes(c.id))}
                onClick={() => handleToggle(c.id)}
                sx={{ borderRadius: 1, mb: 0.5 }}
              >
                <ListItemAvatar>
                  <Avatar src={c.avatarUrl ?? undefined}>
                    {c.name.charAt(0).toUpperCase()}
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={c.name}
                  secondary={
                    c.id === conversationId
                      ? "Cuộc trò chuyện hiện tại"
                      : c.type === "group"
                      ? t("CHAT.MEMBER_COUNT", { count: c.memberCount ?? 0 })
                      : t("FORWARD.DIRECT_MESSAGE")
                  }
                  primaryTypographyProps={{ fontSize: 14, fontWeight: 500 }}
                  secondaryTypographyProps={{ fontSize: 12 }}
                />
              </ListItemButton>
            ))}
          </List>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, pb: 2 }}>
        <Button onClick={onClose} disabled={sending} size="small" sx={{ textTransform: "none" }}>
          {t("FORWARD.CANCEL")}
        </Button>
        <Button
          variant="contained"
          size="small"
          disabled={selectedIds.length === 0 || sending}
          onClick={handleForward}
          sx={{ textTransform: "none", borderRadius: 2 }}
        >
          {sending ? (
            <CircularProgress size={16} sx={{ color: "#fff" }} />
          ) : (
            pending ? "Thử lại" : t("FORWARD.FORWARD_BUTTON", { count: selectedIds.length })
          )}
        </Button>
      </DialogActions>
    </StyledDialog>
  );
}
