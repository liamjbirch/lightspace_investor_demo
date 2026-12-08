import { getApiBaseUrl } from '../utils/env';

const API_BASE_URL = getApiBaseUrl();

type ApiResult<T = any> = {
  status: number;
  ok: boolean;
  error?: string;
  rawBody?: string;
} & Partial<T>;

async function parseJsonResponse<T = any>(res: Response): Promise<ApiResult<T>> {
  try {
    const json = await res.json();
    return {
      status: res.status,
      ok: res.ok,
      ...json,
    } as ApiResult<T>;
  } catch {
    const text = await res.text().catch(() => '');
    return {
      status: res.status,
      ok: false,
      error: 'invalid_json',
      rawBody: text,
    } as ApiResult<T>;
  }
}

function buildHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  const accessToken = localStorage.getItem('accessToken');
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

export async function listIntegrationConnections(_userId?: string) {
  const res = await fetch(`${API_BASE_URL}/integrations/connections`, {
    method: 'GET',
    headers: buildHeaders(),
    credentials: 'include',
  });

  return parseJsonResponse(res);
}

export async function testIntegration(
  config: any
): Promise<ApiResult<{ count?: number; sample?: any[]; mappedSample?: any[]; message?: string }> & { res: Response }> {
  const endpoint =
    config?.type === 'database'
      ? `${API_BASE_URL}/integrations/database/test`
      : `${API_BASE_URL}/integrations/test`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify(config),
    credentials: 'include',
  });

  const parsed = await parseJsonResponse<{ count?: number; sample?: any[]; mappedSample?: any[]; message?: string }>(res);
  return { ...parsed, res };
}

export async function syncIntegration(config: any, _userId?: string) {
  const endpoint =
    config?.type === 'database'
      ? `${API_BASE_URL}/integrations/database/sync`
      : `${API_BASE_URL}/integrations/sync`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify(config),
    credentials: 'include',
  });

  return parseJsonResponse(res);
}

export async function saveIntegration(config: any, _userId?: string) {
  const res = await fetch(`${API_BASE_URL}/integrations`, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify(config),
    credentials: 'include',
  });

  return parseJsonResponse(res);
}

export async function listIntegrations(_userId?: string) {
  const res = await fetch(`${API_BASE_URL}/integrations`, {
    method: 'GET',
    headers: buildHeaders(),
    credentials: 'include',
  });

  return parseJsonResponse(res);
}

export async function deleteIntegrationConnection(connectionId: string, _userId?: string) {
  const res = await fetch(`${API_BASE_URL}/integrations/connections/${connectionId}`, {
    method: 'DELETE',
    headers: buildHeaders(),
    credentials: 'include',
  });

  return parseJsonResponse(res);
}

export async function fetchSalesforceCustomers(
  options?: { type?: 'accounts' | 'contacts' | 'both'; limit?: number },
  _userId?: string
) {
  const params = new URLSearchParams();

  if (options?.type) params.set('type', options.type);
  if (typeof options?.limit === 'number') params.set('limit', String(options.limit));

  const query = params.toString();
  const url = `${API_BASE_URL}/integrations/salesforce/customers${query ? `?${query}` : ''}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: buildHeaders(),
    credentials: 'include',
  });

  return parseJsonResponse(res);
}

const integrationsApi = {
  listIntegrationConnections,
  testIntegration,
  syncIntegration,
  saveIntegration,
  listIntegrations,
  deleteIntegrationConnection,
  fetchSalesforceCustomers,
};

export default integrationsApi;