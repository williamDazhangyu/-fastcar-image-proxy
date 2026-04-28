#!/usr/bin/env node
"use strict";

const { existsSync } = require("node:fs");
const { resolve } = require("node:path");

function printHelp() {
  console.log(`Usage: image-proxy [options]

Options:
  --port <number>   Server port. Default: 3000
  --host <host>     Bind host. Default: 0.0.0.0
  --https           Start an HTTPS server
  --key <path>      HTTPS private key path, required with --https
  --cert <path>     HTTPS certificate path, required with --https
  --cos-domain <url>               COS service domain
  --cos-appid <appid>              COS appid
  --cos-secret-key <secret>        COS secret key
  --cos-upload-dir <path>          COS upload directory. Default: /generated-images
  --cos-sign-mode <number>         COS sign mode. Default: 3 (read + write)
  --cos-sign-ttl-seconds <number>  COS sign TTL. Default: 300
  -h, --help        Show this help message
`);
}

function readOption(args, index, name) {
  const value = args[index + 1];
  if (!value || value.startsWith("-")) {
    throw new Error(`${name} requires a value.`);
  }
  return value;
}

function parseArgs(argv) {
  const options = {
    port: "3000",
    host: "0.0.0.0",
    https: false,
  };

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
        options.key = resolve(readOption(argv, i, arg));
        i += 1;
        break;
      case "--cert":
        options.cert = resolve(readOption(argv, i, arg));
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

function validateOptions(options) {
  const port = Number(options.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid --port value: ${options.port}`);
  }

  if (!options.https) return;

  if (!options.key || !options.cert) {
    throw new Error("--https requires both --key and --cert.");
  }
  if (!existsSync(options.key)) {
    throw new Error(`HTTPS key file not found: ${options.key}`);
  }
  if (!existsSync(options.cert)) {
    throw new Error(`HTTPS cert file not found: ${options.cert}`);
  }
}

try {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    process.exit(0);
  }

  validateOptions(options);

  process.env.IMAGE_PROXY_PORT = String(options.port);
  process.env.IMAGE_PROXY_HOST = options.host;
  process.env.IMAGE_PROXY_HTTPS = options.https ? "1" : "0";
  if (options.key) process.env.IMAGE_PROXY_SSL_KEY = options.key;
  if (options.cert) process.env.IMAGE_PROXY_SSL_CERT = options.cert;
  if (options.cosDomain) process.env.COS_DOMAIN = options.cosDomain;
  if (options.cosAppid) process.env.COS_APPID = options.cosAppid;
  if (options.cosSecretKey) process.env.COS_SECRET_KEY = options.cosSecretKey;
  if (options.cosUploadDir) process.env.COS_UPLOAD_DIR = options.cosUploadDir;
  if (options.cosSignMode) process.env.COS_SIGN_MODE = options.cosSignMode;
  if (options.cosSignTtlSeconds) process.env.COS_SIGN_TTL_SECONDS = options.cosSignTtlSeconds;

  require("../dist/app.js");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error("Run `image-proxy --help` for usage.");
  process.exit(1);
}
