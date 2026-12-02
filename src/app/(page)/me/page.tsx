"use client";

// Disable SSR to avoid hydration errors
// TODO: Re-enable after fixing dynamic values causing hydration mismatch

import React, { useState, useEffect, useCallback } from "react";
import { Badge, Box, Button, Grid, Tab, Typography, useMediaQuery, Drawer, BottomNavigation, BottomNavigationAction, Paper } from "@mui/material";
import { styled } from "@mui/material/styles";

import ClickAwayListener from "@mui/material/ClickAwayListener";
import TabContext from "@mui/lab/TabContext";
import TabList from "@mui/lab/TabList";
import TabPanel from "@mui/lab/TabPanel";

import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import CancelIcon from "@mui/icons-material/Cancel";
import ForumIcon from "@mui/icons-material/Forum";

import ChatIcon from "@mui/icons-material/Chat";
import ChatOutlinedIcon from "@mui/icons-material/ChatOutlined";
import ContactsIcon from "@mui/icons-material/Contacts";
import ContactsOutlinedIcon from "@mui/icons-material/ContactsOutlined";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import BookmarkIcon from "@mui/icons-material/Bookmark";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import CloudOutlinedIcon from "@mui/icons-material/CloudOutlined";
import BusinessCenterOutlinedIcon from "@mui/icons-material/BusinessCenterOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";

import SearchBar from "./components/SearchBar";
import AppSidebar from "./components/AppSideBar";
import FilterCategoryDropdown from "./components/DropdownCategory";
import WelcomeSite from "./components/WelcomeSite";

import { useAuthStore } from "@/src/common/store/useAuthStore";
import ChatPanel from "./components/chat/ChatPanel";
import ConversationList from "./components/chat/ConversationList";
import { useChatStore } from "@/src/common/store/useChatStore";
import { clearAuthStorage, getcurrentUserId, getRefreshToken, getSessionToken, redirectToLogin } from "@/src/common/utilities/utils";
import InfConvColumn from "./components/conversation-infor/page";
import SearchSidebar from "./components/chat/SearchSidebar";
import ContactFunctionList, { ContactView } from "./components/friend/ContactFunctionList";
import ContactContentPanel from "./components/friend/ContactContentPanel";
import FriendRequestConfirmModal from "./components/friend/FriendRequestConfirmModal";
import ModalAddFriend from "./components/friend/ModalAddFriend";
import CreateGroupModal from "./components/chat/CreateGroupModal";

import SettingsPanel from "./components/settings/SettingsPanel";
import ChatbotPanel from "./components/chatbot/ChatbotPanel";
import CloudPanel from "./components/cloud/CloudPanel";
import SavedMessagesPanel from "./components/saved/SavedMessagesPanel";
import IncomingCallDialog from "./components/call/IncomingCallDialog";
import CallDialog from "./components/call/CallDialog";

import { cleanupChat, initChat } from "@/src/common/action/chat.action";
import { handleSfuSignal } from "@/src/common/action/call.action";
import { usePresenceHeartbeat } from "@/src/common/hooks/usePresenceHeartbeat";
import { useFriendNotifications } from "@/src/common/hooks/useFriendNotifications";
import { useFriendStore } from "@/src/common/store/useFriendStore";
import { fetchAuthData } from "@/src/common/helpers/fetchDataHelpers";
import { useTrans } from "@/src/common/utilities/hook/trans";
/* ===================== styled ===================== */

const Root = styled(Box)(() => ({
  height: "100dvh",
  width: "100%",
  display: "flex",
  flexDirection: "row",
  overflow: "hidden",
}));

const ConversationColumn = styled(Box)(() => ({
  width: "clamp(280px, 26vw, 360px)",
  minWidth: "clamp(280px, 26vw, 360px)",
  maxWidth: 360,
  height: "100dvh",
  display: "flex",
  flexDirection: "column",
  borderRight: "1px solid var(--app-border)",
  flexShrink: 0,
  backgroundColor: "var(--app-surface)",
}));

