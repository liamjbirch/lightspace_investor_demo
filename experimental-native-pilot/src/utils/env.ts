// Helper para resolver la URL base del API según NODE_ENV
// Soporta: local, development, production (prod)
export function getApiBaseUrl(): string {
  const env = import.meta.env as Record<string, any>;

  const rawEnv =
    env.NODE_ENV ??
    env.VITE_NODE_ENV ??
    env.MODE ??
    'production';
  const nodeEnv = String(rawEnv).toLowerCase();

  const local = env.VITE_API_GATEWAY_URL_LOCAL as string | undefined;
  const dev = env.VITE_API_GATEWAY_URL_DEV as string | undefined;
  const prod = env.VITE_API_GATEWAY_URL_PROD as string | undefined;

  switch (nodeEnv) {
    case 'local':
      return local || '';
    case 'development':
      return dev || '';
    case 'prod':
    case 'production':
      return prod || '';
    default:
      return prod || '';
  }
}
