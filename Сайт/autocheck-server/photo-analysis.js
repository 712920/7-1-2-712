"use strict";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

class PhotoError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function validatePhotoPayload(payload) {
  if (!payload || payload.consent !== true) {
    throw new PhotoError(400, "Перед отправкой нужно дать согласие на обработку фото в Gemini.");
  }
  if (!ALLOWED_MIME_TYPES.has(payload.mimeType) || typeof payload.imageBase64 !== "string") {
    throw new PhotoError(415, "Поддерживаются только фотографии JPEG, PNG и WebP.");
  }
  const encoded = payload.imageBase64;
  if (!encoded || encoded.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 8 ||
      encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new PhotoError(413, "Фото пустое, слишком большое или имеет неверный формат.");
  }

  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES || bytes.toString("base64") !== encoded) {
    throw new PhotoError(413, "Размер фото должен быть не больше 5 МБ.");
  }

  const isJpeg = payload.mimeType === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = payload.mimeType === "image/png" &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = payload.mimeType === "image/webp" &&
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!isJpeg && !isPng && !isWebp) {
    throw new PhotoError(415, "Тип файла не совпадает с содержимым фотографии.");
  }
  return { mimeType: payload.mimeType, imageBase64: encoded };
}

async function analyzePhoto(payload) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new PhotoError(503, "Анализ фото не настроен: на сервере отсутствует GEMINI_API_KEY.");
  const image = validatePhotoPayload(payload);
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  if (!/^[A-Za-z0-9._-]+$/.test(model)) throw new PhotoError(500, "На сервере неверно настроена модель Gemini.");

  const prompt = [
    "Ответь по-русски кратко и осторожно.",
    "Опиши только то, что действительно видно на фото автомобиля: индикатор панели, повреждение, шину или иной объект.",
    "Если объект нельзя уверенно определить, прямо скажи об этом и не угадывай.",
    "Для индикатора объясни возможный смысл и безопасное первое действие; для повреждения укажи только видимые признаки и необходимость очного осмотра.",
    "Не ставь диагноз, не определяй личность людей, не переписывай номерные знаки и документы.",
    "Если виден красный индикатор тормозов, давления масла или перегрева, посоветуй безопасно остановиться и обратиться за квалифицированной помощью.",
    "Заверши напоминанием: это подсказка, а не диагноз."
  ].join(" ");

  let response;
  try {
    response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: image.mimeType, data: image.imageBase64 } }
            ]
          }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 450 }
        }),
        signal: AbortSignal.timeout(45000)
      }
    );
  } catch {
    throw new PhotoError(502, "Gemini не ответил. Попробуйте позже.");
  }

  if (!response.ok) {
    console.error("Gemini request failed with HTTP " + response.status);
    throw new PhotoError(502, response.status === 429
      ? "Лимит запросов Gemini достигнут. Попробуйте позже."
      : "Gemini временно не смог обработать фото.");
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new PhotoError(502, "Gemini вернул ответ в неизвестном формате.");
  }
  const answer = data && data.candidates && data.candidates[0] &&
    data.candidates[0].content && Array.isArray(data.candidates[0].content.parts)
    ? data.candidates[0].content.parts.map(function (part) { return part.text || ""; }).join("\n").trim()
    : "";
  if (!answer) throw new PhotoError(502, "Gemini не вернул текстовую подсказку по фото.");
  return answer.slice(0, 5000);
}

module.exports = { PhotoError, validatePhotoPayload, analyzePhoto };
