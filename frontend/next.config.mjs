/**
 * Public origin of the deployed FastAPI backend on Railway.
 * Used only when no usable BACKEND_URL is present at build time (e.g. a Vercel
 * production build whose env var was never set). Update it if the Railway
 * service is ever recreated with a new public domain.
 */
const DEPLOYED_API_ORIGIN = 'https://sir-assist-api-production-367eae5e.up.railway.app';

/**
 * A proxy target must be an absolute http(s) URL that the deployment can reach.
 * localhost / 127.0.0.1 / *.internal resolve to the build machine's own network
 * and are rejected by Vercel's edge with DNS_HOSTNAME_RESOLVED_PRIVATE.
 */
function isReachableHttpUrl(value) {
  if (!/^https?:\/\/[^\s/]+/i.test(value)) return false;
  return !/(\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])|\.internal(:\d+)?(\/|$)/i.test(value);
}

function resolveBackendUrl() {
  // 1. Explicit configuration wins (Docker: http://api:8000, Vercel: public URL).
  // 2. Docker service DNS name is reachable inside the compose network.
  // 3. Local dev falls back to the uvicorn port.
  // 4. Production builds without configuration point at the deployed API.
  const configured = (process.env.BACKEND_URL ?? '').trim().replace(/\/+$/, '');

  if (configured && (isReachableHttpUrl(configured) || /^http:\/\/api(:\d+)?$/.test(configured))) {
    return configured;
  }

  if (configured) {
    console.warn(
      `[next.config] Ignoring BACKEND_URL="${configured}" — not reachable from this deployment.`
    );
  }

  return process.env.VERCEL ? DEPLOYED_API_ORIGIN : 'http://localhost:8000';
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Standalone output is only needed for the Docker multi-stage build.
  // Vercel produces its own build output, so leave it unset there.
  output: process.env.VERCEL ? undefined : 'standalone',
  webpack: (config) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true,
    };
    return config;
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'credentialless',
          },
        ],
      },
    ];
  },
  async rewrites() {
    // Every /api/* call from the browser is proxied to the FastAPI backend, so
    // the client stays same-origin and no CORS preflight is involved.
    const backendUrl = resolveBackendUrl();
    console.log(`[next.config] /api/* → ${backendUrl}/api/*`);

    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
