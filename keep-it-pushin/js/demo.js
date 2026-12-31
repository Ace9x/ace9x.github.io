(function () {
  const CONFIG_DEFAULTS = {
    businessName: "Keep It Pushin Cleaning Services LLC",
    ownerName: "Andrea-Paige Lewis",
    email: "KeepItPushinCleaningServices@gmail.com",
    smsPhone: "+13476146606",
    smsPhoneDisplay: "(347) 614-6606",
    venmoHandle: "@KeepItPushinCleaning",
    venmoUrl: "https://venmo.com/u/KeepItPushinCleaning",
    depositLabel: "$40",
    stripePaymentLink: "",
  };
  function bookingConfig() {
    return Object.assign({}, CONFIG_DEFAULTS, window.KIP_BOOKING || {});
  }

  const SERVICES = [
    { slug: "bathroom", name: "Bathroom", low: 2500, max: 6 },
    { slug: "kitchen", name: "Kitchen", low: 4000, max: 3 },
    { slug: "living", name: "Living room", low: 2500, max: 6 },
    { slug: "hallway", name: "Hallway", low: 1000, max: 4 },
    { slug: "bedroom", name: "Bedroom", low: 4000, max: 4 },
  ];
  const PRESETS = {
    refresh: { bathroom: 1, kitchen: 1, living: 1, hallway: 0, bedroom: 0 },
    home: { bathroom: 2, kitchen: 1, living: 2, hallway: 1, bedroom: 1 },
  };
  const HOURS = [8, 10, 12, 14, 16, 18, 20];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const qty = {};
  SERVICES.forEach((service) => {
    const node = document.querySelector(`[data-count="${service.slug}"]`);
    qty[service.slug] = Math.max(0, Math.min(service.max, Number(node && node.textContent) || 0));
  });

  function money(cents) {
    return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  }
  function quoteLow() {
    return SERVICES.reduce((sum, service) => sum + qty[service.slug] * service.low, 0);
  }
  function starting(cents) {
    return `Starting at ${money(cents)}`;
  }
  function nyOffsetMinutes(date) {
    const part = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      timeZoneName: "shortOffset",
    })
      .formatToParts(date)
      .find((item) => item.type === "timeZoneName");
    const match = (part ? part.value : "GMT-5").match(/GMT([+-])(\d+)(?::(\d+))?/);
    if (!match) return -300;
    const sign = match[1] === "-" ? -1 : 1;
    return sign * (Number(match[2]) * 60 + Number(match[3] || 0));
  }
  function zoned(year, month, day, hour, minute) {
    let utc = Date.UTC(year, month - 1, day, hour, minute || 0, 0);
    for (let i = 0; i < 3; i += 1) {
      const next = Date.UTC(year, month - 1, day, hour, minute || 0, 0) - nyOffsetMinutes(new Date(utc)) * 60000;
      if (next === utc) break;
      utc = next;
    }
    return new Date(utc);
  }
  function nyParts(date) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
    }).formatToParts(date);
    const get = (type) => parts.find((item) => item.type === type).value;
    return { y: Number(get("year")), m: Number(get("month")), d: Number(get("day")), wd: get("weekday") };
  }
  function ymdKey(parts) {
    return `${parts.y}-${String(parts.m).padStart(2, "0")}-${String(parts.d).padStart(2, "0")}`;
  }
  function chipDay(parts) {
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(parts.y, parts.m - 1, parts.d)),
    );
  }
  function when(date) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }
  function clock(date) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }
  function stripeReady() {
    const link = bookingConfig().stripePaymentLink;
    return Boolean(link && /^https:\/\/.+/i.test(link));
  }

  const today = nyParts(new Date());
  const tomorrow = nyParts(new Date(zoned(today.y, today.m, today.d, 12, 0).getTime() + 24 * 3600000));
  const days = Array.from({ length: 10 }, (_, index) => {
    const instant = new Date(zoned(tomorrow.y, tomorrow.m, tomorrow.d, 12, 0).getTime() + index * 24 * 3600000);
    const parts = nyParts(instant);
    return { key: ymdKey(parts), parts, sunday: parts.wd === "Sun" };
  });
  const state = { day: days[0].key, slot: null, request: null };
  let shown = quoteLow();

  function slotsFor(day) {
    if (!day || day.sunday) return [];
    const now = Date.now();
    return HOURS.map((hour) => zoned(day.parts.y, day.parts.m, day.parts.d, hour, 0)).filter(
      (slot) => slot.getTime() > now + 2 * 3600000,
    );
  }
  function currentDay() {
    return days.find((day) => day.key === state.day) || days[0];
  }
  function roomSummary() {
    return SERVICES.filter((service) => qty[service.slug] > 0)
      .map((service) => `${qty[service.slug]} ${service.name.toLowerCase()}${qty[service.slug] > 1 ? "s" : ""}`)
      .join(", ");
  }
  function field(name) {
    const node = document.querySelector(`#book-demo [name="${name}"]`);
    return node ? String(node.value || "").trim() : "";
  }
  function smsOptIn() {
    const node = document.querySelector('#book-demo [name="sms"]');
    return Boolean(node && node.checked);
  }

  function paintTotals() {
    const next = quoteLow();
    const amount = next > 0 ? money(next) : "$0.00";
    const phrase = next > 0 ? starting(next) : "$0.00";
    document.querySelectorAll(".totalRow [data-total], .demoTotal [data-total]").forEach((node) => {
      node.textContent = amount;
    });
    document.querySelectorAll(".sticky [data-total]").forEach((node) => {
      node.textContent = phrase;
    });
    const go = document.getElementById("go-label");
    if (go) {
      const picked = state.slot ? when(new Date(state.slot)) : "an appointment";
      go.innerHTML = `<span>Book ${picked}</span><span>${next > 0 ? phrase : "Add a room"}</span>`;
    }
  }
  function paintCounts() {
    SERVICES.forEach((service) => {
      document.querySelectorAll(`[data-count="${service.slug}"]`).forEach((node) => {
        node.textContent = String(qty[service.slug]);
      });
      document.querySelectorAll(`[data-room="${service.slug}"]`).forEach((node) => {
        node.classList.toggle("isOn", qty[service.slug] > 0);
      });
    });
    const lines = document.getElementById("demo-lines");
    if (lines) {
      const chosen = SERVICES.filter((service) => qty[service.slug] > 0);
      lines.innerHTML = chosen.length
        ? chosen
            .map((service) => {
              const low = qty[service.slug] * service.low;
              return `<li><span>${qty[service.slug]} × ${service.name}</span><span>${starting(low)}</span></li>`;
            })
            .join("")
        : "<li><span>No rooms yet</span><span>$0.00</span></li>";
    }
    paintTotals();
  }

  function buildDays() {
    document.querySelectorAll("[data-days]").forEach((box) => {
      box.replaceChildren();
      days.forEach((day) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.day = day.key;
        button.textContent = chipDay(day.parts);
        button.setAttribute("aria-pressed", String(day.key === state.day));
        box.appendChild(button);
      });
    });
  }
  function paintPressed() {
    document.querySelectorAll("[data-day]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.day === state.day));
    });
    document.querySelectorAll("[data-slot]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.slot === state.slot));
    });
  }
  function buildTimes() {
    const day = currentDay();
    const slots = slotsFor(day);
    if (!slots.some((slot) => slot.toISOString() === state.slot)) {
      state.slot = slots[0] ? slots[0].toISOString() : null;
    }
    const note = day.sunday
      ? "Sunday is off. Appointment times run Monday through Saturday."
      : slots.length
        ? "Times are shown in New York. Andrea-Paige confirms the visit after she receives your request."
        : "Those times have already passed. Pick another day.";
    document.querySelectorAll("[data-slot-note]").forEach((node) => {
      node.textContent = note;
    });
    document.querySelectorAll("[data-times]").forEach((box) => {
      box.replaceChildren();
      slots.forEach((slot) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.slot = slot.toISOString();
        button.textContent = clock(slot);
        button.setAttribute("aria-pressed", String(button.dataset.slot === state.slot));
        box.appendChild(button);
      });
    });
    paintPressed();
    paintTotals();
  }

  function bookingSummary(details) {
    const lines = [
      `${bookingConfig().businessName} booking request`,
      `Name: ${details.name}`,
      `Phone: ${details.phone}`,
      `Address: ${details.address}`,
      `When: ${details.when}`,
      `Rooms: ${details.rooms}`,
      `Estimate: ${details.estimate}`,
      `Notes: ${details.notes || "None"}`,
      `SMS updates: ${details.sms ? "Yes, customer opted in" : "No"}`,
      `Deposit: ${bookingConfig().depositLabel} holds the slot.`,
    ];
    return lines.join("\n");
  }
  function mailtoHref(summary) {
    const config = bookingConfig();
    const subject = encodeURIComponent(`Booking request · ${config.businessName}`);
    const body = encodeURIComponent(summary);
    return `mailto:${config.email}?subject=${subject}&body=${body}`;
  }
  function smsHref(summary) {
    return `sms:${bookingConfig().smsPhone}?&body=${encodeURIComponent(summary)}`;
  }
  function setNote(text) {
    const note = document.querySelector("#demo-form [data-slot-note]");
    if (note) note.textContent = text;
  }
  function paintDeposit() {
    const box = document.getElementById("deposit-step");
    if (!box) return;
    const config = bookingConfig();
    if (stripeReady()) {
      box.innerHTML = `<p>A ${config.depositLabel} deposit holds this slot. Pay the deposit with the card checkout link, then Andrea-Paige confirms the visit.</p>
        <p><a class="demoHold depositPay" href="${config.stripePaymentLink}" rel="noopener noreferrer">Pay the ${config.depositLabel} deposit</a></p>`;
      return;
    }
    box.innerHTML = `<p>A ${config.depositLabel} deposit holds this slot. Pay the deposit by Venmo to <a href="${config.venmoUrl}" rel="noopener noreferrer">${config.venmoHandle}</a>.</p>
      <p><a class="demoHold depositPay" href="${config.venmoUrl}" rel="noopener noreferrer">Pay ${config.depositLabel} on Venmo</a></p>
      <p class="demoFine">Card checkout is not connected on this site yet. After the visit, the balance can be paid by Venmo, cash, check, or ACH.</p>`;
  }
  function paintPayCopy() {
    const config = bookingConfig();
    document.querySelectorAll("[data-pay-copy]").forEach((node) => {
      node.textContent = stripeReady()
        ? `A ${config.depositLabel} deposit holds the slot. Card checkout is available for the deposit. The balance can be paid by card, Venmo, cash, check, or ACH.`
        : `A ${config.depositLabel} deposit holds the slot and is paid by Venmo ${config.venmoHandle}. The balance after the visit can be paid by Venmo, cash, check, or ACH.`;
    });
  }

  function collectRequest() {
    const name = field("name");
    const phone = field("phone");
    const address = field("address");
    const notes = field("notes");
    if (quoteLow() <= 0) {
      setNote("Add at least one room first.");
      return null;
    }
    if (!state.slot) {
      setNote("Pick a time first.");
      return null;
    }
    if (!name || !phone || !address) {
      setNote("Add your name, phone, and service address.");
      return null;
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setNote("Enter a phone number with at least 10 digits.");
      return null;
    }
    return {
      name,
      phone,
      address,
      notes,
      sms: smsOptIn(),
      when: when(new Date(state.slot)),
      rooms: roomSummary(),
      estimate: starting(quoteLow()),
    };
  }

  const dialog = document.getElementById("book-demo");
  const form = document.getElementById("demo-form");
  const done = document.getElementById("demo-done");
  const signin = document.getElementById("signin-panel");

  function showPanel(mode) {
    if (!dialog || typeof dialog.showModal !== "function") return;
    if (form) form.hidden = mode !== "book";
    if (done) done.hidden = true;
    if (signin) signin.hidden = mode !== "signin";
    const title = document.getElementById("demo-title");
    const lead = document.getElementById("demo-lead");
    if (mode === "signin") {
      if (title) title.textContent = "Book without an account";
      if (lead) {
        lead.textContent =
          "Google sign-in is not connected on this site. No Google account data is collected. Request a visit with your name, phone, and address.";
      }
    } else {
      if (title) title.textContent = "Request this visit";
      if (lead) {
        lead.textContent =
          "Send the rooms, estimate, time, and your contact details to Andrea-Paige. A $40 deposit holds the slot after she receives the request.";
      }
    }
    dialog.showModal();
  }

  function showConfirmation(details) {
    const summary = bookingSummary(details);
    state.request = { details, summary, mailto: mailtoHref(summary), sms: smsHref(summary) };
    const summaryNode = document.getElementById("demo-summary");
    if (summaryNode) {
      summaryNode.textContent = `${details.when} · ${details.estimate}. ${details.rooms}. ${details.name}, ${details.phone}, ${details.address}.`;
    }
    const mail = document.getElementById("confirm-email");
    const text = document.getElementById("confirm-text");
    if (mail) mail.setAttribute("href", state.request.mailto);
    if (text) text.setAttribute("href", state.request.sms);
    paintDeposit();
    if (form) form.hidden = true;
    if (signin) signin.hidden = true;
    if (done) done.hidden = false;
  }

  document.addEventListener("click", (event) => {
    const preset = event.target.closest("[data-preset]");
    if (preset && PRESETS[preset.dataset.preset]) {
      Object.assign(qty, PRESETS[preset.dataset.preset]);
      paintCounts();
      return;
    }
    const step = event.target.closest("[data-step]");
    if (step) {
      const service = SERVICES.find((item) => item.slug === step.dataset.step);
      if (!service) return;
      const next = qty[service.slug] + Number(step.dataset.dir || 0);
      qty[service.slug] = Math.max(0, Math.min(service.max, next));
      paintCounts();
      return;
    }
    const day = event.target.closest("[data-day]");
    if (day) {
      state.day = day.dataset.day;
      state.slot = null;
      buildTimes();
      return;
    }
    const slot = event.target.closest("[data-slot]");
    if (slot) {
      state.slot = slot.dataset.slot;
      paintPressed();
      paintTotals();
      return;
    }
    const open = event.target.closest("[data-demo]");
    if (open) {
      event.preventDefault();
      showPanel(open.dataset.demo || "book");
    }
  });

  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const details = collectRequest();
      if (!details) return;
      const summary = bookingSummary(details);
      showConfirmation(details);
      window.location.href = mailtoHref(summary);
    });
  }

  const copyBtn = document.getElementById("confirm-copy");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      if (!state.request) return;
      try {
        await navigator.clipboard.writeText(state.request.summary);
        copyBtn.textContent = "Summary copied";
      } catch (error) {
        copyBtn.textContent = "Copy failed. Use email or text.";
      }
    });
  }

  if (dialog) {
    dialog.addEventListener("click", (event) => {
      if (event.target.closest("[data-close]")) dialog.close();
      const bookInstead = event.target.closest("[data-book-instead]");
      if (bookInstead) showPanel("book");
    });
    dialog.addEventListener("close", () => {
      if (form) form.hidden = false;
      if (done) done.hidden = true;
      if (signin) signin.hidden = true;
      if (copyBtn) copyBtn.textContent = "Copy summary";
    });
  }

  const sticky = document.querySelector("[data-sticky]");
  if (sticky) {
    const onScroll = () => sticky.classList.toggle("stickyOn", window.scrollY > 420);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  document.querySelectorAll(".reveal").forEach((node) => {
    if (reduce || !("IntersectionObserver" in window)) return;
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92 && rect.bottom > 24) {
      node.classList.add("in");
      return;
    }
    node.classList.add("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          node.classList.add("in");
          observer.disconnect();
        });
      },
      { threshold: 0.12 },
    );
    observer.observe(node);
  });
  window.setTimeout(() => {
    document.querySelectorAll(".reveal.pending:not(.in)").forEach((node) => node.classList.add("in"));
  }, 1600);

  document.querySelectorAll("[data-carousel]").forEach((carousel) => {
    const track = carousel.querySelector(".track");
    const cards = track ? [...track.children] : [];
    const dots = carousel.querySelectorAll(".dots button");
    let index = 0;
    let paused = false;
    const go = (next) => {
      if (!cards.length || !track) return;
      index = (next + cards.length) % cards.length;
      const card = cards[index];
      const left = card.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft;
      track.scrollTo({ left, behavior: reduce ? "auto" : "smooth" });
      dots.forEach((dot, dotIndex) => {
        if (dotIndex === index) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
    };
    carousel.addEventListener("click", (event) => {
      const dot = event.target.closest("[data-dot]");
      if (dot && carousel.contains(dot)) {
        go(Number(dot.dataset.dot));
        return;
      }
      const button = event.target.closest("[data-move]");
      if (!button || !carousel.contains(button)) return;
      go(index + Number(button.dataset.move));
    });
    carousel.addEventListener("mouseenter", () => {
      paused = true;
    });
    carousel.addEventListener("mouseleave", () => {
      paused = false;
    });
    carousel.addEventListener("focusin", () => {
      paused = true;
    });
    carousel.addEventListener("focusout", () => {
      paused = false;
    });
    if (!reduce && cards.length > 1) {
      window.setInterval(() => {
        if (!paused) go(index + 1);
      }, 5600);
    }
  });

  paintPayCopy();
  buildDays();
  buildTimes();
  paintCounts();
})();
