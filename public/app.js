(() => {
  // Mobile navigation
  const navToggle = document.querySelector("[data-nav-toggle]");
  const mainnav = document.getElementById("mainnav");
  if (navToggle && mainnav) {
    navToggle.addEventListener("click", () => {
      const open = mainnav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(open));
    });
  }

  document.querySelectorAll("[data-submenu]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = button.closest(".nav-item");
      const open = item.classList.contains("open");
      document.querySelectorAll(".nav-item.open").forEach((el) => el.classList.remove("open"));
      if (!open) item.classList.add("open");
      button.setAttribute("aria-expanded", String(!open));
    });
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".nav-item")) {
      document.querySelectorAll(".nav-item.open").forEach((el) => el.classList.remove("open"));
    }
  });

  // Dialogs
  document.querySelectorAll("[data-open-dialog]").forEach((button) => {
    button.addEventListener("click", () => {
      const dialog = document.getElementById(button.dataset.openDialog);
      if (dialog && typeof dialog.showModal === "function") dialog.showModal();
    });
  });
  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog")?.close());
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  // Custom date range toggle
  document.querySelectorAll("[data-range-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = button.parentElement.querySelector(".custom-date") || document.querySelector(".custom-date");
      if (!panel) return;
      const shown = panel.classList.toggle("show");
      button.setAttribute("aria-expanded", String(shown));
    });
  });

  // Quick member optional fields
  document.querySelectorAll("[data-toggle-optional]").forEach((button) => {
    button.addEventListener("click", () => {
      const hidden = document.querySelectorAll(".optional[hidden]");
      const show = hidden.length > 0;
      document.querySelectorAll(".optional").forEach((el) => { el.hidden = !show; });
      button.textContent = show ? "Hide optional fields" : "Show optional fields";
    });
  });

  const addPeriod = (iso, value, unit) => {
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    const amount = Number(value) || 0;
    if (unit === "days") date.setUTCDate(date.getUTCDate() + amount - 1);
    else if (unit === "weeks") date.setUTCDate(date.getUTCDate() + amount * 7 - 1);
    else if (unit === "years") {
      date.setUTCMonth(date.getUTCMonth() + amount * 12);
      date.setUTCDate(date.getUTCDate() - 1);
    } else {
      date.setUTCMonth(date.getUTCMonth() + amount);
      date.setUTCDate(date.getUTCDate() - 1);
    }
    return date.toISOString().slice(0, 10);
  };

  const toRupees = (paise) => ((Number(paise) || 0) / 100).toFixed(2);
  const readNumber = (el) => Number(el?.value) || 0;

  // Quick billing calculator
  const quickForm = document.querySelector("[data-quick-billing]");
  if (quickForm) {
    const planSelect = quickForm.querySelector("[data-plan-select]");
    const startInput = quickForm.querySelector("[data-start-date]");
    const endInput = quickForm.querySelector("[data-end-date]");
    const baseInput = quickForm.querySelector("[data-base-price]");
    const sellingInput = quickForm.querySelector("[data-selling-price]");
    const discountInput = quickForm.querySelector("[data-discount]");
    const cgstInput = quickForm.querySelector("[data-cgst]");
    const sgstInput = quickForm.querySelector("[data-sgst]");
    const totalDisplay = quickForm.querySelector("[data-total-display]");
    const receivedInput = quickForm.querySelector("[data-received]");
    const clientSelect = quickForm.querySelector("[data-client-select]");
    const newMemberFields = quickForm.querySelector("[data-new-member-fields]");
    const trainerSelect = quickForm.querySelector("#trainer_id");

    const selectedOption = () => planSelect?.selectedOptions?.[0];

    const recalc = () => {
      const total = readNumber(sellingInput) + readNumber(cgstInput) + readNumber(sgstInput) - readNumber(discountInput);
      const safeTotal = Math.max(0, total);
      if (totalDisplay) totalDisplay.value = `₹${safeTotal.toFixed(2)}`;
      if (receivedInput && (receivedInput.value === "" || receivedInput.dataset.auto === "1" || Number(receivedInput.value) > safeTotal)) {
        receivedInput.value = safeTotal ? safeTotal.toFixed(2) : "";
        receivedInput.dataset.auto = "1";
      }
    };

    const applyPlan = () => {
      const option = selectedOption();
      if (!option) return;
      if (baseInput) baseInput.value = toRupees(option.dataset.base);
      if (sellingInput) sellingInput.value = toRupees(option.dataset.price || option.dataset.base);
      if (startInput && endInput && option.dataset.tenure) {
        endInput.value = addPeriod(startInput.value || new Date().toISOString().slice(0, 10), option.dataset.tenure, option.dataset.unit);
      }
      recalc();
    };

    planSelect?.addEventListener("change", applyPlan);
    startInput?.addEventListener("change", () => {
      const option = selectedOption();
      if (option?.dataset.tenure && endInput) endInput.value = addPeriod(startInput.value, option.dataset.tenure, option.dataset.unit);
    });
    [sellingInput, discountInput, cgstInput, sgstInput].forEach((input) => input?.addEventListener("input", recalc));
    receivedInput?.addEventListener("input", () => { receivedInput.dataset.auto = "0"; });

    clientSelect?.addEventListener("change", () => {
      const hasClient = Boolean(clientSelect.value);
      if (newMemberFields) {
        newMemberFields.hidden = hasClient;
        newMemberFields.querySelectorAll("input, select, textarea").forEach((el) => {
          el.disabled = hasClient;
        });
      }
      const option = clientSelect.selectedOptions[0];
      if (hasClient && trainerSelect && option?.dataset.trainer) trainerSelect.value = option.dataset.trainer;
    });
    if (newMemberFields && clientSelect?.value) {
      newMemberFields.querySelectorAll("input, select, textarea").forEach((el) => { el.disabled = true; });
    }

    if (selectedOption()) {
      applyPlan();
      if (receivedInput) receivedInput.dataset.auto = "1";
    }
    recalc();
  }

  // Member form plan helper
  const memberForm = document.querySelector("[data-member-form]");
  if (memberForm) {
    const planSelect = memberForm.querySelector("[data-plan-select]");
    const startInput = memberForm.querySelector("[name='start_date']");
    const endInput = memberForm.querySelector("[data-end-date]");
    const baseInput = memberForm.querySelector("[data-base-price]");
    const sellingInput = memberForm.querySelector("[data-selling-price]");
    planSelect?.addEventListener("change", () => {
      const option = planSelect.selectedOptions[0];
      if (!option || !option.dataset.tenure) return;
      if (baseInput) baseInput.value = toRupees(option.dataset.base);
      if (sellingInput) sellingInput.value = toRupees(option.dataset.price || option.dataset.base);
      if (endInput && startInput) endInput.value = addPeriod(startInput.value || new Date().toISOString().slice(0, 10), option.dataset.tenure, option.dataset.unit);
    });
    startInput?.addEventListener("change", () => {
      const option = planSelect?.selectedOptions?.[0];
      if (option?.dataset.tenure && endInput) endInput.value = addPeriod(startInput.value, option.dataset.tenure, option.dataset.unit);
    });
  }

  // Auto-submit filter selects marked with data-autosubmit
  document.querySelectorAll("[data-autosubmit]").forEach((select) => {
    select.addEventListener("change", () => select.form?.submit());
  });
})();
