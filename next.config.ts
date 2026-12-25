import type { NextConfig } from "next";

// Pages get a per-request nonce-based Content-Security-Policy from
// middleware.ts (see lib/csp.ts). API routes return JSON and get this fixed,
// locked-down policy instead.
const API_CONTENT_SECURITY_POLICY = "default-src 'none'; frame-ancestors 'none'";

// The preview demo (see demo/README.md): every outside service is swapped for a
// fake when the site is built. Never in production, and never from main.
const DEMO =
  process.env.VERCEL_ENV !== "production" &&
  process.env.VERCEL_GIT_COMMIT_REF !== "main" &&
  (process.env.DEMO_MODE === "1" ||
    (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "preview/directory"));

const demoFakes = {
  "@clerk/nextjs": "./demo/fakes/clerk.tsx",
  "@clerk/nextjs/server": "./demo/fakes/clerk-server.ts",
  "firebase/firestore": "./demo/fakes/firebase-client.ts",
  "firebase-admin/app": "./demo/fakes/firebase-admin-app.ts",
  "firebase-admin/firestore": "./demo/fakes/firebase-admin-firestore.ts",
  stripe: "./demo/fakes/stripe.ts",
  "posthog-js": "./demo/fakes/posthog.ts",
  "posthog-js/react": "./demo/fakes/posthog-react.tsx",
  // The real cache outlives a build and could hold real listings.
  "next/cache": "./demo/fakes/next-cache.ts",
  "@/lib/preview": "./demo/fakes/preview.ts",
  "@/lib/csp": "./demo/fakes/csp.ts",
  "@demo/jar": { browser: "./demo/jar.browser.ts", default: "./demo/jar.server.ts" },
};

// Built into the demo in place of the real settings, so no real key or address
// is in it.
const demoEnv = {
  NEXT_PUBLIC_DEMO: "1",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
  NEXT_PUBLIC_POSTHOG_KEY: "",
  NEXT_PUBLIC_POSTHOG_HOST: "",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "",
  NEXT_PUBLIC_STRIPE_PRICE_ID_MONTHLY: "price_demo",
  ADMIN_EMAIL: "nobody@demo.example",
  BOT_GUARD_SECRET: "demo",
  CLERK_SECRET_KEY: "",
  FIREBASE_CLIENT_EMAIL: "demo",
  FIREBASE_PRIVATE_KEY: "demo",
  FIREBASE_PROJECT_ID: "demo",
  FIREBASE_SERVICE_ACCOUNT: "",
  GEMINI_API_KEY: "",
  N8N_WEBHOOK_URL: "https://writer.demo.invalid/",
  STRIPE_PRICE_ID: "price_demo",
  STRIPE_SECRET_KEY: "demo",
  STRIPE_WEBHOOK_SECRET: "demo",
  TEST_LOGIN_SECRET: "",
  TRIAL_API_KEY: "",
};

const nextConfig: NextConfig = {
  ...(DEMO && {
    env: demoEnv,
    pageExtensions: ["tsx", "ts", "jsx", "js", "demo.tsx", "demo.ts"],
  }),
  async headers() {
    return [
      // Crawlers may read the API to render pages, but should not list it in results.
      { source: '/api/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      // Preview builds served from a custom domain stay out of search.
      ...(process.env.VERCEL_ENV === 'preview'
        ? [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }]
        : []),
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [{ key: 'Content-Security-Policy', value: API_CONTENT_SECURITY_POLICY }],
      },
    ];
  },
  // Empty Turbopack config to acknowledge Next.js 16+ Turbopack defaults
  // PDF.js handling works without special config in Turbopack
  turbopack: DEMO ? { resolveAlias: demoFakes } : {},
  // Keep webpack config for fallback compatibility if needed
  webpack: (config, { isServer }) => {
    // Handle PDF.js worker and canvas issues
    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        canvas: false,
      };
    }

    // Ignore PDF.js worker files to prevent build issues
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      canvas: false,
    };

    return config;
  },
};

export default nextConfig;
