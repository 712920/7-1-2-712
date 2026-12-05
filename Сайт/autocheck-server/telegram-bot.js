"use strict";

const { lookupVehicle, normalizeIsraeliPlate } = require("./vehicle-data");

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const lastLookupByUser = new Map();
const LOOKUP_COOLDOWN_MS = 15000;

function reportUrl() {
  const value = process.env.AUTOCHECK_PUBLIC_URL;
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    url.hash = "report";
    return url.toString();
  } catch {
    return "";
  }
}

async function telegramRequest(method, payload, timeoutMs) {
  let response;
  try {
    response = await fetch("https://api.telegram.org/bot" + TOKEN + "/" + method, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
      signal: AbortSignal.timeout(timeoutMs || 15000)
    });
  } catch {
    throw new Error("Telegram network request failed");
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("Telegram returned an invalid response");
  }
  if (!response.ok || !data.ok) throw new Error("Telegram Bot API HTTP " + response.status);
  return data.result;
}

async function sendMessage(chatId, text) {
  await telegramRequest("sendMessage", { chat_id: chatId, text: text.slice(0, 4000) });
}

function commandFrom(text) {
  const match = String(text || "").trim().match(/^\/([a-z]+)(?:@[a-z0-9_]+)?(?:\s+([\s\S]*))?$/i);
  return match ? { command: match[1].toLowerCase(), argument: (match[2] || "").trim() } : null;
}

async function handleMessage(message) {
  if (!message || !message.chat || !message.from || typeof message.text !== "string") return;
  const chatId = message.chat.id;
  if (message.chat.type !== "private") {
    await sendMessage(chatId, "Для конфиденциальности проверяйте госномер в личном чате с ботом.");
    return;
  }

  const command = commandFrom(message.text);
  if (command && (command.command === "start" || command.command === "help")) {
    await sendMessage(chatId, "Авточек проверяет только опубликованные сведения Минтранса. Отправьте /check и номер машины, например: /check 36181801. Бот показывает число записей истории, а не число владельцев.");
    return;
  }
  if (command && command.command !== "check") {
    await sendMessage(chatId, "Используйте /check <госномер> или /help.");
    return;
  }

  const plate = normalizeIsraeliPlate(command ? command.argument : message.text);
  if (!plate) {
    await sendMessage(chatId, "Введите израильский номер из 6–8 цифр: /check 36181801.");
    return;
  }

  const userId = String(message.from.id);
  const now = Date.now();
  const previous = lastLookupByUser.get(userId) || 0;
  if (now - previous < LOOKUP_COOLDOWN_MS) {
    await sendMessage(chatId, "Подождите немного перед следующей проверкой.");
    return;
  }
  lastLookupByUser.set(userId, now);
  if (lastLookupByUser.size > 10000) {
    for (const [id, timestamp] of lastLookupByUser) {
      if (now - timestamp > 10 * 60 * 1000) lastLookupByUser.delete(id);
    }
  }

  await sendMessage(chatId, "Проверяю доступные открытые источники. Это может занять несколько секунд.");
  const summary = await lookupVehicle(plate, reportUrl());
  await sendMessage(chatId, summary);
}

async function startTelegramBot() {
  if (!TOKEN) {
    console.info("Telegram bot disabled: TELEGRAM_BOT_TOKEN is not configured.");
    return;
  }

  try {
    await telegramRequest("getMe", {}, 15000);
  } catch {
    console.error("Telegram bot authentication failed. Check TELEGRAM_BOT_TOKEN; the value was not logged.");
    return;
  }

  console.info("Telegram bot polling started.");
  let offset = 0;
  while (true) {
    try {
      const updates = await telegramRequest("getUpdates", {
        offset: offset,
        timeout: 45,
        allowed_updates: ["message"]
      }, 55000);
      for (const update of updates) {
        offset = update.update_id + 1;
        try {
          await handleMessage(update.message);
        } catch (error) {
          console.error("Telegram update failed:", error.message);
        }
      }
    } catch (error) {
      console.error("Telegram polling failed:", error.message);
      await new Promise(function (resolve) { setTimeout(resolve, 3000); });
    }
  }
}

module.exports = { startTelegramBot, commandFrom };
