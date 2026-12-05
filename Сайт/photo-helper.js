(function () {
  "use strict";

  var fileInput = document.getElementById("photoAnalysisFile");
  var consent = document.getElementById("photoAnalysisConsent");
  var button = document.getElementById("analyzePhoto");
  var status = document.getElementById("photoAnalysisStatus");
  var result = document.getElementById("photoAnalysisResult");
  var preview = document.getElementById("photoAnalysisPreview");
  if (!fileInput || !consent || !button || !status || !result || !preview) return;

  var selectedFile = null;
  var previewUrl = "";
  var busy = false;
  var maxFileBytes = 15 * 1024 * 1024;
  var maxOutputBytes = 5 * 1024 * 1024;

  function updateButton() {
    button.disabled = busy || !selectedFile || !consent.checked;
  }

  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
    preview.textContent = "";
    preview.hidden = true;
  }

  function showPreview(file) {
    clearPreview();
    previewUrl = URL.createObjectURL(file);
    var image = document.createElement("img");
    image.src = previewUrl;
    image.alt = "Предпросмотр выбранного фото";
    preview.appendChild(image);
    preview.hidden = false;
  }

  function loadBitmap(file) {
    if (typeof window.createImageBitmap === "function") {
      return window.createImageBitmap(file).catch(function () {
        throw new Error("Браузер не смог открыть это изображение.");
      });
    }
    return new Promise(function (resolve, reject) {
      var image = new Image();
      var url = URL.createObjectURL(file);
      image.onload = function () {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Браузер не смог открыть это изображение."));
      };
      image.src = url;
    });
  }

  function canvasBlob(canvas, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("Браузер не смог подготовить изображение."));
      }, "image/jpeg", quality);
    });
  }

  async function prepareImage(file) {
    if (file.size > maxFileBytes) throw new Error("Выберите фото размером не больше 15 МБ.");
    var bitmap = await loadBitmap(file);
    var width = bitmap.width || bitmap.naturalWidth;
    var height = bitmap.height || bitmap.naturalHeight;
    if (!width || !height) throw new Error("Не удалось определить размер изображения.");

    var scale = Math.min(1, 1600 / Math.max(width, height));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    var context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      if (typeof bitmap.close === "function") bitmap.close();
      throw new Error("Браузер не смог подготовить изображение.");
    }
    try {
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    } finally {
      if (typeof bitmap.close === "function") bitmap.close();
    }

    var blob = await canvasBlob(canvas, 0.82);
    if (blob.size > maxOutputBytes) blob = await canvasBlob(canvas, 0.65);
    if (blob.size > maxOutputBytes) throw new Error("Сжатое фото всё ещё больше 5 МБ. Выберите снимок меньшего размера.");
    return blob;
  }

  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Не удалось прочитать подготовленное фото.")); };
      reader.onload = function () {
        var dataUrl = String(reader.result || "");
        var separator = dataUrl.indexOf(",");
        if (separator < 0) {
          reject(new Error("Не удалось подготовить данные фото."));
          return;
        }
        resolve(dataUrl.slice(separator + 1));
      };
      reader.readAsDataURL(blob);
    });
  }

  fileInput.addEventListener("change", function () {
    selectedFile = fileInput.files && fileInput.files[0] || null;
    consent.checked = false;
    result.textContent = "";

    if (!selectedFile) {
      clearPreview();
      status.textContent = "";
      updateButton();
      return;
    }
    if (["image/jpeg", "image/png", "image/webp"].indexOf(selectedFile.type) < 0) {
      selectedFile = null;
      fileInput.value = "";
      clearPreview();
      status.textContent = "Выберите JPEG, PNG или WebP.";
      updateButton();
      return;
    }
    if (selectedFile.size > maxFileBytes) {
      selectedFile = null;
      fileInput.value = "";
      clearPreview();
      status.textContent = "Файл больше 15 МБ. Выберите фото меньшего размера.";
      updateButton();
      return;
    }

    showPreview(selectedFile);
    status.textContent = "Фото показано только в браузере. Отправка станет доступна после отдельного согласия.";
    updateButton();
  });

  consent.addEventListener("change", updateButton);

  button.addEventListener("click", async function () {
    if (!selectedFile || !consent.checked || busy) return;
    busy = true;
    consent.disabled = true;
    button.classList.add("is-loading");
    button.setAttribute("aria-busy", "true");
    status.textContent = "Подготавливаю фото в браузере…";
    result.textContent = "";
    updateButton();

    try {
      var blob = await prepareImage(selectedFile);
      var imageBase64 = await toBase64(blob);
      status.textContent = "Отправляю фото в Gemini API для анализа…";
      var response = await fetch("/api/analyze-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true, mimeType: blob.type, imageBase64: imageBase64 })
      });
      var data = await response.json();
      if (!response.ok) throw new Error(data && data.error || "Сервер не смог обработать фото.");
      if (!data || typeof data.analysis !== "string" || !data.analysis.trim()) {
        throw new Error("Сервер вернул пустой ответ.");
      }
      result.textContent = data.analysis;
      status.textContent = "Готово. Ответ ИИ может ошибаться и не заменяет проверку специалистом.";
    } catch (error) {
      status.textContent = error instanceof TypeError
        ? "Не удалось подключиться к серверу. Запустите сервер Авточека и попробуйте снова."
        : error.message;
    } finally {
      busy = false;
      consent.disabled = false;
      button.classList.remove("is-loading");
      button.removeAttribute("aria-busy");
      updateButton();
    }
  });

  window.addEventListener("beforeunload", clearPreview);
})();
