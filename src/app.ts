import "reflect-metadata";
import { FastCarApplication } from "@fastcar/core";
import { Application, ApplicationSetting, BasePath, ResourcePath } from "@fastcar/core/annotation";
import { EnableKoa, KoaMiddleware } from "@fastcar/koa/annotation";
import { ExceptionGlobalHandler } from "@fastcar/koa";
import { join } from "node:path";
import CosSignMiddleware from "./middleware/CosSignMiddleware";
import ProxyMiddleware from "./middleware/ProxyMiddleware";
import StaticPageMiddleware from "./middleware/StaticPageMiddleware";

interface StartupOptions {
  port?: string;
  host?: string;
  https?: boolean;
  key?: string;
  cert?: string;
  cosDomain?: string;
  cosAppid?: string;
  cosSecretKey?: string;
  cosUploadDir?: string;
  cosSignMode?: string;
  cosSignTtlSeconds?: string;
  help?: boolean;
}

function printHelp() {
  console.log(`Usage: node dist/app.js [options]

Options:
  --port <number>                  Server port. Default: 3000
  --host <host>                    Bind host. Default: 0.0.0.0
  --https                          Start an HTTPS server
  --key <path>                     HTTPS private key path, required with --https
  --cert <path>                    HTTPS certificate path, required with --https
  --cos-domain <url>               COS service domain
  --cos-appid <appid>              COS appid
  --cos-secret-key <secret>        COS secret key
  --cos-upload-dir <path>          COS upload directory. Default: /generated-images
  --cos-sign-mode <number>         COS sign mode. Default: 3 (read + write)
  --cos-sign-ttl-seconds <number>  COS sign TTL. Default: 300
  -h, --help                       Show this help message
`);
}

function readOption(args: string[], index: number, name: string) {
  const value = args[index + 1];
  if (!value || value.startsWith("-")) {
    throw new Error(`${name} requires a value.`);
  }
  return value;
}

function parseStartupArgs(argv: string[]) {
  const options: StartupOptions = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case "--port":
        options.port = readOption(argv, i, arg);
        i += 1;
        break;
      case "--host":
        options.host = readOption(argv, i, arg);
        i += 1;
        break;
      case "--https":
        options.https = true;
        break;
      case "--key":
        options.key = readOption(argv, i, arg);
        i += 1;
        break;
      case "--cert":
        options.cert = readOption(argv, i, arg);
        i += 1;
        break;
      case "--cos-domain":
        options.cosDomain = readOption(argv, i, arg);
        i += 1;
        break;
      case "--cos-appid":
        options.cosAppid = readOption(argv, i, arg);
        i += 1;
        break;
      case "--cos-secret-key":
        options.cosSecretKey = readOption(argv, i, arg);
        i += 1;
        break;
      case "--cos-upload-dir":
        options.cosUploadDir = readOption(argv, i, arg);
        i += 1;
        break;
      case "--cos-sign-mode":
        options.cosSignMode = readOption(argv, i, arg);
        i += 1;
        break;
      case "--cos-sign-ttl-seconds":
        options.cosSignTtlSeconds = readOption(argv, i, arg);
        i += 1;
        break;
      case "-h":
      case "--help":
        options.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function applyStartupOptions(options: StartupOptions) {
  if (options.port) process.env.IMAGE_PROXY_PORT = options.port;
  if (options.host) process.env.IMAGE_PROXY_HOST = options.host;
  if (options.https !== undefined) process.env.IMAGE_PROXY_HTTPS = options.https ? "1" : "0";
  if (options.key) process.env.IMAGE_PROXY_SSL_KEY = options.key;
  if (options.cert) process.env.IMAGE_PROXY_SSL_CERT = options.cert;
  if (options.cosDomain) process.env.COS_DOMAIN = options.cosDomain;
  if (options.cosAppid) process.env.COS_APPID = options.cosAppid;
  if (options.cosSecretKey) process.env.COS_SECRET_KEY = options.cosSecretKey;
  if (options.cosUploadDir) process.env.COS_UPLOAD_DIR = options.cosUploadDir;
  if (options.cosSignMode) process.env.COS_SIGN_MODE = options.cosSignMode;
  if (options.cosSignTtlSeconds) process.env.COS_SIGN_TTL_SECONDS = options.cosSignTtlSeconds;
}

function parsePort(value: string | undefined) {
  const port = Number(value || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

function createServerConfig() {
  const httpsEnabled = process.env.IMAGE_PROXY_HTTPS === "1";
  const serverConfig: Record<string, unknown> = {
    port: parsePort(process.env.IMAGE_PROXY_PORT),
    hostname: process.env.IMAGE_PROXY_HOST || "0.0.0.0",
    protocol: httpsEnabled ? "https" : "http",
  };

  if (httpsEnabled) {
    serverConfig.ssl = {
      key: process.env.IMAGE_PROXY_SSL_KEY,
      cert: process.env.IMAGE_PROXY_SSL_CERT,
    };
  }

  return serverConfig;
}

const startupOptions = parseStartupArgs(process.argv.slice(2));
if (startupOptions.help) {
  printHelp();
  process.exit(0);
}
applyStartupOptions(startupOptions);

const serverConfig = createServerConfig();
const protocol = serverConfig.protocol === "https" ? "https" : "http";
const host = serverConfig.hostname === "0.0.0.0" ? "localhost" : String(serverConfig.hostname);
const packageRoot = join(__dirname, "..");

@Application
@BasePath(__dirname)
@ResourcePath(join(packageRoot, "resource"))
@ApplicationSetting({
  koa: {
    server: [serverConfig],
  },
})
@EnableKoa
@KoaMiddleware(ExceptionGlobalHandler)
@KoaMiddleware(CosSignMiddleware)
@KoaMiddleware(ProxyMiddleware)
@KoaMiddleware(StaticPageMiddleware)
class App {
  app!: FastCarApplication;
}

const app = new App();

console.log("FastCar image proxy starting.");
console.log(`Open ${protocol}://${host}:${serverConfig.port}/ in your browser.`);

export default app;
