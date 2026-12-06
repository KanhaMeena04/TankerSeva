import type { ApiErrorPayload, StandardApiResponse } from '@tankerseva/shared-types';

export interface TokenStorageAdapter {
  getAccessToken(): Promise<string | null> | string | null;
  getRefreshToken(): Promise<string | null> | string | null;
  setTokens(accessToken: string, refreshToken: string): Promise<void> | void;
  clearTokens(): Promise<void> | void;
}

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorPayload['details'];
  public readonly correlationId?: string;

  constructor(statusCode: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = payload.code;
    this.details = payload.details;
    this.correlationId = payload.correlationId;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  tokenStorage: TokenStorageAdapter;
  onUnauthorized?: () => void;
}

export class HttpClient {
  private readonly baseUrl: string;
  private readonly tokenStorage: TokenStorageAdapter;
  private readonly onUnauthorized?: () => void;
  private refreshPromise: Promise<string | null> | null = null;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.tokenStorage = config.tokenStorage;
    this.onUnauthorized = config.onUnauthorized;
  }

  private buildUrl(path: string, query?: Record<string, string | number | boolean | undefined>): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${normalizedPath}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  private async tryRefreshToken(): Promise<string | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const refreshToken = await this.tokenStorage.getRefreshToken();
      if (!refreshToken) {
        await this.tokenStorage.clearTokens();
        this.onUnauthorized?.();
        return null;
      }

      try {
        const response = await fetch(this.buildUrl('/auth/refresh'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });

        if (!response.ok) {
          await this.tokenStorage.clearTokens();
          this.onUnauthorized?.();
          return null;
        }

        const json = (await response.json()) as StandardApiResponse<{
          accessToken: string;
          refreshToken: string;
        }>;
        await this.tokenStorage.setTokens(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken;
      } catch {
        await this.tokenStorage.clearTokens();
        this.onUnauthorized?.();
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  public async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    options?: {
      body?: unknown;
      query?: Record<string, string | number | boolean | undefined>;
      headers?: Record<string, string>;
      skipAuth?: boolean;
    }
  ): Promise<StandardApiResponse<T>> {
    const execute = async (overrideToken?: string): Promise<Response> => {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...options?.headers,
      };

      if (options?.body !== undefined && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
      }

      if (!options?.skipAuth) {
        const token = overrideToken ?? (await this.tokenStorage.getAccessToken());
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      }

      return fetch(this.buildUrl(path, options?.query), {
        method,
        headers,
        body:
          options?.body === undefined
            ? undefined
            : options.body instanceof FormData
              ? options.body
              : JSON.stringify(options.body),
      });
    };

    let response = await execute();

    if (response.status === 401 && !options?.skipAuth && !path.includes('/auth/refresh')) {
      const nextToken = await this.tryRefreshToken();
      if (nextToken) {
        response = await execute(nextToken);
      }
    }

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const errorPayload: ApiErrorPayload =
        typeof payload === 'object' && payload !== null && 'error' in payload
          ? (payload as { error: ApiErrorPayload }).error
          : {
              code: `HTTP_${response.status}`,
              message:
                typeof payload === 'object' && payload !== null && 'message' in payload
                  ? String((payload as { message: unknown }).message)
                  : `Request failed with status ${response.status}`,
            };
      throw new ApiClientError(response.status, errorPayload);
    }

    return payload as StandardApiResponse<T>;
  }

  public get<T>(path: string, query?: Record<string, string | number | boolean | undefined>) {
    return this.request<T>('GET', path, { query });
  }

  public post<T>(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request<T>('POST', path, { body, headers });
  }

  public patch<T>(path: string, body?: unknown) {
    return this.request<T>('PATCH', path, { body });
  }

  public put<T>(path: string, body?: unknown) {
    return this.request<T>('PUT', path, { body });
  }

  public delete<T>(path: string) {
    return this.request<T>('DELETE', path);
  }
}
