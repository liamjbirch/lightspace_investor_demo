export type DemoTask = {
  id: string;
  propertyId: string;
  requestId: string;
  title: string;
  owner: string;
  phase: string;
};
export type DemoQuote = {
  id: string;
  revision: number;
  serviceId: string;
  provider: string;
  scope: string;
  currency: "USD";
  lines: { description: string; quantity: number; unitPrice: number }[];
  total: number;
  createdAt: string;
};
export type WorkRequest = {
  id: string;
  propertyId: string;
  sourceOrderId: string;
  brief: string;
  serviceId: string;
  createdAt: string;
  delivery?: { deliveredAt: string; reviewedAt?: string };
  quote?: DemoQuote;
  accepted?: {
    id: string;
    acceptedAt: string;
    propertyId: string;
    quote: DemoQuote;
  };
};
export const landActions = [
  {
    key: "boundary",
    title: "Confirm the property boundary and permitted access",
    owner: "Project steward",
    phase: "Evidence",
  },
  {
    key: "imagery",
    title: "Obtain dated imagery and record coverage limits",
    owner: "Project steward",
    phase: "Evidence",
  },
  {
    key: "visit",
    title: "Arrange a local site visit to check priority questions",
    owner: "Project team",
    phase: "Discovery",
  },
];
export function tasksForDelivery(
  propertyId: string,
  requestId: string,
): DemoTask[] {
  return landActions.map(({ key, ...action }) => ({
    ...action,
    id: `delivery:${requestId}:${key}`,
    propertyId,
    requestId,
  }));
}
export function appendUniqueTasks(existing: DemoTask[], incoming: DemoTask[]) {
  return [
    ...existing,
    ...incoming.filter((t) => !existing.some((e) => e.id === t.id)),
  ];
}
export function acceptQuote(
  request: WorkRequest,
  quoteId: string,
  now: string,
): WorkRequest {
  if (
    request.accepted ||
    !request.quote ||
    request.quote.id !== quoteId ||
    request.quote.serviceId !== request.serviceId ||
    request.quote.scope !== request.brief.trim()
  )
    return request;
  if (
    !Number.isFinite(request.quote.total) ||
    request.quote.total <= 0 ||
    !request.quote.lines.length ||
    request.quote.lines.some(
      (l) =>
        !Number.isFinite(l.quantity) ||
        !Number.isFinite(l.unitPrice) ||
        l.quantity <= 0 ||
        l.unitPrice < 0,
    ) ||
    request.quote.lines.reduce((n, l) => n + l.quantity * l.unitPrice, 0) !==
      request.quote.total
  )
    return request;
  return {
    ...request,
    accepted: {
      id: `work:${request.id}`,
      acceptedAt: now,
      propertyId: request.propertyId,
      quote: structuredClone(request.quote),
    },
  };
}

export function deliverWork(request: WorkRequest, now: string): WorkRequest {
  return !request.accepted || request.delivery
    ? request
    : { ...request, delivery: { deliveredAt: now } };
}
export function reviewWorkDelivery(
  request: WorkRequest,
  now: string,
): WorkRequest {
  return !request.accepted || !request.delivery || request.delivery.reviewedAt
    ? request
    : { ...request, delivery: { ...request.delivery, reviewedAt: now } };
}

export const passportActions = [
  {
    key: "source-rights",
    title: "Confirm source ownership and approved access",
    owner: "Project steward",
    phase: "Evidence",
  },
  {
    key: "corrections",
    title: "Correct rejected records and rerun checks",
    owner: "Data owner",
    phase: "Evidence",
  },
  {
    key: "specialist",
    title: "Review the complete passport with the selected specialist",
    owner: "Project team",
    phase: "Review",
  },
];
export function tasksForPassport(
  propertyId: string,
  requestId: string,
): DemoTask[] {
  return passportActions.map(({ key, ...action }) => ({
    ...action,
    id: `passport:${requestId}:${key}`,
    propertyId,
    requestId,
  }));
}
