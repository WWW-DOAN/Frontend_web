"use client";

import { chatService } from "@/src/common/service/chat-service";
import { useChatStore } from "@/src/common/store/useChatStore";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  IconButton,
  Divider,
  CircularProgress,
  Alert,
  Tooltip,
} from "@mui/material";
import { Close, ContentCopy, Refresh } from "@mui/icons-material";
import { useEffect, useState, useCallback } from "react";
import { toast } from "react-toastify";

interface InviteLinkModalProps {
  open: boolean;
  conversationId: string;
  onClose: () => void;
}

function parseInviteData(res: any): { inviteCode: string; fullLink: string } {
  let data =
    res?.payload?.data ??
    res?.payload ??
    res?.data ??
    res;

  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      // ignore
    }
  }

  if (data && typeof data === "object" && data.data) {
    data = data.data;
  }

  const code = data?.inviteCode ?? "";
  const rawLink =
    data?.inviteLink ?? (code ? `/join-group/${code}` : "");
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const fullLink = rawLink
    ? rawLink.startsWith("http")
      ? rawLink
      : `${origin}${rawLink}`
    : "";

  return { inviteCode: code, fullLink };
}

export default function InviteLinkModal({
  open,
  conversationId,
  onClose,
}: InviteLinkModalProps) {
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const targetId = conversationId || activeConversationId || "";

  const [inviteLink, setInviteLink] = useState<string>("");
  const [inviteCode, setInviteCode] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchInviteLink = useCallback(async () => {
    if (!targetId) {
      setError("Không tìm thấy thông tin nhóm. Vui lòng thử lại.");
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      console.log("[InviteLinkModal] Fetching invite link for:", targetId);
      const res: any = await chatService.getGroupInviteLink(targetId);
      console.log("[InviteLinkModal] Response:", res);

      if (!res || res.ok === false || res.statusCode >= 400) {
        const msg =
          res?.payload?.message ||
          res?.message ||
          "Không thể tải liên kết mời. Vui lòng kiểm tra quyền hạn của bạn.";
        setError(msg);
        return;
      }

      const { inviteCode: code, fullLink } = parseInviteData(res);
      if (!fullLink) {
        setError("Không nhận được liên kết mời từ máy chủ.");
        return;
      }

      setInviteCode(code);
      setInviteLink(fullLink);
    } catch (err: any) {
      console.error("[InviteLinkModal] Fetch error:", err);
      setError(err?.message || "Không thể tải liên kết mời. Vui lòng thử lại.");
    } finally {
      setIsLoading(false);
    }
  }, [targetId]);

  useEffect(() => {
    if (open) {
      fetchInviteLink();
    } else {
      setError(null);
    }
  }, [open, fetchInviteLink]);

  const handleCopy = () => {
    if (!inviteLink) return;
    navigator.clipboard.writeText(inviteLink).then(() => {
      toast.success("Đã sao chép liên kết");
    });
  };

  const handleReset = async () => {
    if (!confirm("Đặt lại liên kết? Liên kết cũ sẽ không còn hoạt động.")) return;
    if (!targetId) return;

    setIsResetting(true);
    try {
      console.log("[InviteLinkModal] Resetting invite link for:", targetId);
      const res: any = await chatService.resetGroupInviteLink(targetId);
      console.log("[InviteLinkModal] Reset response:", res);

      if (!res || res.ok === false || res.statusCode >= 400) {
        const msg =
          res?.payload?.message ||
          res?.message ||
          "Chỉ Trưởng hoặc Phó nhóm mới có quyền đặt lại liên kết.";
        toast.error(msg);
        return;
      }

      const { inviteCode: code, fullLink } = parseInviteData(res);
      if (fullLink) {
        setInviteCode(code);
        setInviteLink(fullLink);
        toast.success("Đã đặt lại liên kết mời");
      } else {
        toast.error("Không nhận được liên kết mới từ máy chủ");
      }
    } catch (err: any) {
      console.error("[InviteLinkModal] Reset error:", err);
      toast.error(err?.message || "Không thể đặt lại liên kết");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle
        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
      >
        <Typography fontWeight={600}>Mời vào nhóm bằng liên kết</Typography>
        <IconButton onClick={onClose} size="small">
          <Close />
        </IconButton>
      </DialogTitle>
      <Divider />
      <DialogContent sx={{ pt: 2 }}>
        {isLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <Alert severity="error" action={
            <Button size="small" onClick={fetchInviteLink}>Thử lại</Button>
          }>
            {error}
          </Alert>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Chia sẻ liên kết này để mời người dùng vào nhóm. Bất kỳ ai có liên kết đều có thể tham gia.
            </Typography>

            <Box sx={{ display: "flex", gap: 1 }}>
              <TextField
                fullWidth
                size="small"
                value={inviteLink}
                InputProps={{ readOnly: true }}
                sx={{ "& .MuiInputBase-input": { fontSize: "13px" } }}
              />
              <Tooltip title="Sao chép liên kết">
                <IconButton onClick={handleCopy} color="primary">
                  <ContentCopy />
                </IconButton>
              </Tooltip>
            </Box>

            {inviteCode && (
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Typography variant="caption" color="text.secondary">
                  Mã mời:
                </Typography>
                <Typography
                  variant="caption"
                  fontFamily="monospace"
                  sx={{
                    px: 1,
                    py: 0.5,
                    borderRadius: 1,
                    backgroundColor: "var(--app-surface-3)",
                    letterSpacing: "0.1em",
                  }}
                >
                  {inviteCode}
                </Typography>
              </Box>
            )}

            <Divider />

            <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
              <Button
                startIcon={<Refresh />}
                size="small"
                color="warning"
                onClick={handleReset}
                disabled={isResetting}
              >
                {isResetting ? "Đang đặt lại..." : "Đặt lại liên kết"}
              </Button>
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button
          variant="contained"
          onClick={handleCopy}
          startIcon={<ContentCopy />}
          disabled={!inviteLink}
        >
          Sao chép liên kết
        </Button>
        <Button onClick={onClose}>Đóng</Button>
      </DialogActions>
    </Dialog>
  );
}