const ChatColumn = styled(Box)(() => ({
  flex: 1,
  minWidth: 0,
  height: "100dvh",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
}));

// const InfConvColumn = styled(Grid)(() => ({
//     border: "1px solid black",
//     minWidth: "300px"
// }))

const Panel = styled(Box)(() => ({
  overflow: "hidden",
  height: "100%",
}));

const WelcomeWrap = styled(Box)(() => ({
  padding: 16,
  color: "var(--app-text-secondary)",
  height: "100%",
}));

export const ChatTabsWrapper = styled(Box)(() => ({
  borderBottom: "1px solid var(--app-border)",
  padding: "0 16px",
  display: "flex",
  justifyContent: "space-between",
}));

const TabsRight = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  gap: 4,
}));

export const TabListStyled = styled(TabList)(() => ({
  minHeight: 24,

  "& .MuiTabs-flexContainer": {
    minHeight: 24,
    gap: "12px",
  },
  "& .MuiTabs-indicator": {
    height: 2,
    backgroundColor: "#005AE0",
  },
}));

export const TabStyled = styled(Tab)(() => ({
  minHeight: 32,
  height: 32,
  padding: "0",
  textTransform: "none",
  fontSize: 14,
  fontWeight: 600,
  minWidth: "unset",
  width: "auto",

  "&:hover": {
    backgroundColor: "transparent",
    color: "var(--app-accent)",
  },
  "&.Mui-focusVisible": {
    backgroundColor: "transparent",
  },
  "& .MuiTouchRipple-root": {
    display: "none",
  },
  "&.Mui-selected": {
    color: "var(--app-accent)",
  },
}));

const TabPanelStyled = styled(TabPanel)(() => ({
  padding: 8,
  flex: 1,
  minHeight: 0,
  overflowY: "auto",
  // margin:"0px",
  borderRadius: "8px",
}));

const CategoryFilterButton = styled(Button)(({ theme }) => ({
  textTransform: "none",
  fontSize: 13,
  minHeight: 24,
  height: 24,
  borderRadius: 12,
  padding: "0 12px",
  color: theme.palette.text.primary,

  "&:hover": {
    backgroundColor: "var(--app-item-hover)",
  },
  "&.active": {
    backgroundColor: "var(--app-item-active)",
    color: "var(--app-accent)",
  },
}));

export const DropdownWrapper = styled(Box)(() => ({
  position: "relative",
  display: "inline-block",
}));

export const StyledMoreIcon = styled(MoreHorizIcon)(() => ({
  fontSize: 20,
  borderRadius: "50%",
  padding: 4,
  cursor: "pointer",
  transition: "background-color 0.2s ease",

  "&:hover": {
    backgroundColor: "var(--app-item-hover)",
  },
}));

const CancelIconStyled = styled(CancelIcon)(() => ({
  "&&": {
    fontSize: 16,
  },
  color: "var(--app-accent)",
}));

const MobileLayout = styled(Box)({
  height: "100dvh",
  width: "100%",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
});

const MobileContent = styled(Box)({
  flex: 1,
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
});

const MobileBottomNav = styled(Paper)({
  position: "fixed",
  bottom: 0,
  left: 0,
  right: 0,
  zIndex: 1100,
  borderRadius: 0,
});

/* ===================== types ===================== */

type SidebarKey = "chat" | "contact" | "saved" | "cloud" | "folder" | "chatbot" | "business" | "settings";

export type FilterCategoryKey =
  | "Customer"
  | "Family"
  | "Work"
  | "Friends"
  | "Reply later"
  | "Colleague"
  | "Other";

/* ===================== component ===================== */

