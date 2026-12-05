"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { formatVehicleSummary, normalizeIsraeliPlate } = require("./vehicle-data");
const { PhotoError, validatePhotoPayload } = require("./photo-analysis");
const { createServer, isAllowedStaticFile } = require("./server");

test("normalize Israeli plates without accepting arbitrary text", function () {
  assert.equal(normalizeIsraeliPlate("12-345-67"), "1234567");
  assert.equal(normalizeIsraeliPlate("36181801"), "36181801");
  assert.equal(normalizeIsraeliPlate("12345"), null);
  assert.equal(normalizeIsraeliPlate("12345abc"), null);
});

test("vehicle summaries report history records, not an owner count", function () {
  const text = formatVehicleSummary(
    "1234567",
    { record: { tozeret_nm: "Test make", kinuy_mishari: "Test model", shnat_yitzur: 2020 }, error: null },
    { record: { kilometer_test_aharon: 12345, mivchan_acharon_dt: "2026-01-02" }, error: null },
    { total: 3, estimated: false, error: null },
    ""
  );
  assert.match(text, /Показание на последнем тесте: 12345 км/);
  assert.match(text, /Записей в истории владения: 3/);
  assert.match(text, /не число владельцев/);
  assert.doesNotMatch(text, /Владельцев:\s*\d+/i);
});

test("photo payload validation requires consent and matching image bytes", function () {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64");
  assert.equal(validatePhotoPayload({ consent: true, mimeType: "image/png", imageBase64: png }).mimeType, "image/png");
  assert.throws(function () {
    validatePhotoPayload({ consent: false, mimeType: "image/png", imageBase64: png });
  }, function (error) {
    return error instanceof PhotoError && error.statusCode === 400;
  });
  assert.throws(function () {
    validatePhotoPayload({ consent: true, mimeType: "image/jpeg", imageBase64: png });
  }, function (error) {
    return error instanceof PhotoError && error.statusCode === 415;
  });
});

test("mechanics static assets are allowlisted without exposing other files", function () {
  for (const asset of [
    "mechanics.html",
    "mechanic-tools.html",
    "young-mechanic.html",
    "admin-helper.html",
    "mechanics.css",
    "mechanics-data.js",
    "mechanics-directory.js",
    "mechanics-nav.js",
    "admin-helper.js",
    "data/symptoms.js",
    "data/obd.js",
    "images/mechanics/garage-photo.webp"
  ]) {
    assert.equal(isAllowedStaticFile(asset), true, asset + " should be served");
  }
  for (const asset of [
    "mechanics-config.js",
    "images/mechanics/../secret.png",
    "images/mechanics/photo.svg",
    "images/other/photo.jpg",
    "autocheck-server/.env"
  ]) {
    assert.equal(isAllowedStaticFile(asset), false, asset + " should not be served");
  }
});

test("server serves only the site allowlist and reports missing Gemini configuration", async function (context) {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "";
  const server = createServer();
  await new Promise(function (resolve) { server.listen(0, "127.0.0.1", resolve); });
  const address = server.address();
  const origin = "http://127.0.0.1:" + address.port;
  context.after(async function () {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    await new Promise(function (resolve, reject) {
      server.close(function (error) { if (error) reject(error); else resolve(); });
    });
  });

  const page = await fetch(origin + "/");
  assert.equal(page.status, 200);
  const mainHtml = await page.text();
  assert.match(mainHtml, /ad-check\.js/);
  assert.doesNotMatch(mainHtml, /mechanics-directory\.js|mechanics-config\.js/);

  for (const asset of [
    "mechanics.html",
    "mechanic-tools.html",
    "young-mechanic.html",
    "admin-helper.html",
    "mechanics-data.js",
    "mechanics-directory.js",
    "mechanics-nav.js",
    "admin-helper.js",
    "mechanics.css",
    "plate-format.js",
    "location-preferences.js"
  ]) {
    const assetResponse = await fetch(origin + "/" + asset);
    assert.equal(assetResponse.status, 200, asset + " should be served");
    assert.match(assetResponse.headers.get("content-type"), asset.endsWith(".css") ? /text\/css/ : asset.endsWith(".html") ? /text\/html/ : /javascript/);
  }

  const oldConfig = await fetch(origin + "/mechanics-config.js");
  assert.equal(oldConfig.status, 404);
  const secretPath = await fetch(origin + "/autocheck-server/.env");
  assert.equal(secretPath.status, 404);
  const unlistedFile = await fetch(origin + "/test.js");
  assert.equal(unlistedFile.status, 404);

  const photoResponse = await fetch(origin + "/api/analyze-photo", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: "{}"
  });
  assert.equal(photoResponse.status, 503);
  assert.match((await photoResponse.json()).error, /GEMINI_API_KEY/);
});
