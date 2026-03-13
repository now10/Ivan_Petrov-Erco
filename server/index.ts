import express from "express";
import type { Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import * as fs from "fs";
import * as path from "path";

const app = express();
const log = console.log;

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

const APP_META = {
  name: "Game Vault 2026",
  description:
    "9 futuristic games in one app — Word Mosaic, Block Blast, Space Blaster, Casino Challenger & more. Play free, no install needed.",
  themeColor: "#050510",
  accentColor: "#00F5FF",
};

function setupCors(app: express.Application) {
  app.use((req, res, next) => {
    const origins = new Set<string>();

    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }

    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
    }

    const origin = req.header("origin");
    const isLocalhost =
      origin?.startsWith("http://localhost:") ||
      origin?.startsWith("http://127.0.0.1:");

    if (origin && (origins.has(origin) || isLocalhost)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      res.header("Access-Control-Allow-Headers", "Content-Type");
      res.header("Access-Control-Allow-Credentials", "true");
    }

    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }

    next();
  });
}

function setupEmbedHeaders(app: express.Application) {
  app.use((_req, res, next) => {
    res.removeHeader("X-Frame-Options");
    res.setHeader("X-Frame-Options", "ALLOWALL");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors *; default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https:; img-src * data: blob:; media-src * blob:; connect-src *; worker-src blob: 'self';"
    );
    res.setHeader("Cross-Origin-Embedder-Policy", "unsafe-none");
    res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");
    next();
  });
}

function setupBodyParsing(app: express.Application) {
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: false }));
}

function setupRequestLogging(app: express.Application) {
  app.use((req, res, next) => {
    const start = Date.now();
    const path = req.path;
    let capturedJsonResponse: Record<string, unknown> | undefined = undefined;

    const originalResJson = res.json;
    res.json = function (bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };

    res.on("finish", () => {
      if (!path.startsWith("/api")) return;
      const duration = Date.now() - start;
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) logLine = logLine.slice(0, 79) + "…";
      log(logLine);
    });

    next();
  });
}

function getAppName(): string {
  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const appJsonContent = fs.readFileSync(appJsonPath, "utf-8");
    const appJson = JSON.parse(appJsonContent);
    return appJson.expo?.name || APP_META.name;
  } catch {
    return APP_META.name;
  }
}

function serveExpoManifest(platform: string, res: Response) {
  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json"
  );

  if (!fs.existsSync(manifestPath)) {
    return res.status(404).json({ error: `Manifest not found for platform: ${platform}` });
  }

  res.setHeader("expo-protocol-version", "1");
  res.setHeader("expo-sfv-version", "0");
  res.setHeader("content-type", "application/json");

  const manifest = fs.readFileSync(manifestPath, "utf-8");
  res.send(manifest);
}

function buildOgTags(baseUrl: string, appName: string): string {
  const ogImageUrl = `${baseUrl}/og-image.svg`;
  return `
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${baseUrl}/" />
    <meta property="og:site_name" content="${appName}" />
    <meta property="og:title" content="${appName}" />
    <meta property="og:description" content="${APP_META.description}" />
    <meta property="og:image" content="${ogImageUrl}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:type" content="image/svg+xml" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${appName}" />
    <meta name="twitter:description" content="${APP_META.description}" />
    <meta name="twitter:image" content="${ogImageUrl}" />
    <meta name="theme-color" content="${APP_META.themeColor}" />
    <meta name="application-name" content="${appName}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="dns-prefetch" href="https://fonts.gstatic.com" />`;
}

function injectOgTags(html: string, ogTags: string): string {
  if (html.includes("</head>")) {
    return html.replace("</head>", `${ogTags}\n  </head>`);
  }
  return html;
}

function serveLandingPage({
  req,
  res,
  landingPageTemplate,
  appName,
}: {
  req: Request;
  res: Response;
  landingPageTemplate: string;
  appName: string;
}) {
  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `${host}`;

  const ogTags = buildOgTags(baseUrl, appName);

  let html = landingPageTemplate
    .replace(/BASE_URL_PLACEHOLDER/g, baseUrl)
    .replace(/EXPS_URL_PLACEHOLDER/g, expsUrl)
    .replace(/APP_NAME_PLACEHOLDER/g, appName);

  html = injectOgTags(html, ogTags);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
  res.status(200).send(html);
}

function serveWebApp(req: Request, res: Response, appName: string) {
  const candidates = [
    path.resolve(process.cwd(), "static-build", "web", "index.html"),
    path.resolve(process.cwd(), "static-build", "index.html"),
  ];

  let indexHtml: string | null = null;
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      indexHtml = fs.readFileSync(candidate, "utf-8");
      break;
    }
  }

  if (!indexHtml) return null;

  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;

  const ogTags = buildOgTags(baseUrl, appName);
  const html = injectOgTags(indexHtml, ogTags);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
  res.status(200).send(html);
  return true;
}

