(function () {
  "use strict";

  var categories = [
    { value: "engine", label: "Двигатель" },
    { value: "electrics", label: "Электрика" },
    { value: "brakes", label: "Тормоза" },
    { value: "ac", label: "Кондиционер" },
    { value: "body", label: "Кузов" },
    { value: "tires", label: "Шины" },
    { value: "diagnostics", label: "Диагностика" }
  ];
  var categoryLabels = {};
  categories.forEach(function (item) { categoryLabels[item.value] = item.label; });
  var inspectionLabels = {
    body: "Кузов",
    engine: "Двигатель",
    transmission: "Коробка",
    computer_diagnostics: "Компьютерная диагностика",
    test_drive: "Тест-драйв",
    documents: "Проверка документов"
  };

  var form = document.getElementById("mechanicsForm");
  var list = document.getElementById("mechanicsList");
  var status = document.getElementById("mechanicsFormStatus");
  var listStatus = document.getElementById("mechanicsStatus");
  if (!form || !list || !status || !listStatus) return;

  var source = window.AUTOCHECK_MECHANICS_DATA;
  var records = Array.isArray(source) ? source.filter(function (record) {
    return record && typeof record === "object";
  }) : [];
  var settings = window.AUTOCHECK_MECHANICS_SETTINGS || {};
  var reportVehiclePlate = "";
  var pendingApplicationText = "";
  var copyButton = document.getElementById("copyMechanicsRequest");

  function value(id) {
    var input = document.getElementById(id);
    return input ? input.value.trim() : "";
  }

  function checked(id) {
    var input = document.getElementById(id);
    return Boolean(input && input.checked);
  }

  function setStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("mechanic-error", Boolean(isError));
  }

  function normalizeIsraeliPhone(raw) {
    var phone = String(raw || "").trim().replace(/[\s().-]/g, "");
    if (phone.indexOf("+972") === 0) phone = "0" + phone.slice(4);
    else if (phone.indexOf("972") === 0) phone = "0" + phone.slice(3);
    return /^0(?:[23489]\d{7}|5\d{8}|7\d{8})$/.test(phone) ? phone : "";
  }

  function whatsappNumber(raw) {
    var digits = String(raw || "").replace(/\D/g, "");
    if (digits.indexOf("0") === 0) digits = "972" + digits.slice(1);
    if (!/^972\d{8,10}$/.test(digits)) return "";
    return digits;
  }

  function phoneHref(raw) {
    var number = whatsappNumber(raw);
    return number ? "+" + number : "";
  }

  function addText(parent, tag, text, className) {
    var node = document.createElement(tag);
    node.textContent = String(text == null ? "" : text);
    if (className) node.className = className;
    parent.appendChild(node);
    return node;
  }

  function makeLink(label, href, className) {
    var link = document.createElement("a");
    link.className = className;
    link.href = href;
    link.textContent = label;
    if (href.indexOf("https://") === 0) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    return link;
  }

  function safePhotoPath(path) {
    var value = String(path || "").trim();
    if (!/^images\/mechanics\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i.test(value)) return "";
    return value;
  }

  function recordPhotos(record) {
    var photos = Array.isArray(record.photos) ? record.photos : (record.photo ? [record.photo] : []);
    return photos.map(safePhotoPath).filter(Boolean);
  }

  function buildCard(record, index) {
    var card = document.createElement("article");
    card.className = "card mechanic-directory-card";

    // Фото или значок гаечного ключа
    var photos = recordPhotos(record);
    if (photos.length) {
      var image = document.createElement("img");
      image.src = photos[0];
      image.alt = "Фото: " + String(record.name || "механик");
      image.loading = "lazy";
      image.style.width = "100%";
      image.style.height = "150px";
      image.style.objectFit = "cover";
      image.style.borderRadius = "12px";
      image.style.border = "1px solid var(--line)";
      card.appendChild(image);
    } else {
      var wrap = document.createElement("div");
      wrap.style.width = "100%";
      wrap.style.height = "150px";
      wrap.style.borderRadius = "12px";
      wrap.style.border = "1px dashed var(--line)";
      wrap.style.background = "var(--soft)";
      wrap.style.display = "grid";
      wrap.style.placeItems = "center";
      wrap.style.color = "var(--mut)";
      wrap.innerHTML = '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4l1.6 1.6a1 1 0 0 0 1.4 1.4"/></svg>';
      card.appendChild(wrap);
    }

    var heading = addText(card, "h3", record.name || "Механик");
    heading.className = "mechanic-directory-name";

    if (record.isExample) {
      addText(card, "span", "Пример", "tag mechanic-example-badge");
    }

    var location = [
      record.city,
      record.mobileService ? "Выезжает к клиенту" : record.address
    ].filter(Boolean).join(" · ");
    if (location) addText(card, "p", location, "sub");

    var services = Array.isArray(record.services) ? record.services : [];
    addText(card, "p", "Услуги: " + services.map(function (item) {
      return categoryLabels[item] || item;
    }).join(", "), "mechanic-directory-detail");
    if (record.description) addText(card, "p", record.description, "mechanic-directory-description");

    // Кнопка Подробнее
    var details = document.createElement("a");
    details.className = "btn btn-primary";
    details.href = "mechanic.html?id=" + index;
    details.textContent = "Подробнее";
    details.style.display = "inline-flex";
    details.style.alignItems = "center";
    details.style.justifyContent = "center";
    details.style.width = "100%";
    card.appendChild(details);

    return card;
  }

  function updateCities() {
    var select = document.getElementById("mechanicsCityFilter");
    var selected = select.value;
    var cities = Array.from(new Set(records.map(function (record) {
      return String(record.city || "").trim();
    }).filter(Boolean))).sort(function (a, b) { return a.localeCompare(b, "ru"); });

    while (select.options.length > 1) select.remove(1);
    cities.forEach(function (city) {
      var option = document.createElement("option");
      option.value = city;
      option.textContent = city;
      select.appendChild(option);
    });
    select.value = cities.indexOf(selected) >= 0 ? selected : "";
  }

  function filteredRecords() {
    var query = value("mechanicsSearch").toLocaleLowerCase("ru");
    var city = value("mechanicsCityFilter");
    var category = value("mechanicsCategoryFilter");
    var travelArea = value("mechanicsTravelAreaFilter").toLocaleLowerCase("ru");
    var onlyPurchase = checked("mechanicsPurchaseOnly");

    return records.filter(function (record) {
      var services = Array.isArray(record.services) ? record.services : [];
      if (city && String(record.city || "").trim() !== city) return false;
      if (category && services.indexOf(category) < 0) return false;
      if (onlyPurchase && !record.purchaseCheck) return false;
      if (travelArea && (!record.purchaseCheck || String(record.travelAreas || "").toLocaleLowerCase("ru").indexOf(travelArea) < 0)) return false;

      var searchable = [
        record.name, record.city, record.address, record.description, record.hours,
        record.travelAreas, services.map(function (item) { return categoryLabels[item] || item; }).join(" ")
      ].join(" ").toLocaleLowerCase("ru");
      return !query || searchable.indexOf(query) >= 0;
    });
  }

  function renderList() {
    var preferred = window.AUTOCHECK_LOCATION_PREFERENCE || {};
    var cityAliases = String(preferred.city || "").split(/[\/|]/).map(function (item) {
      return item.trim().toLocaleLowerCase("ru");
    }).filter(Boolean);
    var filtered = filteredRecords().map(function (record, index) {
      var city = String(record.city || "").toLocaleLowerCase("ru");
      var areas = String(record.travelAreas || "").toLocaleLowerCase("ru");
      var local = cityAliases.some(function (alias) { return alias === city; });
      var travels = record.purchaseCheck && cityAliases.some(function (alias) { return areas.indexOf(alias) >= 0; });
      return { record: record, index: index, rank: local ? 0 : travels ? 1 : 2, local: local, travels: travels };
    }).sort(function (a, b) { return a.rank - b.rank || a.index - b.index; });

    list.replaceChildren();
    if (!filtered.length) {
      addText(list, "p", "По выбранным условиям механики не найдены.", "sub");
      return;
    }
    filtered.forEach(function (item) {
      var card = buildCard(item.record, item.index);
      if (item.local) {
        var localBadge = document.createElement("span");
        localBadge.className = "tag";
        localBadge.textContent = "Ваш город";
        card.insertBefore(localBadge, card.children[1] || null);
      } else if (item.travels) {
        var travelBadge = document.createElement("span");
        travelBadge.className = "tag";
        travelBadge.textContent = "Выезжает в ваш район";
        card.insertBefore(travelBadge, card.children[1] || null);
      }
      list.appendChild(card);
    });
  }

  function normalizeApplicationPhone(raw) {
    var phone = normalizeIsraeliPhone(raw);
    return phone ? "+972" + phone.slice(1) : "";
  }

  function collectForm() {
    return {
      name: value("mechanicName"),
      phone: normalizeApplicationPhone(value("mechanicPhone")),
      city: value("mechanicCity"),
      address: checked("mechanicMobileService") ? "" : value("mechanicAddress"),
      mobileService: checked("mechanicMobileService"),
      description: value("mechanicDescription"),
      services: Array.prototype.slice.call(form.querySelectorAll('input[name="categories"]:checked')).map(function (input) {
        return input.value;
      }),
      hours: value("mechanicHours"),
      purchaseCheck: checked("mechanicPurchaseCheck"),
      travelAreas: value("mechanicTravelAreas"),
      travelPrice: value("mechanicTravelPrice"),
      travelPriceNegotiable: checked("mechanicTravelPriceNegotiable"),
      travelIncludes: Array.prototype.slice.call(form.querySelectorAll('input[name="travel_includes"]:checked')).map(function (input) {
        return input.value;
      })
    };
  }

  function validateForm(payload) {
    if (payload.name.length < 2 || payload.name.length > 80) return "Имя или название гаража должно содержать от 2 до 80 символов.";
    if (!payload.phone) return "Введите действующий израильский номер телефона.";
    if (payload.city.length < 2 || payload.city.length > 80) return "Укажите город (2–80 символов).";
    if (!payload.mobileService && (payload.address.length < 3 || payload.address.length > 200)) return "Укажите адрес или отметьте «Выезжаю к клиенту».";
    if (!payload.description || payload.description.length > 1200) return "Опишите услуги (до 1200 символов).";
    if (!payload.services.length) return "Выберите хотя бы одну категорию услуг.";
    if (payload.hours.length > 120) return "Часы работы должны быть не длиннее 120 символов.";
    if (!checked("mechanicConsent")) return "Нужно согласиться на публикацию данных.";
    if (payload.purchaseCheck) {
      if (payload.travelAreas.length < 2 || payload.travelAreas.length > 200) return "Укажите районы выезда для проверки перед покупкой.";
      if (!payload.travelPriceNegotiable && (payload.travelPrice === "" || !Number.isFinite(Number(payload.travelPrice)) || Number(payload.travelPrice) < 0 || Number(payload.travelPrice) > 100000)) {
        return "Укажите цену до 100 000 ₪ или выберите «по договорённости».";
      }
      if (!payload.travelIncludes.length) return "Отметьте хотя бы один пункт проверки перед покупкой.";
    }
    return "";
  }

  function formatApplication(payload) {
    var services = payload.services.map(function (item) { return categoryLabels[item] || item; }).join(", ");
    var lines = [
      "Заявка на размещение объявления механика",
      "Имя или название: " + payload.name,
      "Телефон: " + payload.phone,
      "Город: " + payload.city,
      "Адрес: " + (payload.mobileService ? "выезжаю к клиенту" : payload.address),
      "Услуги: " + services,
      "Описание: " + payload.description,
      "Часы работы: " + (payload.hours || "не указаны"),
      "Выезд на покупку: " + (payload.purchaseCheck ? "да" : "нет")
    ];
    if (payload.purchaseCheck) {
      lines.push("Районы выезда: " + payload.travelAreas);
      lines.push("Цена: " + (payload.travelPriceNegotiable ? "по договорённости" : Number(payload.travelPrice).toLocaleString("ru-RU") + " ₪"));
      lines.push("В проверку входит: " + payload.travelIncludes.map(function (item) { return inspectionLabels[item] || item; }).join(", "));
    }
    lines.push("Фото пришлю в WhatsApp. Согласие на публикацию данных: да.");
    return lines.join("\n");
  }

  function setCopyReady(text) {
    pendingApplicationText = text;
    if (copyButton) {
      copyButton.hidden = false;
      copyButton.disabled = false;
    }
  }

  function openWhatsApp(number, text) {
    var link = document.createElement("a");
    link.href = "https://wa.me/" + number + "?text=" + encodeURIComponent(text);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.position = "fixed";
    link.style.left = "-10000px";
    link.style.opacity = "0";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function legacyCopy(text) {
    var field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    var copied = document.execCommand("copy");
    field.remove();
    return copied;
  }

  function copyApplication() {
    if (!pendingApplicationText) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pendingApplicationText).then(function () {
        setStatus("Текст заявки скопирован. Отправьте его владельцу сайта в WhatsApp.");
      }).catch(function () {
        if (legacyCopy(pendingApplicationText)) setStatus("Текст заявки скопирован. Отправьте его владельцу сайта в WhatsApp.");
        else setStatus("Не удалось скопировать автоматически. Выделите текст заявки и скопируйте вручную.", true);
      });
      return;
    }
    if (legacyCopy(pendingApplicationText)) setStatus("Текст заявки скопирован. Отправьте его владельцу сайта в WhatsApp.");
    else setStatus("Не удалось скопировать автоматически. Выделите текст заявки и скопируйте вручную.", true);
  }

  function toggleConditionalFields() {
    var mobileService = checked("mechanicMobileService");
    document.getElementById("mechanicAddressField").hidden = mobileService;
    document.getElementById("mechanicAddress").required = !mobileService;
    document.getElementById("purchaseInspectionFields").hidden = !checked("mechanicPurchaseCheck");
    document.getElementById("mechanicTravelPrice").disabled = checked("mechanicTravelPriceNegotiable");
  }

  form.addEventListener("change", toggleConditionalFields);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var payload = collectForm();
    var validationError = validateForm(payload);
    if (validationError) {
      setStatus(validationError, true);
      return;
    }

    var text = formatApplication(payload);
    setCopyReady(text);
    var ownerNumber = whatsappNumber(settings.whatsappNumber);
    if (!ownerNumber) {
      setStatus("Владелец ещё не указал номер WhatsApp в mechanics-data.js. Заявку можно скопировать кнопкой ниже.", true);
      return;
    }

    openWhatsApp(ownerNumber, text);
    setStatus("Заявка подготовлена для WhatsApp. Если окно не открылось, скопируйте текст кнопкой ниже.");
  });

  if (copyButton) copyButton.addEventListener("click", copyApplication);
  ["mechanicsSearch", "mechanicsCityFilter", "mechanicsCategoryFilter", "mechanicsPurchaseOnly", "mechanicsTravelAreaFilter"].forEach(function (id) {
    var input = document.getElementById(id);
    if (input) input.addEventListener(input.tagName === "INPUT" && input.type === "search" ? "input" : "change", renderList);
  });
  document.getElementById("clearMechanicsFilters").addEventListener("click", function () {
    document.getElementById("mechanicsSearch").value = "";
    document.getElementById("mechanicsCityFilter").value = "";
    document.getElementById("mechanicsCategoryFilter").value = "";
    document.getElementById("mechanicsPurchaseOnly").checked = false;
    document.getElementById("mechanicsTravelAreaFilter").value = "";
    renderList();
  });

  var query = new URLSearchParams(window.location.search);
  if (query.get("purchaseCheck") === "1") {
    reportVehiclePlate = query.get("plate") || "";
    document.getElementById("mechanicsPurchaseOnly").checked = true;
  }
  listStatus.textContent = Array.isArray(source)
    ? "Объявлений в справочнике: " + records.length + ". Новые заявки отправляются владельцу через WhatsApp и не сохраняются на сайте."
    : "Не удалось загрузить список. Проверьте подключение mechanics-data.js.";

  window.addEventListener("autocheck:location-changed", renderList);
  toggleConditionalFields();
  updateCities();
  renderList();
})();
