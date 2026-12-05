const plateInput = process.argv[2] || "36181801";

if (!/^[\d\s-]+$/.test(plateInput) || !/^\d{7,8}$/.test(plateInput.replace(/\D/g, ""))) {
  console.error("Usage: node test.js <Israeli vehicle plate, 7–8 digits>");
  process.exit(1);
}

const plate = Number(plateInput.replace(/\D/g, ""));
const endpoint = "https://data.gov.il/api/3/action/datastore_search";
const vehicleResources = [
  {
    name: "Vehicle registration — private/light vehicles",
    resourceId: "053cea08-09bc-40ec-8f7a-156f0677aff3",
  },
  {
    name: "Vehicle registration — heavy vehicles",
    resourceId: "cd3acc5c-03c3-4c89-9c54-d40f93c0d790",
  },
  {
    name: "Vehicle registration — public transport",
    resourceId: "cf29862d-ca25-4691-84f6-1be60dcb4a1e",
  },
  {
    name: "Vehicle registration — motorcycles",
    resourceId: "bf9df4e2-d90d-4c0a-a400-19e15af8e95f",
  },
  {
    name: "Vehicle registration — personal import",
    resourceId: "03adc637-b6fe-402b-9937-7c3d3afc9140",
  },
  {
    name: "Vehicle registration — inactive, with model",
    resourceId: "f6efe89a-fb3d-43a4-bb61-9bf12a9b9099",
  },
  {
    name: "Vehicle registration — inactive, without model",
    resourceId: "6f6acd03-f351-4a8f-8ecf-df792f4f573a",
  },
  {
    name: "Vehicle registration — cancelled",
    resourceId: "851ecab1-0622-4dbe-a6c7-f950cf82abf9",
  },
];
const supplementalResources = [
  {
    name: "Vehicle registration — tires and towing field",
    resourceId: "0866573c-40cd-4ca8-91d2-9dd2d7a492e5",
    filterField: "mispar_rechev",
  },
  {
    name: "Parking tag for disabled parking",
    resourceId: "c8b9f9c8-4612-4068-934f-d4acd2e3c06e",
    filterField: "MISPAR RECHEV",
  },
  {
    name: "Eligibility for safety-system discount",
    resourceId: "83bfb278-7be1-4dab-ae2d-40125a923da1",
    filterField: "mispar_rechev",
  },
  {
    name: "Open vehicle recalls",
    resourceId: "36bf1404-0be4-49d2-82dc-2f1ead4a8b93",
    filterField: "MISPAR_RECHEV",
    limit: 20,
  },
];
const recallCatalog = {
  name: "Recall campaign catalog",
  resourceId: "2c33523f-87aa-44ec-a736-edbb0a82975e",
};
const historyResources = [
  {
    name: "Mileage record",
    resourceId: "56063a99-8a3e-4ff4-912e-5966c0279bad",
    limit: 1000,
  },
  {
    name: "Ownership history",
    resourceId: "bb2355dc-9ec7-4f06-9c3f-3344672171da",
    limit: 1000,
  },
];

async function queryResource(resource, limit, filters = { mispar_rechev: plate }) {
  const url = new URL(endpoint);
  url.searchParams.set("resource_id", resource.resourceId);
  url.searchParams.set("filters", JSON.stringify(filters));
  url.searchParams.set("limit", String(limit));

  console.log(`\n=== ${resource.name} (${resource.resourceId}) ===`);

  try {
    const response = await fetch(url);
    const body = await response.text();
    let payload;

    try {
      payload = JSON.parse(body);
    } catch {
      payload = body;
    }

    if (payload && payload.success === true && payload.result) {
      console.log(`Total matching records: ${payload.result.total}`);
      console.log(`Records returned: ${(payload.result.records || []).length}`);
      console.log(`Fields: ${(payload.result.fields || []).map((field) => field.id).join(", ")}`);
    }
    console.log(JSON.stringify(payload, null, 2));
    if (!response.ok || !payload || payload.success !== true || !payload.result) {
      console.error(`HTTP ${response.status}`);
      process.exitCode = 1;
    }
    return payload;
  } catch (error) {
    console.error(`Request failed: ${error.message}`);
    process.exitCode = 1;
    return null;
  }
}

async function main() {
  let vehicleFound = false;

  for (const resource of vehicleResources) {
    const payload = await queryResource(resource, 1);
    if (payload && payload.success === true && payload.result.records.length > 0) {
      vehicleFound = true;
      break;
    }
  }

  if (!vehicleFound) console.log("\nNo matching vehicle record was returned by the listed registry resources.");

  for (const resource of historyResources) {
    await queryResource(resource, resource.limit);
  }

  let recallPayload = null;
  for (const resource of supplementalResources) {
    const payload = await queryResource(
      resource,
      resource.limit || 1,
      { [resource.filterField]: plate },
    );
    if (resource.resourceId === "36bf1404-0be4-49d2-82dc-2f1ead4a8b93") {
      recallPayload = payload;
    }
  }

  const recallIds = [
    ...new Set(
      (recallPayload?.result?.records || [])
        .map((record) => record.RECALL_ID)
        .filter((id) => id !== null && id !== undefined && String(id).trim() !== ""),
    ),
  ];
  for (const recallId of recallIds) {
    await queryResource(recallCatalog, 10, { RECALL_ID: recallId });
  }
}

main();
