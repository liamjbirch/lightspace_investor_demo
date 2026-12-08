// rulesApiService.ts
// API service for business rules CRUD

import type { BusinessRule } from './rulesEngineService';
import { getApiBaseUrl } from '../utils/env';

// Patch: allow logic as optional property for backend compatibility
type BusinessRuleWithLogic = Partial<BusinessRule> & { logic?: string };

const API_BASE = `${getApiBaseUrl()}/rules`;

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


// Map frontend rule to backend schema
function mapRuleToBackend(rule: BusinessRuleWithLogic) {
  // Map frontend category to valid trigger_type
  // trigger_type igual a la categoría, excepto casos especiales
  const category = rule.category || '';
  // Only allow categories from the modal; use as trigger_type directly
  const trigger_type = category ? category : 'on_request_received';
  // Debug log for category and trigger_type (alert removed)
  // if (typeof window !== 'undefined') {
  //   // eslint-disable-next-line no-console
  //   console.log('[mapRuleToBackend] category:', rule.category, '| trigger_type:', trigger_type, '| rule:', rule);
  // }
  return {
    name: rule.name || '',
    description: rule.description || '',
    category: rule.category || '',
    trigger_type,
    inputs: Array.isArray(rule.conditions) ? rule.conditions : [],
    outputs: Array.isArray(rule.actions) ? rule.actions : [],
    logic: typeof (rule as any).logic === 'string' ? (rule as any).logic : JSON.stringify(rule),
    enabled: rule.enabled !== false,
    priority: rule.priority ?? 1,
  };
}

export async function createRule(rule: Partial<BusinessRule>, _userId: string) {
  const payload = mapRuleToBackend(rule);
  const res = await fetch(API_BASE, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function updateRule(ruleId: string, updates: Partial<BusinessRule>, _userId: string) {
  const payload = mapRuleToBackend(updates);
  const res = await fetch(`${API_BASE}/${ruleId}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function getRules(_userId: string) {
  const res = await fetch(API_BASE, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  const data = await res.json();
  // Patch: map backend fields to frontend expected fields
  if (data && Array.isArray(data.data)) {
    data.data = data.data.map((rule: any) => ({
      ...rule,
      conditions: rule.inputs ?? [],
      actions: rule.outputs ?? [],
    }));
  }
  return data;
}

export async function deleteRule(ruleId: string, _userId: string) {
  const res = await fetch(`${API_BASE}/${ruleId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return res.json();
}
