"use client";

import { ConversationPoll } from "@/src/common/interface/conversation-interface";
import { chatService } from "@/src/common/service/chat-service";
import { useAuthStore } from "@/src/common/store/useAuthStore";
import { useTrans } from "@/src/common/utilities/hook/trans";
import {
  Box,
  Typography,
  Button,
  ButtonBase,
  Checkbox,
  Radio,
  FormControlLabel,
  IconButton,
  Tooltip,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  ListItemIcon,
} from "@mui/material";
import {
  ArrowRight,
  CheckCircleRounded,
  Add,
  MoreVert,
  Lock,
  Delete,
  Edit,
} from "@mui/icons-material";
import { styled } from "@mui/material/styles";
import { useState } from "react";
import { toast } from "react-toastify";
import PollVotersDialog from "./PollVotersDialog";

const Root = styled(Box, {
  shouldForwardProp: (prop) => prop !== "compact",
})<{ compact?: boolean }>(({ compact }) => ({
  backgroundColor: "var(--app-surface)",
  border: "1px solid var(--app-border)",
  borderRadius: compact ? "8px" : "12px",
  padding: compact ? "10px" : "16px",
  margin: compact ? "4px 0" : "8px 0",
  maxWidth: compact ? "100%" : undefined,
  minWidth: 0,
  width: "100%",
  boxSizing: "border-box",
}));

const Header = styled(Box, {
  shouldForwardProp: (prop) => prop !== "compact",
})<{ compact?: boolean }>(({ compact }) => ({
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  marginBottom: compact ? "8px" : "12px",
}));

const Question = styled(Typography, {
  shouldForwardProp: (prop) => prop !== "compact",
})<{ compact?: boolean }>(({ compact }) => ({
  fontSize: compact ? "15px" : "18px",
  fontWeight: 600,
  color: "var(--app-text)",
  marginBottom: "4px",
  wordBreak: "break-word",
}));

const OptionsContainer = styled(Box, {
  shouldForwardProp: (prop) => prop !== "compact",
})<{ compact?: boolean }>(({ compact }) => ({
  display: "flex",
  flexDirection: "column",
  gap: compact ? "6px" : "8px",
  marginBottom: compact ? "8px" : "12px",
}));

const OptionItem = styled(ButtonBase, {
  shouldForwardProp: (prop) => prop !== "compact",
})<{ compact?: boolean }>(({ compact }) => ({
  position: "relative",
  padding: compact ? "10px 12px" : "12px 14px",
  minHeight: compact ? 42 : 46,
  width: "100%",
  justifyContent: "flex-start",
  textAlign: "left",
  borderRadius: "4px",
  backgroundColor: "var(--app-item-hover)",
  overflow: "hidden",
  cursor: "pointer",
  transition: "background-color 0.2s ease",
  "&:hover": {
    backgroundColor: "var(--app-surface-3)",
  },
  "&.Mui-focusVisible": { outline: "2px solid #0068FF", outlineOffset: 2 },
}));

const ProgressBar = styled(Box, {
  shouldForwardProp: (prop) => prop !== "percentage",
})<{ percentage: number }>(({ percentage }) => ({
  position: "absolute",
  top: 0,
  left: 0,
  height: "100%",
  width: `${percentage}%`,
  backgroundColor: "#C9E0FF",
  transition: "width 0.2s ease",
  zIndex: 0,
}));

const OptionContent = styled(Box)({
  position: "relative",
  zIndex: 1,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  width: "100%",
  gap: 8,
});

const OptionLabel = styled(Typography, {
  shouldForwardProp: (prop) => prop !== "compact",
})<{ compact?: boolean }>(({ compact }) => ({
  fontSize: compact ? "13px" : "15px",
  fontWeight: 400,
  color: "var(--app-text)",
  wordBreak: "break-word",
}));

const Actions = styled(Box)({
  display: "flex",
  flexDirection: "column",
  gap: "8px",
});

interface PollItemProps {
  poll: ConversationPoll;
  conversationId: string;
  compact?: boolean;
  onVote?: () => void;
  onWithdraw?: () => void;
  onClose?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  canManage?: boolean;
}

