import type { ApiEnvelope } from "@mbc/api-contracts";

import { adminAccessTokenStorageKey } from "../auth/auth_storage";
import {
  createSingleFlightSessionRefresh,
  performAdminSessionRefresh
} from "../auth/admin_session_refresh";
import { appConfig } from "../config/env";
import { errorFromResponse, fetchApi, readEnvelope } from "./api_response";

export {
  ApiRequestError,
  formatApiErrorMessage,
  isApiRequestError,
  type StructuredApiErrorBody
} from "./api_errors";

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
};

type DataSchema<T> = {
  parse(value: unknown): T;
};

export class ApiClient {
  private readonly refreshSession = createSingleFlightSessionRefresh(
    (rejectedToken) => performAdminSessionRefresh(this.baseUrl, rejectedToken)
  );

  constructor(private readonly baseUrl = appConfig.apiBaseUrl) {}

  async get<T>(path: string): Promise<ApiEnvelope<T>> {
    return this.request<T>(path);
  }

  async getData<T>(path: string, schema: DataSchema<T>): Promise<T> {
    return this.parseData(await this.get<unknown>(path), schema);
  }

  async getDataEnvelope<T>(
    path: string,
    schema: DataSchema<T>
  ): Promise<ApiEnvelope<T>> {
    return this.parseDataEnvelope(await this.get<unknown>(path), schema);
  }

  async post<T>(
    path: string,
    body: unknown,
    headers?: Record<string, string>
  ): Promise<ApiEnvelope<T>> {
    return this.request<T>(path, {
      method: "POST",
      body,
      ...(headers ? { headers } : {})
    });
  }

  async postData<T>(
    path: string,
    body: unknown,
    schema: DataSchema<T>,
    headers?: Record<string, string>
  ): Promise<T> {
    return this.parseData(await this.post<unknown>(path, body, headers), schema);
  }

  async patch<T>(
    path: string,
    body: unknown,
    headers?: Record<string, string>
  ): Promise<ApiEnvelope<T>> {
    return this.request<T>(path, {
      method: "PATCH",
      body,
      ...(headers ? { headers } : {})
    });
  }

  async patchData<T>(
    path: string,
    body: unknown,
    schema: DataSchema<T>,
    headers?: Record<string, string>
  ): Promise<T> {
    return this.parseData(await this.patch<unknown>(path, body, headers), schema);
  }

  async putData<T>(
    path: string,
    body: unknown,
    schema: DataSchema<T>,
    headers?: Record<string, string>
  ): Promise<T> {
    return this.parseData(
      await this.request<unknown>(path, {
        method: "PUT",
        body,
        ...(headers ? { headers } : {})
      }),
      schema
    );
  }

  async delete<T = unknown>(
    path: string,
    headers?: Record<string, string>
  ): Promise<ApiEnvelope<T>> {
    return this.request<T>(path, {
      method: "DELETE",
      ...(headers ? { headers } : {})
    });
  }

  async deleteData<T>(
    path: string,
    schema: DataSchema<T>,
    headers?: Record<string, string>
  ): Promise<T> {
    return this.parseData(await this.delete<unknown>(path, headers), schema);
  }

  async uploadBinary<T>(
    path: string,
    file: File,
    requestHeaders?: Record<string, string>
  ): Promise<ApiEnvelope<T>> {
    const headers = this.buildHeaders(file.type || "application/octet-stream");
    Object.assign(headers, requestHeaders);
    headers["x-file-name"] = encodeURIComponent(file.name || "sermon-audio");
    const response = await this.fetchWithRefresh(
      path,
      {
        method: "POST",
        headers,
        credentials: "include",
        body: file
      },
      headers
    );
    return readEnvelope<T>(response);
  }

  async uploadBinaryData<T>(
    path: string,
    file: File,
    schema: DataSchema<T>,
    headers?: Record<string, string>
  ): Promise<T> {
    return this.parseData(
      await this.uploadBinary<unknown>(path, file, headers),
      schema
    );
  }

  async getBlob(path: string): Promise<Blob> {
    const headers = this.buildHeaders();
    const response = await this.fetchWithRefresh(
      path,
      {
        method: "GET",
        headers,
        credentials: "include"
      },
      headers
    );
    if (!response.ok) {
      throw await errorFromResponse(response);
    }
    return response.blob();
  }

  private async request<T>(
    path: string,
    options: RequestOptions = {}
  ): Promise<ApiEnvelope<T>> {
    // The type of a body that is not there makes a server look for it.
    const headers = this.buildHeaders(
      options.body === undefined ? undefined : "application/json"
    );
    Object.assign(headers, options.headers);

    const init: RequestInit = {
      method: options.method ?? "GET",
      headers,
      credentials: "include"
    };
    if (options.body !== undefined) {
      init.body = JSON.stringify(options.body);
    }

    const response = await this.fetchWithRefresh(path, init, headers);
    return readEnvelope<T>(response);
  }

  private parseData<T>(
    envelope: ApiEnvelope<unknown>,
    schema: DataSchema<T>
  ): T {
    return this.parseDataEnvelope(envelope, schema).data;
  }

  private parseDataEnvelope<T>(
    envelope: ApiEnvelope<unknown>,
    schema: DataSchema<T>
  ): ApiEnvelope<T> {
    return {
      ...envelope,
      data: schema.parse(envelope.data)
    };
  }

  private buildHeaders(contentType?: string): Record<string, string> {
    const headers: Record<string, string> = {
      accept: "application/json",
      "x-client-platform": "admin"
    };
    if (contentType) {
      headers["content-type"] = contentType;
    }
    const accessToken = localStorage.getItem(adminAccessTokenStorageKey);
    if (accessToken) {
      headers.authorization = `Bearer ${accessToken}`;
    }
    return headers;
  }

  private async fetchWithRefresh(
    path: string,
    init: RequestInit,
    headers: Record<string, string>
  ) {
    let response = await fetchApi(`${this.baseUrl}${path}`, init);
    if (
      response.status === 401 &&
      path !== "/admin/auth/login" &&
      path !== "/admin/auth/refresh"
    ) {
      const refreshed = await this.refreshSession(
        headers.authorization?.replace("Bearer ", "") ?? null
      );
      if (refreshed) {
        headers.authorization = `Bearer ${refreshed}`;
        response = await fetchApi(`${this.baseUrl}${path}`, init);
      }
    }
    return response;
  }
}

export const apiClient = new ApiClient();
