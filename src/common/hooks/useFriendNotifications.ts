import { useEffect } from "react";
import i18next from "i18next";
import { toast } from "react-toastify";
import { useFriendStore } from "../store/useFriendStore";

export function useFriendNotifications(userId: string) {
  useEffect(() => {
    if (!userId) return;
    const store = useFriendStore.getState();
    store.resetFriends();
    let disposed = false;
    let refreshAgain = false;
    let refreshing: Promise<void> | null = null;

    const refresh = (): Promise<void> => {
      if (disposed) return Promise.resolve();
      if (refreshing) {
        refreshAgain = true;
        return refreshing;
      }
      refreshing = (async () => {
        do {
          refreshAgain = false;
          await Promise.all([store.fetchPendingRequests(), store.fetchSentRequests(), store.fetchFriends(), store.fetchBlockedUsers()]);
        } while (refreshAgain && !disposed);
      })().finally(() => { refreshing = null; });
      return refreshing;
    };

    const handleFriendEvent = async (event: Event) => {
      const data = (event as CustomEvent).detail;
      await refresh();
      if (disposed) return;
      window.dispatchEvent(new Event("app:refresh_friends"));
      if (data?.type !== "friend_request_created" || data.receiver_id !== userId) return;
      const request = useFriendStore.getState().pendingRequests.find((item) => item.id === data.request_id);
      if (!request) return;
      toast.info(i18next.t("FRIEND.NEW_REQUEST_NOTIFICATION", { name: request.sender?.fullName || i18next.t("FRIEND.UNKNOWN_USER") }), {
        toastId: `friend-request:${request.id}`,
        onClick: () => window.dispatchEvent(new Event("app:open_friend_requests")),
      });
    };
    const handleRefresh = () => { void refresh(); };
    const handleVisible = () => { if (document.visibilityState === "visible") handleRefresh(); };

    window.addEventListener("friend:updated", handleFriendEvent);
    window.addEventListener("socket:connect", handleRefresh);
    window.addEventListener("focus", handleRefresh);
    window.addEventListener("online", handleRefresh);
    document.addEventListener("visibilitychange", handleVisible);
    // Recover counts if a request arrived while the socket was disconnected.
    const timer = window.setInterval(handleVisible, 30_000);
    handleRefresh();

    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("friend:updated", handleFriendEvent);
      window.removeEventListener("socket:connect", handleRefresh);
      window.removeEventListener("focus", handleRefresh);
      window.removeEventListener("online", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisible);
      store.resetFriends();
    };
  }, [userId]);
}
