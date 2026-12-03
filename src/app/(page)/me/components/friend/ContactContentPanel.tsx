"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useState,
} from "react";

import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";

import { styled } from "@mui/material/styles";

import PersonAddIcon from "@mui/icons-material/PersonAdd";
import CancelIcon from "@mui/icons-material/Cancel";
import MailOutlineIcon from "@mui/icons-material/MailOutline";
import PersonOffIcon from "@mui/icons-material/PersonOff";

import { useTrans } from "@/src/common/utilities/hook/trans";
import { ContactView } from "./ContactFunctionList";
import FriendList from "./FriendList";
import GroupList from "./GroupList";
import BlockUserButton from "./BlockUserButton";

import {
  friendService,
  FriendUser,
} from "@/src/common/service/friend-service";

import { useChatStore } from "@/src/common/store/useChatStore";
import { openConversation } from "@/src/common/action/chat.action";
import { chatService } from "@/src/common/service/chat-service";
import { useFriendStore } from "@/src/common/store/useFriendStore";

const PanelContainer = styled(Box)({
  flex: 1,
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  background: "var(--app-surface-2)",
});

const Header = styled(Box)({
  height: 68,
  background: "var(--app-surface)",
  borderBottom: "1px solid #EEF1F4",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "0 20px",
  "@media (max-width: 767px)": {
    height: 52,
    padding: "0 16px",
  },
});

const HeaderTitle = styled(Typography)({
  fontSize: 20,
  fontWeight: 700,
  color: "#081B3A",
});

const Content = styled(Box)({
  flex: 1,
  overflowY: "auto",
  padding: 20,

  "&::-webkit-scrollbar": {
    width: 6,
  },

  "&::-webkit-scrollbar-thumb": {
    background: "var(--app-surface-3)",
    borderRadius: 999,
  },
  "@media (max-width: 767px)": {
    padding: 12,
  },
});

const EmptyState = styled(Box)({
  height: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  textAlign: "center",
  padding: 32,
});

const EmptyIcon = styled(Box)({
  width: 88,
  height: 88,
  borderRadius: "50%",
  background: "var(--app-surface-hover)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 18,
});

const EmptyText = styled(Typography)({
  fontSize: 16,
  fontWeight: 700,
  color: "#081B3A",
  marginBottom: 6,
});

const EmptySubtext = styled(Typography)({
  fontSize: 13,
  color: "#86909C",
});

const SectionTitle = styled(Typography)({
  fontSize: 16,
  fontWeight: 700,
  color: "#081B3A",
  marginBottom: 18,
});

const RequestCard = styled(Card)({
  borderRadius: 16,
  border: "1px solid #EEF1F4",
  boxShadow: "none",
  overflow: "hidden",
  transition: "all 0.2s ease",

  "&:hover": {
    transform: "translateY(-1px)",
    borderColor: "#D8E8FF",
    boxShadow: "0 8px 24px rgba(0,104,255,0.08)",
  },
});

const UserAvatar = styled(Avatar)({
  width: 52,
  height: 52,
  background: "#0068FF",
  fontSize: 18,
  fontWeight: 700,
});

const UserName = styled(Typography)({
  fontSize: 15,
  fontWeight: 700,
  color: "#081B3A",
  marginBottom: 2,
});

const UserMessage = styled(Typography)({
  fontSize: 13,
  color: "#86909C",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  maxWidth: 260,
});

const AcceptButton = styled(Button)({
  height: 36,
  borderRadius: 10,
  background: "#0068FF",
  color: "#FFFFFF",
  fontSize: 13,
  fontWeight: 700,
  textTransform: "none",
  padding: "0 16px",
  boxShadow: "none",

  "&:hover": {
    background: "#0052CC",
    boxShadow: "none",
  },
});

const RejectButton = styled(Button)({
  height: 36,
  borderRadius: 10,
  background: "var(--app-danger-bg)",
  color: "var(--app-danger-text)",
  border: "1px solid var(--app-border)",
  fontSize: 13,
  fontWeight: 700,
  textTransform: "none",
  padding: "0 16px",

  "&:hover": {
    background: "var(--app-danger-bg)",
    borderColor: "var(--app-danger-text)",
  },
});

const CancelButton = styled(Button)({
  height: 36,
  borderRadius: 10,
  background: "var(--app-surface-3)",
  color: "var(--app-text-secondary)",
  border: "1px solid #E5EAF0",
  fontSize: 13,
  fontWeight: 700,
  textTransform: "none",
  padding: "0 16px",

  "&:hover": {
    background: "var(--app-surface-3)",
  },
});

