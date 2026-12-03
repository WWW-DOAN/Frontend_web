"use client";

import { useId, useState } from "react";
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from "@mui/material";
import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import LockOpenOutlinedIcon from "@mui/icons-material/LockOpenOutlined";
import { toast } from "react-toastify";
import { useFriendStore } from "@/src/common/store/useFriendStore";
import { useTrans } from "@/src/common/utilities/hook/trans";

interface BlockUserButtonProps {
  userId: string;
  name: string;
  fullWidth?: boolean;
}

export default function BlockUserButton({ userId, name, fullWidth = false }: BlockUserButtonProps) {
  const t = useTrans();
  const dialogId = useId();
  const isBlocked = useFriendStore(s => s.blockedUsers.some(user => user.id === userId));
  const loaded = useFriendStore(s => s.blockedUsersLoaded);
  const loading = useFriendStore(s => s.loadingBlocked);
  const changingUserId = useFriendStore(s => s.changingBlockUserId);
  const [target, setTarget] = useState<{ id: string; name: string; unblock: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = changingUserId !== null;

  const close = () => {
    if (busy) return;
    setTarget(null);
    setError(null);
  };

  const confirm = async () => {
    if (!target || busy) return;
    setError(null);
    const store = useFriendStore.getState();
    const success = await (target.unblock ? store.unblockUser(target.id) : store.blockUser(target.id));
    if (!success) {
      setError(useFriendStore.getState().error || t("FRIEND.BLOCK_FAILED"));
      return;
    }
    setTarget(null);
    toast.success(t(target.unblock ? "FRIEND.UNBLOCK_SUCCESS" : "FRIEND.BLOCK_SUCCESS"));
    window.dispatchEvent(new Event("app:refresh_friends"));
  };

  return (
    <>
      <Button
        size="small"
        variant={fullWidth ? "text" : "outlined"}
        color={isBlocked ? "primary" : "error"}
        fullWidth={fullWidth}
        disabled={!loaded || loading || busy}
        startIcon={isBlocked ? <LockOpenOutlinedIcon /> : <BlockOutlinedIcon />}
        onClick={event => {
          event.stopPropagation();
          setError(null);
          setTarget({ id: userId, name, unblock: isBlocked });
        }}
        sx={fullWidth
          ? { minHeight: 58, justifyContent: "flex-start", px: 2.5, borderRadius: 0, textTransform: "none", fontSize: 14 }
          : { textTransform: "none", borderRadius: 2, flexShrink: 0 }}
      >
        {t(isBlocked ? "FRIEND.UNBLOCK" : "FRIEND.BLOCK")}
      </Button>
      <Dialog
        open={Boolean(target)}
        onClose={close}
        aria-labelledby={`${dialogId}-title`}
        aria-describedby={`${dialogId}-description`}
        fullWidth
        maxWidth="xs"
        slotProps={{ paper: { sx: { borderRadius: 3 } } }}
        onClick={event => event.stopPropagation()}
      >
        <DialogTitle id={`${dialogId}-title`}>
          {t(target?.unblock ? "FRIEND.UNBLOCK_TITLE" : "FRIEND.BLOCK_TITLE")}
        </DialogTitle>
        <DialogContent aria-busy={busy}>
          <DialogContentText id={`${dialogId}-description`}>
            {t(target?.unblock ? "FRIEND.UNBLOCK_MESSAGE" : "FRIEND.BLOCK_MESSAGE", { name: target?.name ?? "" })}
          </DialogContentText>
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button autoFocus onClick={close} disabled={busy}>{t("CONVO.CANCEL")}</Button>
          <Button
            variant="contained"
            color={target?.unblock ? "primary" : "error"}
            onClick={confirm}
            disabled={busy}
            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {t(target?.unblock ? "FRIEND.UNBLOCK" : "FRIEND.BLOCK")}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
