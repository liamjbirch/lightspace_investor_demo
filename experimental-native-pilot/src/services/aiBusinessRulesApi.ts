// src/services/aiBusinessRulesApi.ts
// Servicio para consumir el endpoint de evaluación de business rules con AI

import { getApiBaseUrl } from '../utils/env';

const API_BASE_URL = getApiBaseUrl();

export async function evaluateBusinessRulesWithAI(quote: any) {
  const accessToken = localStorage.getItem('accessToken');
  const response = await fetch(`${API_BASE_URL}/ai-business-rules/evaluate-business-rules`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ quote }),
  });
  const data = await response.json();
  if (!data.success) throw new Error(data.error || 'Error evaluating business rules');
  return data.data; // { appliedRules, notAppliedRules, updatedQuote }
}