interface ContactContentPanelProps {
  view: ContactView;
}

const ContactContentPanel: React.FC<
  ContactContentPanelProps
> = ({ view }) => {
  const t = useTrans();

  const [friends, setFriends] = useState<
    FriendUser[]
  >([]);

  const pendingRequests = useFriendStore((s) => s.pendingRequests);
  const sentRequests = useFriendStore((s) => s.sentRequests);
  const fetchPendingRequests = useFriendStore((s) => s.fetchPendingRequests);
  const fetchSentRequests = useFriendStore((s) => s.fetchSentRequests);
  const acceptFriendRequest = useFriendStore((s) => s.acceptFriendRequest);
  const rejectFriendRequest = useFriendStore((s) => s.rejectFriendRequest);
  const cancelFriendRequest = useFriendStore((s) => s.cancelFriendRequest);
  const removeFriend = useFriendStore((s) => s.removeFriend);
  const blockedUsers = useFriendStore((s) => s.blockedUsers);
  const blockedUsersLoaded = useFriendStore((s) => s.blockedUsersLoaded);
  const fetchBlockedUsers = useFriendStore((s) => s.fetchBlockedUsers);
  const [friendToRemove, setFriendToRemove] = useState<FriendUser | null>(null);
  const [removingFriend, setRemovingFriend] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const removeDialogId = useId();

  const [loading, setLoading] =
    useState(true);

  const [groupsRenderKey, setGroupsRenderKey] =
    useState(0);

  const listConversation = useChatStore(
    (s) => s.listConversation
  );

  const fetchListConversation = useChatStore(
    (s) => s.fetchListConversation
  );

  const setActiveConversationId =
    useChatStore(
      (s) => s.setActiveConversationId
    );

  const onlineUserIds = useChatStore(
    (s) => s.onlineUserIds
  );

  const groups = listConversation.filter(
    (c) =>
      c.type === "group" ||
      c.type === "GROUP"
  );

  const fetchData = useCallback(async () => {
    setLoading(true);

    try {
      if (view === "friends") {
        const res =
          await friendService.getFriends();

        setFriends(
          res?.payload?.data ?? []
        );
      }

      if (view === "friendRequests") {
        await fetchPendingRequests();
      }

      if (view === "sentRequests") {
        await fetchSentRequests();
      }

      if (view === "blocked") {
        await fetchBlockedUsers();
      }

      if (view === "groups") {
        await fetchListConversation({
          page: 1,
          limit: 50,
        });

        setGroupsRenderKey(
          (prev) => prev + 1
        );
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [view, fetchPendingRequests, fetchSentRequests, fetchListConversation, fetchBlockedUsers]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const handleRefresh = () => {
      fetchData();
    };
    window.addEventListener("app:refresh_friends", handleRefresh);
    return () => {
      window.removeEventListener("app:refresh_friends", handleRefresh);
    };
  }, [fetchData]);

  const handleRemoveFriend = (friendId: string) => {
    if (removingFriend) return;
    const friend = friends.find((item) => item.id === friendId);
    if (!friend) return;
    setRemoveError(null);
    setFriendToRemove(friend);
  };

  const handleCloseRemoveDialog = () => {
    if (removingFriend) return;
    setFriendToRemove(null);
    setRemoveError(null);
  };

  const handleConfirmRemoveFriend = async () => {
    if (!friendToRemove || removingFriend) return;
    setRemovingFriend(true);
    setRemoveError(null);
    try {
      const removed = await removeFriend(friendToRemove.id);
      if (!removed) {
        setRemoveError(useFriendStore.getState().error || t("FRIEND.REMOVE_FAILED"));
        return;
      }
      setFriends((prev) => prev.filter((friend) => friend.id !== friendToRemove.id));
      setFriendToRemove(null);
    } catch {
      setRemoveError(t("FRIEND.REMOVE_FAILED"));
    } finally {
      setRemovingFriend(false);
    }
  };

  const handleFriendClick = async (friendId: string) => {
    const existingConv = listConversation.find((conv) => {
      if (conv.type !== "direct" && conv.type !== "DIRECT") return false;
      return conv.members?.some((m) => m.userId === friendId);
    });

    if (existingConv) {
      await openConversation(existingConv.id);
      return;
    }

    try {
      const response = await chatService.createDirectConversation({
        participantId: friendId,
      });
      const newConversation = (response.payload as any)?.data;
      if (newConversation?.id) {
        await fetchListConversation({ page: 1, limit: 50 });
        await openConversation(newConversation.id);
      }
    } catch (error) {
      console.error("Failed to create conversation:", error);
    }
  };

  const handleAcceptRequest = async (
    requestId: string
  ) => {
    try {
      await acceptFriendRequest(requestId);
    } catch (error) {
      console.error(error);
    }
  };

  const handleRejectRequest = async (
    requestId: string
  ) => {
    try {
      await rejectFriendRequest(requestId);
    } catch (error) {
      console.error(error);
    }
  };

  const handleCancelRequest = async (
    requestId: string
  ) => {
    try {
      await cancelFriendRequest(requestId);
    } catch (error) {
      console.error(error);
    }
  };

  const renderEmpty = (
    title: string,
    subTitle: string
  ) => (
    <EmptyState>
      <EmptyIcon>
        <MailOutlineIcon
          sx={{
            fontSize: 40,
            color: "var(--app-text-muted)",
          }}
        />
      </EmptyIcon>

      <EmptyText>{title}</EmptyText>

      <EmptySubtext>
        {subTitle}
      </EmptySubtext>
    </EmptyState>
  );

  const renderContent = () => {
    if (loading) {
      return (
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="100%"
        >
          <CircularProgress />
        </Box>
      );
    }

    switch (view) {
      case "blocked":
        if (!blockedUsersLoaded) return (
          <Content>
            <Alert severity="error">{t("FRIEND.BLOCKED_LOAD_FAILED")}</Alert>
            <Button onClick={fetchData}>{t("PROFILE.RETRY")}</Button>
          </Content>
        );
        return blockedUsers.length === 0
          ? renderEmpty(t("FRIEND.BLOCKED_EMPTY"), t("FRIEND.BLOCKED_HINT"))
          : (
            <Content>
              <Stack spacing={1.5}>
                {blockedUsers.map(user => (
                  <RequestCard key={user.id}>
                    <CardContent>
                      <Stack direction="row" alignItems="center" spacing={2}>
                        <UserAvatar src={user.avatarUrl ?? undefined}>{user.fullName.charAt(0)}</UserAvatar>
                        <Box flex={1} minWidth={0}>
                          <UserName sx={{ overflowWrap: "anywhere" }}>{user.fullName || t("FRIEND.UNKNOWN_USER")}</UserName>
                        </Box>
                        <BlockUserButton userId={user.id} name={user.fullName} />
                      </Stack>
                    </CardContent>
                  </RequestCard>
                ))}
              </Stack>
            </Content>
          );

      case "friends":
        return (
          <FriendList
            friends={friends.map((f) => ({
              id: f.id,
              name: f.displayName,
              avatar:
                f.avatarUrl ?? undefined,
            }))}
            loading={loading}
            onRemoveFriend={
              handleRemoveFriend
            }
            onFriendClick={handleFriendClick}
            onlineIds={onlineUserIds}
          />
        );

      case "groups":
        return (
          <GroupList
            key={groupsRenderKey}
            groups={groups.map((g) => ({
              id: g.id,
              name: g.name,
              avatar:
                g.avatarUrl ?? undefined,
              memberCount:
                g.members?.length ??
                g.memberCount ??
                0,
            }))}
            onGroupClick={(id) =>
              openConversation(id)
            }
          />
        );

      case "friendRequests":
        return pendingRequests.length ===
          0 ? (
          renderEmpty(
            t("FRIEND.NO_REQUESTS"),
            t("FRIEND.NO_REQUESTS_SUB")
          )
        ) : (
          <Content>
            <SectionTitle>
              {t("FRIEND.REQUESTS_SECTION", { count: pendingRequests.length })}
            </SectionTitle>

            <Stack spacing={2}>
              {pendingRequests.map(
                (req) => (
                  <RequestCard
                    key={req.id}
                  >
                    <CardContent
                      sx={{
                        p: "16px !important",
                      }}
                    >
                      <Stack
                        direction={{ xs: "column", md: "row" }}
                        alignItems={{ xs: "stretch", md: "center" }}
                        justifyContent="space-between"
                        spacing={2}
                      >
                        <Stack
                          direction="row"
                          alignItems="center"
                          spacing={2}
                          flex={1}
                          minWidth={0}
                        >
                          <UserAvatar
                            src={
                              req.sender
                                ?.avatarUrl ?? undefined
                            }
                          >
                            {req.sender?.fullName?.charAt(
                              0
                            )}
                          </UserAvatar>

                          <Box minWidth={0}>
                            <UserName>
                              {
                                req.sender
                                  ?.fullName
                              }
                            </UserName>

                            <UserMessage>
                              {req.message ||
                                t("FRIEND.REQUEST_SENT")}
                            </UserMessage>
                          </Box>
                        </Stack>

                        <Stack
                          direction={{ xs: "row", md: "row" }}
                          spacing={1}
                          justifyContent={{ xs: "flex-end", md: "flex-start" }}
                        >
                          <RejectButton
                            startIcon={
                              <PersonOffIcon />
                            }
                            onClick={() =>
                              handleRejectRequest(
                                req.id
                              )
                            }
                          >
                            {t("FRIEND.REJECT")}
                          </RejectButton>

                          <AcceptButton
                            startIcon={
                              <PersonAddIcon />
                            }
                            onClick={() =>
                              handleAcceptRequest(
                                req.id
                              )
                            }
                          >
                            {t("FRIEND.ACCEPT")}
                          </AcceptButton>
                        </Stack>
                      </Stack>
                    </CardContent>
                  </RequestCard>
                )
              )}
            </Stack>
          </Content>
        );

      case "sentRequests":
        return sentRequests.length ===
          0 ? (
          renderEmpty(
            t("FRIEND.NO_SENT"),
            t("FRIEND.NO_SENT_SUB")
          )
        ) : (
          <Content>
            <SectionTitle>
              {t("FRIEND.SENT_SECTION", { count: sentRequests.length })}
            </SectionTitle>

            <Stack spacing={2}>
              {sentRequests.map((req) => (
                <RequestCard key={req.id}>
                  <CardContent
                    sx={{
                      p: "16px !important",
                    }}
                  >
                    <Stack
                      direction={{ xs: "column", md: "row" }}
                      alignItems={{ xs: "stretch", md: "center" }}
                      justifyContent="space-between"
                      spacing={2}
                    >
                      <Stack
                        direction="row"
                        alignItems="center"
                        spacing={2}
                        flex={1}
                      >
                        <UserAvatar
                          src={
                            req.receiver
                              ?.avatarUrl ?? undefined
                          }
                        >
                          {req.receiver?.fullName?.charAt(
                            0
                          )}
                        </UserAvatar>

                        <Box>
                          <UserName>
                            {
                              req.receiver
                                ?.fullName
                            }
                          </UserName>

                          <UserMessage>
                            {t("FRIEND.PENDING_RESPONSE")}
                          </UserMessage>
                        </Box>
                      </Stack>

                      <CancelButton
                        startIcon={
                          <CancelIcon />
                        }
                        onClick={() =>
                          handleCancelRequest(
                            req.id
                          )
                        }
                      >
                        {t("FRIEND.CANCEL_REQUEST")}
                      </CancelButton>
                    </Stack>
                  </CardContent>
                </RequestCard>
              ))}
            </Stack>
          </Content>
        );

      default:
        return null;
    }
  };

  return (
    <PanelContainer>
      <Header>
        <HeaderTitle>
          {view === "friends" &&
            t("FRIEND.LIST_TITLE")}

          {view === "groups" &&
            t("GROUP.YOUR_GROUPS")}

          {view ===
            "friendRequests" &&
            t("FRIEND.REQUEST_TITLE")}

          {view === "sentRequests" &&
            t("FRIEND.SENT_TITLE")}
          {view === "blocked" && t("FRIEND.BLOCKED_TITLE")}
        </HeaderTitle>
      </Header>

      {renderContent()}

      <Dialog
        open={Boolean(friendToRemove)}
        onClose={handleCloseRemoveDialog}
        aria-labelledby={`${removeDialogId}-title`}
        aria-describedby={`${removeDialogId}-description`}
        fullWidth
        maxWidth="xs"
        slotProps={{ paper: { sx: { borderRadius: 3 } } }}
      >
        <DialogTitle id={`${removeDialogId}-title`}>
          {t("FRIEND.REMOVE_CONFIRM_TITLE")}
        </DialogTitle>
        <DialogContent aria-busy={removingFriend}>
          <DialogContentText id={`${removeDialogId}-description`}>
            {t("FRIEND.REMOVE_CONFIRM_MESSAGE", { name: friendToRemove?.displayName ?? "" })}
          </DialogContentText>
          {removeError && <Alert severity="error" sx={{ mt: 2 }}>{removeError}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button autoFocus onClick={handleCloseRemoveDialog} disabled={removingFriend}>
            {t("CONVO.CANCEL")}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleConfirmRemoveFriend}
            disabled={removingFriend}
            startIcon={removingFriend ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {t(removingFriend ? "FRIEND.REMOVING" : "FRIEND.REMOVE_CONFIRM_BUTTON")}
          </Button>
        </DialogActions>
      </Dialog>
    </PanelContainer>
  );
};

export default ContactContentPanel;
