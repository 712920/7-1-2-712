const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

const categories = new Set([
  "engine", "electrics", "brakes", "ac", "body", "tires", "diagnostics",
]);
const inspectionItems = new Set([
  "body", "engine", "transmission", "computer_diagnostics", "test_drive", "documents",
]);

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Cache-Control": "no-store" },
  });
}

function text(value: unknown, min: number, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean.length >= min && clean.length <= max ? clean : null;
}

function israeliPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let phone = value.trim().replace(/[\s().-]/g, "");
  if (phone.startsWith("+972")) phone = "0" + phone.slice(4);
  else if (phone.startsWith("972")) phone = "0" + phone.slice(3);
  if (!/^0(?:[23489]\d{7}|5\d{8}|7\d{8})$/.test(phone)) return null;
  return "+972" + phone.slice(1);
}

function stringArray(value: unknown, allowed: Set<string>, maxItems: number): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxItems) return null;
  const clean = value.filter((item): item is string =>
    typeof item === "string" && allowed.has(item)
  );
  return clean.length === value.length ? [...new Set(clean)] : null;
}

async function hashIp(ip: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(salt + ":" + ip);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { ok: false, error: "Метод не поддерживается." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const rateLimitSalt = Deno.env.get("RATE_LIMIT_SALT");
  if (!supabaseUrl || !serviceRoleKey || !rateLimitSalt) {
    return jsonResponse(503, { ok: false, error: "Сервис заявок пока не настроен." });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid body");
  } catch {
    return jsonResponse(400, { ok: false, error: "Некорректный формат заявки." });
  }

  const honeypot = typeof body.honeypot === "string" ? body.honeypot.trim() : "";
  if (honeypot) return jsonResponse(200, { ok: true });

  const name = text(body.name, 2, 80);
  const phone = israeliPhone(body.phone);
  const city = text(body.city, 2, 80);
  const mobileService = body.mobile_service === true;
  const address = mobileService ? "" : text(body.address, 3, 200);
  const description = text(body.description, 1, 1200);
  const hours = body.hours === "" || body.hours === null ? "" : text(body.hours, 1, 120);
  const selectedCategories = stringArray(body.categories, categories, 7);
  const purchaseCheck = body.purchase_check === true;
  const travelAreas = purchaseCheck ? text(body.travel_areas, 2, 200) : "";
  const priceNegotiable = purchaseCheck && body.travel_price_negotiable === true;
  const rawTravelPrice = body.travel_price;
  const hasTravelPrice = typeof rawTravelPrice === "number" ||
    (typeof rawTravelPrice === "string" && rawTravelPrice.trim() !== "");
  const travelPrice = purchaseCheck && !priceNegotiable && hasTravelPrice
    ? Number(rawTravelPrice)
    : null;
  const included = purchaseCheck
    ? stringArray(body.travel_includes, inspectionItems, 6)
    : [];

  if (!name || !phone || !city || (!mobileService && !address) || !description ||
      hours === null || !selectedCategories || body.consent !== true ||
      (purchaseCheck && (!travelAreas || !included ||
        (!priceNegotiable && (travelPrice === null || !Number.isFinite(travelPrice) || travelPrice < 0 || travelPrice > 100000))))) {
    return jsonResponse(400, { ok: false, error: "Проверьте обязательные поля, формат телефона и сведения о выездной проверке." });
  }

  const forwardedIp = request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (!forwardedIp) {
    return jsonResponse(503, { ok: false, error: "Не удалось безопасно проверить частоту заявок." });
  }

  const payload = {
    name,
    phone,
    city,
    address,
    mobile_service: mobileService,
    description,
    categories: selectedCategories,
    hours,
    purchase_check: purchaseCheck,
    travel_areas: travelAreas,
    travel_price: travelPrice,
    travel_price_negotiable: priceNegotiable,
    travel_includes: included,
    consent: true,
  };
  const endpoint = supabaseUrl.replace(/\/+$/, "") + "/rest/v1/rpc/submit_mechanic_listing";

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: "Bearer " + serviceRoleKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_payload: payload,
        p_ip_hash: await hashIp(forwardedIp, rateLimitSalt),
      }),
    });
  } catch {
    return jsonResponse(502, { ok: false, error: "Не удалось связаться с базой данных." });
  }

  if (!response.ok) {
    console.error("Mechanic listing RPC failed with HTTP " + response.status);
    return jsonResponse(503, { ok: false, error: "Не удалось сохранить заявку. Попробуйте позже." });
  }

  const result = await response.json();
  if (result && result.ok === false && result.status === 429) {
    return jsonResponse(429, { ok: false, error: "Слишком много заявок. Попробуйте через час." });
  }
  if (!result || result.ok !== true) {
    return jsonResponse(503, { ok: false, error: "Не удалось сохранить заявку." });
  }
  return jsonResponse(201, { ok: true });
});
