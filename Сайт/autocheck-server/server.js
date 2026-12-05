"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { analyzePhoto, PhotoError } = require("./photo-analysis");
const { startTelegramBot } = require("./telegram-bot");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const contents = fs.readFileSync(filePath, "utf8");
  contents.split(/\r?\n/).forEach(function (line) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.prototype.hasOwnProperty.call(process.env, match[1])) return;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  });
}

loadEnvFile(path.join(__dirname, ".env"));

const siteRoot = path.resolve(__dirname, process.env.AUTOCHECK_SITE_DIR || "..");
const mainPage = "Авточек — проверка авто по VIN.html";
const allowedStaticFiles = new Set([
  mainPage,
  "mechanics.html",
  "mechanic-tools.html",
  "young-mechanic.html",
  "admin-helper.html",
  "mechanics.css",
  "ad-check.js",
  "mechanic.js",
  "photo-helper.js",
  "mechanics-data.js",
  "mechanics-nav.js",
  "mechanics-directory.js",
  "admin-helper.js",
  "plate-format.js",
  "location-preferences.js",
  "data/obd.js",
  "data/symptoms.js"
]);
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp"
};
const photoBuckets = new Map();
const PHOTO_LIMIT = 5;
const PHOTO_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUEST_BYTES = 8 * 1024 * 1024;

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(body));
}

function readJsonBody(request) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    let size = 0;
    let rejected = false;
    request.on("data", function (chunk) {
      if (rejected) return;
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        rejected = true;
        reject(new HttpError(413, "Запрос слишком большой."));
        request.resume();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", function () {
      if (rejected) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new HttpError(400, "Не удалось прочитать данные запроса."));
      }
    });
    request.on("error", function () {
      if (!rejected) reject(new HttpError(400, "Соединение прервано."));
    });
  });
}

function checkPhotoRateLimit(request) {
  const key = request.socket.remoteAddress || "unknown";
  const now = Date.now();
  let bucket = photoBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + PHOTO_WINDOW_MS };
    photoBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (photoBuckets.size > 10000) {
    for (const [address, item] of photoBuckets) {
      if (now >= item.resetAt) photoBuckets.delete(address);
    }
  }
  return bucket.count <= PHOTO_LIMIT;
}

function checkSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin || !request.headers.host) return false;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function isAllowedStaticFile(relativePath) {
  return allowedStaticFiles.has(relativePath)
    || /^images\/mechanics\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i.test(relativePath);
}

async function handlePhotoAnalysis(request, response) {
  if (!checkSameOrigin(request)) {
    sendJson(response, 403, { error: "Фото принимаются только с этой страницы сайта." });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    sendJson(response, 503, { error: "Анализ фото не настроен: на сервере отсутствует GEMINI_API_KEY." });
    return;
  }
  if (!checkPhotoRateLimit(request)) {
    sendJson(response, 429, { error: "Превышен лимит анализа фото. Попробуйте позже." });
    return;
  }
  if (!String(request.headers["content-type"] || "").toLowerCase().includes("application/json")) {
    sendJson(response, 415, { error: "Ожидается JSON-запрос." });
    return;
  }

  const payload = await readJsonBody(request);
  const analysis = await analyzePhoto(payload);
  sendJson(response, 200, { analysis: analysis });
}

async function serveStatic(request, response, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(response, 405, { error: "Метод не поддерживается." });
    return;
  }
  const requestedPath = pathname === "/" ? mainPage : pathname.replace(/^\/+/, "");
  const filePath = path.resolve(siteRoot, requestedPath);
  const relativePath = path.relative(siteRoot, filePath).split(path.sep).join("/");
  if (!isAllowedStaticFile(relativePath)) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    response.end("Not found");
    return;
  }

  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }
  if (!stat.isFile()) {
    response.writeHead(404);
    response.end();
    return;
  }

  response.writeHead(200, {
    "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  fs.createReadStream(filePath).pipe(response);
}

async function handleRequest(request, response) {
  let url;
  try {
    url = new URL(request.url, "http://localhost");
  } catch {
    sendJson(response, 400, { error: "Некорректный URL." });
    return;
  }

  if (url.pathname === "/api/health" && request.method === "GET") {
    sendJson(response, 200, {
      ok: true,
      telegramBotEnabled: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      photoAnalysisEnabled: Boolean(process.env.GEMINI_API_KEY)
    });
    return;
  }
  if (url.pathname === "/api/analyze-photo" && request.method === "POST") {
    try {
      await handlePhotoAnalysis(request, response);
    } catch (error) {
      const status = error instanceof PhotoError || error instanceof HttpError ? error.statusCode : 500;
      if (status === 500) console.error("Photo analysis request failed:", error.message);
      if (!response.headersSent) sendJson(response, status, { error: status === 500 ? "Не удалось обработать фото." : error.message });
      else response.destroy();
    }
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    sendJson(response, 404, { error: "API-маршрут не найден." });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendJson(response, 400, { error: "Некорректный путь." });
    return;
  }
  await serveStatic(request, response, pathname);
}

function createServer() {
  return http.createServer(function (request, response) {
    handleRequest(request, response).catch(function (error) {
      console.error("HTTP request failed:", error.message);
      if (!response.headersSent) sendJson(response, 500, { error: "Внутренняя ошибка сервера." });
      else response.destroy();
    });
  });
}

function start() {
  if (!fs.existsSync(path.join(siteRoot, mainPage))) {
    throw new Error("Не найдена главная страница сайта в AUTOCHECK_SITE_DIR.");
  }
  const host = process.env.HOST || "127.0.0.1";
  const port = Number(process.env.PORT || 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("PORT должен быть числом от 0 до 65535.");
  const server = createServer();
  server.listen(port, host, function () {
    const address = server.address();
    console.info("Авточек доступен по адресу http://" + host + ":" + address.port + "/");
  });
  startTelegramBot();
  return server;
}

if (require.main === module) {
  try {
    start();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { createServer, handleRequest, loadEnvFile, isAllowedStaticFile };
