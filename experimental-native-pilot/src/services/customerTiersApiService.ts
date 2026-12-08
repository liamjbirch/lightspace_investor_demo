import { getApiBaseUrl } from '../utils/env';

const API_BASE = `${getApiBaseUrl()}/customer-tiers`;

export type CustomerTier = {
  id: string;
  orgId?: string;
  createdBy?: string | null;
  name: string;
  description: string;
  discountPercent: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
};

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const accessToken = localStorage.getItem('accessToken');

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  return headers;
}

export async function getCustomerTiers() {
  const res = await fetch(API_BASE, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });

  return res.json();
}

export async function createCustomerTier(payload: {
  name: string;
  description?: string;
  discountPercent?: number;
  active?: boolean;
}) {
  const res = await fetch(API_BASE, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  return res.json();
}

export async function updateCustomerTier(
  tierId: string,
  payload: Partial<CustomerTier>
) {
  const res = await fetch(`${API_BASE}/${tierId}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  return res.json();
}

export async function deleteCustomerTier(tierId: string) {
  const res = await fetch(`${API_BASE}/${tierId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
    credentials: 'include',
  });

  return res.json();
}