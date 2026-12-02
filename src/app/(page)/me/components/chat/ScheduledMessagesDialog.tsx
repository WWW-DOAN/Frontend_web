"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, MenuItem, Stack, Tab, Tabs, TextField, Typography,
} from "@mui/material";
import { v4 as uuid } from "uuid";
import { chatService, type ScheduledMessageDto, type ScheduledMessageStatus } from "@/src/common/service/chat-service";

const PAGE_SIZE = 15;
const STATUS = {
  PENDING: { label: "Đang chờ", color: "warning" },
  SENT: { label: "Đã gửi", color: "success" },
  CANCELLED: { label: "Đã hủy", color: "default" },
  FAILED: { label: "Gửi thất bại", color: "error" },
} as const;

const dateFormatter = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" });

function localDateInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const defaultTime = () => localDateInput(new Date(Date.now() + 15 * 60000));

interface ScheduledMessagesDialogProps {
  conversationId: string;
  initialContent: string;
  canSchedule: boolean;
  hasUnscheduledExtras: boolean;
  onClose: () => void;
  onScheduled: (content: string) => void;
}

export default function ScheduledMessagesDialog({
  conversationId, initialContent, canSchedule, hasUnscheduledExtras, onClose, onScheduled,
}: ScheduledMessagesDialogProps) {
  const titleId = useId();
  const formId = useId();
  const [view, setView] = useState<"create" | "list">(canSchedule ? "create" : "list");
  const [content, setContent] = useState(initialContent);
  const [time, setTime] = useState(defaultTime);
  const [status, setStatus] = useState<ScheduledMessageStatus | "ALL">("PENDING");
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [items, setItems] = useState<ScheduledMessageDto[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ severity: "success" | "error"; text: string } | null>(null);
  const requestIds = useRef(new Map<string, string>());
  const inFlight = useRef(false);
  const showingList = view === "list" || !canSchedule;

  useEffect(() => {
    if (!showingList) return;
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void (async () => {
      try {
        const result = await chatService.listScheduledMessages(
          conversationId, offset, PAGE_SIZE, status === "ALL" ? undefined : status,
        );
        if (!active) return;
        if (!result.ok || !result.data?.data) throw new Error("Schedule list unavailable");
        const page = result.data.data;
        if (page.items.length === 0 && offset > 0) {
          setOffset(Math.max(0, offset - PAGE_SIZE));
          return;
        }
        setItems(page.items);
        setNextOffset(page.nextOffset);
      } catch {
        if (active) setLoadFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [conversationId, offset, refresh, showingList, status]);

  const hasPending = items.some(item => item.status === "PENDING");
  useEffect(() => {
    if (!showingList || !hasPending || loading || busy || confirmId || loadFailed) return;
    const timer = setTimeout(() => setRefresh(value => value + 1), 5000);
    return () => clearTimeout(timer);
  }, [showingList, hasPending, loading, busy, confirmId, loadFailed]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current || !canSchedule) return;
    const text = content.trim();
    const when = new Date(time);
    if (!text || text.length > 4000) {
      setFeedback({ severity: "error", text: "Nội dung phải có từ 1 đến 4.000 ký tự." });
      return;
    }
    if (!Number.isFinite(when.getTime()) || when.getTime() <= Date.now() || localDateInput(when) !== time) {
      setFeedback({ severity: "error", text: "Hãy chọn ngày và giờ hợp lệ trong tương lai." });
      return;
    }

    const scheduledAt = when.toISOString();
    const payload = JSON.stringify([text, scheduledAt]);
    const requestId = requestIds.current.get(payload) ?? uuid();
    requestIds.current.set(payload, requestId);
    inFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await chatService.scheduleMessage(conversationId, text, scheduledAt, requestId);
      if (!result.ok || !result.data?.data) {
        setFeedback({
          severity: "error",
          text: result.statusCode === 403
            ? "Bạn không có quyền đặt lịch gửi trong cuộc trò chuyện này."
            : "Không thể đặt lịch gửi. Vui lòng kiểm tra thời gian và thử lại.",
        });
        return;
      }
      requestIds.current.delete(payload);
      onScheduled(text);
      setContent("");
      setTime(defaultTime());
      setStatus("PENDING");
      setOffset(0);
      setItems([]);
      setNextOffset(null);
      setView("list");
      setFeedback({ severity: "success", text: `Đã đặt lịch gửi lúc ${dateFormatter.format(when)}.` });
    } catch {
      setFeedback({ severity: "error", text: "Không thể đặt lịch gửi. Vui lòng thử lại." });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await chatService.cancelScheduledMessage(conversationId, id);
      if (!result.ok) {
        setFeedback({
          severity: "error",
          text: result.statusCode === 409
            ? "Lịch này đã được xử lý và không thể hủy."
            : "Không thể hủy lịch gửi. Vui lòng thử lại.",
        });
        return;
      }
      setItems(previous => status === "PENDING"
        ? previous.filter(item => item.id !== id)
        : previous.map(item => item.id === id ? { ...item, status: "CANCELLED" } : item));
      setFeedback({ severity: "success", text: "Đã hủy lịch gửi tin nhắn." });
    } catch {
      setFeedback({ severity: "error", text: "Không thể hủy lịch gửi. Vui lòng thử lại." });
    } finally {
      inFlight.current = false;
      setBusy(false);
      setConfirmId(null);
      setRefresh(value => value + 1);
    }
  };

  const changePage = (target: number) => {
    setConfirmId(null);
    setItems([]);
    setNextOffset(null);
    setOffset(target);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} aria-labelledby={titleId} fullWidth maxWidth="sm">
      <DialogTitle id={titleId}>Hẹn giờ gửi tin nhắn</DialogTitle>
      <Tabs
        value={showingList ? "list" : "create"}
        onChange={(_, next: "list" | "create") => {
          setView(next);
          setFeedback(null);
          setConfirmId(null);
        }}
        aria-label="Quản lý lịch gửi tin nhắn"
        sx={{ px: 2 }}
      >
        <Tab id={`${titleId}-create`} aria-controls={`${titleId}-panel`}
          value="create" label="Đặt lịch" disabled={busy || !canSchedule}
        />
        <Tab id={`${titleId}-list`} aria-controls={`${titleId}-panel`}
          value="list" label="Lịch gửi" disabled={busy}
        />
      </Tabs>
      <DialogContent dividers role="tabpanel" id={`${titleId}-panel`}
        aria-labelledby={`${titleId}-${showingList ? "list" : "create"}`}
      >
        {feedback && <Alert severity={feedback.severity} sx={{ mb: 2 }}>{feedback.text}</Alert>}
        {showingList ? (
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1} alignItems="center">
              <TextField select size="small" label="Trạng thái" value={status} disabled={busy}
                onChange={event => {
                  setStatus(event.target.value as typeof status);
                  changePage(0);
                }}
                sx={{ flex: 1 }}
              >
                <MenuItem value="ALL">Tất cả</MenuItem>
                {Object.entries(STATUS).map(([key, entry]) => (
                  <MenuItem key={key} value={key}>{entry.label}</MenuItem>
                ))}
              </TextField>
              <Button size="small" disabled={busy || loading} onClick={() => setRefresh(value => value + 1)}>
                Làm mới
              </Button>
            </Stack>
            {loadFailed && <Alert severity="error">Không thể tải danh sách lịch gửi.</Alert>}
            {loading && items.length === 0 && <CircularProgress size={22} aria-label="Đang tải lịch gửi" />}
            {!loading && !loadFailed && items.length === 0 && (
              <Typography color="text.secondary">Không có tin nhắn hẹn giờ ở trạng thái này.</Typography>
            )}
            {items.map(item => (
              <Stack key={item.id} spacing={0.75} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                  <Typography variant="body2" color="text.secondary">
                    {dateFormatter.format(new Date(item.sentAt ?? item.scheduledAt))}
                  </Typography>
                  <Chip size="small" label={STATUS[item.status].label} color={STATUS[item.status].color} />
                </Stack>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.content}</Typography>
                {item.status === "FAILED" && (
                  <Typography variant="caption" color="text.secondary">Không còn quyền gửi hoặc cuộc trò chuyện không còn khả dụng.</Typography>
                )}
                {item.status === "PENDING" && (confirmId === item.id ? (
                  <Box>
                    <Typography variant="body2">Hủy lịch gửi tin nhắn này?</Typography>
                    <Stack direction="row" spacing={1} justifyContent="flex-end">
                      <Button size="small" disabled={busy} onClick={() => setConfirmId(null)}>Giữ lại</Button>
                      <Button size="small" color="error" disabled={busy} onClick={() => void handleCancel(item.id)}>Xác nhận hủy</Button>
                    </Stack>
                  </Box>
                ) : (
                  <Button size="small" color="error" disabled={busy} onClick={() => setConfirmId(item.id)} sx={{ alignSelf: "flex-end" }}>
                    Hủy lịch
                  </Button>
                ))}
              </Stack>
            ))}
            {(offset > 0 || nextOffset !== null) && (
              <Stack direction="row" justifyContent="space-between">
                <Button disabled={offset === 0 || busy || loading} onClick={() => changePage(Math.max(0, offset - PAGE_SIZE))}>Trang trước</Button>
                <Button disabled={nextOffset === null || busy || loading} onClick={() => { if (nextOffset !== null) changePage(nextOffset); }}>Trang sau</Button>
              </Stack>
            )}
          </Stack>
        ) : (
          <Stack component="form" id={formId} noValidate onSubmit={handleCreate} spacing={2}>
            {hasUnscheduledExtras && (
              <Alert severity="info">Chỉ hẹn giờ phần văn bản. Tệp đính kèm và nội dung trả lời vẫn ở ô soạn tin.</Alert>
            )}
            <TextField autoFocus fullWidth multiline minRows={3} maxRows={8} label="Nội dung tin nhắn"
              value={content} disabled={busy} onChange={event => setContent(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
            />
            <TextField type="datetime-local" fullWidth label="Ngày và giờ gửi" value={time}
              disabled={busy} onChange={event => setTime(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              helperText={`Theo múi giờ thiết bị (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`}
            />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>Đóng</Button>
        {!showingList && (
          <Button form={formId} type="submit" variant="contained" disabled={busy || !content.trim() || !time}>
            {busy ? "Đang đặt lịch…" : "Đặt lịch gửi"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
