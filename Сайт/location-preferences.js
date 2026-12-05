(function () {
  "use strict";

  var storageKey = "autocheck.location.v1";
  var cities = [
    ["Иерусалим", "ירושלים"], ["Тель-Авив — Яффо", "תל אביב-יפו"], ["Хайфа", "חיפה"],
    ["Ришон-ле-Цион", "ראשון לציון"], ["Петах-Тиква", "פתח תקווה"], ["Ашдод", "אשדוד"],
    ["Нетания", "נתניה"], ["Беэр-Шева", "באר שבע"], ["Бней-Брак", "בני ברק"],
    ["Холон", "חולון"], ["Рамат-Ган", "רמת גן"], ["Ашкелон", "אשקלון"],
    ["Реховот", "רחובות"], ["Бат-Ям", "בת ים"], ["Герцлия", "הרצליה"],
    ["Кфар-Саба", "כפר סבא"], ["Хадера", "חדרה"], ["Модиин-Маккабим-Реут", "מודיעין-מכבים-רעות"],
    ["Лод", "לוד"], ["Рамла", "רמלה"], ["Назарет", "נצרת"], ["Ноф-ха-Галиль", "נוף הגליל"],
    ["Тверия", "טבריה"], ["Эйлат", "אילת"], ["Акко", "עכו"], ["Кирьят-Ата", "קריית אתא"],
    ["Кирьят-Бялик", "קריית ביאליק"], ["Кирьят-Моцкин", "קריית מוצקין"], ["Кирьят-Ям", "קריית ים"],
    ["Ор-Йехуда", "אור יהודה"], ["Йехуд-Моноссон", "יהוד-מונוסון"], ["Рош-ха-Аин", "ראש העין"],
    ["Явне", "יבנה"], ["Гиватаим", "גבעתיים"], ["Бейт-Шемеш", "בית שמש"],
    ["Умм-эль-Фахм", "אום אל-פחם"], ["Рахат", "רהט"], ["Тамра", "טמרה"],
    ["Сахнин", "סח'נין"], ["Кармиэль", "כרמיאל"], ["Мигдаль-ха-Эмек", "מגדל העמק"],
    ["Афула", "עפולה"], ["Цфат", "צפת"], ["Кирьят-Гат", "קריית גת"],
    ["Димона", "דימונה"], ["Арад", "ערד"], ["Нетивот", "נתיבות"],
    ["Офаким", "אופקים"], ["Сдерот", "שדרות"], ["Йокнеам-Илит", "יקנעם עילית"],
    ["Маалот-Таршиха", "מעלות-תרשיחא"], ["Кацрин", "קצרין"], ["Ган-Явне", "גן יבנה"],
    ["Кирьят-Шмона", "קריית שמונה"], ["Нагария", "נהריה"], ["Далият-эль-Кармель", "דאלית אל-כרמל"]
  ];
  var countries = [
    ["Israel", "Израиль"], ["Ukraine", "Украина"], ["Russia", "Россия"], ["United States", "США"],
    ["United Kingdom", "Великобритания"], ["France", "Франция"], ["Germany", "Германия"],
    ["Canada", "Канада"], ["Australia", "Австралия"], ["Other", "Другая страна"]
  ];

  var dialog = document.getElementById("locationDialog");
  var country = document.getElementById("visitorCountry");
  var otherCountry = document.getElementById("visitorOtherCountry");
  var city = document.getElementById("visitorCity");
  var cityList = document.getElementById("israelCities");
  var headerButtons = [
    document.getElementById("visitorLocationButton"),
    document.getElementById("visitorLocationButtonSide")
  ].filter(Boolean);
  if (!dialog || !country || !city) return;

  var preference = null;
  var memoryDismissed = false;

  function readSaved() {
    try {
      var saved = window.localStorage.getItem(storageKey);
      if (!saved) return null;
      var parsed = JSON.parse(saved);
      return parsed && typeof parsed.country === "string" && typeof parsed.city === "string" ? parsed : null;
    } catch (error) {
      return null;
    }
  }

  function updateHeader() {
    var title = preference && preference.city
      ? "Место: " + preference.city + " · изменить"
      : "Место: " + (preference && preference.country || "Израиль") + " · выбрать";
    headerButtons.forEach(function (button) { button.textContent = title; });
  }

  function publishPreference() {
    window.AUTOCHECK_LOCATION_PREFERENCE = preference || { country: "Israel", city: "" };
    window.dispatchEvent(new CustomEvent("autocheck:location-changed", { detail: window.AUTOCHECK_LOCATION_PREFERENCE }));
  }

  function fillCountries() {
    countries.forEach(function (item) {
      var option = document.createElement("option");
      option.value = item[0];
      option.textContent = item[1];
      country.appendChild(option);
    });
  }

  function fillCities() {
    cityList.replaceChildren();
    cities.forEach(function (item) {
      var option = document.createElement("option");
      option.value = item[0] + " / " + item[1];
      cityList.appendChild(option);
    });
  }

  function syncCountryFields() {
    var isOther = country.value === "Other";
    otherCountry.hidden = !isOther;
    otherCountry.required = isOther;
    city.setAttribute("list", country.value === "Israel" ? "israelCities" : "");
    city.placeholder = country.value === "Israel" ? "Начните вводить город" : "Введите город";
    if (country.value !== "Israel") city.removeAttribute("list");
  }

  function openDialog() {
    var current = preference || { country: "Israel", city: "" };
    country.value = countries.some(function (item) { return item[0] === current.country; }) ? current.country : "Other";
    otherCountry.value = country.value === "Other" ? current.country : "";
    city.value = current.city || "";
    syncCountryFields();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.hidden = false;
  }

  function closeDialog() {
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.hidden = true;
  }

  function saveLocation(skipped) {
    var countryName = country.value === "Other" ? otherCountry.value.trim() : country.value;
    preference = {
      country: skipped ? "Israel" : countryName || "Israel",
      city: skipped ? "" : city.value.trim(),
      skipped: Boolean(skipped)
    };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(preference));
    } catch (error) {
      memoryDismissed = true;
    }
    updateHeader();
    publishPreference();
    closeDialog();
  }

  fillCountries();
  fillCities();
  preference = readSaved();
  updateHeader();
  publishPreference();
  headerButtons.forEach(function (button) {
    button.addEventListener("click", openDialog);
  });
  country.addEventListener("change", syncCountryFields);
  document.getElementById("saveLocation").addEventListener("click", function () { saveLocation(false); });
  document.getElementById("skipLocation").addEventListener("click", function () { saveLocation(true); });
  dialog.addEventListener("cancel", function () { memoryDismissed = true; });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && dialog.open) {
      memoryDismissed = true;
      event.preventDefault();
      closeDialog();
    }
  });
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) closeDialog();
  });

  if (!preference && !memoryDismissed && !location.search && (!location.hash || location.hash === "#home")) {
    window.setTimeout(openDialog, 0);
  }
})();
