(function () {
  const CONFIG_DEFAULTS = {
    businessName: "Keep It Pushin Cleaning Services LLC",
    ownerName: "Andrea-Paige Lewis",
    email: "KeepItPushinCleaningServices@gmail.com",
    smsPhone: "+19179958329",
    smsPhoneDisplay: "(917) 995-8329",
    venmoHandle: "@KeepItPushinCleaning",
    venmoUrl: "https://venmo.com/u/KeepItPushinCleaning",
    depositAmount: 40,
    depositLabel: "$40",
    stripePaymentLink: "",
    supabaseUrl: "",
    supabasePublishableKey: "",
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
  const MAX_PHOTOS = 6;
  const MAX_EDGE = 1600;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const qty = {};
  const photos = {};
  SERVICES.forEach((service) => {
    const node = document.querySelector(`[data-count="${service.slug}"]`);
    qty[service.slug] = Math.max(0, Math.min(service.max, Number(node && node.textContent) || 0));
  });

  function money(cents) {
    return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  }
  function dollars(amount) {
    return Number(amount || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
  }
  function travelFeeCopy() {
    return "Plus a location fee based on your area, confirmed by Keep It Pushin before your visit.";
  }
  function depositDue() {
    return bookingConfig().depositAmount;
  }
  function quoteLow() {
    return SERVICES.reduce((sum, service) => sum + qty[service.slug] * service.low, 0);
  }
  function estimateCents() {
    return quoteLow();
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
  function photosRequired() {
    return Boolean(document.querySelector("[data-photo-root]"));
  }
  function supabaseReady() {
    const config = bookingConfig();
    const key = String(config.supabasePublishableKey || "");
    return Boolean(
      config.supabaseUrl &&
        /^https:\/\/.+\.supabase\.co$/i.test(config.supabaseUrl) &&
        key &&
        !/YOUR_|PLACEHOLDER|paste/i.test(key) &&
        key.length > 20 &&
        window.supabase &&
        typeof window.supabase.createClient === "function",
    );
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
  let supabaseClient = null;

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
  function roomSlots() {
    const slots = [];
    SERVICES.forEach((service) => {
      for (let index = 1; index <= qty[service.slug]; index += 1) {
        const key = qty[service.slug] > 1 ? `${service.slug}-${index}` : service.slug;
        const label = qty[service.slug] > 1 ? `${service.name} ${index}` : service.name;
        slots.push({ key, label, slug: service.slug, name: service.name });
      }
    });
    return slots;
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
    const next = estimateCents();
    const amount = next > 0 ? money(next) : "$0.00";
    const phrase = next > 0 ? starting(next) : "$0.00";
    document.querySelectorAll(".totalRow [data-total], .demoTotal [data-total]").forEach((node) => {
      node.textContent = amount;
    });
    document.querySelectorAll(".sticky [data-total]").forEach((node) => {
      node.textContent = phrase;
    });
    document.querySelectorAll("[data-location-fee]").forEach((node) => {
      node.textContent = travelFeeCopy();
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
    prunePhotos();
    renderPhotoSlots();
    paintTotals();
  }

  function prunePhotos() {
    const keep = new Set(roomSlots().map((slot) => slot.key));
    Object.keys(photos).forEach((key) => {
      if (keep.has(key)) return;
      (photos[key] || []).forEach((photo) => URL.revokeObjectURL(photo.url));
      delete photos[key];
    });
  }

  function renderPhotoSlots() {
    const root = document.querySelector("[data-photo-root]");
    if (!root) return;
    const slots = roomSlots();
    if (!slots.length) {
      root.innerHTML = `<p class="photoHint">Add a room, then add at least one photo of each room.</p>`;
      return;
    }
    root.innerHTML = slots
      .map((slot) => {
        const list = photos[slot.key] || [];
        const thumbs = list
          .map(
            (photo, index) => `<li class="photoThumb">
              <img src="${photo.url}" alt="${slot.label} photo ${index + 1}">
              <button type="button" data-remove-photo="${slot.key}" data-photo-index="${index}" aria-label="Remove ${slot.label} photo ${index + 1}">Remove</button>
            </li>`,
          )
          .join("");
        return `<article class="photoCard" data-photo-room="${slot.key}">
          <div class="photoHead">
            <strong>${slot.label}</strong>
            <span>${list.length} of ${MAX_PHOTOS} photos</span>
          </div>
          <label class="photoAdd">
            Add photos
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" multiple data-photo-input="${slot.key}">
          </label>
          <p class="photoHint">Camera or photo library. JPG, PNG, HEIC, or WebP. Up to 6 photos.</p>
          <ul class="photoThumbs">${thumbs}</ul>
        </article>`;
      })
      .join("");
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("decode"));
      };
      image.src = url;
    });
  }

  async function compressPhoto(file) {
    const image = await loadImage(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
    const width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
    const height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) throw new Error("compress");
    return blob;
  }

  async function addPhotos(roomKey, fileList) {
    const incoming = Array.from(fileList || []);
    if (!photos[roomKey]) photos[roomKey] = [];
    const room = roomSlots().find((slot) => slot.key === roomKey);
    for (const file of incoming) {
      if (photos[roomKey].length >= MAX_PHOTOS) {
        setNote(`You can add up to ${MAX_PHOTOS} photos for ${room ? room.label : "each room"}.`);
        break;
      }
      const type = (file.type || "").toLowerCase();
      const name = (file.name || "").toLowerCase();
      const allowed =
        /image\/(jpeg|png|webp|heic|heif)/.test(type) || /\.(jpe?g|png|webp|heic|heif)$/.test(name);
      if (!allowed) {
        setNote("Please choose a JPG, PNG, HEIC, or WebP photo.");
        continue;
      }
      try {
        const blob = await compressPhoto(file);
        photos[roomKey].push({
          blob,
          url: URL.createObjectURL(blob),
          name: `photo-${photos[roomKey].length + 1}.jpg`,
        });
      } catch (error) {
        setNote("That photo could not be prepared. Try another JPG, PNG, or WebP photo.");
      }
    }
    renderPhotoSlots();
  }

  function missingPhotoRooms() {
    return roomSlots().filter((slot) => !(photos[slot.key] && photos[slot.key].length));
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
    const config = bookingConfig();
    const lines = [
      `${config.businessName} booking request`,
      `Booking reference: ${details.bookingId}`,
      `Name: ${details.name}`,
      `Phone: ${details.phone}`,
      `Email: ${details.email || "None"}`,
      `Address: ${details.address}`,
      `When: ${details.when}`,
      `Rooms: ${details.rooms}`,
      `Estimate: ${details.estimate}`,
      travelFeeCopy(),
      `Notes: ${details.notes || "None"}`,
      `SMS updates: ${details.sms ? "Yes, customer opted in" : "No"}`,
      `Deposit due to book: ${dollars(depositDue())}.`,
      `Photos: ${details.photoNote}`,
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
    const photoNote = document.querySelector("[data-photo-note]");
    if (photoNote) photoNote.textContent = text;
  }
  function paintDeposit() {
    const box = document.getElementById("deposit-step");
    if (!box) return;
    const config = bookingConfig();
    const due = dollars(depositDue());
    const stripe = stripeReady()
      ? `<p><a class="demoHold depositPay" href="${config.stripePaymentLink}" rel="noopener noreferrer">Pay ${due} by card</a></p>`
      : "";
    box.innerHTML = `<p>To book, pay a ${config.depositLabel} deposit. The amount due now is ${due}. You can pay by Venmo${stripeReady() ? " or card" : ""}.</p>
      <p>${travelFeeCopy()}</p>
      ${stripe}
      <p><a class="demoHold depositPay" href="${config.venmoUrl}" rel="noopener noreferrer">Pay ${due} on Venmo</a></p>
      <p class="demoFine">On arrival, Andrea-Paige evaluates the home and sets the final price. The remaining balance, the final cleaning price plus the location fee, minus the $40 deposit, is due before work starts.</p>`;
  }
  function paintPayCopy() {
    const config = bookingConfig();
    const due = dollars(depositDue());
    document.querySelectorAll("[data-pay-copy]").forEach((node) => {
      node.textContent = stripeReady()
        ? `Pay a ${config.depositLabel} deposit to book. Card and Venmo are both available. The amount due now is ${due}. ${travelFeeCopy()} After the in-person evaluation, the remaining balance is due before work starts.`
        : `Pay a ${config.depositLabel} deposit to book, by Venmo ${config.venmoHandle}. The amount due now is ${due}. ${travelFeeCopy()} After the in-person evaluation, the remaining balance is due before work starts.`;
    });
  }

  function collectRequest() {
    const trap = document.querySelector('#book-demo [name="company_website"], #demo-form [name="company_website"]');
    if (trap && trap.value) return null;
    const name = field("name");
    const phone = field("phone");
    const email = field("email");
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
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setNote("Enter an email address, or leave email blank.");
      return null;
    }
    if (photosRequired()) {
      const missing = missingPhotoRooms();
      if (missing.length) {
        setNote(`Please add at least one photo of ${missing.map((slot) => slot.label).join(", ")} so Andrea-Paige can see the work.`);
        const card = document.querySelector(`[data-photo-room="${missing[0].key}"]`);
        if (card) card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
        return null;
      }
    }
    return {
      name,
      phone,
      email,
      address,
      notes,
      sms: smsOptIn(),
      when: when(new Date(state.slot)),
      preferredTime: state.slot,
      rooms: roomSummary(),
      roomSlots: roomSlots(),
      estimate: starting(estimateCents()),
    };
  }

  function getClient() {
    if (!supabaseReady()) return null;
    if (!supabaseClient) {
      const config = bookingConfig();
      supabaseClient = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    return supabaseClient;
  }

  async function saveBooking(details) {
    const bookingId = crypto.randomUUID();
    details.bookingId = bookingId;
    const fallback =
      "Please text the room photos to (917) 995-8329 with your booking summary. Your booking request can still be sent.";
    if (!photosRequired()) {
      details.photoNote = "Photos can be added on the booking page or texted with this summary.";
      details.uploadOk = false;
    }

    const client = getClient();
    if (!client) {
      details.photoNote = fallback;
      details.uploadOk = false;
      details.fallback = true;
      return details;
    }
    try {
      const rooms = details.roomSlots.map((slot) => ({
        key: slot.key,
        name: slot.label,
        photos: (photos[slot.key] || []).length,
      }));
      const inserted = await client.from("booking_requests").insert({
        id: bookingId,
        name: details.name,
        phone: details.phone,
        email: details.email || null,
        address: details.address,
        preferred_time: details.preferredTime,
        rooms,
        estimate: details.estimate,
        notes: details.notes || null,
        sms_opt_in: details.sms,
        status: "new",
      });
      if (inserted.error) throw inserted.error;
      if (photosRequired()) {
        for (const slot of details.roomSlots) {
          const list = photos[slot.key] || [];
          for (let index = 0; index < list.length; index += 1) {
            const path = `${bookingId}/${slot.key}/photo-${index + 1}.jpg`;
            const uploaded = await client.storage.from("room-photos").upload(path, list[index].blob, {
              contentType: "image/jpeg",
              upsert: false,
            });
            if (uploaded.error) throw uploaded.error;
          }
        }
        details.photoNote = "Room photos were uploaded with this request.";
        details.uploadOk = true;
      } else {
        details.photoNote = "Photos can be added on the booking page or texted with this summary.";
        details.uploadOk = false;
      }
      return details;
    } catch (error) {
      details.photoNote = fallback;
      details.uploadOk = false;
      details.fallback = true;
      return details;
    }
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
          "Send the rooms, photos, estimate, time, and your contact details to Andrea-Paige. Pay the $40 deposit to book. The online number is a starting estimate. Plus a location fee based on your area, confirmed by Keep It Pushin before your visit.";
      }
    }
    dialog.showModal();
  }

  function showConfirmation(details) {
    const summary = bookingSummary(details);
    state.request = { details, summary, mailto: mailtoHref(summary), sms: smsHref(summary) };
    const summaryNode = document.getElementById("demo-summary");
    if (summaryNode) {
      summaryNode.textContent = `${details.when} · ${details.estimate}. ${details.rooms}. ${details.name}, ${details.phone}, ${details.address}. Booking reference ${details.bookingId}.`;
    }
    const photoStatus = document.getElementById("photo-status");
    if (photoStatus) {
      photoStatus.hidden = !details.fallback;
      photoStatus.textContent = details.fallback
        ? "Please text the room photos to (917) 995-8329 with your booking summary."
        : "";
    }
    const mail = document.getElementById("confirm-email");
    const text = document.getElementById("confirm-text");
    if (mail) mail.setAttribute("href", state.request.mailto);
    if (text) text.setAttribute("href", state.request.sms);
    paintDeposit();
    if (form) form.hidden = true;
    if (signin) signin.hidden = true;
    if (done) done.hidden = false;
    revealConfirmation();
  }

  function revealConfirmation() {
    const heading = document.getElementById("demo-done-title") || (done && done.querySelector("h2"));
    const scrollToHeading = () => {
      if (dialog) dialog.scrollTop = 0;
      window.scrollTo(0, 0);
      if (heading) heading.scrollIntoView({ block: "start", inline: "nearest" });
      if (dialog) dialog.scrollTop = 0;
    };
    scrollToHeading();
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
    window.requestAnimationFrame(scrollToHeading);
    window.setTimeout(scrollToHeading, 0);
    window.setTimeout(scrollToHeading, 50);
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
    const remove = event.target.closest("[data-remove-photo]");
    if (remove) {
      const key = remove.dataset.removePhoto;
      const index = Number(remove.dataset.photoIndex);
      const list = photos[key] || [];
      if (list[index]) URL.revokeObjectURL(list[index].url);
      list.splice(index, 1);
      photos[key] = list;
      renderPhotoSlots();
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

  document.addEventListener("change", (event) => {
    const input = event.target.closest("[data-photo-input]");
    if (!input) return;
    addPhotos(input.dataset.photoInput, input.files);
    input.value = "";
  });

  if (form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const details = collectRequest();
      if (!details) return;
      const hold = document.getElementById("demo-hold");
      if (hold) {
        hold.disabled = true;
        hold.textContent = "Sending request";
      }
      const saved = await saveBooking(details);
      const summary = bookingSummary(saved);
      showConfirmation(saved);
      if (hold) {
        hold.disabled = false;
        hold.textContent = "Send booking request";
      }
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
