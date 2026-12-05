(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);
  var id = params.get("id");
  var profile = document.getElementById("mechanicProfile");
  var notFound = document.getElementById("mechanicNotFound");
  var writeCard = document.getElementById("mechanicWrite");

  var source = window.AUTOCHECK_MECHANICS_DATA || [];
  var record = null;
  var waNumber = "";

  if (id !== null) {
    var index = Number(id);
    if (Number.isFinite(index) && source[index]) {
      record = source[index];
    }
  }

  if (!record) {
    if (profile) profile.hidden = true;
    if (writeCard) writeCard.hidden = true;
    if (notFound) notFound.hidden = false;
    return;
  }

  if (notFound) notFound.hidden = true;
  if (profile) profile.hidden = false;
  if (writeCard) writeCard.hidden = false;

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

  function el(id) { return document.getElementById(id); }

  function text(id, value) {
    var node = el(id);
    if (node) node.textContent = value == null ? "" : String(value);
  }

  function show(id) {
    var node = el(id);
    if (node) node.hidden = false;
  }
  function hide(id) {
    var node = el(id);
    if (node) node.hidden = true;
  }

  // Фото или значок гаечного ключа
  var photos = [];
  if (Array.isArray(record.photos)) {
    photos = record.photos.filter(function (p) {
      return typeof p === "string" && /^images\/mechanics\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i.test(p);
    });
  } else if (typeof record.photo === "string") {
    if (/^images\/mechanics\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i.test(record.photo)) {
      photos = [record.photo];
    }
  }

  var photoImg = el("mechanicProfilePhoto");
  var photoFallback = el("mechanicProfilePhotoFallback");
  if (photos.length && photoImg) {
    photoImg.src = photos[0];
    photoImg.alt = "Фото: " + (record.name || "механик");
    photoImg.hidden = false;
    if (photoFallback) photoFallback.hidden = true;
  } else {
    if (photoImg) photoImg.hidden = true;
    if (photoFallback) photoFallback.hidden = false;
  }

  // Основная информация
  text("mechanicProfileName", record.name || "Механик");
  text("mechanicProfileLocation", [record.city, record.address].filter(Boolean).join(" · ") || "");
  text("mechanicProfileDescription", record.description || "");
  text("mechanicProfileHours", record.hours ? "Часы работы: " + record.hours : "");
  text("mechanicProfileAddress", record.address || "");

  if (record.isExample) {
    show("mechanicProfileExample");
  } else {
    hide("mechanicProfileExample");
  }

  // Категории
  var catContainer = el("mechanicProfileCategories");
  if (catContainer) {
    var services = Array.isArray(record.services) ? record.services : [];
    catContainer.innerHTML = "";
    if (services.length) {
      services.forEach(function (value) {
        var span = document.createElement("span");
        span.className = "tag";
        span.textContent = categoryLabels[value] || value;
        catContainer.appendChild(span);
      });
      show("mechanicProfileCategories");
    } else {
      hide("mechanicProfileCategories");
    }
  }

  // Выезд на покупку
  var purchaseCard = el("mechanicProfilePurchase");
  if (record.purchaseCheck) {
    text("mechanicProfilePurchaseAreas", record.travelAreas ? "Районы выезда: " + record.travelAreas : "");
    if (record.travelPriceNegotiable) {
      text("mechanicProfilePurchasePrice", "Цена: по договорённости");
    } else if (Number.isFinite(Number(record.travelPrice))) {
      text("mechanicProfilePurchasePrice", "Цена: " + Number(record.travelPrice).toLocaleString("ru-RU") + " ₪");
    } else {
      text("mechanicProfilePurchasePrice", "");
    }
    show("mechanicProfilePurchase");
  } else {
    hide("mechanicProfilePurchase");
  }

  // Телефон и WhatsApp (05X-XXX-XXXX -> 9725XXXXXXXX)
  var phoneRaw = String(record.phone || "").trim();
  var phoneDigits = phoneRaw.replace(/\D/g, "");
  if (phoneDigits.indexOf("0") === 0) {
    waNumber = "972" + phoneDigits.slice(1);
  } else if (phoneDigits.indexOf("972") === 0) {
    waNumber = phoneDigits;
  } else {
    waNumber = phoneDigits;
  }
  var waValid = /^972\d{8,10}$/.test(waNumber);

  var phoneDisplay = el("mechanicProfilePhone");
  var callLink = el("mechanicProfileCall");
  var copyBtn = el("mechanicProfileCopyPhone");
  var waBtn = el("mechanicProfileWhatsApp");

  if (phoneDisplay) {
    phoneDisplay.textContent = phoneRaw || "—";
  }

  if (waValid) {
    if (callLink) {
      callLink.href = "tel:" + phoneDigits;
      callLink.hidden = false;
    }
    if (copyBtn) copyBtn.hidden = false;
    if (waBtn) {
      waBtn.href = "https://wa.me/" + waNumber + "?text=" + encodeURIComponent("Здравствуйте! Нашёл вас на Авточеке. Хочу узнать об услугах.");
      waBtn.hidden = false;
    }
  } else {
    if (callLink) callLink.hidden = true;
    if (copyBtn) copyBtn.hidden = true;
    if (waBtn) waBtn.hidden = true;
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var textToCopy = phoneRaw || "";
      if (!textToCopy) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy).then(function () {
          copyBtn.textContent = "Скопировано";
          setTimeout(function () { copyBtn.textContent = "Скопировать номер"; }, 1500);
        }).catch(function () {
          fallbackCopy(textToCopy);
        });
      } else {
        fallbackCopy(textToCopy);
      }
    });
  }

  function fallbackCopy(text) {
    var field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    var ok = document.execCommand("copy");
    field.remove();
    if (ok && copyBtn) {
      copyBtn.textContent = "Скопировано";
      setTimeout(function () { copyBtn.textContent = "Скопировать номер"; }, 1500);
    }
  }

  // Форма "Написать механику"
  var form = el("mechanicWriteForm");
  var hint = el("mechanicWriteHint");
  var sendBtn = el("mechanicWriteSend");
  var note = el("mechanicWriteNote");

  if (!waValid) {
    if (sendBtn) sendBtn.hidden = true;
    if (note) note.textContent = "Номер WhatsApp этого механика не указан.";
  }

  var quickButtons = form.querySelectorAll(".btn-quick");
  var problemField = el("writeProblem");

  quickButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var value = btn.dataset.quick || "";
      if (!value) return;
      if (problemField) {
        problemField.value = value;
        problemField.dispatchEvent(new Event("input"));
      }
    });
  });

  function validateForm() {
    var name = el("writeYourName").value.trim();
    var car = el("writeCarModel").value.trim();
    var year = el("writeCarYear").value.trim();
    var problem = problemField ? problemField.value.trim() : "";

    if (!name || !car || !year || !problem) {
      if (hint) hint.hidden = false;
      if (sendBtn) sendBtn.disabled = true;
      return false;
    }
    if (hint) hint.hidden = true;
    if (sendBtn) sendBtn.disabled = false;
    return true;
  }

  ["writeYourName", "writeCarModel", "writeCarYear", "writeProblem"].forEach(function (id) {
    var field = el(id);
    if (field) field.addEventListener("input", validateForm);
  });

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!validateForm()) return;
      if (!waValid) return;

      var name = el("writeYourName").value.trim();
      var car = el("writeCarModel").value.trim();
      var year = el("writeCarYear").value.trim();
      var problem = problemField.value.trim();

      var message =
        "Здравствуйте! Нашёл вас на Авточеке.\n" +
        "Имя: " + name + "\n" +
        "Машина: " + car + "\n" +
        "Год: " + year + "\n" +
        "Что случилось: " + problem + "\n" +
        "Хочу записаться на осмотр / ремонт.";

      var link = document.createElement("a");
      link.href = "https://wa.me/" + waNumber + "?text=" + encodeURIComponent(message);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.style.position = "fixed";
      link.style.left = "-10000px";
      link.style.opacity = "0";
      document.body.appendChild(link);
      link.click();
      link.remove();
    });
  }

  validateForm();
})();
