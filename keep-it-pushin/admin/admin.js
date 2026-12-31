(function () {
  const IDLE_MS = 30 * 60 * 1000;
  const STATUSES = [
    ["new", "New"],
    ["deposit_paid", "Deposit paid"],
    ["evaluated", "Evaluated"],
    ["balance_paid", "Balance paid"],
    ["completed", "Completed"],
    ["cancelled", "Cancelled"],
    ["no_show", "No-show"],
  ];
  const METHODS = ["stripe", "venmo", "cash", "check", "ach"];
  const KINDS = {
    deposit: "Deposit",
    location_fee: "Location fee",
    balance: "Balance",
  };
  const FEE_COPY = "Plus a location fee based on your area, confirmed by Keep It Pushin before your visit.";
  const config = Object.assign(
    {
      businessName: "Keep It Pushin Cleaning Services LLC",
      ownerName: "Andrea-Paige Lewis",
      adminEmail: "KeepItPushinCleaningServices@gmail.com",
      supabaseUrl: "",
      supabasePublishableKey: "",
      depositAmount: 40,
      locationFee: null,
    },
    window.KIP_BOOKING || {},
  );

  const boot = document.getElementById("boot");
  const login = document.getElementById("login");
  const app = document.getElementById("app");
  const view = document.getElementById("view");
  const title = document.getElementById("view-title");
  const loginNote = document.getElementById("login-note");
  const state = {
    view: "dashboard",
    bookings: [],
    payments: [],
    receipts: [],
    selectedId: null,
    clientKey: null,
    filters: { status: "", from: "", to: "", q: "" },
    photos: [],
  };
  let client = null;
  let idleTimer = null;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function money(value) {
    return Number(value || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
  }
  function statusLabel(status) {
    const found = STATUSES.find((item) => item[0] === status);
    return found ? found[1] : status;
  }
  function statusPill(status) {
    return `<span class="pill pill-${escapeHtml(status || "new")}">${escapeHtml(statusLabel(status))}</span>`;
  }
  function methodLabel(method) {
    const value = String(method || "").toLowerCase();
    if (value === "ach") return "ACH";
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
  }
  function kindLabel(kind) {
    return KINDS[kind] || methodLabel(kind);
  }
  function formatPhone(value) {
    const digits = String(value || "").replace(/\D/g, "");
    const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
    if (local.length === 10) return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
    return value || "";
  }
  function nyDate(value) {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(date);
  }
  function formatDay(value) {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      const [year, month, day] = String(value).split("-").map(Number);
      return new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(year, month - 1, day, 12)));
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/New_York",
    }).format(date);
  }
  function formatWhen(value) {
    if (!value) return "No time set";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return formatDay(value);
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const time = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
    }).format(date);
    return `${formatDay(value)} · ${time}`;
  }
  function monthKey(value) {
    return nyDate(value).slice(0, 7);
  }
  function yearKey(value) {
    return nyDate(value).slice(0, 4);
  }
  function monthLabel(value) {
    if (!/^\d{4}-\d{2}$/.test(value)) return value;
    const [year, month] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(year, month - 1, 1, 12)),
    );
  }
  function emptyState(titleText, body) {
    return `<div class="empty"><strong>${escapeHtml(titleText)}</strong><p>${escapeHtml(body)}</p></div>`;
  }
  function adminEmail() {
    return String(config.adminEmail || config.email || "").toLowerCase();
  }
  function configReady() {
    const key = String(config.supabasePublishableKey || "");
    return Boolean(config.supabaseUrl && key && !/YOUR_|PLACEHOLDER/i.test(key) && key.length > 20 && window.supabase);
  }
  function showLogin(message) {
    boot.hidden = true;
    app.hidden = true;
    login.hidden = false;
    const tour = document.getElementById("tour");
    const help = document.getElementById("help-panel");
    if (tour) tour.hidden = true;
    if (help) help.hidden = true;
    document.body.classList.remove("tourOpen");
    if (message) loginNote.textContent = message;
  }
  function showApp() {
    boot.hidden = true;
    login.hidden = true;
    app.hidden = false;
  }
  function touch() {
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(async () => {
      if (client) await client.auth.signOut();
      showLogin("Signed out after 30 minutes of inactivity.");
    }, IDLE_MS);
  }
  ["click", "keydown", "touchstart"].forEach((name) => {
    document.addEventListener(name, () => {
      if (!app.hidden) touch();
    });
  });

  function paymentsFor(bookingId) {
    return state.payments.filter((payment) => payment.booking_id === bookingId);
  }
  function paidTotal(bookingId) {
    return paymentsFor(bookingId).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  }
  function balanceDue(booking) {
    const finalTotal = Number(booking.final_total || 0);
    const fee = Number(booking.location_fee || 0);
    if (!booking.final_total && booking.final_total !== 0) return null;
    return Math.max(0, finalTotal + fee - paidTotal(booking.id));
  }
  function bookingById(id) {
    return state.bookings.find((booking) => booking.id === id);
  }

  async function loadAll() {
    const [bookings, payments, receipts] = await Promise.all([
      client.from("booking_requests").select("*").order("created_at", { ascending: false }),
      client.from("payments").select("*").order("paid_on", { ascending: false }),
      client.from("receipts").select("*").order("issued_on", { ascending: false }),
    ]);
    if (bookings.error || payments.error || receipts.error) {
      throw bookings.error || payments.error || receipts.error;
    }
    state.bookings = bookings.data || [];
    state.payments = payments.data || [];
    state.receipts = receipts.data || [];
  }

  function setView(name) {
    state.view = name;
    document.querySelectorAll(".tabs button").forEach((button) => {
      if (button.dataset.view === name) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    const labels = { dashboard: "Dashboard", bookings: "Bookings", records: "Records", clients: "Clients", detail: "Booking", receipt: "Receipt" };
    title.textContent = labels[name] || "Admin";
    window.scrollTo(0, 0);
    render();
  }

  function render() {
    if (state.view === "dashboard") renderDashboard();
    else if (state.view === "bookings") renderBookings();
    else if (state.view === "detail") renderDetail();
    else if (state.view === "records") renderRecords();
    else if (state.view === "clients") renderClients();
    else if (state.view === "receipt") renderReceiptView();
  }

  function renderDashboard() {
    const month = monthKey(new Date().toISOString());
    const monthBookings = state.bookings.filter((booking) => monthKey(booking.created_at) === month);
    const monthPayments = state.payments.filter((payment) => monthKey(payment.paid_on) === month);
    const revenue = monthPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const deposits = monthPayments.filter((payment) => payment.kind === "deposit").reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const owed = state.bookings.reduce((sum, booking) => sum + (balanceDue(booking) || 0), 0);
    const upcoming = state.bookings
      .filter((booking) => booking.preferred_time && new Date(booking.preferred_time).getTime() >= Date.now() && !["cancelled", "no_show", "completed"].includes(booking.status))
      .sort((a, b) => String(a.preferred_time).localeCompare(String(b.preferred_time)))
      .slice(0, 6);
    view.innerHTML = `
      <div class="cards" data-tour="dashboard">
        <article class="card"><span>Bookings this month</span><strong>${monthBookings.length}</strong></article>
        <article class="card"><span>Revenue collected</span><strong>${money(revenue)}</strong></article>
        <article class="card"><span>Deposits</span><strong>${money(deposits)}</strong></article>
        <article class="card"><span>Balances owed</span><strong>${money(owed)}</strong></article>
      </div>
      <section class="panel">
        <div class="panelHead"><h2>Upcoming visits</h2></div>
        <div class="list">${upcoming.length ? upcoming.map(bookingButton).join("") : emptyState("No upcoming visits", "New bookings appear here after a client picks a time.")}</div>
      </section>`;
  }

  function bookingButton(booking) {
    return `<button type="button" class="rowbtn" data-open="${escapeHtml(booking.id)}">
      <span class="visitTop"><strong>${escapeHtml(booking.name)}</strong>${statusPill(booking.status)}</span>
      <span class="meta">${escapeHtml(formatWhen(booking.preferred_time))}</span>
      <span class="meta">${escapeHtml(formatPhone(booking.phone))}</span>
    </button>`;
  }

  function filteredBookings() {
    const q = state.filters.q.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return state.bookings.filter((booking) => {
      if (state.filters.status && booking.status !== state.filters.status) return false;
      const day = nyDate(booking.preferred_time || booking.created_at);
      if (state.filters.from && day < state.filters.from) return false;
      if (state.filters.to && day > state.filters.to) return false;
      const haystack = `${booking.name} ${booking.phone} ${formatPhone(booking.phone)}`.toLowerCase();
      if (q && !haystack.includes(q) && !(digits && String(booking.phone || "").replace(/\D/g, "").includes(digits))) return false;
      return true;
    });
  }

  function renderBookings() {
    const rows = filteredBookings();
    view.innerHTML = `
      <section class="panel filters">
        <label>Search name or phone <input id="filter-q" value="${escapeHtml(state.filters.q)}"></label>
        <label>Status
          <select id="filter-status">
            <option value="">All statuses</option>
            ${STATUSES.map(([value, label]) => `<option value="${value}" ${state.filters.status === value ? "selected" : ""}>${label}</option>`).join("")}
          </select>
        </label>
        <label>From <input id="filter-from" type="date" value="${escapeHtml(state.filters.from)}"></label>
        <label>To <input id="filter-to" type="date" value="${escapeHtml(state.filters.to)}"></label>
      </section>
      <div class="list" data-tour="bookings">${rows.length ? rows.map(bookingButton).join("") : emptyState("No bookings match", "Try another name, phone number, status, or date range.")}</div>`;
  }

  function roomEntries(booking) {
    const rooms = Array.isArray(booking.rooms) ? booking.rooms : [];
    if (rooms.length) return rooms;
    return [];
  }

  async function loadPhotos(booking) {
    state.photos = [];
    const rooms = roomEntries(booking);
    for (const room of rooms) {
      const folder = `${booking.id}/${room.key || room.slug || ""}`;
      const listed = await client.storage.from("room-photos").list(folder, { limit: 20 });
      if (listed.error || !listed.data) continue;
      for (const file of listed.data) {
        if (!file.name) continue;
        const path = `${folder}/${file.name}`;
        try {
          const signed = await client.storage.from("room-photos").createSignedUrl(path, 3600);
          if (signed.data && signed.data.signedUrl) {
            state.photos.push({ room: room.name || room.key, url: signed.data.signedUrl });
          }
        } catch (error) {
          // A photo that cannot be signed stays hidden. The booking itself still opens.
        }
      }
    }
  }

  async function renderDetail() {
    const booking = bookingById(state.selectedId);
    if (!booking) {
      view.innerHTML = emptyState("Booking not found", "Go back to the bookings list and open another visit.");
      return;
    }
    view.innerHTML = "<p class='muted'>Loading booking…</p>";
    try {
      await loadPhotos(booking);
    } catch (error) {
      state.photos = [];
    }
    const due = balanceDue(booking);
    const rooms = roomEntries(booking);
    const prices = booking.room_prices || {};
    const feeValue = booking.location_fee == null ? "" : booking.location_fee;
    view.innerHTML = `
      <button type="button" class="ghost" data-view="bookings">Back to bookings</button>
      <section class="panel">
        <div class="clientHead">
          <div>
            <h2>${escapeHtml(booking.name)}</h2>
            <p class="meta">${escapeHtml(formatPhone(booking.phone))}${booking.email ? " · " + escapeHtml(booking.email) : ""}</p>
          </div>
          ${statusPill(booking.status)}
        </div>
        <p>${escapeHtml(booking.address)}</p>
        <p class="meta">${escapeHtml(formatWhen(booking.preferred_time))}</p>
        <p>Online estimate: ${escapeHtml(booking.estimate || "None")}</p>
        <p>Notes: ${escapeHtml(booking.notes || "None")}</p>
      </section>
      <section class="summaryCard" aria-label="Price summary">
        <div><span>Final total</span><strong>${booking.final_total == null ? "Not set" : money(booking.final_total)}</strong></div>
        <div><span>Location fee</span><strong>${booking.location_fee == null || booking.location_fee === "" ? "Not set" : money(booking.location_fee)}</strong></div>
        <div class="due"><span>Balance due</span><strong>${due == null ? "Set the final price first" : money(due)}</strong></div>
      </section>
      <section class="panel" data-tour="photos">
        <h2>Room photos</h2>
        <div class="photos">${
          state.photos.length
            ? state.photos
                .map(
                  (photo, index) => `<figure class="photoCard"><button type="button" data-photo="${index}" aria-label="Enlarge ${escapeHtml(photo.room)} photo"><img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.room)}"></button><figcaption>${escapeHtml(photo.room)}</figcaption></figure>`,
                )
                .join("")
            : emptyState("No room photos yet", "Photos appear here after the client uploads them with the booking.")
        }</div>
      </section>
      <section class="panel" data-tour="price">
        <h2>Evaluated price</h2>
        <form id="price-form" class="grid2">
          ${rooms.map((room) => `<label>${escapeHtml(room.name || room.key)}<input name="room-${escapeHtml(room.key)}" type="number" min="0" step="0.01" value="${escapeHtml(prices[room.key] ?? "")}"></label>`).join("")}
          <label>Travel fee <input name="location_fee" type="number" min="0" step="0.01" value="${escapeHtml(feeValue)}" placeholder="Set for this job"></label>
          <p class="muted">${FEE_COPY} It is not part of the online estimate.</p>
          <label>Status
            <select name="status">${STATUSES.map(([value, label]) => `<option value="${value}" ${booking.status === value ? "selected" : ""}>${label}</option>`).join("")}</select>
          </label>
          <button type="submit">Save evaluation</button>
        </form>
        <p id="detail-note" class="note"></p>
        <div class="actions">
          <button type="button" data-start>Mark work started</button>
          <button type="button" data-complete>Mark completed</button>
          <button type="button" class="ghost" data-invoice>Final invoice</button>
        </div>
      </section>
      <section class="panel" data-tour="pay">
        <h2>Record a payment</h2>
        <form id="pay-form" class="grid2">
          <label>What <select name="kind"><option value="deposit">Deposit $40</option><option value="location_fee">Location fee</option><option value="balance">Balance</option></select></label>
          <label>Method <select name="method">${METHODS.map((method) => `<option value="${method}">${methodLabel(method)}</option>`).join("")}</select></label>
          <label>Amount <input name="amount" type="number" min="0" step="0.01" value="40"></label>
          <label>Date <input name="paid_on" type="date" value="${nyDate(new Date().toISOString())}"></label>
          <button type="submit">Save payment and receipt</button>
        </form>
        <div class="list">${
          paymentsFor(booking.id).length
            ? paymentsFor(booking.id)
                .map(
                  (payment) =>
                    `<button type="button" class="rowbtn" data-receipt-payment="${escapeHtml(payment.id)}"><strong>${money(payment.amount)} · ${escapeHtml(kindLabel(payment.kind))}</strong><span class="meta">${escapeHtml(methodLabel(payment.method))} · ${escapeHtml(formatDay(payment.paid_on))}</span></button>`,
                )
                .join("")
            : emptyState("No payments yet", "Record the deposit, location fee, or balance when the client pays.")
        }</div>
      </section>`;
  }

  function receiptPayload(booking, payment, kind) {
    const rooms = roomEntries(booking);
    const prices = booking.room_prices || {};
    const lines = rooms.map((room) => ({
      label: room.name || room.key,
      amount: Number(prices[room.key] || 0),
    }));
    if (booking.location_fee) lines.push({ label: "Location fee", amount: Number(booking.location_fee) });
    const payments = paymentsFor(booking.id);
    return {
      businessName: config.businessName,
      ownerName: config.ownerName,
      kind,
      bookingId: booking.id,
      client: booking.name,
      phone: booking.phone,
      address: booking.address,
      when: booking.preferred_time,
      lines,
      payment: payment || null,
      payments,
      finalTotal: booking.final_total,
      locationFee: booking.location_fee,
      balanceDue: balanceDue(booking),
    };
  }

  function receiptHtml(receipt) {
    const payload = receipt.payload || {};
    const lines = payload.lines || [];
    const payments = payload.payments || [];
    return `<div class="receipt">
      <p class="kicker">${escapeHtml(payload.businessName || config.businessName)}</p>
      <h2>${receipt.kind === "invoice" ? "Final invoice" : "Receipt"} ${escapeHtml(receipt.receipt_number)}</h2>
      <p>${escapeHtml(formatDay(receipt.issued_on))}</p>
      <p>${escapeHtml(payload.client || "")}<br>${escapeHtml(formatPhone(payload.phone))}<br>${escapeHtml(payload.address || "")}</p>
      <table><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>
        ${lines.map((line) => `<tr><td>${escapeHtml(line.label === "Travel fee" ? "Location fee" : line.label)}</td><td>${money(line.amount)}</td></tr>`).join("")}
      </tbody></table>
      <table><thead><tr><th>Payment</th><th>Amount</th></tr></thead><tbody>
        ${payments.map((payment) => `<tr><td>${escapeHtml(formatDay(payment.paid_on))} · ${escapeHtml(kindLabel(payment.kind))} · ${escapeHtml(methodLabel(payment.method))}</td><td>${money(payment.amount)}</td></tr>`).join("")}
      </tbody></table>
      <p>Balance due: <strong>${payload.balanceDue == null ? "Not set" : money(payload.balanceDue)}</strong></p>
      <p>${escapeHtml(payload.ownerName || config.ownerName)}</p>
    </div>`;
  }

  function renderReceiptView() {
    const receipt = state.receipts.find((item) => item.id === state.selectedReceipt);
    if (!receipt) {
      view.innerHTML = emptyState("Receipt not found", "Open the booking and choose a saved payment receipt.");
      return;
    }
    view.innerHTML = `
      <div class="actions">
        <button type="button" class="ghost" data-open="${escapeHtml(receipt.booking_id)}">Back to booking</button>
        <button type="button" data-print data-tour="receipt">Print or save PDF</button>
      </div>
      ${receiptHtml(receipt)}`;
  }

  function groupedRecords() {
    const years = {};
    function bucket(dateValue) {
      const year = yearKey(dateValue) || "Unknown";
      const month = monthKey(dateValue) || "Unknown";
      years[year] = years[year] || {};
      years[year][month] = years[year][month] || { bookings: [], payments: [], receipts: [] };
      return years[year][month];
    }
    state.bookings.forEach((booking) => bucket(booking.created_at).bookings.push(booking));
    state.payments.forEach((payment) => bucket(payment.paid_on).payments.push(payment));
    state.receipts.forEach((receipt) => bucket(receipt.issued_on).receipts.push(receipt));
    return years;
  }

  function methodTotals(payments) {
    const totals = {};
    METHODS.forEach((method) => {
      totals[method] = 0;
    });
    payments.forEach((payment) => {
      totals[payment.method] = (totals[payment.method] || 0) + Number(payment.amount || 0);
    });
    return totals;
  }
  function methodChips(totals) {
    return `<div class="methodRow">${METHODS.map((method) => `<span class="methodChip">${methodLabel(method)} ${money(totals[method])}</span>`).join("")}</div>`;
  }

  function renderRecords() {
    const years = groupedRecords();
    const yearKeys = Object.keys(years).sort().reverse();
    view.innerHTML = yearKeys.length
      ? `<div data-tour="records">${yearKeys
          .map((year) => {
            const months = Object.keys(years[year]).sort().reverse();
            const yearPayments = months.flatMap((month) => years[year][month].payments);
            const totals = methodTotals(yearPayments);
            return `<section class="panel year" data-year="${escapeHtml(year)}">
              <h2>${escapeHtml(year)}</h2>
              <p>Year total ${money(yearPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0))}</p>
              ${methodChips(totals)}
              <button type="button" data-csv-year="${escapeHtml(year)}">Export ${escapeHtml(year)} CSV</button>
              ${months
                .map((month) => {
                  const group = years[year][month];
                  const monthTotals = methodTotals(group.payments);
                  return `<section class="monthBlock" data-month="${escapeHtml(month)}">
                    <h3>${escapeHtml(monthLabel(month))}</h3>
                    <p>${group.bookings.length} bookings · ${group.payments.length} payments · ${group.receipts.length} receipts · ${money(group.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0))}</p>
                    ${methodChips(monthTotals)}
                    <button type="button" class="ghost" data-csv-month="${escapeHtml(month)}">Export ${escapeHtml(month)} CSV</button>
                    <div class="list">${group.bookings.map(bookingButton).join("")}</div>
                    <div class="list">${group.receipts.map((receipt) => `<button type="button" class="rowbtn" data-receipt="${escapeHtml(receipt.id)}"><strong>${escapeHtml(receipt.receipt_number)}</strong><span class="meta">${escapeHtml(receipt.kind === "invoice" ? "Invoice" : "Receipt")} · ${escapeHtml(formatDay(receipt.issued_on))}</span></button>`).join("")}</div>
                  </section>`;
                })
                .join("")}
            </section>`;
          })
          .join("")}</div>`
      : `<div data-tour="records">${emptyState("No records yet", "Bookings, payments, and receipts will collect here by year and month.")}</div>`;
  }

  function clientGroups() {
    const groups = {};
    state.bookings.forEach((booking) => {
      const key = `${(booking.phone || "").replace(/\D/g, "")}|${(booking.name || "").toLowerCase()}`;
      groups[key] = groups[key] || { key, name: booking.name, phone: booking.phone, bookings: [] };
      groups[key].bookings.push(booking);
    });
    return Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
  }

  function renderClients() {
    if (state.clientKey) {
      const group = clientGroups().find((item) => item.key === state.clientKey);
      view.innerHTML = `
        <button type="button" class="ghost" data-clients>All clients</button>
        <section class="panel"><h2>${escapeHtml(group ? group.name : "Client")}</h2><p>${escapeHtml(group ? formatPhone(group.phone) : "")}</p></section>
        <div class="list">${group && group.bookings.length ? group.bookings.map(bookingButton).join("") : emptyState("No visits for this client", "Bookings for this client will show here.")}</div>`;
      return;
    }
    const groups = clientGroups();
    view.innerHTML = `<div class="list" data-tour="clients">${
      groups.length
        ? groups
            .map(
              (group) =>
                `<button type="button" class="rowbtn" data-client="${escapeHtml(group.key)}"><strong>${escapeHtml(group.name)}</strong><span class="meta">${escapeHtml(formatPhone(group.phone))} · ${group.bookings.length} booking${group.bookings.length === 1 ? "" : "s"}</span></button>`,
            )
            .join("")
        : emptyState("No clients yet", "Clients appear here after the first booking request.")
    }</div>`;
  }

  function csvEscape(value) {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }
  function downloadCsv(filename, rows) {
    const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  function exportRows(predicate) {
    const rows = [["type", "date", "name", "phone", "status_or_method", "amount", "reference"]];
    state.bookings.filter((booking) => predicate(booking.created_at)).forEach((booking) => {
      rows.push(["booking", nyDate(booking.created_at), booking.name, booking.phone, booking.status, booking.final_total || "", booking.id]);
    });
    state.payments.filter((payment) => predicate(payment.paid_on)).forEach((payment) => {
      const booking = bookingById(payment.booking_id) || {};
      rows.push(["payment", payment.paid_on, booking.name || "", booking.phone || "", payment.method, payment.amount, payment.id]);
    });
    state.receipts.filter((receipt) => predicate(receipt.issued_on)).forEach((receipt) => {
      const booking = bookingById(receipt.booking_id) || {};
      rows.push(["receipt", receipt.issued_on, booking.name || "", booking.phone || "", receipt.kind, "", receipt.receipt_number]);
    });
    return rows;
  }

  async function nextReceiptNumber() {
    const year = new Date().getFullYear();
    const count = state.receipts.filter((receipt) => String(receipt.receipt_number).includes(String(year))).length + 1;
    return `KIP-${year}-${String(count).padStart(4, "0")}`;
  }

  async function saveReceipt(booking, payment, kind) {
    const receipt = {
      booking_id: booking.id,
      payment_id: payment ? payment.id : null,
      issued_on: nyDate(new Date().toISOString()),
      receipt_number: await nextReceiptNumber(),
      kind,
      payload: receiptPayload(booking, payment, kind),
    };
    const saved = await client.from("receipts").insert(receipt).select("*").single();
    if (saved.error) throw saved.error;
    state.receipts.unshift(saved.data);
    return saved.data;
  }

  document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    if (email.toLowerCase() !== adminEmail()) {
      loginNote.textContent = "This admin page is only for the business email.";
      return;
    }
    if (!client) {
      loginNote.textContent = "Add the Supabase publishable key in js/booking-config.js first.";
      return;
    }
    const adminUrl = `${window.location.origin}${window.location.pathname}`;
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: adminUrl },
    });
    loginNote.textContent = error
      ? error.message
      : "Check the email, then enter the 6-digit code here. Use the code if the link opens the wrong page.";
    const codeInput = document.getElementById("login-code");
    if (!error && codeInput) codeInput.focus();
  });

  document.getElementById("code-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const token = document.getElementById("login-code").value.trim();
    if (!/^\d{6}$/.test(token)) {
      loginNote.textContent = "Enter the 6-digit code from the email.";
      return;
    }
    const { error } = await client.auth.verifyOtp({ email, token, type: "email" });
    if (error) loginNote.textContent = error.message;
    else await enter();
  });

  document.getElementById("sign-out").addEventListener("click", async () => {
    if (client) await client.auth.signOut();
    showLogin("Signed out.");
  });

  document.querySelector(".tabs").addEventListener("click", (event) => {
    if (!document.getElementById("tour").hidden) return;
    const button = event.target.closest("[data-view]");
    if (button) setView(button.dataset.view);
  });

  view.addEventListener("click", async (event) => {
    const open = event.target.closest("[data-open]");
    if (open) {
      state.selectedId = open.dataset.open;
      setView("detail");
      return;
    }
    const back = event.target.closest("[data-view]");
    if (back) {
      setView(back.dataset.view);
      return;
    }
    const photo = event.target.closest("[data-photo]");
    if (photo) {
      const item = state.photos[Number(photo.dataset.photo)];
      document.getElementById("lightbox-image").src = item.url;
      document.getElementById("lightbox-image").alt = item.room;
      document.getElementById("lightbox-caption").textContent = item.room;
      document.getElementById("lightbox").hidden = false;
      return;
    }
    const receiptBtn = event.target.closest("[data-receipt]");
    if (receiptBtn) {
      state.selectedReceipt = receiptBtn.dataset.receipt;
      setView("receipt");
      return;
    }
    const payReceipt = event.target.closest("[data-receipt-payment]");
    if (payReceipt) {
      const receipt = state.receipts.find((item) => item.payment_id === payReceipt.dataset.receiptPayment);
      if (receipt) {
        state.selectedReceipt = receipt.id;
        setView("receipt");
      }
      return;
    }
    if (event.target.closest("[data-print]")) {
      const receipt = state.receipts.find((item) => item.id === state.selectedReceipt);
      const sheet = document.getElementById("print-sheet");
      sheet.hidden = false;
      sheet.innerHTML = receiptHtml(receipt);
      window.print();
      return;
    }
    const clientBtn = event.target.closest("[data-client]");
    if (clientBtn) {
      state.clientKey = clientBtn.dataset.client;
      renderClients();
      return;
    }
    if (event.target.closest("[data-clients]")) {
      state.clientKey = null;
      renderClients();
      return;
    }
    const yearBtn = event.target.closest("[data-csv-year]");
    if (yearBtn) {
      downloadCsv(`keep-it-pushin-${yearBtn.dataset.csvYear}.csv`, exportRows((value) => yearKey(value) === yearBtn.dataset.csvYear));
      return;
    }
    const monthBtn = event.target.closest("[data-csv-month]");
    if (monthBtn) {
      downloadCsv(`keep-it-pushin-${monthBtn.dataset.csvMonth}.csv`, exportRows((value) => monthKey(value) === monthBtn.dataset.csvMonth));
      return;
    }
    const booking = bookingById(state.selectedId);
    if (!booking) return;
    const note = document.getElementById("detail-note");
    if (event.target.closest("[data-start]") || event.target.closest("[data-complete]")) {
      const due = balanceDue(booking);
      if (due == null || due > 0) {
        if (note) note.textContent = "Record the balance payment before marking work started or completed.";
        return;
      }
      const patch = event.target.closest("[data-complete]")
        ? { status: "completed" }
        : { work_started_at: new Date().toISOString(), status: booking.status === "balance_paid" ? "balance_paid" : booking.status };
      const updated = await client.from("booking_requests").update(patch).eq("id", booking.id).select("*").single();
      if (updated.error) {
        if (note) note.textContent = updated.error.message;
        return;
      }
      Object.assign(booking, updated.data);
      renderDetail();
    }
    if (event.target.closest("[data-invoice]")) {
      try {
        const receipt = await saveReceipt(booking, null, "invoice");
        state.selectedReceipt = receipt.id;
        setView("receipt");
      } catch (error) {
        if (note) note.textContent = error.message || "Could not create the invoice.";
      }
    }
  });

  view.addEventListener("input", (event) => {
    if (event.target.id === "filter-q") {
      state.filters.q = event.target.value;
      renderBookings();
      const input = document.getElementById("filter-q");
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    }
  });
  view.addEventListener("change", (event) => {
    if (event.target.id === "filter-status") state.filters.status = event.target.value;
    if (event.target.id === "filter-from") state.filters.from = event.target.value;
    if (event.target.id === "filter-to") state.filters.to = event.target.value;
    if (event.target.id && event.target.id.startsWith("filter-")) renderBookings();
  });

  view.addEventListener("submit", async (event) => {
    const booking = bookingById(state.selectedId);
    if (!booking) return;
    const note = document.getElementById("detail-note");
    if (event.target.id === "price-form") {
      event.preventDefault();
      const data = new FormData(event.target);
      const prices = {};
      let total = 0;
      roomEntries(booking).forEach((room) => {
        const amount = Number(data.get(`room-${room.key}`) || 0);
        prices[room.key] = amount;
        total += amount;
      });
      const status = String(data.get("status"));
      const dueAfter = total + Number(data.get("location_fee") || 0) - paidTotal(booking.id);
      if ((status === "completed" || status === "balance_paid") && dueAfter > 0.009) {
        if (note) note.textContent = "The balance is still due. Record the balance payment before marking it paid or completed.";
        return;
      }
      const updated = await client
        .from("booking_requests")
        .update({
          room_prices: prices,
          final_total: total,
          location_fee: Number(data.get("location_fee") || 0),
          status,
          evaluated_at: new Date().toISOString(),
        })
        .eq("id", booking.id)
        .select("*")
        .single();
      if (updated.error) {
        if (note) note.textContent = updated.error.message;
        return;
      }
      Object.assign(booking, updated.data);
      renderDetail();
    }
    if (event.target.id === "pay-form") {
      event.preventDefault();
      const data = new FormData(event.target);
      const payment = {
        booking_id: booking.id,
        kind: String(data.get("kind")),
        method: String(data.get("method")),
        amount: Number(data.get("amount") || 0),
        paid_on: String(data.get("paid_on")),
      };
      const saved = await client.from("payments").insert(payment).select("*").single();
      if (saved.error) {
        if (note) note.textContent = saved.error.message;
        return;
      }
      state.payments.unshift(saved.data);
      const paid = paidTotal(booking.id);
      const due = booking.final_total == null ? null : Number(booking.final_total) + Number(booking.location_fee || 0) - paid;
      let status = booking.status;
      if (payment.kind === "deposit" && status === "new") status = "deposit_paid";
      if (due != null && due <= 0.009) status = "balance_paid";
      const updated = await client.from("booking_requests").update({ status }).eq("id", booking.id).select("*").single();
      if (!updated.error) Object.assign(booking, updated.data);
      await saveReceipt(booking, saved.data, "payment");
      renderDetail();
    }
  });

  document.getElementById("lightbox-close").addEventListener("click", () => {
    document.getElementById("lightbox").hidden = true;
  });

  async function enter() {
    const session = await client.auth.getSession();
    const user = session.data.session && session.data.session.user;
    if (!user) {
      showLogin("");
      return;
    }
    if (String(user.email || "").toLowerCase() !== adminEmail()) {
      await client.auth.signOut();
      showLogin("This account is not the business admin.");
      return;
    }
    const admin = await client.rpc("is_admin");
    if (admin.error || admin.data !== true) {
      await client.auth.signOut();
      showLogin("This account cannot open business records.");
      return;
    }
    await loadAll();
    showApp();
    touch();
    setView("dashboard");
    maybeStartTour();
  }

  async function start() {
    if (!configReady()) {
      showLogin("Add the Supabase publishable key in js/booking-config.js, then reload.");
      return;
    }
    client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
    client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") enter();
    });
    await enter();
  }

  const TOUR_KEY = "kipAdminTourDone";
  const tourRoot = document.getElementById("tour");
  const tourSpot = document.getElementById("tour-spot");
  const tourTitle = document.getElementById("tour-title");
  const tourBody = document.getElementById("tour-body");
  const tourProgress = document.getElementById("tour-progress");
  const tourDots = document.getElementById("tour-dots");
  const tourBack = document.getElementById("tour-back");
  const tourNext = document.getElementById("tour-next");
  const helpPanel = document.getElementById("help-panel");
  const tourSteps = [
    {
      title: "This is your dashboard",
      body: "Start here. You can see this month’s bookings, money collected, deposits, and balances still owed.",
      target: "[data-tour='dashboard']",
      prepare: () => setView("dashboard"),
    },
    {
      title: "Bookings land here",
      body: "When a client sends a request, it shows up in Bookings. Search by name or phone, or filter by status and date.",
      target: "[data-tour='bookings']",
      prepare: () => setView("bookings"),
    },
    {
      title: "Open a booking to see the rooms",
      body: "Tap a booking to open it. Room photos the client uploaded sit near the top, labeled by room.",
      target: "[data-tour='photos']",
      fallback: "[data-tour='bookings']",
      prepare: openTourBooking,
    },
    {
      title: "Set the final price and travel fee",
      body: "After you look at the rooms, enter a price for each room and the travel fee for this job. Then tap Save evaluation. The online estimate is only a starting point.",
      target: "[data-tour='price']",
      fallback: "[data-tour='bookings']",
      prepare: openTourBooking,
    },
    {
      title: "Record a payment, then make the receipt",
      body: "When the client pays the deposit, travel fee, or balance, record it here. Saving a payment makes a receipt. Use Final invoice when the job is priced, then Print or save PDF.",
      target: "[data-tour='pay']",
      fallback: "[data-tour='bookings']",
      prepare: openTourBooking,
    },
    {
      title: "Records by year and month",
      body: "Records groups bookings, payments, and receipts by year and month. Export a month or a year as a CSV for your spreadsheet.",
      target: "[data-tour='records']",
      prepare: () => setView("records"),
    },
    {
      title: "Clients stay together here",
      body: "Clients lists everyone who has booked, with their phone number and visits. Tap a name to see that person’s bookings.",
      target: "[data-tour='clients']",
      prepare: () => {
        state.clientKey = null;
        setView("clients");
      },
    },
  ];
  let tourIndex = 0;
  let tourReturnFocus = null;

  function tourDone() {
    try {
      return localStorage.getItem(TOUR_KEY) === "1";
    } catch (error) {
      return false;
    }
  }
  function rememberTour() {
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch (error) {
      // Private mode can block storage. The tour can still be replayed from Help.
    }
  }
  function openTourBooking() {
    const booking = state.bookings[0];
    if (!booking) {
      setView("bookings");
      return;
    }
    state.selectedId = booking.id;
    setView("detail");
  }
  function waitForTarget(step) {
    return new Promise((resolve) => {
      const started = Date.now();
      const tick = () => {
        const node = document.querySelector(step.target) || (step.fallback && document.querySelector(step.fallback)) || document.getElementById("view");
        if (node && node.textContent && node.textContent.indexOf("Loading booking") === -1) {
          resolve(node);
          return;
        }
        if (Date.now() - started > 2500) {
          resolve(node || document.getElementById("view"));
          return;
        }
        window.setTimeout(tick, 40);
      };
      tick();
    });
  }
  function placeTourCard(rect) {
    const card = tourRoot.querySelector(".tourCard");
    const mobile = window.innerWidth < 900;
    card.style.top = "";
    card.style.bottom = "";
    card.style.left = "";
    card.style.right = "";
    if (mobile) {
      card.style.top = "auto";
      card.style.bottom = "calc(84px + env(safe-area-inset-bottom, 0px))";
      return;
    }
    card.style.left = "auto";
    card.style.right = "28px";
    card.style.top = "auto";
    card.style.bottom = "28px";
  }
  function revealTarget(node) {
    const mobile = window.innerWidth < 900;
    const card = tourRoot.querySelector(".tourCard");
    const reserve = mobile ? (card.offsetHeight || 230) + 100 : (card.offsetHeight || 240) + 48;
    const rect = node.getBoundingClientRect();
    const topLimit = mobile ? 86 : 100;
    const room = window.innerHeight - reserve - topLimit;
    const desiredTop = rect.height > room ? topLimit : topLimit + Math.max(0, (room - rect.height) / 2);
    if (Math.abs(rect.top - desiredTop) > 8) {
      window.scrollTo({ top: window.scrollY + rect.top - desiredTop, behavior: "auto" });
    }
  }
  function drawSpot(node) {
    const mobile = window.innerWidth < 900;
    const card = tourRoot.querySelector(".tourCard");
    const reserve = mobile ? (card.offsetHeight || 230) + 96 : 16;
    const rect = node.getBoundingClientRect();
    const pad = 8;
    const top = Math.max(8, rect.top - pad);
    const left = Math.max(8, rect.left - pad);
    const width = Math.min(window.innerWidth - left - 8, rect.width + pad * 2);
    const maxHeight = Math.max(56, window.innerHeight - top - reserve);
    const height = Math.min(maxHeight, Math.max(48, rect.height + pad * 2));
    tourSpot.hidden = false;
    tourSpot.style.top = `${top}px`;
    tourSpot.style.left = `${left}px`;
    tourSpot.style.width = `${width}px`;
    tourSpot.style.height = `${height}px`;
    placeTourCard({ top, left, width, height, bottom: top + height, right: left + width });
  }
  async function showTourStep() {
    const step = tourSteps[tourIndex];
    tourProgress.textContent = `Step ${tourIndex + 1} of ${tourSteps.length}`;
    tourTitle.textContent = step.title;
    tourBody.textContent = step.body;
    tourBack.disabled = tourIndex === 0;
    tourNext.textContent = tourIndex === tourSteps.length - 1 ? "Done" : "Next";
    tourDots.innerHTML = tourSteps.map((_, index) => `<span class="${index === tourIndex ? "isOn" : ""}"></span>`).join("");
    step.prepare();
    const node = await waitForTarget(step);
    revealTarget(node);
    window.requestAnimationFrame(() => {
      revealTarget(node);
      drawSpot(node);
    });
    tourNext.focus({ preventScroll: true });
  }
  function refreshTourSpot() {
    if (tourRoot.hidden) return;
    const step = tourSteps[tourIndex];
    const node = document.querySelector(step.target) || (step.fallback && document.querySelector(step.fallback));
    if (node) drawSpot(node);
  }
  function startTour() {
    closeHelp();
    tourReturnFocus = document.activeElement;
    tourIndex = 0;
    tourRoot.hidden = false;
    document.body.classList.add("tourOpen");
    showTourStep();
  }
  function endTour() {
    rememberTour();
    tourRoot.hidden = true;
    tourSpot.hidden = true;
    document.body.classList.remove("tourOpen");
    setView("dashboard");
    const helpBtn = document.getElementById("help-btn");
    if (helpBtn) helpBtn.focus();
    else if (tourReturnFocus && tourReturnFocus.focus) tourReturnFocus.focus();
  }
  function maybeStartTour() {
    if (!tourDone()) startTour();
  }
  function openHelp() {
    helpPanel.hidden = false;
    document.getElementById("help-close").focus();
  }
  function closeHelp() {
    helpPanel.hidden = true;
  }

  document.getElementById("help-btn").addEventListener("click", openHelp);
  document.getElementById("help-close").addEventListener("click", () => {
    closeHelp();
    document.getElementById("help-btn").focus();
  });
  document.getElementById("help-tour").addEventListener("click", startTour);
  helpPanel.addEventListener("click", (event) => {
    if (event.target === helpPanel) closeHelp();
  });
  document.getElementById("tour-skip").addEventListener("click", endTour);
  tourBack.addEventListener("click", () => {
    if (tourIndex === 0) return;
    tourIndex -= 1;
    showTourStep();
  });
  tourNext.addEventListener("click", () => {
    if (tourIndex >= tourSteps.length - 1) {
      endTour();
      return;
    }
    tourIndex += 1;
    showTourStep();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!helpPanel.hidden) {
      closeHelp();
      document.getElementById("help-btn").focus();
    } else if (!tourRoot.hidden) {
      endTour();
    }
  });
  window.addEventListener("resize", refreshTourSpot);
  window.addEventListener("scroll", refreshTourSpot, { passive: true });

  start();
})();
