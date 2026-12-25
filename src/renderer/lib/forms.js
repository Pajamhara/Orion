// Formulaires et fiche détaillée : vêtement, achat d'une envie, sortie de la garde-robe
(function (A) {
  const esc = A.esc;
  const val = (f, k) => (f.elements[k] ? f.elements[k].value : "");
  const fail = (modal, err) => (A.$(".form-error", modal).textContent = A.errMsg(err));
  const footer = (label) =>
    `<div class="form-error" role="alert"></div>
     <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">${label}</button></div>`;
  const seasonLabel = (csv) => {
    if (!csv) return "Toutes saisons";
    const map = Object.fromEntries(A.state.meta.seasons.map((s) => [s.code, s.label]));
    return csv.split(",").map((c) => map[c] || c).join(", ");
  };
  const reasonLabel = (code) => (A.state.meta.reasons.find((r) => r.code === code) || {}).label || "Sorti";

  /* ================= Vêtement : ajout / modification ================= */
  A.openItemForm = async ({ item = null, status = "owned" } = {}) => {
    const full = item ? await A.api("getItem", item.id) : null;
    const st = full ? full.status : status;
    const isWish = st === "wishlist";
    const s = full || {};
    let photos = full ? [...full.photos] : [];
    const seasonSet = new Set((s.seasons || "").split(",").filter(Boolean));
    const catOptions = `<option value="">Sans catégorie</option>` +
      A.state.categories.map((c) => `<option value="${c.id}" ${String(s.category_id) === String(c.id) ? "selected" : ""}>${esc(c.emoji)} ${esc(c.name)}</option>`).join("");

    A.openModal({
      title: full ? "Modifier le vêtement" : isWish ? "Nouvelle envie" : "Ajouter un vêtement",
      wide: true,
      html: `<form novalidate>
        <div class="field"><span>Photos</span>
          <div class="photo-edit" id="photos"></div>
          <div class="dropzone" id="drop" tabindex="0">📷 Ajouter des photos : clique ici, glisse-les ou colle une image (Ctrl+V)</div>
          <input type="file" id="file" accept="image/*" multiple hidden />
        </div>
        <label class="field"><span>Nom</span><input type="text" name="name" maxlength="120" placeholder="Ex. : Jean droit brut, Pull col roulé…" value="${esc(s.name || "")}" /></label>
        <div class="row">
          <label class="field"><span>Marque</span><input type="text" name="brand" maxlength="60" value="${esc(s.brand || "")}" /></label>
          <label class="field"><span>Catégorie</span><select name="category_id">${catOptions}</select></label>
        </div>
        <div class="row">
          <label class="field"><span>Couleur</span><input type="text" name="color" maxlength="40" placeholder="Ex. : bleu marine" value="${esc(s.color || "")}" /></label>
          <label class="field"><span>Taille</span><input type="text" name="size" maxlength="20" placeholder="Ex. : M, 38, 42" value="${esc(s.size || "")}" /></label>
        </div>
        <div class="hint size-hint" id="size-hint" hidden></div>
        <label class="field"><span>Matière</span><input type="text" name="material" maxlength="60" placeholder="Ex. : 100 % coton" value="${esc(s.material || "")}" /></label>
        <div class="field"><span>Saisons <span class="muted">(aucune cochée = toutes saisons)</span></span>
          <div class="seasons">${A.state.meta.seasons.map((x) => `<label><input type="checkbox" name="season" value="${x.code}" ${seasonSet.has(x.code) ? "checked" : ""} /> ${esc(x.label)}</label>`).join("")}</div></div>
        <div class="row">
          <label class="field"><span>${isWish ? "Prix vu" : "Prix payé"}</span><input type="number" name="price" min="0" step="0.01" placeholder="${isWish ? "0,00" : "Facultatif"}" value="${s.price ?? ""}" /></label>
          ${isWish
            ? `<label class="field"><span>Priorité</span><select name="priority"><option value="1" ${s.priority === 1 ? "selected" : ""}>🔥 Prioritaire</option><option value="2" ${!s.priority || s.priority === 2 ? "selected" : ""}>Moyenne</option><option value="3" ${s.priority === 3 ? "selected" : ""}>Basse</option></select></label>`
            : `<label class="field"><span>Date d'achat</span><input type="date" name="purchase_date" value="${esc(s.purchase_date || "")}" /></label>`}
        </div>
        <div class="row">
          <label class="field"><span>${isWish ? "Où le trouver" : "Magasin"}</span><input type="text" name="store" maxlength="80" value="${esc(s.store || "")}" /></label>
          <label class="field"><span>Lien (https://…)</span><input type="text" name="url" maxlength="300" value="${esc(s.url || "")}" /></label>
        </div>
        <label class="field"><span>${isWish ? "Notes (pourquoi j'hésite…)" : "Notes"}</span><textarea name="notes" maxlength="1000">${esc(s.notes || "")}</textarea></label>
        ${footer(full ? "Enregistrer" : "Ajouter")}
      </form>`,
      onMount(modal, close) {
        const f = A.$("form", modal);
        A.$("[data-cancel]", modal).onclick = close;

        // ----- Aide à la taille : ce que tu prends d'habitude chez cette marque -----
        const hint = A.$("#size-hint", modal);
        let hintTimer;
        const FITS = { small: "taille petit", large: "taille grand" };
        const showHint = async () => {
          const brand = f.elements.brand.value.trim();
          const h = brand ? await A.api("sizeHint", { brand, category_id: f.elements.category_id.value || null }) : null;
          if (!h || (!h.usual && !h.note && h.fit === "normal")) { hint.hidden = true; return; }
          hint.hidden = false;
          hint.innerHTML = `${h.usual ? `Chez <b>${esc(h.brand)}</b>, tu prends en général <b>${esc(h.usual)}</b>${h.scope === "category" ? " dans cette catégorie" : ""}${h.sizes.length > 1 ? ` <span class="muted">(aussi ${h.sizes.slice(1).map((x) => esc(x.size)).join(", ")})</span>` : ""}.` : `Note sur <b>${esc(h.brand)}</b>.`}${FITS[h.fit] ? ` Coupe : ${FITS[h.fit]}.` : ""}${h.note ? ` « ${esc(h.note)} »` : ""}
            ${h.usual && !f.elements.size.value ? ` <button type="button" class="pl-chip" id="use-size">Utiliser ${esc(h.usual)}</button>` : ""}`;
          const use = A.$("#use-size", modal); if (use) use.onclick = () => { f.elements.size.value = h.usual; use.remove(); };
        };
        const queueHint = () => { clearTimeout(hintTimer); hintTimer = setTimeout(showHint, 250); };
        f.elements.brand.addEventListener("input", queueHint); f.elements.category_id.addEventListener("change", queueHint);
        if (s.brand) showHint();

        // ----- Gestion des photos -----
        const grid = A.$("#photos", modal), drop = A.$("#drop", modal), input = A.$("#file", modal);
        const renderPhotos = () => {
          grid.innerHTML = photos.map((p, i) => `<div class="ph-item"><img data-photo="${esc(p)}" data-thumb="1" alt="" />
            <button type="button" class="x" data-rm="${i}" aria-label="Retirer la photo">✕</button>
            <button type="button" class="star ${i === 0 ? "on" : ""}" data-cover="${i}">${i === 0 ? "★ Couverture" : "☆"}</button></div>`).join("");
          A.hydratePhotos(grid);
          grid.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { photos.splice(Number(b.dataset.rm), 1); renderPhotos(); }));
          grid.querySelectorAll("[data-cover]").forEach((b) => (b.onclick = () => { const i = Number(b.dataset.cover); if (i > 0) { photos.unshift(photos.splice(i, 1)[0]); renderPhotos(); } }));
        };
        const addFiles = async (files) => {
          const imgs = [...files].filter((x) => x.type.startsWith("image/"));
          if (!imgs.length) return;
          drop.textContent = "Import en cours…";
          let failed = 0;
          for (const file of imgs) {
            if (photos.length >= 12) break;
            try { photos.push(await A.importImage(file)); renderPhotos(); } catch { failed++; }
          }
          drop.textContent = "📷 Ajouter des photos : clique ici, glisse-les ou colle une image (Ctrl+V)";
          if (failed) A.$(".form-error", modal).textContent = `${failed} image(s) n'ont pas pu être importées (format non pris en charge).`;
        };
        drop.onclick = () => input.click();
        drop.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.click());
        input.onchange = () => { addFiles(input.files); input.value = ""; };
        drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
        drop.addEventListener("dragleave", () => drop.classList.remove("over"));
        drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles(e.dataTransfer.files); });
        const onPaste = (e) => {
          if (!modal.isConnected) return document.removeEventListener("paste", onPaste);
          const files = [...(e.clipboardData ? e.clipboardData.files : [])];
          if (files.length) { e.preventDefault(); addFiles(files); }
        };
        document.addEventListener("paste", onPaste);
        renderPhotos();

        f.onsubmit = async (e) => {
          e.preventDefault();
          const data = {
            name: val(f, "name"), brand: val(f, "brand"), category_id: val(f, "category_id") || null,
            color: val(f, "color"), size: val(f, "size"), material: val(f, "material"),
            seasons: [...f.querySelectorAll("[name=season]:checked")].map((c) => c.value),
            price: val(f, "price"), purchase_date: val(f, "purchase_date") || null,
            store: val(f, "store"), url: val(f, "url"), priority: val(f, "priority") || 2, notes: val(f, "notes"),
            photos, status: st,
          };
          try {
            if (full) await A.api("updateItem", full.id, data);
            else await A.api("addItem", data);
            close();
            A.toast(full ? "Vêtement modifié" : isWish ? "Envie ajoutée" : "Vêtement ajouté");
            A.refresh();
          } catch (err) { fail(modal, err); }
        };
      },
    });
  };


  /* ================= Ville (météo du jour) ================= */
  A.openCityPicker = (onDone) => {
    A.openModal({
      title: "Choisir ma ville",
      html: `<form novalidate>
        <div class="hint" style="margin-bottom:10px">Orion s'en sert pour récupérer la météo du jour (service gratuit Open-Meteo) et te proposer une tenue adaptée.</div>
        <div class="toolbar" style="margin-bottom:6px"><input type="search" name="q" placeholder="Ex. : Lyon, Montréal…" /><button class="btn primary" style="flex:none">Rechercher</button></div>
        <div id="cities"></div><div class="form-error" role="alert"></div>
        <div class="modal-foot">${A.state.config.city ? `<button type="button" class="btn danger" data-remove style="margin-right:auto">Retirer ma ville</button>` : ""}<button type="button" class="btn" data-cancel>Fermer</button></div></form>`,
      onMount(modal, close) {
        const f = A.$("form", modal), err = A.$(".form-error", modal), out = A.$("#cities", modal);
        A.$("[data-cancel]", modal).onclick = close;
        const save = async (c) => { await A.api("setCity", c); A.state.config = await A.api("getConfig"); close(); A.toast(c ? `Ville : ${c.name}` : "Ville retirée"); if (onDone) onDone(); };
        const rm = A.$("[data-remove]", modal); if (rm) rm.onclick = () => save(null);
        f.onsubmit = async (e) => {
          e.preventDefault(); err.textContent = ""; out.innerHTML = `<div class="muted">Recherche…</div>`;
          try {
            const list = await A.api("searchCity", { q: f.elements.q.value });
            out.innerHTML = list.length ? list.map((c, i) => `<button type="button" class="pick city" data-i="${i}"><span><b>${esc(c.name)}</b> <span class="muted">${esc([c.region, c.country].filter(Boolean).join(", "))}</span></span></button>`).join("") : `<div class="muted">Aucune ville trouvée.</div>`;
            out.querySelectorAll(".city").forEach((b) => (b.onclick = () => save({ name: list[Number(b.dataset.i)].name, lat: list[Number(b.dataset.i)].lat, lon: list[Number(b.dataset.i)].lon })));
          } catch (e2) { out.innerHTML = ""; err.textContent = A.errMsg(e2); }
        };
      },
    });
  };

  /* ================= Fiche détaillée ================= */
  A.openItemDetail = async (id) => {
    const it = await A.api("getItem", id);
    const facts = [
      ["Marque", it.brand], ["Catégorie", it.category_name ? `${it.category_emoji} ${it.category_name}` : ""],
      ["Couleur", it.color], ["Taille", it.size], ["Matière", it.material], ["Saisons", seasonLabel(it.seasons)],
      [it.status === "wishlist" ? "Prix vu" : "Prix payé", it.price != null ? A.money(it.price) : ""],
      ["Acheté le", it.status !== "wishlist" && it.purchase_date ? A.fmtDate(it.purchase_date) : ""],
      [it.status === "wishlist" ? "Où le trouver" : "Magasin", it.store],
      it.status === "wishlist" ? ["Priorité", { 1: "🔥 Prioritaire", 2: "Moyenne", 3: "Basse" }[it.priority]] : null,
      it.status === "retired" ? ["Sorti", `${reasonLabel(it.retired_reason)}${it.retired_date ? " le " + A.fmtDate(it.retired_date) : ""}${it.sold_price != null ? " pour " + A.money(it.sold_price) : ""}`] : null,
    ].filter((x) => x && x[1]);
    const url = A.safeUrl(it.url);

    A.openModal({
      title: it.name, wide: false,
      html: `<div class="detail">
        <div class="gallery">
          <div class="main" id="main">${it.photos.length ? `<img alt="" />` : esc(it.category_emoji || "👕")}</div>
          ${it.photos.length > 1 ? `<div class="thumbs">${it.photos.map((p, i) => `<button type="button" data-i="${i}" class="${i === 0 ? "on" : ""}"><img data-photo="${esc(p)}" data-thumb="1" alt="" /></button>`).join("")}</div>` : ""}
        </div>
        <div>
          ${it.category_name ? `<div>${A.catChip(it.category_name, it.category_emoji, it.category_color)}</div>` : ""}
          <dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
          ${url ? `<div><a class="ext" style="margin:0" href="${esc(url)}" target="_blank" rel="noopener">Voir l'article ↗</a></div>` : ""}
          ${it.notes ? `<p class="muted" style="white-space:pre-wrap">${esc(it.notes)}</p>` : ""}
          ${it.outfits && it.outfits.length ? `<div style="margin-top:10px"><span class="muted">Dans les tenues :</span> ${it.outfits.map((o) => `<button type="button" class="pl-chip" data-outfit="${o.id}">👔 ${esc(o.name)}</button>`).join(" ")}</div>` : ""}
          ${it.status === "owned" ? `<div class="subbox" style="margin-top:14px">
            <div class="card-head" style="margin-bottom:4px"><b>👕 Porté ${it.wear_count} fois</b>
              <button class="btn small primary" id="wear">Porté aujourd'hui</button></div>
            <div class="sub">${it.last_worn ? "Dernier port : " + esc(A.fmtDate(it.last_worn)) : "Jamais porté"}${it.cost_per_wear != null ? ` · <b class="money">${A.money(it.cost_per_wear)}</b> par port` : ""}</div>
            ${it.wears.length ? `<div class="wear-list">${it.wears.map((w) => `<div class="pay-row"><span>${esc(A.fmtDate(w.date))}</span><button class="icon-btn danger" data-wear-del="${w.id}" aria-label="Supprimer ce port">✕</button></div>`).join("")}</div>` : ""}
          </div>` : ""}
          <div class="actions-row">
            ${it.status === "wishlist" ? `<button class="btn primary" id="bought">🛍️ Je l'ai acheté</button>` : ""}
            ${it.status === "owned" ? `<button class="btn" id="retire">Sortir de la garde-robe</button>` : ""}
            ${it.status === "retired" ? `<button class="btn primary" id="restore">Remettre dans la garde-robe</button>` : ""}
            <button class="btn" id="edit">Modifier</button>
            <button class="btn danger" id="del">Supprimer</button>
          </div>
        </div>
      </div>`,
      onMount(modal, close) {
        const main = A.$("#main img", modal);
        const show = async (file) => { const src = await A.photo(file, false); if (src && main) main.src = src; };
        if (it.photos.length) show(it.photos[0]);
        A.hydratePhotos(modal);
        modal.querySelectorAll(".thumbs button").forEach((b) => (b.onclick = () => {
          modal.querySelectorAll(".thumbs button").forEach((x) => x.classList.toggle("on", x === b));
          show(it.photos[Number(b.dataset.i)]);
        }));

        const reload = async () => { A.refresh(); await A.openItemDetail(id); };
        const on = (sel, fn) => { const el = A.$(sel, modal); if (el) el.onclick = fn; };
        on("#wear", async () => { await A.api("addWear", { item_id: id }); A.toast("Porté enregistré"); reload(); });
        modal.querySelectorAll("[data-wear-del]").forEach((b) => (b.onclick = async () => { await A.api("deleteWear", Number(b.dataset.wearDel)); reload(); }));
        modal.querySelectorAll("[data-outfit]").forEach((b) => (b.onclick = () => { close(); A.state.outfitId = Number(b.dataset.outfit); A.state.view = "outfits"; A.refresh(); }));
        on("#edit", () => { close(); A.openItemForm({ item: it }); });
        on("#bought", () => { close(); A.openPurchaseForm(it); });
        on("#retire", () => { close(); A.openRetireForm(it); });
        on("#restore", async () => { await A.api("restoreItem", id); close(); A.toast("Remis dans la garde-robe"); A.refresh(); });
        on("#del", async () => {
          close();
          if (await A.confirm(`Supprimer « ${it.name} » définitivement, avec ses photos et son historique de ports ?`)) {
            await A.api("deleteItem", id);
            A.toast("Vêtement supprimé");
            A.refresh();
          } else A.openItemDetail(id);
        });
      },
    });
  };

  /* ================= Envie → achat ================= */
  A.openPurchaseForm = (it) => {
    A.openModal({
      title: `Acheté : « ${it.name} »`,
      html: `<form novalidate>
        <div class="row">
          <label class="field"><span>Prix payé</span><input type="number" name="price" min="0" step="0.01" value="${it.price ?? ""}" /></label>
          <label class="field"><span>Date d'achat</span><input type="date" name="date" value="${A.today()}" /></label>
        </div>
        <label class="field"><span>Magasin</span><input type="text" name="store" maxlength="80" value="${esc(it.store || "")}" /></label>
        <div class="hint">L'article rejoint ta garde-robe avec ses photos et ses notes.</div>
        ${footer("Ajouter à ma garde-robe")}
      </form>`,
      onMount(modal, close) {
        const f = A.$("form", modal);
        A.$("[data-cancel]", modal).onclick = close;
        f.onsubmit = async (e) => {
          e.preventDefault();
          try {
            await A.api("markPurchased", { id: it.id, price: val(f, "price"), date: val(f, "date"), store: val(f, "store") });
            close(); A.toast("Ajouté à ta garde-robe"); A.refresh();
          } catch (err) { fail(modal, err); }
        };
      },
    });
  };

  /* ================= Sortie de la garde-robe ================= */
  A.openRetireForm = (it) => {
    A.openModal({
      title: `Sortir « ${it.name} »`,
      html: `<form novalidate>
        <div class="radio-row">${A.state.meta.reasons.map((r, i) => `<label><input type="radio" name="reason" value="${r.code}" ${i === 0 ? "checked" : ""} /> ${esc(r.label)}</label>`).join("")}</div>
        <div class="row">
          <label class="field"><span>Date</span><input type="date" name="date" value="${A.today()}" /></label>
          <label class="field" id="sold-field"><span>Prix de vente</span><input type="number" name="sold_price" min="0" step="0.01" placeholder="0,00" /></label>
        </div>
        <div class="hint">La pièce reste consultable dans « Sortis » et ne compte plus dans la valeur de ta garde-robe.</div>
        ${footer("Confirmer")}
      </form>`,
      onMount(modal, close) {
        const f = A.$("form", modal);
        A.$("[data-cancel]", modal).onclick = close;
        const sync = () => (A.$("#sold-field", modal).style.display = f.elements.reason.value === "sold" ? "" : "none");
        f.querySelectorAll("[name=reason]").forEach((r) => (r.onchange = sync));
        sync();
        f.onsubmit = async (e) => {
          e.preventDefault();
          try {
            await A.api("retireItem", { id: it.id, reason: f.elements.reason.value, date: val(f, "date"), sold_price: val(f, "sold_price") });
            close(); A.toast("Pièce sortie de la garde-robe"); A.refresh();
          } catch (err) { fail(modal, err); }
        };
      },
    });
  };
})(window.Orion);
