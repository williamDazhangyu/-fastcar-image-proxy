import type { FastCarApplication } from "@fastcar/core";
import type { Context, Middleware, Next } from "koa";
import { createReadStream, existsSync } from "node:fs";
import { join } from "node:path";

const publicFiles: Record<string, { file: string; type: string }> = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/start-chrome-cors-test.bat": { file: "start-chrome-cors-test.bat", type: "text/plain; charset=utf-8" },
};

export default function StaticPageMiddleware(_app: FastCarApplication): Middleware {
  return async (ctx: Context, next: Next) => {
    const entry = publicFiles[ctx.path];
    if (!entry) {
      await next();
      return;
    }

    const filePath = join(_app.getBasePath(), "..", entry.file);
    if (!existsSync(filePath)) {
      ctx.status = 404;
      ctx.body = "Not found";
      return;
    }

    ctx.type = entry.type;
    ctx.body = createReadStream(filePath);
  };
}