function serveOgImage(res: Response) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#050510"/>
      <stop offset="100%" style="stop-color:#0D0D2B"/>
    </linearGradient>
    <linearGradient id="glow" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" style="stop-color:#00F5FF;stop-opacity:0"/>
      <stop offset="50%" style="stop-color:#00F5FF;stop-opacity:0.15"/>
      <stop offset="100%" style="stop-color:#A855F7;stop-opacity:0"/>
    </linearGradient>
    <filter id="blur">
      <feGaussianBlur stdDeviation="40"/>
    </filter>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <ellipse cx="600" cy="200" rx="500" ry="120" fill="url(#glow)" filter="url(#blur)" opacity="0.8"/>
  <rect x="0" y="0" width="1200" height="2" fill="#00F5FF" opacity="0.5"/>
  <rect x="0" y="628" width="1200" height="2" fill="#A855F7" opacity="0.5"/>
  <text x="600" y="200" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="700" fill="#00F5FF" text-anchor="middle" letter-spacing="14" opacity="0.9">2026</text>
  <text x="600" y="300" font-family="system-ui,-apple-system,sans-serif" font-size="88" font-weight="900" fill="white" text-anchor="middle" letter-spacing="8">GAME VAULT</text>
  <text x="600" y="370" font-family="system-ui,-apple-system,sans-serif" font-size="26" font-weight="400" fill="#8888BB" text-anchor="middle" letter-spacing="2">9 futuristic games · Play free in your browser</text>
  <g transform="translate(298,440)" opacity="0.85">
    <rect width="96" height="36" rx="18" fill="#00F5FF" opacity="0.15"/>
    <rect width="96" height="36" rx="18" fill="none" stroke="#00F5FF" stroke-width="1" opacity="0.5"/>
    <text x="48" y="23" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#00F5FF" text-anchor="middle" letter-spacing="2">WORD</text>
  </g>
  <g transform="translate(406,440)" opacity="0.85">
    <rect width="120" height="36" rx="18" fill="#A855F7" opacity="0.15"/>
    <rect width="120" height="36" rx="18" fill="none" stroke="#A855F7" stroke-width="1" opacity="0.5"/>
    <text x="60" y="23" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#A855F7" text-anchor="middle" letter-spacing="2">PUZZLE</text>
  </g>
  <g transform="translate(538,440)" opacity="0.85">
    <rect width="120" height="36" rx="18" fill="#FF006E" opacity="0.15"/>
    <rect width="120" height="36" rx="18" fill="none" stroke="#FF006E" stroke-width="1" opacity="0.5"/>
    <text x="60" y="23" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#FF006E" text-anchor="middle" letter-spacing="2">ACTION</text>
  </g>
  <g transform="translate(670,440)" opacity="0.85">
    <rect width="112" height="36" rx="18" fill="#FFE600" opacity="0.15"/>
    <rect width="112" height="36" rx="18" fill="none" stroke="#FFE600" stroke-width="1" opacity="0.5"/>
    <text x="56" y="23" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#FFE600" text-anchor="middle" letter-spacing="2">CASINO</text>
  </g>
  <g transform="translate(794,440)" opacity="0.85">
    <rect width="108" height="36" rx="18" fill="#39FF14" opacity="0.15"/>
    <rect width="108" height="36" rx="18" fill="none" stroke="#39FF14" stroke-width="1" opacity="0.5"/>
    <text x="54" y="23" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#39FF14" text-anchor="middle" letter-spacing="2">MATCH</text>
  </g>
  <text x="600" y="578" font-family="system-ui,sans-serif" font-size="18" font-weight="400" fill="#444466" text-anchor="middle" letter-spacing="3">replit.app</text>
</svg>`;

  res.setHeader("Content-Type", "image/svg+xml");
  res.setHeader("Cache-Control", "public, max-age=86400, immutable");
  res.status(200).send(svg);
}

function configureExpoAndLanding(app: express.Application) {
  const templatePath = path.resolve(process.cwd(), "server", "templates", "landing-page.html");
  const landingPageTemplate = fs.readFileSync(templatePath, "utf-8");
  const appName = getAppName();

  log("Serving static Expo files with dynamic manifest routing");

  app.get("/og-image.svg", (_req, res) => serveOgImage(res));

  app.get("/download", (req, res) => {
    serveLandingPage({ req, res, landingPageTemplate, appName });
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) return next();
    if (req.path !== "/" && req.path !== "/manifest") return next();

    const platform = req.header("expo-platform");
    if (platform && (platform === "ios" || platform === "android")) {
      return serveExpoManifest(platform, res);
    }

    if (req.path === "/") {
      const served = serveWebApp(req, res, appName);
      if (!served) {
        return serveLandingPage({ req, res, landingPageTemplate, appName });
      }
      return;
    }

    next();
  });

  app.use(
    "/assets",
    express.static(path.resolve(process.cwd(), "assets"), {
      maxAge: "7d",
      immutable: true,
    })
  );

  app.use(
    express.static(path.resolve(process.cwd(), "static-build"), {
      maxAge: "1d",
      setHeaders(res, filePath) {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
        } else if (/\.(js|css|woff2?|ttf|otf|png|jpg|svg|ico)$/.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=604800, immutable");
        }
      },
    })
  );

  log("Expo routing: Checking expo-platform header on / and /manifest");
}

function setupErrorHandler(app: express.Application) {
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const error = err as { status?: number; statusCode?: number; message?: string };
    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";
    console.error("Internal Server Error:", err);
    if (res.headersSent) return next(err);
    return res.status(status).json({ message });
  });
}

(async () => {
  setupCors(app);
  setupEmbedHeaders(app);
  setupBodyParsing(app);
  setupRequestLogging(app);

  configureExpoAndLanding(app);

  const server = await registerRoutes(app);

  setupErrorHandler(app);

  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen({ port, host: "0.0.0.0", reusePort: true }, () => {
    log(`express server serving on port ${port}`);
  });
})();
