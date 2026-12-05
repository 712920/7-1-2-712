(function () {
  "use strict";

  function formatIsraeliPlate(value) {
    var digits = String(value || "").replace(/\D/g, "").slice(0, 8);
    var groups = digits.length === 8 ? [3, 2, 3] : [2, 3, 2];
    var parts = [];
    var offset = 0;
    groups.forEach(function (size) {
      if (offset >= digits.length) return;
      parts.push(digits.slice(offset, offset + size));
      offset += size;
    });
    return parts.join("-");
  }

  function caretAfterDigits(value, count) {
    if (count <= 0) return 0;
    var seen = 0;
    for (var index = 0; index < value.length; index += 1) {
      if (/\d/.test(value[index])) {
        seen += 1;
        if (seen === count) return value[index + 1] === "-" ? index + 2 : index + 1;
      }
    }
    return value.length;
  }

  function formatInput(input) {
    var start = input.selectionStart || 0;
    var digitsBefore = input.value.slice(0, start).replace(/\D/g, "").length;
    input.value = formatIsraeliPlate(input.value);
    var caret = caretAfterDigits(input.value, Math.min(digitsBefore, input.value.replace(/\D/g, "").length));
    input.setSelectionRange(caret, caret);
  }

  function isPlateMode(segment) {
    return Boolean(segment.querySelector('button.on[data-m="plate"]'));
  }

  function isIsraeliPlateMode(input, segment, country) {
    return isPlateMode(segment) && (!country || country.value === "IL");
  }

  function updateInputMode(input, segment, country) {
    input.inputMode = isIsraeliPlateMode(input, segment, country) ? "numeric" : "text";
  }

  function attach(input, segment) {
    var country = document.getElementById(input.id === "hin" ? "homePlateCountry" : "reportPlateCountry");
    updateInputMode(input, segment, country);
    input.addEventListener("input", function () {
      if (isIsraeliPlateMode(input, segment, country)) formatInput(input);
    });
    input.addEventListener("keydown", function (event) {
      if (!isIsraeliPlateMode(input, segment, country) || event.key !== "Backspace" || input.selectionStart !== input.selectionEnd) return;
      var caret = input.selectionStart;
      if (caret < 1 || input.value[caret - 1] !== "-") return;
      var digits = input.value.replace(/\D/g, "");
      var digitsBeforeDash = input.value.slice(0, caret - 1).replace(/\D/g, "").length;
      if (!digitsBeforeDash) return;
      digits = digits.slice(0, digitsBeforeDash - 1) + digits.slice(digitsBeforeDash);
      input.value = formatIsraeliPlate(digits);
      var nextCaret = caretAfterDigits(input.value, digitsBeforeDash - 1);
      input.setSelectionRange(nextCaret, nextCaret);
      event.preventDefault();
    });

    segment.querySelectorAll("[data-m]").forEach(function (button) {
      button.addEventListener("click", function () {
        updateInputMode(input, segment, country);
        if (isIsraeliPlateMode(input, segment, country)) formatInput(input);
      });
    });
    if (country) country.addEventListener("change", function () {
      if (isIsraeliPlateMode(input, segment, country)) formatInput(input);
      else if (country.value !== "IL") input.value = input.value.replace(/-/g, "");
      updateInputMode(input, segment, country);
    });
  }

  window.formatIsraeliPlate = formatIsraeliPlate;
  [
    { input: document.getElementById("hin"), segment: document.querySelector('[data-seg="home"]') },
    { input: document.getElementById("rin"), segment: document.querySelector('[data-seg="rep"]') }
  ].forEach(function (item) {
    if (item.input && item.segment) attach(item.input, item.segment);
  });
})();
