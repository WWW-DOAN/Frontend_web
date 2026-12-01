"use client";

import { useEffect, useId, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { userService } from "@/src/common/service/user-service";
import type { IPublicUserProfile } from "@/src/common/interface/user-interface";
import { resolveMediaUrl } from "@/src/common/helpers/displayMedia.helpers";
import { getGenderLabel } from "@/src/common/helpers/gender";
import { useTrans } from "@/src/common/utilities/hook/trans";
import AppAvatar from "./Avatar";
import InfoRow from "./InfoRow";

interface UserProfileDialogProps {
  userId: string;
  onClose: () => void;
}

export default function UserProfileDialog({ userId, onClose }: UserProfileDialogProps) {
  const t = useTrans();
  const titleId = useId();
  const [profile, setProfile] = useState<IPublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"not-found" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setProfile(null);
    setError(null);

    const loadProfile = async () => {
      try {
        const response = await userService.getUserById(userId, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setError(response.statusCode === 404 ? "not-found" : "failed");
          return;
        }
        const payload = response.payload;
        const user = payload && "id" in payload ? payload : payload?.data;
        if (!user || user.id !== userId) {
          setError("not-found");
          return;
        }
        setProfile(user);
      } catch {
        if (!controller.signal.aborted) setError("failed");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadProfile();
    return () => controller.abort();
  }, [userId, attempt]);

  const notUpdated = t("SETTINGS.NOT_UPDATED");
  const birthDate = profile?.dateOfBirth ? new Date(profile.dateOfBirth) : null;
  const birthDateLabel = birthDate && !Number.isNaN(birthDate.getTime())
    ? birthDate.toLocaleDateString("vi-VN", { timeZone: "UTC" })
    : notUpdated;

  return (
    <Dialog
      open
      onClose={onClose}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="xs"
      slotProps={{ paper: { sx: { borderRadius: 3 } } }}
    >
      <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 18, fontWeight: 600 }}>
        {t("PROFILE.TITLE")}
        <IconButton onClick={onClose} size="small" aria-label={t("COMMON.CLOSE")}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers aria-busy={loading}>
        {loading && (
          <Box role="status" sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 2, py: 5 }}>
            <CircularProgress size={24} />
            <Typography fontSize={14}>{t("PROFILE.LOADING")}</Typography>
          </Box>
        )}
        {!loading && error && (
          <Alert severity="error">
            {t(error === "not-found" ? "PROFILE.USER_NOT_FOUND" : "PROFILE.LOAD_FAILED")}
          </Alert>
        )}
        {!loading && profile && (
          <>
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, py: 2 }}>
              <AppAvatar src={resolveMediaUrl(profile.avatarUrl)} name={profile.displayName} size={88} />
              <Typography variant="h6" sx={{ mt: 1, textAlign: "center", overflowWrap: "anywhere" }}>
                {profile.displayName || profile.username}
              </Typography>
              {profile.username && <Typography color="text.secondary" fontSize={14}>@{profile.username}</Typography>}
            </Box>
            <Divider sx={{ my: 2 }} />
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, overflowWrap: "anywhere" }}>
              <InfoRow label={t("PROFILE.BIO")} value={profile.bio?.trim() || notUpdated} />
              <InfoRow label={t("PROFILE.GENDER")} value={getGenderLabel(profile.gender, t, notUpdated)} />
              <InfoRow label={t("PROFILE.DATE_OF_BIRTH")} value={birthDateLabel} />
            </Box>
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        {error && <Button onClick={() => setAttempt(value => value + 1)}>{t("PROFILE.RETRY")}</Button>}
        <Button variant="contained" onClick={onClose}>{t("COMMON.CLOSE")}</Button>
      </DialogActions>
    </Dialog>
  );
}
