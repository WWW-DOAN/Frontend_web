"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Typography, keyframes } from "@mui/material";
import { styled, alpha } from "@mui/material/styles";
import PhoneIcon from "@mui/icons-material/Phone";
import CallEndIcon from "@mui/icons-material/CallEnd";
import GroupsIcon from "@mui/icons-material/Groups";
import VideocamIcon from "@mui/icons-material/Videocam";
import { CircularProgress } from "@mui/material";
import { answerCall, rejectCall, handleIncomingGroupCall, endCall } from "@/src/common/action/call.action";
import { useCallStore } from "@/src/common/store/useCallStore";
import { useTrans } from "@/src/common/utilities/hook/trans";
import { playRingtone, stopRingtone } from "@/src/common/service/ringtone";
import { resolveMediaUrl } from "@/src/common/helpers/displayMedia.helpers";
import AppAvatar from "@/src/shared/component/Avatar";
import { matchesCall } from "@/src/common/helpers/callSignal";
import { getcurrentUserId } from "@/src/common/utilities/utils";
import { callService } from "@/src/common/service/call-service";
import { useFriendStore } from "@/src/common/store/useFriendStore";

const pulseRing = keyframes`
  0% { transform: scale(1); opacity: 0.8; }
  50% { transform: scale(1.05); opacity: 0.4; }
  100% { transform: scale(1); opacity: 0.8; }
`;

const float = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
`;

const waveAnimation = keyframes`
  0% { transform: scaleX(0.3); }
  50% { transform: scaleX(1); }
  100% { transform: scaleX(0.3); }
