"use strict";

const CKAN_URL = "https://data.gov.il/api/3/action/datastore_search";
const VEHICLE_RESOURCES = [
  "053cea08-09bc-40ec-8f7a-156f0677aff3",
  "cd3acc5c-03c3-4c89-9c54-d40f93c0d790",
  "cf29862d-ca25-4691-84f6-1be60dcb4a1e",
  "bf9df4e2-d90d-4c0a-a400-19e15af8e95f",
  "03adc637-b6fe-402b-9937-7c3d3afc9140",
  "f6efe89a-fb3d-43a4-bb61-9bf12a9b9099",
  "6f6acd03-f351-4a8f-8ecf-df792f4f573a",
  "851ecab1-0622-4dbe-a6c7-f950cf82abf9"
];
const MILEAGE_RESOURCE = "56063a99-8a3e-4ff4-912e-5966c0279bad";
const OWNERSHIP_RESOURCE = "bb2355dc-9ec7-4f06-9c3f-3344672171da";

function normalizeIsraeliPlate(value) {
  const raw = String(value || "").trim();
  if (!/^[0-9\s-]+$/.test(raw)) return null;
  const plate = raw.replace(/[\s-]/g, "");
  return /^\d{6,8}$/.test(plate) ? plate : null;
}

async function ckanSearch(resourceId, plate) {
  const url = new URL(CKAN_URL);
  url.searchParams.set("resource_id", resourceId);
  url.searchParams.set("filters", JSON.stringify({ mispar_rechev: Number(plate) }));
  url.searchParams.set("limit", "1");

  let response;
  try {
    response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  } catch {
    throw new Error("data.gov.il network request failed");
  }
  if (!response.ok) throw new Error("data.gov.il returned HTTP " + response.status);

  const data = await response.json();
  if (!data || data.success !== true || !data.result) throw new Error("data.gov.il returned an invalid response");
  return data.result;
}

async function findVehicle(plate) {
  let lastError = null;
  for (const resourceId of VEHICLE_RESOURCES) {
    try {
      const result = await ckanSearch(resourceId, plate);
      if (Array.isArray(result.records) && result.records.length) {
        return { record: result.records[0], error: null };
      }
    } catch (error) {
      lastError = error;
    }
  }
  return { record: null, error: lastError };
}

async function findHistory(resourceId, plate) {
  try {
    const result = await ckanSearch(resourceId, plate);
    return {
      record: Array.isArray(result.records) ? result.records[0] || null : null,
      total: Number.isFinite(Number(result.total)) ? Number(result.total) : null,
      estimated: result.total_was_estimated === true,
      error: null
    };
  } catch (error) {
    return { record: null, total: null, estimated: false, error: error };
  }
}

function textField(record, names) {
  if (!record) return "";
  for (const name of names) {
    const value = record[name];
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return String(value).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100);
    }
  }
  return "";
}

function formatVehicleSummary(plate, registry, mileage, ownership, reportUrl) {
  const record = registry.record;
  const make = textField(record, ["tozeret_nm"]);
  const model = textField(record, ["kinuy_mishari", "degem_nm"]);
  const year = textField(record, ["shnat_yitzur"]);
  const title = [make, model, year].filter(Boolean).join(" ");
  const lines = ["Проверка по госномеру " + plate];

  if (title) {
    lines.push("Автомобиль: " + title);
  } else if (registry.error) {
    lines.push("Реестр автомобиля временно недоступен.");
  } else {
    lines.push("Карточка автомобиля не найдена в проверенных ресурсах.");
  }

  const fuel = textField(record, ["sug_delek_nm"]);
  const licenseExpiry = textField(record, ["tokef_dt"]);
  if (fuel) lines.push("Топливо: " + fuel);
  if (licenseExpiry) lines.push("Срок лицензии в реестре: " + licenseExpiry);

  if (mileage.error) {
    lines.push("Пробег на тесте: источник временно недоступен.");
  } else if (mileage.record) {
    const reading = textField(mileage.record, ["kilometer_test_aharon"]);
    const testDate = textField(mileage.record, ["mivchan_acharon_dt"]);
    if (reading) lines.push("Показание на последнем тесте: " + reading + " км" + (testDate ? " (" + testDate + ")" : ""));
  } else {
    lines.push("Показание на последнем тесте: нет опубликованной записи.");
  }

  if (ownership.error) {
    lines.push("Записи в истории владения: источник временно недоступен.");
  } else if (ownership.total !== null) {
    lines.push("Записей в истории владения: " + (ownership.estimated ? "не менее " : "") + ownership.total +
      ". Это число записей, не число владельцев.");
  } else {
    lines.push("Записи в истории владения: число записей не удалось получить.");
  }

  lines.push("Данные могут быть неполными и не заменяют осмотр автомобиля.");
  if (reportUrl) lines.push("Полный отчёт: " + reportUrl);
  return lines.join("\n");
}

async function lookupVehicle(plate, reportUrl) {
  const results = await Promise.all([
    findVehicle(plate),
    findHistory(MILEAGE_RESOURCE, plate),
    findHistory(OWNERSHIP_RESOURCE, plate)
  ]);
  return formatVehicleSummary(plate, results[0], results[1], results[2], reportUrl);
}

module.exports = {
  normalizeIsraeliPlate,
  formatVehicleSummary,
  lookupVehicle
};
