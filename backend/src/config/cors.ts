import { env } from './env.js';

/** Check whether an HTTP/Socket Origin is permitted by CORS_ORIGINS or TankerSeva Vercel deployments. */
export function isAllowedOrigin(origin?: string): boolean {
  if (!origin) return true;
  const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim());
  if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
    return true;
  }
  return (
    /^https:\/\/[a-z0-9-]+kanhameena04[a-z0-9-]*\.vercel\.app$/i.test(origin) ||
    /^https:\/\/(admin-web|customer-web|tankerseva)[a-z0-9-]*\.vercel\.app$/i.test(origin)
  );
}
