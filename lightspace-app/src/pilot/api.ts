export class PilotApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function pilotApi<T>(path: string, body?: unknown): Promise<T> {
  if (body !== undefined && !["/api/logout", "/api/auth/verify"].includes(path))
    throw new PilotApiError("New LightSpace actions are closed while native settlement is being defined.", 409);
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new PilotApiError(
      "The service did not return a usable response. Please retry.",
      response.status,
    );
  }
  if (!response.ok)
    throw new PilotApiError(
      data.error || "This action could not be completed.",
      response.status,
    );
  return data as T;
}
export function safeWebUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
export const cents = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    value / 100,
  );
