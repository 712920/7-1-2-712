(function () {
  "use strict";

  var form = document.getElementById("mechanicRecordForm");
  var output = document.getElementById("mechanicRecordOutput");
  var status = document.getElementById("helperStatus");
  var copyButton = document.getElementById("copyMechanicRecord");
  if (!form || !output || !status || !copyButton) return;

  var categoryLabels = {
    engine: "Двигатель",
    electrics: "Электрика",
    brakes: "Тормоза",
    ac: "Кондиционер",
    body: "Кузов",
    tires: "Шины",
    diagnostics: "Диагностика"
  };
  var inspectionKeys = ["body", "engine", "transmission", "computer_diagnostics", "test_drive", "documents"];

  function field(id) {
    return document.getElementById(id);
  }

  function value(id) {
    return field(id).value.trim();
  }

  function selected(name) {
    return Array.prototype.slice.call(form.querySelectorAll('input[name="' + name + '"]:checked')).map(function (input) {
      return input.value;
    });
  }

  function normalizeIsraeliPhone(raw) {
    var phone = String(raw || "").trim().replace(/[\s().-]/g, "");
    if (phone.indexOf("+972") === 0) phone = "0" + phone.slice(4);
    else if (phone.indexOf("972") === 0) phone = "0" + phone.slice(3);
    return /^0(?:[23489]\d{7}|5\d{8}|7\d{8})$/.test(phone) ? "+972" + phone.slice(1) : "";
  }

  function photosFromNames(raw) {
    var names = raw.split(",").map(function (name) { return name.trim(); }).filter(Boolean);
    var validName = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i;
    if (names.some(function (name) { return !validName.test(name); })) return null;
    return names.map(function (name) { return "images/mechanics/" + name; });
  }

  function createRecord() {
    var mobileService = field("recordMobileService").checked;
    var purchaseCheck = field("recordPurchaseCheck").checked;
    var priceNegotiable = field("recordPriceNegotiable").checked;
    var photos = photosFromNames(value("recordPhotos"));
    var phone = normalizeIsraeliPhone(value("recordPhone"));
    var name = value("recordName");
    var city = value("recordCity");
    var description = value("recordDescription");
    if (!phone) return { error: "Укажите действующий израильский номер телефона." };
    if (name.length < 2 || name.length > 80) return { error: "Укажите имя или название гаража (2–80 символов)." };
    if (city.length < 2 || city.length > 80) return { error: "Укажите город (2–80 символов)." };
    if (!description || description.length > 1200) return { error: "Добавьте описание услуг (до 1200 символов)." };
    if (!selected("services").length) return { error: "Выберите хотя бы одну услугу." };
    if (!mobileService && (value("recordAddress").length < 3 || value("recordAddress").length > 200)) return { error: "Укажите адрес или отметьте выезд к клиенту." };
    if (purchaseCheck) {
      if (value("recordTravelAreas").length < 2 || value("recordTravelAreas").length > 200) return { error: "Укажите районы выезда на покупку (2–200 символов)." };
      if (!priceNegotiable && (value("recordTravelPrice") === "" || !Number.isFinite(Number(value("recordTravelPrice"))) || Number(value("recordTravelPrice")) < 0 || Number(value("recordTravelPrice")) > 100000)) {
        return { error: "Укажите цену или включите «По договорённости»." };
      }
      if (!selected("travelIncludes").length) return { error: "Выберите, что входит в проверку перед покупкой." };
    }
    if (value("recordHours").length > 120) return { error: "Часы работы не должны превышать 120 символов." };
    if (photos === null) return { error: "Для фото укажите только имя JPG, PNG или WebP файла из images/mechanics." };

    return {
      record: {
        name: name,
        phone: phone,
        city: city,
        address: mobileService ? "" : value("recordAddress"),
        services: selected("services"),
        description: description,
        mobileService: mobileService,
        hours: value("recordHours"),
        purchaseCheck: purchaseCheck,
        travelAreas: purchaseCheck ? value("recordTravelAreas") : "",
        travelPrice: purchaseCheck && !priceNegotiable ? Number(value("recordTravelPrice")) : null,
        travelPriceNegotiable: purchaseCheck && priceNegotiable,
        travelIncludes: purchaseCheck ? selected("travelIncludes") : [],
        photos: photos
      }
    };
  }

  function setStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("mechanic-error", Boolean(isError));
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var result = createRecord();
    if (result.error) {
      setStatus(result.error, true);
      return;
    }
    output.value = JSON.stringify(result.record, null, 2) + ",";
    output.hidden = false;
    copyButton.hidden = false;
    setStatus("Готово. Вставьте этот объект в массив AUTOCHECK_MECHANICS_DATA в mechanics-data.js.");
  });

  function toggleConditionalFields() {
    var purchaseFields = field("recordPurchaseFields");
    var price = field("recordTravelPrice");
    var purchase = field("recordPurchaseCheck").checked;
    var negotiable = field("recordPriceNegotiable").checked;
    var mobileService = field("recordMobileService").checked;
    var addressField = field("recordAddressField");
    addressField.hidden = mobileService;
    field("recordAddress").required = !mobileService;
    purchaseFields.hidden = !purchase;
    price.disabled = !purchase || negotiable;
  }

  form.addEventListener("change", toggleConditionalFields);
  toggleConditionalFields();

  copyButton.addEventListener("click", function () {
    if (!output.value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(output.value).then(function () {
        setStatus("Объект скопирован.");
      }).catch(function () {
        output.focus();
        output.select();
        setStatus("Автокопирование недоступно. Объект выделен — нажмите Ctrl+C.");
      });
      return;
    }
    output.focus();
    output.select();
    setStatus("Объект выделен — нажмите Ctrl+C.");
  });
})();