const Me = () => {
  const t = useTrans();
  const pendingRequestCount = useFriendStore((s) => s.pendingRequests.length);
  const isMobile = useMediaQuery('(max-width:767px)');
  const isCompactInfo = useMediaQuery('(max-width:1199px)');
  // type ContactView = "friends" | "groups" | "friendRequests" | "sentRequests";
  const [selectedIcon, setSelectedIcon] = useState<SidebarKey>("chat");
  const [mobileView, setMobileView] = useState<"list" | "chat">("list");
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false);
  const [contactView, setContactView] = useState<ContactView>("friends");
  const [chatTab, setChatTab] = useState<string>("allChats");
  const [isSelectedCategory, setSelectedCategory] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<FilterCategoryKey[]>([]);
  const [showSearchSidebar, setShowSearchSidebar] = useState(false);
  const [rightPanelMode, setRightPanelMode] = useState<"info" | "search">("info");
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showAddFriendModal, setShowAddFriendModal] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showFriendRequestModal, setShowFriendRequestModal] = useState(false);
  const [selectedFriendRequest, setSelectedFriendRequest] = useState<any>(null);
  const [focusRequest, setFocusRequest] = useState<{ conversationId: string; messageId: string; nonce: number } | null>(null);

  const authData = useAuthStore((s) => s.authData);
  // console.log("SenderId", authData?.data?.user?.id)
  const setActiveConversationId = useChatStore((s) => s.setActiveConversationId)
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const unreadCount = useChatStore((s) => s.listConversation.reduce((total, conversation) =>
    total + (s.hiddenConversationIds.includes(conversation.id) && !s.isPinUnlocked ? 0 : conversation.unreadCount || 0), 0
  ));
  const unreadTabLabel = <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
    {t("ME.UNREAD")}
    {unreadCount > 0 && <Box component="span" data-testid="unread-tab-badge" sx={{
      minWidth: 18, height: 18, px: 0.5, borderRadius: "9px", bgcolor: "#E53935", color: "#fff",
      fontSize: 11, fontWeight: 700, lineHeight: "18px", textAlign: "center",
    }}>{unreadCount > 99 ? "99+" : unreadCount}</Box>}
  </Box>;

  // Close search sidebar when conversation changes
  useEffect(() => {
    setShowSearchSidebar(false);
  }, [activeConversationId]);

  // Switch to chat tab when a conversation is opened from Contact tab
  useEffect(() => {
    if (activeConversationId && selectedIcon !== "chat") {
      setSelectedIcon("chat");
    }
  }, [activeConversationId]);

  // Mobile: switch to chat view when conversation opens, back to list when closed
  useEffect(() => {
    if (isMobile) {
      if (activeConversationId) {
        setMobileView("chat");
      } else {
        setMobileView("list");
      }
    }
  }, [activeConversationId, isMobile]);

  const handleSelectedIcon = (iconName: SidebarKey) => {
    setSelectedIcon(iconName);
    if (iconName === "contact") {
      setContactView("friends");
    }
    if (iconName !== "chat") {
      setActiveConversationId(null);
    }
    if (isMobile) {
      setMobileView("list");
    }
  };

  const handleMobileBack = () => {
    setActiveConversationId(null);
    setMobileView("list");
  };

  const handleOpenSavedConversation = (conversationId: string, messageId: string) => {
    setFocusRequest({ conversationId, messageId, nonce: Date.now() });
    setSelectedIcon("chat");
    setActiveConversationId(conversationId);
    if (isMobile) {
      setMobileView("chat");
    }
  };

  const handleMobileInfoToggle = () => {
    setMobileInfoOpen((prev) => !prev);
  };

  const mobileBottomNavIcons: { key: SidebarKey; label: string; icon: React.ReactNode }[] = [
    { key: "chat", label: "Chat", icon: selectedIcon === "chat" ? <ChatIcon /> : <ChatOutlinedIcon /> },
    { key: "contact", label: "Contacts", icon: selectedIcon === "contact" ? <ContactsIcon /> : <ContactsOutlinedIcon /> },
    { key: "chatbot", label: "AI", icon: <SmartToyOutlinedIcon /> },
    { key: "saved", label: "Đã lưu", icon: selectedIcon === "saved" ? <BookmarkIcon /> : <BookmarkBorderIcon /> },
    { key: "cloud", label: "Cloud", icon: <CloudOutlinedIcon /> },
    { key: "business", label: "Business", icon: <BusinessCenterOutlinedIcon /> },
    { key: "settings", label: "Settings", icon: <SettingsOutlinedIcon /> },
  ];

  const handleOpenSettings = () => setSelectedIcon("settings");
  const handleOpenProfile = () => setSelectedIcon("settings");

  const handleChangeChatTab = (_event: React.SyntheticEvent, newTab: string) => {
    setChatTab(newTab);
  };

  const getCategoryLabel = () => {
    if (selectedCategories.length === 0) return t("ME.CATEGORY");
    if (selectedCategories.length === 1) return selectedCategories[0];
    return t("ME.CATEGORY_COUNT", { count: selectedCategories.length });
  };

  const accessToken = getSessionToken() ?? "";

  const currentUserId =
    authData?.data?.user?.id ||
    getcurrentUserId() ||
    "";

  useFriendNotifications(accessToken ? currentUserId : "");

  useEffect(() => {
    const openFriendRequests = () => {
      setSelectedIcon("contact");
      setContactView("friendRequests");
      setActiveConversationId(null);
      setMobileView("list");
    };
    window.addEventListener("app:open_friend_requests", openFriendRequests);
    return () => window.removeEventListener("app:open_friend_requests", openFriendRequests);
  }, [setActiveConversationId]);

  useEffect(() => {
    fetchAuthData();
  }, []);

  useEffect(() => {
    if (!accessToken || !currentUserId) return;
    initChat(accessToken, currentUserId);
  }, [accessToken, currentUserId]);

  useEffect(() => {
    return () => {
      cleanupChat();
    };
  }, []);

  const [mounted, setMounted] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  useEffect(() => {
    setMounted(true);
    const token = getSessionToken();
    if (!token) {
      clearAuthStorage();
      redirectToLogin();
      return;
    }
    setIsAuthenticated(true);
  }, []);

  // AI Agent Event Listener for tab switching
  useEffect(() => {
    const handleSwitchTab = (e: Event) => {
      const customEvent = e as CustomEvent;
      const targetTab = customEvent.detail?.tab as SidebarKey;
      if (targetTab) {
        console.log("[AI Agent UI] Switching active tab to:", targetTab);
        handleSelectedIcon(targetTab);
      }
    };

    window.addEventListener('app:switch_tab', handleSwitchTab);
    return () => {
      window.removeEventListener('app:switch_tab', handleSwitchTab);
    };
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      handleSfuSignal((e as CustomEvent).detail);
    };
    window.addEventListener("sfu:signal", handler);
    return () => window.removeEventListener("sfu:signal", handler);
  }, []);

  const handlePresenceUpdate = useCallback(() => {}, []);
  const handlePresenceUnauthorized = useCallback(() => {
    window.location.href = "/login";
  }, []);

  usePresenceHeartbeat({
    onPresenceUpdate: handlePresenceUpdate,
    onUnauthorized: handlePresenceUnauthorized,
  });

  // Chặn render giao diện bảo mật khi chưa đăng nhập (chuyển hướng ở useEffect)
  if (!mounted || !isAuthenticated) {
    return null;
  }

  // Desktop layout
  if (!isMobile) {
    return (
      <Root>
        <AppSidebar selectedIcon={selectedIcon} onSelect={handleSelectedIcon} onOpenProfile={handleOpenProfile} onOpenSettings={handleOpenSettings} />

        {(selectedIcon === "chat" || selectedIcon === "contact") && (
          <ConversationColumn>
            {selectedIcon === "chat" ? (
              <>
                <SearchBar
                  onAddFriend={() => setShowAddFriendModal(true)}
                  onCreateGroup={() => setShowCreateGroupModal(true)}
                />

                <TabContext value={chatTab}>
                  <ChatTabsWrapper data-testid="chat-tabs">
                    <TabListStyled onChange={handleChangeChatTab} aria-label="chat tabs">
                      <TabStyled label={t("ME.ALL_CHATS")} value="allChats" />
                      <TabStyled label={unreadTabLabel} value="unRead" />
                    </TabListStyled>

                    <TabsRight>
                      <ClickAwayListener onClickAway={() => setSelectedCategory(false)}>
                        <DropdownWrapper>
                          <CategoryFilterButton
                            className={selectedCategories.length > 0 ? "active" : ""}
                            sx={isSelectedCategory ? { backgroundColor: "var(--app-item-active)", color: "var(--app-accent)" } : null}
                            endIcon={
                              selectedCategories.length > 0 ? (
                                <CancelIconStyled
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedCategories([]);
                                  }}
                                />
                              ) : (
                                <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                              )
                            }
                            onClick={() => setSelectedCategory((prev) => !prev)}
                          >
                            {getCategoryLabel()}
                          </CategoryFilterButton>

                          {isSelectedCategory && (
                            <FilterCategoryDropdown selected={selectedCategories} onChange={setSelectedCategories} />
                          )}
                        </DropdownWrapper>
                      </ClickAwayListener>
                      <StyledMoreIcon />
                    </TabsRight>
                  </ChatTabsWrapper>

                  <TabPanelStyled value="allChats">
                    <ConversationList />
                  </TabPanelStyled>
                  <TabPanelStyled value="unRead">
                    <ConversationList filterUnread />
                  </TabPanelStyled>
                </TabContext>
              </>
            ) : selectedIcon === "contact" ? (
              <>
                <SearchBar />
                <Box sx={{ flex: 1, overflowY: "auto", pt: 1 }}>
                  <ContactFunctionList value={contactView} onChange={setContactView} />
                </Box>
              </>
            ) : null}
          </ConversationColumn>
        )}

        <ChatColumn>
          <Panel>
            {selectedIcon === "chat" ? (
              !activeConversationId ? (
                <WelcomeWrap>
                  <WelcomeSite
                    slides={[
                      {
                        imageSrc:
                          "https://chat.zalo.me/assets/inapp-welcome-screen-06-darkmode.336078e876ae12bf42474586745397f0.png",
                        title: t("ME.WELCOME_SLIDE1_TITLE"),
                        description: t("ME.WELCOME_SLIDE1_DESC"),
                      },
                      {
                        imageSrc:
                          "https://chat.zalo.me/assets/zbiz_onboard_vi_3x.62514921c8505730d07aff3fa8c4e9c3.png",
                        title: t("ME.WELCOME_SLIDE2_TITLE"),
                        description:
                          t("ME.WELCOME_SLIDE2_DESC"),
                      },
                    ]}
                  />
                </WelcomeWrap>
              ) : (
                <Box sx={{ display: "flex", height: "100%" }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <ChatPanel
                      accessToken={accessToken}
                      currentUserId={currentUserId}
                      conversationId={activeConversationId}
                      title={t("ME.MESSAGES")}
                      focusRequest={focusRequest}
                      onToggleSearch={() => {
                        if (showRightPanel && rightPanelMode === "search") {
                          setShowRightPanel(false);
                        } else {
                          setShowRightPanel(true);
                          setRightPanelMode("search");
                        }
                      }}
                      onToggleInfo={() => {
                        if (isCompactInfo) {
                          setMobileInfoOpen(true);
                          return;
                        }
                        if (showRightPanel && rightPanelMode === "info") {
                          setShowRightPanel(false);
                        } else {
                          setShowRightPanel(true);
                          setRightPanelMode("info");
                        }
                      }}
                    />
                  </Box>

                  {showRightPanel && !isCompactInfo && (
                    rightPanelMode === "search" ? (
                      <SearchSidebar
                        conversationId={activeConversationId}
                        onClose={() => setShowRightPanel(false)}
                        onMessageClick={(message) => {
                          const id = `msg-${message.messageId}`;
                          const el = document.getElementById(id);
                          if (el) {
                            el.scrollIntoView({ behavior: "smooth", block: "center" });
                            setTimeout(() => {
                              el.style.transition = "background-color 0.3s ease, border-color 0.3s ease";
                              el.style.backgroundColor = "var(--app-message-highlight)";
                              el.style.borderRadius = "8px";
                              el.style.outline = "2px solid #FCD34D";
                              setTimeout(() => {
                                el.style.backgroundColor = "";
                                el.style.outline = "";
                                el.style.borderRadius = "";
                              }, 2000);
                            }, 500);
                          }
                        }}
                      />
                    ) : (
                      <InfConvColumn conversationId={activeConversationId} onClose={() => setShowRightPanel(false)} />
                    )
                  )}
                </Box>
              )
            ) : selectedIcon === "contact" ? (
              <ContactContentPanel view={contactView} />
            ) : selectedIcon === "settings" ? (
              <SettingsPanel />
            ) : selectedIcon === "chatbot" ? (
              <ChatbotPanel />
            ) : selectedIcon === "cloud" ? (
              <CloudPanel />
            ) : selectedIcon === "saved" ? (
              <SavedMessagesPanel onOpenConversation={handleOpenSavedConversation} />
            ) : selectedIcon === "business" ? (
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "var(--app-text-secondary)", fontSize: 16 }}>
                {t("ME.BUSINESS_DEVELOPING")}
              </Box>
            ) : null}
          </Panel>
        </ChatColumn>

        <ModalAddFriend
          open={showAddFriendModal}
          onClose={() => setShowAddFriendModal(false)}
        />

        <CreateGroupModal open={showCreateGroupModal} onClose={() => setShowCreateGroupModal(false)} />

        <FriendRequestConfirmModal
          open={showFriendRequestModal}
          onClose={() => setShowFriendRequestModal(false)}
          user={selectedFriendRequest}
          onConfirm={() => {
            setShowFriendRequestModal(false);
            setSelectedFriendRequest(null);
          }}
          onReject={() => {
            setShowFriendRequestModal(false);
            setSelectedFriendRequest(null);
          }}
        />

        {isCompactInfo && (
          <Drawer
            anchor="right"
            open={mobileInfoOpen}
            onClose={() => setMobileInfoOpen(false)}
            PaperProps={{ sx: { width: "85vw", maxWidth: 380 } }}
          >
            {activeConversationId && (
              <InfConvColumn
                conversationId={activeConversationId}
                onClose={() => setMobileInfoOpen(false)}
              />
            )}
          </Drawer>
        )}

        <IncomingCallDialog />
        <CallDialog />
      </Root>
    );
  }

  // Mobile layout
  const showList = mobileView === "list";
  const showChat = mobileView === "chat" && activeConversationId;
  const isChatSelected = selectedIcon === "chat" || selectedIcon === "contact";

  return (
    <MobileLayout>
      <MobileContent>
        {isChatSelected && showList && (
          <>
            {selectedIcon === "chat" ? (
              <>
                <SearchBar
                  onAddFriend={() => setShowAddFriendModal(true)}
                  onCreateGroup={() => setShowCreateGroupModal(true)}
                />
                <TabContext value={chatTab}>
                  <ChatTabsWrapper data-testid="chat-tabs">
                    <TabListStyled onChange={handleChangeChatTab} aria-label="chat tabs">
                      <TabStyled label={t("ME.ALL_CHATS")} value="allChats" />
                      <TabStyled label={unreadTabLabel} value="unRead" />
                    </TabListStyled>
                    <TabsRight>
                      <ClickAwayListener onClickAway={() => setSelectedCategory(false)}>
                        <DropdownWrapper>
                          <CategoryFilterButton
                            className={selectedCategories.length > 0 ? "active" : ""}
                            sx={isSelectedCategory ? { backgroundColor: "var(--app-item-active)", color: "var(--app-accent)" } : null}
                            endIcon={
                              selectedCategories.length > 0 ? (
                                <CancelIconStyled onClick={(e) => { e.stopPropagation(); setSelectedCategories([]); }} />
                              ) : (
                                <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                              )
                            }
                            onClick={() => setSelectedCategory((prev) => !prev)}
                          >
                            {getCategoryLabel()}
                          </CategoryFilterButton>
                          {isSelectedCategory && (
                            <FilterCategoryDropdown selected={selectedCategories} onChange={setSelectedCategories} />
                          )}
                        </DropdownWrapper>
                      </ClickAwayListener>
                      <StyledMoreIcon />
                    </TabsRight>
                  </ChatTabsWrapper>
                  <TabPanelStyled value="allChats" sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
                    <ConversationList />
                  </TabPanelStyled>
                  <TabPanelStyled value="unRead" sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
                    <ConversationList filterUnread />
                  </TabPanelStyled>
                </TabContext>
              </>
            ) : (
              <>
                <SearchBar />
                <Box sx={{ flex: 1, overflowY: "auto", pt: 1 }}>
                  <ContactFunctionList value={contactView} onChange={setContactView} />
                </Box>
              </>
            )}
          </>
        )}

        {isChatSelected && showChat && (
          <Box sx={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <ChatPanel
              accessToken={accessToken}
              currentUserId={currentUserId}
              conversationId={activeConversationId!}
              title={t("ME.MESSAGES")}
              focusRequest={focusRequest}
              onToggleSearch={() => setRightPanelMode((prev) => (prev === "search" ? "info" : "search"))}
              onToggleInfo={handleMobileInfoToggle}
              onBackClick={handleMobileBack}
            />
          </Box>
        )}

        {!isChatSelected && selectedIcon === "settings" && <SettingsPanel />}
        {!isChatSelected && selectedIcon === "chatbot" && <ChatbotPanel />}
        {!isChatSelected && selectedIcon === "cloud" && <CloudPanel />}
        {!isChatSelected && selectedIcon === "saved" && (
          <SavedMessagesPanel onOpenConversation={handleOpenSavedConversation} />
        )}
        {!isChatSelected && selectedIcon === "business" && (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "var(--app-text-secondary)", fontSize: 16 }}>
            {t("ME.BUSINESS_DEVELOPING")}
          </Box>
        )}
      </MobileContent>

      <MobileBottomNav elevation={8}>
        <BottomNavigation
          value={selectedIcon}
          onChange={(_, newValue) => handleSelectedIcon(newValue)}
          showLabels
          sx={{ height: 60, "& .MuiBottomNavigationAction-label": { fontSize: 11, mt: 0.25 } }}
        >
          {mobileBottomNavIcons.map((item) => (
            <BottomNavigationAction
              key={item.key}
              value={item.key}
              label={item.label}
              icon={item.key === "contact" ? <Badge badgeContent={pendingRequestCount} color="error" max={99}>{item.icon}</Badge> : item.icon}
              sx={{
                minWidth: 0,
                py: 0.5,
                color: selectedIcon === item.key ? "var(--app-accent)" : "var(--app-text-secondary)",
                "&.Mui-selected": { color: "var(--app-accent)" },
              }}
            />
          ))}
        </BottomNavigation>
      </MobileBottomNav>

      <Drawer
        anchor="right"
        open={mobileInfoOpen}
        onClose={() => setMobileInfoOpen(false)}
        PaperProps={{ sx: { width: "85vw", maxWidth: 380 } }}
      >
        {activeConversationId && <InfConvColumn conversationId={activeConversationId} />}
      </Drawer>

      <ModalAddFriend open={showAddFriendModal} onClose={() => setShowAddFriendModal(false)} />
      <CreateGroupModal open={showCreateGroupModal} onClose={() => setShowCreateGroupModal(false)} />
      <FriendRequestConfirmModal
        open={showFriendRequestModal}
        onClose={() => setShowFriendRequestModal(false)}
        user={selectedFriendRequest}
        onConfirm={() => { setShowFriendRequestModal(false); setSelectedFriendRequest(null); }}
        onReject={() => { setShowFriendRequestModal(false); setSelectedFriendRequest(null); }}
      />

      <IncomingCallDialog />
      <CallDialog />
    </MobileLayout>
  );
};

export default Me;
