(function () {
  "use strict";

  var input = document.getElementById("adListingText");
  var button = document.getElementById("analyzeListing");
  var result = document.getElementById("adCheckResult");
  if (!input || !button || !result) return;

  var rules = [
    {
      title: "Просьба о предоплате до осмотра",
      pattern: /(?:предоплат\w*|задаток|аванс).{0,80}(?:до осмотра|перед осмотром|до встречи|для брони|чтобы забронировать|заранее)|(?:переведите|переведи|оплатите|оплати).{0,70}(?:задаток|аванс|предоплат|брон|заранее|до встречи)|(?:deposit|advance payment|wire transfer).{0,70}(?:before inspection|to reserve|in advance|before meeting)|(?:מקדמה|תשלום מראש).{0,50}(?:בדיקה|לשמור|לפני)/i,
      advice: "Не отправляйте деньги до личной встречи, осмотра автомобиля и проверки документов."
    },
    {
      title: "Отказ или ограничение осмотра",
      pattern: /(?:без\s+(?:осмотра|проверки|диагностики)|не\s+(?:покажу|показываю|дам|даю)\s+(?:авто\s+)?(?:механику|на\s+осмотр|проверить)|осмотр\s+(?:не\s+нужен|запрещ[её]н)|(?:no|don't allow|cannot)\s+(?:inspection|mechanic|test drive)|(?:לא מאפשר|בלי)\s*(?:בדיקה|מכונאי))/i,
      advice: "Попросите независимую проверку в выбранном вами сервисе; отказ — повод не спешить со сделкой."
    },
    {
      title: "Давление срочностью",
      pattern: /срочн\w*|уезжаю|только сегодня|последний день|потороп\w*|пока не продал|asap|urgent|today only|first come first served|moving abroad|דחוף|היום בלבד/i,
      advice: "Не принимайте решение под давлением; сверьте документы и осмотрите машину лично."
    }
  ];

  function addParagraph(parent, text, strongText) {
    var paragraph = document.createElement("p");
    paragraph.className = "sub";
    if (strongText) {
      var strong = document.createElement("b");
      strong.textContent = strongText;
      paragraph.appendChild(strong);
      paragraph.appendChild(document.createTextNode(" "));
    }
    paragraph.appendChild(document.createTextNode(text));
    parent.appendChild(paragraph);
  }

  function formatPercent(value) {
    return Math.abs(value).toFixed(1).replace(".", ",") + "%";
  }

  function analyze() {
    var text = input.value.trim();
    result.textContent = "";
    if (!text) {
      addParagraph(result, "Вставьте текст объявления, чтобы проверить отдельные формулировки.");
      input.focus();
      return;
    }

    var findings = rules.filter(function (rule) {
      return rule.pattern.test(text);
    });

    if (findings.length) {
      addParagraph(result, "Найдены формулировки, которые стоит проверить. Это не оценка достоверности объявления.", "Сигналы:");
      var list = document.createElement("ul");
      findings.forEach(function (finding) {
        var item = document.createElement("li");
        var title = document.createElement("b");
        title.textContent = finding.title + ". ";
        item.appendChild(title);
        item.appendChild(document.createTextNode(finding.advice));
        list.appendChild(item);
      });
      result.appendChild(list);
    } else {
      addParagraph(result, "Совпадений с проверяемыми формулировками не найдено. Это не гарантирует безопасность сделки.");
    }

    var market = typeof window.calculateMarketData === "function"
      ? window.calculateMarketData()
      : { error: "Расчёт сравнимых цен недоступен." };
    if (market.error) {
      addParagraph(result, "Цену не сравнивали: " + market.error);
      return;
    }

    if (market.percent <= -20) {
      addParagraph(result, "Цена на " + formatPercent(market.percent) +
        " ниже медианы ваших объявлений. Порог 20% — условный ориентир сайта, а не доказательство обмана.", "Цена:");
    } else if (market.percent < 0) {
      addParagraph(result, "Цена на " + formatPercent(market.percent) +
        " ниже введённой медианы; сама по себе разница не подтверждает риск.", "Цена:");
    } else {
      addParagraph(result, "Цена не ниже введённой медианы объявлений.", "Цена:");
    }
  }

  button.addEventListener("click", analyze);
})();