export default function PollItem({
  poll,
  conversationId,
  compact = false,
  onVote,
  onWithdraw,
  onClose,
  onEdit,
  onDelete,
  canManage = false,
}: PollItemProps) {
  const t = useTrans();
  const authData = useAuthStore((s) => s.authData);
  const [isVoting, setIsVoting] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [addOptionOpen, setAddOptionOpen] = useState(false);
  const [newOptionLabel, setNewOptionLabel] = useState("");
  const [isAddingOption, setIsAddingOption] = useState(false);
  const [voteDialogOpen, setVoteDialogOpen] = useState(false);
  const [votersDialog, setVotersDialog] = useState<{ optionId?: string } | null>(null);

  const totalVotes = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const totalVoters = poll.totalVoters ?? totalVotes;
  const isOwner = poll.createdBy === authData?.data?.user?.id;
  const hasVoted = Boolean(poll.userVote?.optionIds.length);
  const isExpired = Boolean(poll.expiresAt && new Date(poll.expiresAt) < new Date());
  const canVote = poll.status === "OPEN" && !isExpired;

  const openVoteDialog = () => {
    setSelectedOptions(poll.userVote?.optionIds.filter(id => poll.options.some(option => option.id === id)) || []);
    setVoteDialogOpen(true);
  };

  const handleVote = async () => {
    if (selectedOptions.length === 0) {
      toast.error(t("POLL.VOTE_REQUIRED"));
      return;
    }

    if (poll.status !== "OPEN" || isExpired) {
      toast.error(t("POLL.POLL_CLOSED"));
      return;
    }

    setIsVoting(true);
    try {
      await chatService.votePoll(conversationId, poll.id, {
        option_ids: selectedOptions,
      });
      setSelectedOptions([]);
      setVoteDialogOpen(false);
      toast.success(t("POLL.VOTE_SUCCESS"));
      onVote?.();
    } catch (error) {
      toast.error(t("POLL.VOTE_FAILED"));
    } finally {
      setIsVoting(false);
    }
  };

  const handleWithdraw = async () => {
    if (isVoting) return;
    setIsVoting(true);
    try {
      await chatService.withdrawVote(conversationId, poll.id);
      setSelectedOptions([]);
      setVoteDialogOpen(false);
      toast.success(t("POLL.WITHDRAW_SUCCESS"));
      onWithdraw?.();
    } catch (error) {
      toast.error(t("POLL.WITHDRAW_FAILED"));
    } finally {
      setIsVoting(false);
    }
  };

  const handleClose = async () => {
    try {
      await chatService.closePoll(conversationId, poll.id);
      toast.success(t("POLL.CLOSE_SUCCESS"));
      onClose?.();
    } catch (error) {
      toast.error("Không thể đóng cuộc bình chọn");
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await chatService.deletePoll(conversationId, poll.id);
      toast.success("Đã xóa cuộc bình chọn");
      setDeleteDialogOpen(false);
      onDelete?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa cuộc bình chọn");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAddOption = async () => {
    if (!newOptionLabel.trim()) return;
    setIsAddingOption(true);
    try {
      await chatService.addPollOption(conversationId, poll.id, newOptionLabel.trim());
      toast.success("Đã thêm lựa chọn");
      setNewOptionLabel("");
      setAddOptionOpen(false);
      onVote?.(); // refresh poll
    } catch (error) {
      toast.error("Không thể thêm lựa chọn");
    } finally {
      setIsAddingOption(false);
    }
  };

  const handleOptionClick = (optionId: string) => {
    if (poll.status !== "OPEN" || isExpired) return;

    if (poll.allowMultiple) {
      setSelectedOptions((prev) =>
        prev.includes(optionId)
          ? prev.filter((id) => id !== optionId)
          : [...prev, optionId]
      );
    } else {
      setSelectedOptions([optionId]);
    }
  };

  return (
    <Root compact={compact} data-poll-id={poll.id}>
      <Header compact={compact}>
        <Box sx={{ minWidth: 0 }}>
          <Question compact={compact}>{poll.question}</Question>
          <Typography sx={{ fontSize: compact ? 12 : 14, color: "var(--app-text-secondary)", lineHeight: 1.5 }}>
            {poll.allowMultiple ? "Chọn nhiều phương án" : "Chọn một phương án"}
            {poll.isAnonymous && " · Ẩn danh"}
            {!canVote && (isExpired ? " · Đã hết hạn" : " · Đã kết thúc")}
          </Typography>
        </Box>
        {(isOwner || canManage) && (
          <Box sx={{ display: "flex", flexShrink: 0 }}>
            {poll.status === "OPEN" && (
              <Tooltip title="Đóng bình chọn">
                <IconButton size="small" aria-label="Đóng bình chọn" onClick={handleClose}>
                  <Lock sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Thêm tùy chọn">
              <IconButton
                size="small"
                aria-label="Thêm tùy chọn"
                onClick={(e) => setMenuAnchor(e.currentTarget)}
              >
                <MoreVert sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={menuAnchor}
              open={Boolean(menuAnchor)}
              onClose={() => setMenuAnchor(null)}
            >
              {isOwner && onEdit && (
                <MenuItem
                  onClick={() => {
                    setMenuAnchor(null);
                    onEdit();
                  }}
                >
                  <ListItemIcon><Edit fontSize="small" /></ListItemIcon>
                  Chỉnh sửa
                </MenuItem>
              )}
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  setDeleteDialogOpen(true);
                }}
                sx={{ color: "error.main" }}
              >
                <ListItemIcon><Delete fontSize="small" color="error" /></ListItemIcon>
                Xóa cuộc bình chọn
              </MenuItem>
            </Menu>
          </Box>
        )}
      </Header>

      <Button
        onClick={() => setVotersDialog({})}
        endIcon={<ArrowRight />}
        sx={{ color: "var(--app-accent)", textTransform: "none", p: 0, mb: 1.5, minWidth: 0, fontSize: compact ? 13 : 14 }}
      >
        {totalVoters} người bình chọn
      </Button>

      <OptionsContainer compact={compact}>
        {poll.options.map((option) => {
          const percentage = totalVoters > 0 ? Math.min(100, (option.votes / totalVoters) * 100) : 0;
          const isUserVoted = hasVoted && poll.userVote?.optionIds.includes(option.id);

          return (
            <Box key={option.id} sx={{ display: "flex", alignItems: "stretch", gap: 1 }}>
              <OptionItem
                compact={compact}
                onClick={() => setVotersDialog({ optionId: option.id })}
                aria-label={`Xem người chọn ${option.label}`}
              >
                <ProgressBar percentage={percentage} />
                <OptionContent>
                  <OptionLabel compact={compact}>{option.label}</OptionLabel>
                  {isUserVoted && <CheckCircleRounded sx={{ fontSize: 18, color: "var(--app-accent)", flexShrink: 0 }} />}
                </OptionContent>
              </OptionItem>
              <ButtonBase
                onClick={() => setVotersDialog({ optionId: option.id })}
                aria-label={`${option.label}: ${option.votes} bình chọn`}
                sx={{ minWidth: 28, flexShrink: 0, borderRadius: 1, color: "var(--app-text-secondary)", fontSize: 14 }}
              >
                {option.votes}
              </ButtonBase>
            </Box>
          );
        })}
      </OptionsContainer>

      <Actions>
        {canVote && (
          <>
            <Button
              variant="outlined"
              fullWidth
              onClick={openVoteDialog}
              sx={{ color: "var(--app-accent)", borderColor: "#0068FF", textTransform: "none", fontSize: compact ? 14 : 16, fontWeight: 600, py: 0.5, borderRadius: 1 }}
            >
              {hasVoted ? "Đổi bình chọn" : "Bình chọn"}
            </Button>
            {poll.allowAddOption && isOwner && (
              <Button
                startIcon={<Add />}
                onClick={() => setAddOptionOpen(true)}
                sx={{ textTransform: "none", fontSize: 13, alignSelf: "center" }}
              >
                Thêm lựa chọn
              </Button>
            )}
          </>
        )}

        {poll.expiresAt && (
          <Typography variant="caption" color="#6B7280">
            Hết hạn: {new Date(poll.expiresAt).toLocaleString()}
          </Typography>
        )}
      </Actions>

      {votersDialog && (
        <PollVotersDialog
          key={`${poll.id}-${votersDialog.optionId || "ALL"}`}
          open
          poll={poll}
          initialOptionId={votersDialog.optionId}
          onClose={() => setVotersDialog(null)}
        />
      )}

      <Dialog open={voteDialogOpen} onClose={() => !isVoting && setVoteDialogOpen(false)} maxWidth="xs" fullWidth aria-labelledby={`vote-title-${poll.id}`}>
        <DialogTitle id={`vote-title-${poll.id}`}>Bình chọn</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontWeight: 600, mb: 0.5, overflowWrap: "anywhere" }}>{poll.question}</Typography>
          <Typography sx={{ color: "var(--app-text-secondary)", fontSize: 13, mb: 2 }}>
            {poll.allowMultiple ? "Bạn có thể chọn nhiều phương án" : "Bạn chỉ được chọn một phương án"}
          </Typography>
          <Box role={poll.allowMultiple ? "group" : "radiogroup"} aria-label={poll.question} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {poll.options.map(option => (
              <FormControlLabel
                key={option.id}
                label={option.label}
                disabled={isVoting || !canVote}
                control={poll.allowMultiple ? (
                  <Checkbox checked={selectedOptions.includes(option.id)} onChange={() => handleOptionClick(option.id)} />
                ) : (
                  <Radio name={`poll-${poll.id}`} checked={selectedOptions.includes(option.id)} onChange={() => handleOptionClick(option.id)} />
                )}
                 sx={{ m: 0, p: 0.5, border: "1px solid", borderColor: selectedOptions.includes(option.id) ? "var(--app-accent)" : "divider", borderRadius: 1, bgcolor: selectedOptions.includes(option.id) ? "var(--app-item-active)" : "background.paper", "& .MuiFormControlLabel-label": { fontSize: 14, overflowWrap: "anywhere", minWidth: 0 } }}
              />
            ))}
          </Box>
          {!canVote && <Typography color="error" sx={{ fontSize: 13, mt: 1.5 }}>Cuộc bình chọn đã kết thúc.</Typography>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, flexWrap: "wrap", gap: 1 }}>
          {hasVoted && (
            <Button onClick={handleWithdraw} disabled={isVoting || !canVote} sx={{ mr: "auto", textTransform: "none" }}>Thu hồi</Button>
          )}
          <Button onClick={() => setVoteDialogOpen(false)} disabled={isVoting} sx={{ textTransform: "none" }}>Hủy</Button>
          <Button onClick={handleVote} disabled={!selectedOptions.length || isVoting || !canVote} variant="contained" sx={{ textTransform: "none" }}>
            {isVoting ? "Đang lưu..." : hasVoted ? "Cập nhật" : "Bình chọn"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Xóa cuộc bình chọn?</DialogTitle>
        <DialogContent>
          <Typography>Bạn có chắc chắn muốn xóa cuộc bình chọn &quot;{poll.question}&quot;? Hành động này không thể hoàn tác.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)} disabled={isDeleting}>Hủy</Button>
          <Button onClick={handleDelete} color="error" disabled={isDeleting} variant="contained">
            {isDeleting ? "Đang xóa..." : "Xóa"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Option Dialog */}
      <Dialog open={addOptionOpen} onClose={() => setAddOptionOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Thêm lựa chọn</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            autoFocus
            label="Nội dung lựa chọn"
            value={newOptionLabel}
            onChange={(e) => setNewOptionLabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddOption()}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOptionOpen(false)} disabled={isAddingOption}>Hủy</Button>
          <Button onClick={handleAddOption} disabled={!newOptionLabel.trim() || isAddingOption} variant="contained">
            {isAddingOption ? "Đang thêm..." : "Thêm"}
          </Button>
        </DialogActions>
      </Dialog>
    </Root>
  );
}
