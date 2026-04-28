import type { FastCarApplication } from "@fastcar/core";
import { getSign } from "@fastcar/cossdk";
import type { Context, Middleware, Next } from "koa";
import { extname, posix } from "node:path";

const cosSignPath = "/api/cos/sign";
const maxBodyBytes = 32 * 1024;

interface CosSignRequest {
  filename?: string;
  contentType?: string;
  action?: "upload" | "read";
}

interface CosConfig {
  appid: string;
  secretKey: string;
  domain: string;
  uploadDir: string;
  signMode: number;
  signTtlSeconds: number;
}

function readEnv(name: string) {
  const value = process.env[name]?.trim();
  return value || "";
}

function normalizeUploadDir(dir: string) {
  const normalized = `/${dir}`.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/\/$/, "");
  return normalized === "" ? "/" : normalized;
}

function getCosConfig(): CosConfig | null {
  const appid = readEnv("COS_APPID");
  const secretKey = readEnv("COS_SECRET_KEY") || readEnv("COS_SERECT_KEY") || readEnv("COS_SECRET");
  const domain = readEnv("COS_DOMAIN");

  if (!appid || !secretKey || !domain) {
    return null;
  }

  const signMode = Number(readEnv("COS_SIGN_MODE") || "3");
  const signTtlSeconds = Number(readEnv("COS_SIGN_TTL_SECONDS") || "300");

  return {
    appid,
    secretKey,
    domain,
    uploadDir: normalizeUploadDir(readEnv("COS_UPLOAD_DIR") || "/generated-images"),
    signMode: Number.isFinite(signMode) ? signMode : 3,
    signTtlSeconds: Number.isFinite(signTtlSeconds) ? signTtlSeconds : 300,
  };
}

function extensionFromContentType(contentType: string | undefined) {
  if (contentType?.includes("jpeg")) return ".jpg";
  if (contentType?.includes("webp")) return ".webp";
  return ".png";
}

function sanitizeFilename(filename: string | undefined, contentType: string | undefined) {
  const fallbackName = `generated-${Date.now()}-${Math.random().toString(16).slice(2)}${extensionFromContentType(contentType)}`;
  const basename = String(filename || fallbackName)
    .split(/[\\/]/)
    .pop()
    ?.replace(/[^a-z0-9._-]/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "");
  const safeName = basename || fallbackName;

  return extname(safeName) ? safeName : `${safeName}${extensionFromContentType(contentType)}`;
}

function createObjectKey(config: CosConfig, request: CosSignRequest) {
  return posix.join(config.uploadDir, sanitizeFilename(request.filename, request.contentType)).replace(/\\/g, "/");
}

function splitObjectKey(objectKey: string) {
  const parts = objectKey.split("/");
  const basename = parts.pop() || "";
  return {
    basename,
    dirname: parts.join("/") || "/",
  };
}

async function readJsonBody(ctx: Context) {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of ctx.req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > maxBodyBytes) {
      throw new Error(`Request body is too large. Max ${maxBodyBytes} bytes.`);
    }
    chunks.push(buffer);
  }

  const rawBody = Buffer.concat(chunks).toString("utf8");
  return rawBody ? (JSON.parse(rawBody) as CosSignRequest) : {};
}

export default function CosSignMiddleware(_app: FastCarApplication): Middleware {
  return async (ctx: Context, next: Next) => {
    if (ctx.path !== cosSignPath) {
      await next();
      return;
    }

    if (ctx.method !== "POST") {
      ctx.status = 405;
      ctx.body = { error: { message: "Method not allowed." } };
      return;
    }

    try {
      const config = getCosConfig();
      if (!config) {
        ctx.status = 400;
        ctx.body = {
          error: {
            message: "COS config is missing.",
            detail: "Set COS_DOMAIN, COS_APPID and COS_SECRET_KEY on the server.",
          },
        };
        return;
      }

      const body = await readJsonBody(ctx);
      const objectKey = createObjectKey(config, body);
      const objectPath = splitObjectKey(objectKey);
      const signPath = body.action === "upload" ? objectPath.dirname : objectKey;
      const expireTime = Math.floor(Date.now() / 1000) + config.signTtlSeconds;
      const sign = getSign(
        {
          appid: config.appid,
          expireTime,
          dir_path: signPath,
          mode: config.signMode,
        },
        config.secretKey,
      );

      if (!sign) {
        throw new Error("Failed to create COS sign. Check COS_SECRET_KEY.");
      }

      ctx.status = 200;
      ctx.body = {
        data: {
          domain: config.domain,
          filename: objectKey,
          objectUrl: `${config.domain.replace(/\/$/, "")}${objectKey.startsWith("/") ? "" : "/"}${objectKey}`,
          formField: body.action === "upload" ? objectPath.dirname : objectKey,
          uploadDir: objectPath.dirname,
          basename: objectPath.basename,
          signPath,
          permission: "private",
          mode: config.signMode,
          expireTime,
          sign,
        },
      };
    } catch (error) {
      ctx.status = 500;
      ctx.body = {
        error: {
          message: "COS sign failed.",
          detail: error instanceof Error ? error.message : String(error),
        },
      };
    }
  };
}