`;

const Overlay = styled(Box)({
  position: "fixed",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  background: "linear-gradient(135deg, #005AE0 0%, #0068FF 50%, #0077FF 100%)",
  zIndex: 9998,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  animation: `${fadeIn} 0.3s ease-out`,
  overflowY: "auto",
  paddingTop: "env(safe-area-inset-top, 0px)",
  paddingBottom: "env(safe-area-inset-bottom, 0px)",
});

const ContentWrapper = styled(Box)({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  flex: 1,
  width: "100%",
  paddingTop: 80,
  "@media (max-width: 767px)": {
    paddingTop: 40,
  },
});

const AvatarContainer = styled(Box)({
  position: "relative",
  marginBottom: 32,
});

const PulseRing = styled(Box)({
  position: "absolute",
  top: -12,
  left: -12,
  right: -12,
  bottom: -12,
  borderRadius: "50%",
  border: "3px solid rgba(255,255,255,0.4)",
  animation: `${pulseRing} 1.5s ease-in-out infinite`,
});

const PulseRing2 = styled(Box)({
  position: "absolute",
  top: -24,
  left: -24,
  right: -24,
  bottom: -24,
  borderRadius: "50%",
  border: "2px solid rgba(255,255,255,0.2)",
  animation: `${pulseRing} 1.5s ease-in-out infinite 0.3s`,
});

const AvatarWrap = styled(Box)({
  position: "relative",
  zIndex: 1,
  animation: `${float} 3s ease-in-out infinite`,
});

const CallerInfo = styled(Box)({
  textAlign: "center",
  marginBottom: 48,
});

const WaveContainer = styled(Box)({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 4,
  marginTop: 16,
  height: 24,
});

const Wave = styled(Box)<{ delay: number }>(({ delay }) => ({
  width: 4,
  height: "100%",
  backgroundColor: "rgba(255,255,255,0.7)",
  borderRadius: 4,
  animation: `${waveAnimation} 1s ease-in-out infinite`,
  animationDelay: `${delay}s`,
}));

const Actions = styled(Box)({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 48,
  marginBottom: 80,
  paddingBottom: 40,
  "@media (max-width: 767px)": {
    gap: 32,
    marginBottom: 40,
    paddingBottom: 24,
  },
});

const ActionBtn = styled(Box)<{ color: string; bgcolor?: string }>(({ color, bgcolor }) => ({
  width: 72,
  height: 72,
  borderRadius: "50%",
  backgroundColor: bgcolor || "#fff",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  color: color,
  boxShadow: "0 4px 16px rgba(0,0,0,0.2)",
  transition: "all 0.2s ease",
  "&:hover": {
    transform: "scale(1.1)",
    boxShadow: "0 6px 24px rgba(0,0,0,0.3)",
  },
  "&:active": {
    transform: "scale(0.95)",
  },
  "@media (max-width: 767px)": {
    width: 64,
    height: 64,
  },
}));

const CallTypeBadge = styled(Box)({
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  backgroundColor: "rgba(255,255,255,0.15)",
  padding: "6px 16px",
  borderRadius: 20,
  marginTop: 12,
});

export default function IncomingCallDialog() {
  const t = useTrans();
  const [visible, setVisible] = useState(false);
  const [data, setData] = useState<any>(null);
  const dataRef = useRef<any>(null);
  const [callerName, setCallerName] = useState("");
  const [callerAvatar, setCallerAvatar] = useState<string | null>(null);
  const isAnswering = useCallStore((s) => s.isAnswering);
  const isRejecting = useCallStore((s) => s.isRejecting);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    const incomingHandler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail.started_by === getcurrentUserId()) return;
      if (detail.type !== "incoming_group_call"
        && useFriendStore.getState().blockedUsers.some(user => user.id === detail.started_by)) return;
      const store = useCallStore.getState();
      if (store.status !== "idle") return;
      setData(detail);
      dataRef.current = detail;
      setCallerName(detail.caller_name || "");
      setCallerAvatar(detail.caller_avatar_url || null);
      setVisible(true);
      playRingtone();
    };

    const hangupHandler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const current = dataRef.current;
      if (!current) return;
      const sameCall = detail && matchesCall(detail, {
        callId: current.call_id || current.session_id,
        conversationId: current.conversation_id,
      });
      if (sameCall) {
        stopRingtone();
        setVisible(false);
        setData(null);
        dataRef.current = null;
      }
    };

    window.addEventListener("call:incoming", incomingHandler);
    window.addEventListener("call:hangup", hangupHandler);
    return () => {
      window.removeEventListener("call:incoming", incomingHandler);
      window.removeEventListener("call:hangup", hangupHandler);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timeout = setTimeout(() => {
      stopRingtone();
      setVisible(false);
      setData(null);
      dataRef.current = null;
    }, 30000);
    return () => clearTimeout(timeout);
  }, [visible]);

  useEffect(() => {
    if (!visible || !data || data.type === "incoming_group_call") return;
    let disposed = false;
    const timer = setInterval(async () => {
      try {
        const call = await callService.getCall(data.conversation_id, data.call_id);
        if (!disposed && call.status !== "ONGOING") {
          stopRingtone();
          setVisible(false);
          setData(null);
          dataRef.current = null;
        }
      } catch { /* Retry until the incoming call timeout. */ }
    }, 3000);
    return () => { disposed = true; clearInterval(timer); };
  }, [visible, data]);

  if (!visible || !data) return null;

  const isGroup = data.type === "incoming_group_call";
  const resolvedGroupType: "AUDIO" | "VIDEO" = data.call_type === "VIDEO" ? "VIDEO" : "AUDIO";
  const isVideo = data.call_type === "VIDEO";

  const handleAccept = (e: React.MouseEvent) => {
    e.stopPropagation();
    stopRingtone();
    setVisible(false);

    const store = useCallStore.getState();
    const wasInExistingCall = store.active && store.status !== "idle";

    if (wasInExistingCall) {
      endCall();
    }

    useCallStore.getState().receiveCall({
      callId: data.call_id || data.session_id,
      conversationId: data.conversation_id,
      callerId: data.started_by,
      callerName,
      callerAvatarUrl: callerAvatar,
      type: isGroup ? "GROUP" : (data.call_type || "AUDIO"),
      groupCallType: isGroup ? resolvedGroupType : null,
      sfuRoomId: data.sfu_room_id,
      sessionId: data.session_id,
    });

    if (isGroup) {
      handleIncomingGroupCall(data.conversation_id, data.session_id, data.sfu_room_id, resolvedGroupType);
    } else {
      answerCall(data.conversation_id, data.call_id);
    }
  };

  const handleReject = (e: React.MouseEvent) => {
    e.stopPropagation();
    stopRingtone();
    setVisible(false);
    const currentData = data;
    setData(null);
    dataRef.current = null;
    if (isGroup) {
      window.dispatchEvent(new CustomEvent("group-call:updated", { detail: currentData }));
    } else {
      rejectCall(currentData.conversation_id, currentData.call_id);
    }
  };

  return (
    <Overlay onClick={handleReject}>
      <ContentWrapper>
        <AvatarContainer>
          <PulseRing />
          <PulseRing2 />
          <AvatarWrap>
            {isGroup ? (
              <AppAvatar name="Group" isGroup size={140} fontSize={56} sx={{ boxShadow: "0 8px 32px rgba(0,0,0,0.2)", width: { xs: 100, md: 140 }, height: { xs: 100, md: 140 }, fontSize: { xs: 40, md: 56 } }} />
            ) : (
              <AppAvatar src={resolveMediaUrl(callerAvatar)} name={callerName} size={140} fontSize={56} sx={{ boxShadow: "0 8px 32px rgba(0,0,0,0.2)", width: { xs: 100, md: 140 }, height: { xs: 100, md: 140 }, fontSize: { xs: 40, md: 56 } }} />
            )}
          </AvatarWrap>
        </AvatarContainer>

        <CallerInfo>
          <Typography
            sx={{
              color: "#fff",
              fontSize: 28,
              fontWeight: 600,
              textShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            {callerName || t("CHAT.UNKNOWN")}
          </Typography>
          <Typography
            sx={{
              color: "rgba(255,255,255,0.85)",
              fontSize: 15,
              mt: 0.5,
            }}
          >
            {isGroup
              ? isVideo
                ? "Cuộc gọi video nhóm"
                : "Cuộc gọi thoại nhóm"
              : isVideo
              ? "Cuộc gọi video"
              : "Cuộc gọi thoại"}
          </Typography>
          {!isGroup && (
            <WaveContainer>
              <Wave delay={0} />
              <Wave delay={0.2} />
              <Wave delay={0.4} />
              <Wave delay={0.6} />
              <Wave delay={0.8} />
            </WaveContainer>
          )}
        </CallerInfo>

        <Actions>
          <ActionBtn role="button" aria-label="Từ chối cuộc gọi" bgcolor="#fff" color="#EF4444" onClick={handleReject}>
            {isRejecting ? (
              <CircularProgress size={28} sx={{ color: "#EF4444" }} />
            ) : (
              <CallEndIcon sx={{ fontSize: 28 }} />
            )}
          </ActionBtn>

          <ActionBtn role="button" aria-label="Chấp nhận cuộc gọi" bgcolor="#22C55E" color="#fff" onClick={handleAccept}>
            {isAnswering ? (
              <CircularProgress size={28} sx={{ color: "#fff" }} />
            ) : isVideo ? (
              <VideocamIcon sx={{ fontSize: 28 }} />
            ) : isGroup ? (
              <GroupsIcon sx={{ fontSize: 28 }} />
            ) : (
              <PhoneIcon sx={{ fontSize: 28 }} />
            )}
          </ActionBtn>
        </Actions>
      </ContentWrapper>
    </Overlay>
  );
}
