export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

export type CustomOptions = Omit<RequestInit, "method" | "body"> & {
  baseUrl?: string;
  body?: any;
  skipAuth?: boolean;
  retry?: {
    attempts?: number;
    delayMs?: number;
    retryUnsafe?: boolean;
  };
};

export interface IHttpresponse<T = any> {
  statusCode: number;
  payload: T;
  data?: T;
  ok: boolean;
}

const joinUrl = (baseUrl: string, path: string) => {
  const b = baseUrl.replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${b}${p}`;
};

const normalizeApiPath = (baseUrl: string, path: string) => {
  const baseHasApi = /\/api\/?$/.test(baseUrl);
  const pathHasApi = /^\/?api(\/|$)/.test(path);

  if (baseHasApi && pathHasApi) {
    const trimmed = path.replace(/^\/?api/, "");
    return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  }

  return path.startsWith("/") ? path : `/${path}`;
};

const toHeaderRecord = (headers?: HeadersInit): Record<string, string> => {
  if (!headers) return {};

  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }

  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }

  return headers as Record<string, string>;
};

const buildBodyAndHeaders = (options?: CustomOptions) => {
  let body: BodyInit | undefined = undefined;

  if (options?.body instanceof FormData) {
    body = options.body;
  } else if (options?.body !== undefined) {
    body = JSON.stringify(options.body);
  }

  const headers: Record<string, string> =
    body instanceof FormData ? {} : { "Content-Type": "application/json" };

  // ngrok free chèn trang cảnh báo HTML vào response nếu thiếu header này
  // (khiến fetch parse JSON fail). Header vô hại với local/nginx thường.
  headers["ngrok-skip-browser-warning"] = "true";

  if (!options?.skipAuth && typeof window !== "undefined") {
    const token = localStorage.getItem("accessToken");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  return { body, headers };
};

const getResponsePayload = async (res: Response) => {
  const contentType = res.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return await res.json();
  }

  const text = await res.text();
  return text ? text : null;
};

const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getRetryAttempts = (options?: CustomOptions) =>
  Math.max(1, options?.retry?.attempts ?? (Number(process.env.NEXT_PUBLIC_HTTP_RETRY_ATTEMPTS) || 2));

const getRetryDelayMs = (options?: CustomOptions) =>
  Math.max(0, options?.retry?.delayMs ?? (Number(process.env.NEXT_PUBLIC_HTTP_RETRY_DELAY_MS) || 3000));

const hasIdempotencyKey = (headers: Record<string, string>) =>
  Object.keys(headers).some((key) =>
    key.toLowerCase() === "idempotency-key" || key.toLowerCase() === "x-idempotency-key"
  );

const canRetryRequest = (method: HttpMethod, headers: Record<string, string>, options?: CustomOptions) =>
  method === "GET" || Boolean(options?.retry?.retryUnsafe) || hasIdempotencyKey(headers);

const shouldRetryError = (err: any) =>
  err?.name === "AbortError" || err instanceof TypeError;

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Refresh access token (single-flight). Trả về access token mới hoặc null.
 * Server xoay vòng refresh token nên phải lưu lại refreshToken mới.
 */
export const refreshAccessToken = async (): Promise<string | null> => {
  if (refreshInFlight) return refreshInFlight;

  const originalAccessToken = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
  const originalRefreshToken = typeof window !== "undefined" ? localStorage.getItem("refreshToken") : null;
  const performRefresh = async (): Promise<string | null> => {
    try {
      if (typeof window === "undefined") return null;
      const currentAccessToken = localStorage.getItem("accessToken");
      if (currentAccessToken && (currentAccessToken !== originalAccessToken || localStorage.getItem("refreshToken") !== originalRefreshToken)) {
        return currentAccessToken;
      }
      const refreshToken = localStorage.getItem("refreshToken");
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
      if (!refreshToken || !baseUrl) return null;

      const res = await fetch(joinUrl(baseUrl, normalizeApiPath(baseUrl, "/auth/refresh")), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;

      const json: any = await res.json();
      const data = json?.data ?? json;
      const accessToken: string | undefined = data?.accessToken;
      if (!accessToken) return null;

      // A delayed response must not restore a session that was logged out or replaced.
      if (localStorage.getItem("refreshToken") !== refreshToken) return null;
      localStorage.setItem("accessToken", accessToken);
      if (data?.refreshToken) localStorage.setItem("refreshToken", data.refreshToken);

      window.dispatchEvent(new CustomEvent("auth:token-refreshed", {
        detail: { accessToken, refreshToken: data?.refreshToken },
      }));
      return accessToken;
    } catch {
      return null;
    }
  };

  // Tabs share localStorage and rotating tokens, so serialize refreshes across tabs too.
  const operation = (async () => {
    if (typeof navigator !== "undefined" && navigator.locks) {
      return await navigator.locks.request("auth:refresh", performRefresh);
    }
    return await performRefresh();
  })();
  refreshInFlight = operation.finally(() => { refreshInFlight = null; });
  return refreshInFlight;
};

export const clearSessionAndRedirect = () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem("auth-storage");
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("currentUserId");
  localStorage.removeItem("expiresIn");
  window.dispatchEvent(new CustomEvent("auth:session-expired"));
  if (!window.location.pathname.startsWith("/login")) {
    window.location.href = "/login";
  }
};

export const request = async <T = any>(
  method: HttpMethod,
  url: string,
  options?: CustomOptions
): Promise<IHttpresponse<T>> => {
  const baseUrl = options?.baseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL;

  if (!baseUrl) {
    console.error("[HTTP] Missing baseUrl");
    return {
      statusCode: 500,
      ok: false,
      payload: { message: "Missing baseUrl" } as any,
    };
  }

  const apiPath = normalizeApiPath(baseUrl, url);
  const fullUrl = joinUrl(baseUrl, apiPath);

  const { headers, body } = buildBodyAndHeaders(options);
  const optionHeaders = toHeaderRecord(options?.headers);
  const requestHeaders = {
    ...headers,
    ...optionHeaders,
  };
  const retryAttempts = getRetryAttempts(options);
  const retryDelayMs = getRetryDelayMs(options);
  const retryableRequest = canRetryRequest(method, requestHeaders, options);
  const {
    baseUrl: _baseUrl,
    body: _body,
    skipAuth: _skipAuth,
    retry: _retry,
    signal: externalSignal,
    headers: _headers,
    ...fetchOptions
  } = options ?? {};

  try {
    const isChatbotRequest = url.includes("/chatbot/");
    const isOtpEmailRequest = url.includes("/auth/") && url.endsWith("/send-otp");
    const timeoutMs = isChatbotRequest ? 90000 : isOtpEmailRequest ? 30000 : 10000;

    let didRefresh = false;

    for (let attempt = 1; attempt <= retryAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        console.error(`[HTTP] Request timeout after ${timeoutMs / 1000}s: ${method} ${url}`);
        controller.abort();
      }, timeoutMs);
      const abortFromCaller = () => controller.abort();

      try {
        if (externalSignal) {
          if (externalSignal.aborted) controller.abort();
          externalSignal.addEventListener("abort", abortFromCaller, { once: true });
        }

        const res = await fetch(fullUrl, {
          ...fetchOptions,
          method,
          body,
          headers: requestHeaders,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        externalSignal?.removeEventListener("abort", abortFromCaller);

        const payload = await getResponsePayload(res);

        if (res.status === 401 && !options?.skipAuth && typeof window !== "undefined") {
          const currentToken = localStorage.getItem("accessToken");
          if (currentToken && requestHeaders.Authorization !== `Bearer ${currentToken}`) {
            // An old request must not clear a newer login in this browser.
            return { statusCode: res.status, ok: false, payload: payload as T, data: payload as T };
          }
        }

        if (res.status === 401 && !options?.skipAuth && payload?.code === "SESSION_REVOKED") {
          window.sessionStorage.setItem("auth:notice", "Tài khoản đã đăng nhập ở nơi khác hoặc phiên đăng nhập đã kết thúc. Vui lòng đăng nhập lại.");
          clearSessionAndRedirect();
        } else if (res.status === 401 && !didRefresh && !options?.skipAuth) {
          didRefresh = true;
          const newToken = await refreshAccessToken();
          if (newToken) {
            requestHeaders.Authorization = `Bearer ${newToken}`;
            attempt -= 1;
            continue;
          }
          const currentToken = localStorage.getItem("accessToken");
          if (currentToken && requestHeaders.Authorization !== `Bearer ${currentToken}`) {
            return { statusCode: res.status, ok: false, payload: payload as T, data: payload as T };
          }
          clearSessionAndRedirect();
        } else if (res.status === 401 && !options?.skipAuth) {
          clearSessionAndRedirect();
        }

        if (
          retryableRequest &&
          attempt < retryAttempts &&
          RETRYABLE_STATUS_CODES.has(res.status)
        ) {
          console.warn(`[HTTP] ${method} ${url} returned ${res.status}; retrying in ${retryDelayMs}ms (${attempt}/${retryAttempts})`);
          await sleep(retryDelayMs);
          continue;
        }

        if (res.ok) {
          return { statusCode: res.status, ok: true, payload: payload as T, data: payload as T };
        }

        return { statusCode: res.status, ok: false, payload: payload as T, data: payload as T };
      } catch (err: any) {
        clearTimeout(timeoutId);
        externalSignal?.removeEventListener("abort", abortFromCaller);

        if (externalSignal?.aborted) {
          throw err;
        }

        if (retryableRequest && attempt < retryAttempts && shouldRetryError(err)) {
          console.warn(`[HTTP] ${method} ${url} failed: ${err?.message}; retrying in ${retryDelayMs}ms (${attempt}/${retryAttempts})`);
          await sleep(retryDelayMs);
          continue;
        }

        throw err;
      }
    }

    return {
      statusCode: 500,
      ok: false,
      payload: { message: "Request failed after retries" } as any,
      data: { message: "Request failed after retries" } as any,
    };
  } catch (err: any) {
    console.error("[HTTP] Request error:", err);
    console.error("[HTTP] Error details:", err?.message, err?.stack);

    return {
      statusCode: 500,
      ok: false,
      payload: { message: err?.message ?? "Network error" } as any,
      data: { message: err?.message ?? "Network error" } as any,
    };
  }
};

const http = {
  get<T>(url: string, options?: Omit<CustomOptions, "body">) {
    return request<T>("GET", url, options);
  },

  post<T>(url: string, body?: any, options?: Omit<CustomOptions, "body">) {
    return request<T>("POST", url, { ...options, body });
  },

  put<T>(url: string, body?: any, options?: Omit<CustomOptions, "body">) {
    return request<T>("PUT", url, { ...options, body });
  },

  delete<T>(url: string, options?: Omit<CustomOptions, "body">) {
    return request<T>("DELETE", url, options);
  },

  deleteBody<T>(url: string, body?: any, options?: Omit<CustomOptions, "body">) {
    return request<T>("DELETE", url, { ...options, body });
  },
  patch<T = any>(path: string, body?: any, options?: CustomOptions) {
    return request<T>("PATCH", path, {
      ...options,
      body,
    });
  },
};

export default http;
