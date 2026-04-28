import type { FastCarApplication } from "@fastcar/core";
import type { Context, Middleware, Next } from "koa";

const proxyPrefix = "/proxy";
const targetHeader = "x-proxy-target";
const hopByHopHeaders = new Set([
  "connection",
  "content-length",
  "cookie",
  "host",
  "keep-alive",
  "origin",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "referer",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  targetHeader,
]);

function isProxyRequest(path: string) {
  return path === proxyPrefix || path.startsWith(`${proxyPrefix}/`);
}

function normalizeTarget(rawTarget: string) {
  const target = rawTarget.trim();
  if (!target) return null;

  try {
    const url = new URL(target);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function createForwardHeaders(ctx: Context) {
  const headers = new Headers();

  for (const [name, value] of Object.entries(ctx.headers)) {
    const lowerName = name.toLowerCase();
    if (hopByHopHeaders.has(lowerName) || value === undefined) continue;
    headers.set(name, Array.isArray(value) ? value.join(",") : String(value));
  }

  return headers;
}

export default function ProxyMiddleware(_app: FastCarApplication): Middleware {
  return async (ctx: Context, next: Next) => {
    if (!isProxyRequest(ctx.path)) {
      await next();
      return;
    }

    const targetUrl = normalizeTarget(ctx.get(targetHeader));
    if (!targetUrl) {
      ctx.status = 400;
      ctx.body = {
        error: {
          message: `Missing or invalid ${targetHeader} header. Use an absolute http(s) target URL.`,
        },
      };
      return;
    }

    const init: RequestInit = {
      method: ctx.method,
      headers: createForwardHeaders(ctx),
      redirect: "manual",
    };

    if (ctx.method !== "GET" && ctx.method !== "HEAD") {
      init.body = ctx.req as unknown as BodyInit;
      (init as RequestInit & { duplex: "half" }).duplex = "half";
    }

    try {
      const upstream = await fetch(targetUrl, init);
      ctx.status = upstream.status;

      upstream.headers.forEach((value, name) => {
        if (!hopByHopHeaders.has(name.toLowerCase())) {
          ctx.set(name, value);
        }
      });

      if (ctx.method !== "HEAD") {
        ctx.body = Buffer.from(await upstream.arrayBuffer());
      }
    } catch (error) {
      ctx.status = 502;
      ctx.body = {
        error: {
          message: "Proxy request failed.",
          detail: error instanceof Error ? error.message : String(error),
        },
      };
    }
  };
}
