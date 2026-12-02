"use client";

import { Badge, Box, IconButton, Stack, Grid } from "@mui/material";
import { styled, useTheme } from "@mui/material/styles";
import Avatar from "@mui/material/Avatar";
import ChatIcon from "@mui/icons-material/Chat";
import ChatOutlinedIcon from "@mui/icons-material/ChatOutlined";
import ContactsIcon from "@mui/icons-material/Contacts";
import ContactsOutlinedIcon from "@mui/icons-material/ContactsOutlined";
import CloudOutlinedIcon from "@mui/icons-material/CloudOutlined";
import CloudIcon from "@mui/icons-material/Cloud";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import BookmarkIcon from "@mui/icons-material/Bookmark";
import FolderCopyOutlinedIcon from "@mui/icons-material/FolderCopyOutlined";
import FolderCopyIcon from "@mui/icons-material/FolderCopy";
import BusinessCenterIcon from "@mui/icons-material/BusinessCenter";
import BusinessCenterOutlinedIcon from "@mui/icons-material/BusinessCenterOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import SettingsIcon from "@mui/icons-material/Settings";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";

import { useMemo, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import BoxIcon from "@/src/shared/component/BoxIcon";
import MenuPopover, { PopoverMenuItem } from "@/src/shared/component/MenuPopover";
import { SidebarKey } from "@/src/app/constant";
import { useAuthStore } from "@/src/common/store/useAuthStore";
import { useFriendStore } from "@/src/common/store/useFriendStore";
import { useThemeStore } from "@/src/common/store/useThemeStore";
import { authService } from "@/src/common/service/auth-service";
import { clearAuthStorage, redirectToLogin } from "@/src/common/utilities/utils";
import ProfileModals from "./ProfileModals";
import LanguageSwitcher from "../../../../shared/component/LanguageSwitcher";
import GlobalLanguageIcon from "@/src/shared/component/GlobalLanguageIcon";
import LanguageProvider from "@/src/common/context/LanguageContext";
import { resolveMediaUrl } from "@/src/common/helpers/displayMedia.helpers";
import { DEFAULT_AVATAR_URL } from "@/src/shared/component/Avatar";

const Sidebar = styled(Box)({
  width: 64,
  minWidth: 64,
  height: "100dvh",
  backgroundColor: "#0068ff",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  padding: "0px 6px",
  boxSizing: "border-box",
});

const AvatarStyled = styled(Avatar)({
  width: 40,
  height: 40,
  cursor: "pointer",
});

interface AppSidebarProps {
  selectedIcon: SidebarKey;
  onSelect: (iconName: SidebarKey) => void;
  onOpenProfile?: () => void;
  onOpenSettings?: () => void;
}

const AppSidebarContent: React.FC<AppSidebarProps> = ({
  selectedIcon,
  onSelect,
  onOpenProfile,
  onOpenSettings,
}: AppSidebarProps) => {
  const { t } = useTranslation();
  const resetAuth = useAuthStore((s) => s.resetAuth);
  const pendingRequestCount = useFriendStore((s) => s.pendingRequests.length);
  const setThemeMode = useThemeStore((s) => s.setMode);
  const isDark = useTheme().palette.mode === "dark";
  const themeToggleLabel = isDark
    ? "Chuyển sang chế độ sáng"
    : "Chuyển sang chế độ tối";
  const handleToggleTheme = useCallback(() => {
    setThemeMode(isDark ? "light" : "dark");
  }, [isDark, setThemeMode]);

  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [activePopover, setActivePopover] = useState<"settings" | "avatar" | null>(null);
  const [openProfileModal, setOpenProfileModal] = useState(false);
  const [pendingOpenEdit, setPendingOpenEdit] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [openLanguageModal, setOpenLanguageModal] = useState(false);
  const openMenuPopover = Boolean(menuAnchorEl) && Boolean(activePopover);
  
  const closePopoverThen = useCallback((action?: () => void) => {
    const el = document.activeElement as HTMLElement | null;
    el?.blur();
    setMenuAnchorEl(null);
    setActivePopover(null);
    requestAnimationFrame(() => {
      action?.();
    });
  }, [setMenuAnchorEl, setActivePopover]);
  
  const handleMenuItemClick = useCallback(
    (action?: () => void) =>
      () => {
        closePopoverThen(action);
      },
    [closePopoverThen]
  );
        
  const handleOpenPopover = useCallback(
    (type: "settings" | "avatar") =>
      (event: React.MouseEvent<HTMLElement>) => {
        event.stopPropagation();

        const isSamePopoverOpen = activePopover === type && Boolean(menuAnchorEl);
        if (isSamePopoverOpen) {
          setMenuAnchorEl(null);
          setActivePopover(null);
          return;
        }

        setMenuAnchorEl(event.currentTarget);
        setActivePopover(type);
      },
    [activePopover, menuAnchorEl, setActivePopover]
  );
      
  const handleClosePopover = useCallback(() => {
    setMenuAnchorEl(null);
    setActivePopover(null);
  }, [setMenuAnchorEl, setActivePopover]);
    
  const handleOpenProfileModal = useCallback(() => {
    closePopoverThen(() => {
      setOpenProfileModal(true);
    });
  }, [closePopoverThen, setOpenProfileModal]);
    
  const handleLogout = useCallback(async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    handleClosePopover();

    try {
      await authService.authLogout();
    } catch (error) {
      console.error("Logout API error:", error);
    } finally {
      clearAuthStorage();
      resetAuth();
      redirectToLogin();
    }
  }, [isLoggingOut, setIsLoggingOut, handleClosePopover, resetAuth]);
    
  const handleOpenLanguageModal = useCallback(() => {
    closePopoverThen(() => {
      setOpenLanguageModal(true);
    });
  }, [closePopoverThen, setOpenLanguageModal]);
    
  const settingsItems = useMemo<PopoverMenuItem[]>(
    () => [
      {
        key: "account",
        label: t("PROFILE.ACCOUNT_INFO"),
        onClick: handleMenuItemClick(onOpenProfile),
      },
      {
        key: "settings",
        label: t("COMMON.SETTINGS"),
        onClick: handleMenuItemClick(onOpenSettings),
      },
      {
        key: "language",
        label: t("COMMON.LANGUAGE"),
        onClick: handleOpenLanguageModal,
      },
      {
        key: "theme",
        label: isDark ? "Chế độ sáng" : "Chế độ tối",
        onClick: handleMenuItemClick(handleToggleTheme),
      },
      {
        key: "support",
        label: t("COMMON.SUPPORT"),
      },
      {
        key: "logout",
        label: t("COMMON.LOGOUT"),
        danger: true,
        dividerTop: true,
        onClick: () => {
          void handleLogout();
        },
      },
    ],
    [t, onOpenProfile, onOpenSettings, handleOpenLanguageModal, isDark, handleToggleTheme, handleLogout, handleMenuItemClick]
  );

  const avatarItems = useMemo<PopoverMenuItem[]>(
    () => [
      {
        key: "account",
        label: t("PROFILE.ACCOUNT_INFO"),
        onClick: handleMenuItemClick(onOpenProfile),
      },
      {
        key: "profile",
        label: t("PROFILE.YOUR_PROFILE"),
        dividerTop: true,
        onClick: handleOpenProfileModal,
      },
      {
        key: "logout",
        label: t("COMMON.LOGOUT"),
        danger: true,
        dividerTop: true,
        onClick: () => {
          void handleLogout();
        },
      },
    ],
    [onOpenProfile, t, handleOpenProfileModal, handleLogout, handleMenuItemClick]
  );

  const avatarUrl = useAuthStore((s) => s.authData?.data?.user?.avatarUrl);
  const avatarSrc = avatarUrl ? resolveMediaUrl(avatarUrl) : DEFAULT_AVATAR_URL;
  const currentItems =
    activePopover === "avatar"
      ? avatarItems
      : activePopover === "settings"
        ? settingsItems
        : [];

  return (
    <>
      <Box component="aside" data-testid="app-sidebar" sx={{ width: 64, minWidth: 64, maxWidth: 64, flexShrink: 0, height: "100vh" }}>
        <Sidebar>
          <Box mt="24px" sx={{ width: "100%", display: "flex", justifyContent: "center" }}>
            <AvatarStyled
              src={avatarSrc || undefined}
              role="button"
              tabIndex={0}
              aria-label="Mở hồ sơ"
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpenPopover("avatar")(e as any);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleOpenPopover("avatar")(e);
              }}
            />
          </Box>

          <ProfileModals
            openProfileModal={openProfileModal}
            setOpenProfileModal={setOpenProfileModal}
            pendingOpenEdit={pendingOpenEdit}
            setPendingOpenEdit={setPendingOpenEdit}
          />

          <LanguageSwitcher
            open={openLanguageModal}
            onClose={() => setOpenLanguageModal(false)}
          />

          <Stack width="100%" alignItems="center" justifyContent="space-between" height="100%">
            <Stack mt={2} spacing={1.25} alignItems="center" width="100%">
              <BoxIcon
                outlined={ChatOutlinedIcon}
                filled={ChatIcon}
                selected={selectedIcon === "chat"}
                onClick={() => onSelect("chat")}
              />

              <Badge badgeContent={pendingRequestCount} color="error" max={99} overlap="circular"
                aria-label={`${t("CONTACT.FRIEND_REQUESTS")}: ${pendingRequestCount}`}>
                <BoxIcon
                  outlined={ContactsOutlinedIcon}
                  filled={ContactsIcon}
                  selected={selectedIcon === "contact"}
                  onClick={() => onSelect("contact")}
                />
              </Badge>

              <BoxIcon
                outlined={SmartToyOutlinedIcon}
                filled={SmartToyIcon}
                selected={selectedIcon === "chatbot"}
                onClick={() => onSelect("chatbot")}
              />

              <BoxIcon
                outlined={CloudOutlinedIcon}
                filled={CloudIcon}
                selected={selectedIcon === "cloud"}
                onClick={() => onSelect("cloud")}
              />

              <BoxIcon
                outlined={BookmarkBorderIcon}
                filled={BookmarkIcon}
                selected={selectedIcon === "saved"}
                onClick={() => onSelect("saved")}
              />
            </Stack>

            <Stack mb={2} spacing={1.25} alignItems="center" width="100%">
              <BoxIcon
                outlined={BusinessCenterOutlinedIcon}
                filled={BusinessCenterIcon}
                selected={selectedIcon === "business"}
                onClick={() => onSelect("business")}
              />

              <IconButton
                aria-label={themeToggleLabel}
                title={themeToggleLabel}
                onClick={handleToggleTheme}
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: "10px",
                  color: "#fff",
                  "&:hover": { backgroundColor: "rgba(255,255,255,0.14)" },
                }}
              >
                {isDark ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
              </IconButton>

              <BoxIcon
                outlined={SettingsOutlinedIcon}
                filled={SettingsIcon}
                selected={selectedIcon === "settings" || activePopover === "settings"}
                onClick={handleOpenPopover("settings")}
              />
            </Stack>
          </Stack>
        </Sidebar>
      </Box>
      
      <MenuPopover
        anchorEl={menuAnchorEl}
        open={openMenuPopover}
        onClose={handleClosePopover}
        items={currentItems}
      />
    </>
  );
};

const AppSidebar: React.FC<AppSidebarProps> = (props) => {
  return (
    <LanguageProvider>
      <AppSidebarContent {...props} />
    </LanguageProvider>
  );
};

export default AppSidebar;
