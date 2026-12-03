"use client";

import { useEffect } from "react";
import "@/src/common/i18n/i18n";
import LanguageProvider from "@/src/common/context/LanguageContext";
import EmotionRegistry from "./EmotionRegistry";
import { useAuthStore } from "@/src/common/store/useAuthStore";
import { ToastContainer, toast } from "react-toastify";
import http, { clearSessionAndRedirect, refreshAccessToken } from "@/src/common/api/http";
import { disconnectSocket, updateSocketToken } from "@/src/common/socket/socket";
import { useResolvedThemeMode } from "@/src/common/theme/appTheme";
import "react-toastify/dist/ReactToastify.css";

export default function Providers({ children }: { children: React.ReactNode }) {
  const { resolved } = useResolvedThemeMode();

  useEffect(() => {
    const notice = sessionStorage.getItem("auth:notice");
    if (notice) {
      sessionStorage.removeItem("auth:notice");
      toast.info(notice);
    }

    let checking = false;
    const checkSession = async () => {
      const token = localStorage.getItem("accessToken");
      if (checking || !token) return;
      checking = true;
      try {
        try {
          const { exp } = JSON.parse(atob(token.split(".")[1]));
          if (exp * 1000 < Date.now() + 30_000) await refreshAccessToken();
        } catch {}
        await http.get("/api/auth/session", { cache: "no-store", retry: { attempts: 1 } });
      } finally {
        checking = false;
      }
    };
    const onExpired = () => {
      disconnectSocket();
      useAuthStore.getState().resetAuth();
    };
    const onRefreshed = () => {
      const token = localStorage.getItem("accessToken");
      if (token) {
        updateSocketToken(token);
        void import("@/src/common/action/call-group.action").then(({ updateGroupCallToken }) => updateGroupCallToken(token));
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "accessToken") {
        if (!event.newValue && event.oldValue) clearSessionAndRedirect();
        else onRefreshed();
      }
      if (event.key === "auth-storage") void useAuthStore.persist.rehydrate();
    };
    const onFocus = () => { void checkSession(); };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void checkSession();
    };
    window.addEventListener("auth:session-expired", onExpired);
    window.addEventListener("auth:token-refreshed", onRefreshed);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = setInterval(() => { void checkSession(); }, 15_000);
    void checkSession();
    return () => {
      clearInterval(timer);
      window.removeEventListener("auth:session-expired", onExpired);
      window.removeEventListener("auth:token-refreshed", onRefreshed);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <EmotionRegistry>
      <LanguageProvider>
        {children}
        <ToastContainer
          position="top-right"
          autoClose={3000}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          pauseOnFocusLoss={false}
          draggable
          pauseOnHover
          theme={resolved === "dark" ? "dark" : "colored"}
        />
      </LanguageProvider>
    </EmotionRegistry>
  );
}
