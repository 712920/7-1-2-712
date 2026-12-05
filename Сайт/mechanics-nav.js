(function () {
  "use strict";

  var toggle = document.querySelector("[data-mechanics-menu-toggle]");
  var sidebar = document.querySelector("[data-mechanics-sidebar]");
  var backdrop = document.querySelector("[data-mechanics-menu-backdrop]");
  if (!toggle || !sidebar || !backdrop) return;

  function setOpen(open) {
    sidebar.classList.toggle("is-open", open);
    backdrop.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("mechanics-menu-open", open);
  }

  toggle.addEventListener("click", function () {
    setOpen(!sidebar.classList.contains("is-open"));
  });
  backdrop.addEventListener("click", function () { setOpen(false); });
  sidebar.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", function () { setOpen(false); });
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setOpen(false);
  });
})();
