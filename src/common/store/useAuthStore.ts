import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { IApiResponse, IAuthResponse } from "../interface/auth-interface";

export interface UseAuthStoreProps {
  authData: IApiResponse<IAuthResponse> | null;
  setAuthData: (data: IApiResponse<IAuthResponse> | null) => void;
  tokenData: IAuthResponse["tokens"] | null;
  setTokenData: (data: IAuthResponse["tokens"] | null) => void;

  loadingAuth: boolean;
  setLoadingAuth: (loading: boolean) => void;

  errorAuth: string | null;
  setErrorAuth: (error: string | null) => void;

  resetAuth: () => void;
}

export const useAuthStore = create<UseAuthStoreProps>()(
  persist(
    (set) => ({
      authData: null,
      setAuthData: (data: IApiResponse<IAuthResponse> | null) => set({ authData: data }),
      tokenData: null,
      setTokenData: (data) => set({ tokenData: data }),

      loadingAuth: false,
      setLoadingAuth: (loading: boolean) => set({ loadingAuth: loading }),

      errorAuth: null,
      setErrorAuth: (error: string | null) => set({ errorAuth: error }),

      resetAuth: () =>
        set({
          authData: null,
          tokenData: null,
          loadingAuth: false,
          errorAuth: null,
        }),
    }),
    {
      name: "auth-storage",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state: UseAuthStoreProps) => ({
        authData: state.authData,
        tokenData: state.tokenData,
      }),
      migrate: (persistedState) => {
        const saved = (persistedState ?? {}) as Partial<Pick<UseAuthStoreProps, "authData" | "tokenData">>;
        return { authData: saved.authData ?? null, tokenData: saved.tokenData ?? null };
      },
      // Older caches also contain request flags; only restore session data.
      merge: (persistedState, currentState) => {
        const saved = (persistedState ?? {}) as Partial<Pick<UseAuthStoreProps, "authData" | "tokenData">>;
        return {
          ...currentState,
          authData: saved.authData ?? null,
          tokenData: saved.tokenData ?? null,
          loadingAuth: false,
          errorAuth: null,
        };
      },
    }
  )
);
