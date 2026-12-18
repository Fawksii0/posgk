(function () {
  "use strict";

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function animation(name, { loop = true, className = "" } = {}) {
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    return `<dotlottie-wc class="youmi-lottie ${className}" src="../shared/animations/${name}.json" ${reduceMotion ? "" : "autoplay"} ${loop ? "loop" : ""} aria-hidden="true"></dotlottie-wc>`;
  }

  function loading(label, density = "") {
    return `<div class="youmi-lottie-state ${density}" role="status">${animation("youmi-loader", { className: "youmi-lottie-loader" })}<strong>${escapeHtml(label)}</strong></div>`;
  }

  function empty(title, detail = "", density = "") {
    return `<div class="youmi-lottie-state youmi-lottie-empty-state ${density}">${animation("youmi-empty-bag", { className: "youmi-lottie-empty" })}<strong>${escapeHtml(title)}</strong>${detail ? `<span>${escapeHtml(detail)}</span>` : ""}</div>`;
  }

  window.YoumiLottie = { animation, loading, empty };
})();

