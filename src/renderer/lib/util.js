// Utilitaires partagés (espace de noms global : window.Orion)
window.Orion = {
  state: { config: { theme: "dark", currency: "EUR" }, categories: [], meta: { seasons: [], reasons: [] }, view: "dashboard", statsTab: "categories", wardrobe: { q: "", category_id: "", season: "", sort: "recent", status: "owned" }, wishlist: { q: "", category_id: "", sort: "priority" } },
  views: {},
  charts: {},
};

(function (A) {
  const $ = (sel, root = document) => root.querySelector(sel);
  A.$ = $;

  A.api = (name, ...args) => window.orion.call(name, ...args);

  A.esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ----- Formats ----- */
  A.money = (n, { compact = false } = {}) =>
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: A.state.config.currency || "EUR",
      maximumFractionDigits: compact ? 0 : 2,
    }).format(n || 0);

  A.pct = (n) => `${(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

  A.fmtDate = (iso) =>
    new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  A.monthLabel = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return cap(new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));
  };
  A.monthShort = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
  };

  const pad = (n) => String(n).padStart(2, "0");
  A.today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  A.currentMonth = () => A.today().slice(0, 7);
  A.shiftMonth = (ym, delta) => {
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  };
  A.monthRange = (from, to) => {
    const out = [];
    for (let m = from; m <= to; m = A.shiftMonth(m, 1)) out.push(m);
    return out;
  };
  A.lastDayOf = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return `${ym}-${pad(new Date(y, m, 0).getDate())}`;
  };

  A.cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* ----- Sélecteur de mois ----- */
  A.monthNavHtml = (month) => `
    <div class="month-nav" data-month-nav>
      <button data-shift="-1" aria-label="Mois précédent">‹</button>
      <span class="label">${A.esc(A.monthLabel(month))}</span>
      <button data-shift="1" aria-label="Mois suivant">›</button>
    </div>`;
  A.bindMonthNav = (root) => {
    const nav = $("[data-month-nav]", root);
    if (!nav) return;
    nav.addEventListener("click", (e) => {
      const b = e.target.closest("[data-shift]");
      if (!b) return;
      A.state.month = A.shiftMonth(A.state.month, Number(b.dataset.shift));
      A.refresh();
    });
  };

  /* ----- Infobulle ----- */
  const tip = () => $("#tooltip");
  A.tooltip = {
    show(html, evt) {
      const t = tip();
      t.innerHTML = html;
      t.classList.add("on");
      A.tooltip.move(evt);
    },
    move(evt) {
      const t = tip();
      const pad = 14;
      const w = t.offsetWidth, h = t.offsetHeight;
      let x = evt.clientX + pad, y = evt.clientY + pad;
      if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
      if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
      t.style.left = `${Math.max(8, x)}px`;
      t.style.top = `${Math.max(8, y)}px`;
    },
    hide() {
      tip().classList.remove("on");
    },
  };
  A.ttLine = (label, value, cls = "") =>
    `<div class="tt-line ${cls}"><span>${A.esc(label)}</span><span>${value}</span></div>`;

  /* ----- Toast ----- */
  let toastTimer;
  A.toast = (msg) => {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("on"), 2400);
  };

  /* ----- Fenêtres modales ----- */
  A.openModal = ({ title, html, onMount, wide = false }) => {
    const root = $("#modal-root");
    root.innerHTML = `
      <div class="overlay">
        <div class="modal card${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${A.esc(title)}">
          <div class="modal-head"><h2>${A.esc(title)}</h2>
            <button class="icon-btn" data-close aria-label="Fermer">✕</button></div>
          ${html}
        </div>
      </div>`;
    const overlay = $(".overlay", root);
    const close = () => {
      root.innerHTML = "";
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("mousedown", (e) => e.target === overlay && close());
    $("[data-close]", root).addEventListener("click", close);
    const first = root.querySelector("input, select");
    if (first) first.focus();
    if (onMount) onMount($(".modal", root), close);
    return close;
  };

  A.confirm = (message, okLabel = "Supprimer") =>
    new Promise((resolve) => {
      A.openModal({
        title: "Confirmation",
        html: `<p>${A.esc(message)}</p>
          <div class="modal-foot">
            <button class="btn" data-no>Annuler</button>
            <button class="btn primary" data-yes>${A.esc(okLabel)}</button>
          </div>`,
        onMount(m, close) {
          $("[data-no]", m).onclick = () => { close(); resolve(false); };
          $("[data-yes]", m).onclick = () => { close(); resolve(true); };
        },
      });
    });

  A.catChip = (name, emoji, color) =>
    `<span class="chip"><i style="background:${A.esc(color || "#8895a5")}"></i>${A.esc(emoji || "")} ${A.esc(name || "Sans catégorie")}</span>`;

  // Durée lisible entre une date ISO et aujourd'hui (ex. « 3 ans 2 mois »)
  A.since = (iso) => {
    if (!iso) return "—";
    const a = new Date(iso + "T00:00:00"), b = new Date();
    let months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    if (b.getDate() < a.getDate()) months--;
    if (months < 1) return "moins d'un mois";
    const y = Math.floor(months / 12), m = months % 12;
    return [y ? `${y} an${y > 1 ? "s" : ""}` : "", m ? `${m} mois` : ""].filter(Boolean).join(" ");
  };

  A.cycleLabel = (m) => ({ 1: "/ mois", 2: "/ 2 mois", 3: "/ trimestre", 6: "/ semestre", 12: "/ an", 24: "/ 2 ans" }[m] || `/ ${m} mois`);
  A.daysLabel = (d) => (d === 0 ? "aujourd'hui" : d === 1 ? "demain" : d < 0 ? `il y a ${-d} j` : `dans ${d} j`);
  A.safeUrl = (u) => (/^https:\/\//i.test(u || "") ? u : "");

  /* ----- Photos ----- */
  A.photoCache = new Map();
  // URL de données d'une photo (les miniatures sont mises en cache)
  A.photo = (file, thumb) => {
    const key = file + (thumb ? ":t" : "");
    if (thumb && A.photoCache.has(key)) return A.photoCache.get(key);
    const p = A.api("getPhoto", file, !!thumb);
    if (thumb) A.photoCache.set(key, p);
    return p;
  };
  A.hydratePhotos = (root) =>
    root.querySelectorAll("img[data-photo]").forEach((img) =>
      A.photo(img.dataset.photo, img.dataset.thumb === "1").then((src) => {
        if (src && img.isConnected) { img.src = src; img.classList.add("loaded"); }
      })
    );

  // Redimensionne une image choisie par l'utilisateur (JPEG 1600 px + miniature) puis l'enregistre
  A.importImage = async (file) => {
    const bmp = await createImageBitmap(file); // respecte l'orientation EXIF (photos de téléphone)
    const render = (max, quality) => new Promise((resolve, reject) => {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); // fond blanc pour les PNG transparents
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf))) : reject(new Error("Image illisible."))), "image/jpeg", quality);
    });
    try {
      return await A.api("savePhoto", { full: await render(1600, 0.86), thumb: await render(420, 0.8) });
    } finally { if (bmp.close) bmp.close(); }
  };

  /* Carte de vêtement (grille) */
  A.itemCard = (i, { mini = false } = {}) => {
    const reasons = { given: "Donné", sold: "Vendu", worn: "Usé", lost: "Perdu" };
    const prio = { 1: "🔥 Prioritaire", 2: "Moyenne", 3: "Basse" };
    const corner = i.status === "wishlist" ? `<span class="corner ${i.priority === 1 ? "hi" : ""}">${prio[i.priority]}</span>`
      : i.status === "retired" ? `<span class="corner">${A.esc(reasons[i.retired_reason] || "Sorti")}</span>` : "";
    const worn = i.wear_count > 0 ? `<span class="corner br">👕 ${i.wear_count}</span>` : "";
    const price = i.price != null ? A.money(i.price) : `<span class="muted">—</span>`;
    return `<button class="item-card${mini ? " mini" : ""}" data-id="${i.id}">
      <div class="thumb">${i.cover ? `<img data-photo="${A.esc(i.cover)}" data-thumb="1" alt="" />` : `<div class="ph" style="background:${A.esc(i.category_color || "#8b8fa3")}22">${A.esc(i.category_emoji || "👕")}</div>`}${corner}${worn}</div>
      <div class="meta"><div class="nm">${A.esc(i.name)}</div>
        <div class="sub">${A.esc([i.brand, i.size].filter(Boolean).join(" · "))}</div>
        <div class="pr">${price}</div></div></button>`;
  };
  A.bindCards = (root) => root.querySelectorAll(".item-card[data-id]").forEach((c) => (c.onclick = () => A.openItemDetail(Number(c.dataset.id))));

  A.emptyState = (text, btnLabel, btnId) =>
    `<div class="empty"><div>${A.esc(text)}</div>${btnLabel ? `<button class="btn primary" id="${btnId}">${A.esc(btnLabel)}</button>` : ""}</div>`;
})(window.Orion);

// Message d'erreur lisible (retire le préfixe ajouté par Electron IPC)
window.Orion.errMsg = (err) =>
  String((err && err.message) || err || "Une erreur est survenue.").replace(/^Error invoking remote method 'api': (Error: )?/, "");
