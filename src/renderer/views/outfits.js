// Tenues : associer plusieurs pièces de la garde-robe et les porter d'un coup
(function (A) {
  const collage = (covers) => {
    if (!covers.length) return `<div class="collage one"><div class="empty-ph">👔</div></div>`;
    const cells = covers.length >= 4 ? covers.slice(0, 4) : [covers[0]];
    return `<div class="collage${cells.length === 1 ? " one" : ""}">${cells.map((c) => `<div class="c">${c.cover ? `<img data-photo="${A.esc(c.cover)}" data-thumb="1" alt="" />` : `<div class="cell-ph">${A.esc(c.emoji || "👕")}</div>`}</div>`).join("")}</div>`;
  };
  const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;

  A.views.outfits = {
    async render(root) {
      if (A.state.outfitId) {
        try { return await detail(root, A.state.outfitId); } catch { A.state.outfitId = null; } // tenue supprimée : retour à la liste
      }
      const list = await A.api("listOutfits");
      root.innerHTML = `
        <div class="page-head"><h1>Tenues</h1><div class="head-actions"><button class="btn primary" id="new">＋ Tenue</button></div></div>
        ${list.length ? `<div class="outfit-grid">${list.map((o) => `<button class="outfit-card" data-id="${o.id}">${collage(o.covers)}
          <div class="meta"><div class="nm">${A.esc(o.name)}</div>
            <div class="sub">${plural(o.item_count, "pièce")} · ${o.wear_count ? `portée ${o.wear_count} fois` : "jamais portée"}</div>
            ${o.unavailable ? `<span class="badge warn">${plural(o.unavailable, "pièce")} sortie${o.unavailable > 1 ? "s" : ""}</span>` : ""}</div></button>`).join("")}</div>`
          : `<section class="card">${A.emptyState("Aucune tenue pour l'instant. Associe un haut, un bas et des chaussures qui vont bien ensemble : tu pourras les porter d'un seul clic, et Orion te proposera tes tenues selon la météo.", "＋ Créer une tenue", "empty-new")}</section>`}`;
      const create = () => A.openOutfitForm();
      A.$("#new", root).onclick = create;
      const e = A.$("#empty-new", root); if (e) e.onclick = create;
      root.querySelectorAll(".outfit-card").forEach((c) => (c.onclick = () => { A.state.outfitId = Number(c.dataset.id); A.refresh(); }));
      A.hydratePhotos(root);
    },
  };

  async function detail(root, id) {
    const o = await A.api("getOutfit", id);
    const gone = o.items.filter((i) => i.status !== "owned");
    root.innerHTML = `
      <button class="btn small back" id="back">← Tenues</button>
      <div class="page-head"><div><h1>${A.esc(o.name)}</h1><div class="sub">${plural(o.items.length, "pièce")}${o.wears.length ? ` · portée ${o.wears.length} fois, dernière fois le ${A.esc(A.fmtDate(o.wears[0]))}` : " · jamais portée"}</div></div>
        <div class="head-actions">
          <button class="btn primary" id="wear">👕 Porter aujourd'hui</button>
          <button class="btn" id="wear-date">Porter à une date…</button>
          <button class="btn" id="edit">Modifier</button>
          <button class="btn danger" id="del">Supprimer</button>
        </div></div>
      ${o.notes ? `<p class="muted" style="white-space:pre-wrap">${A.esc(o.notes)}</p>` : ""}
      ${gone.length ? `<div class="warn">${plural(gone.length, "pièce")} de cette tenue ${gone.length > 1 ? "ne sont plus" : "n'est plus"} dans ta garde-robe (${A.esc(gone.map((i) => i.name).join(", "))}) : ${gone.length > 1 ? "elles seront ignorées" : "elle sera ignorée"} quand tu portes la tenue.</div>` : ""}
      <section class="card"><div class="cards mini">${o.items.map((i) => A.itemCard(i, { mini: true })).join("")}</div></section>
      ${o.wears.length ? `<section class="card"><div class="card-head"><h2>Historique</h2></div><div class="chips">${o.wears.map((d) => `<span class="mini">${A.esc(A.fmtDate(d))}</span>`).join("")}</div></section>` : ""}`;
    A.hydratePhotos(root); A.bindCards(root);

    A.$("#back", root).onclick = () => { A.state.outfitId = null; A.refresh(); };
    const wear = async (date) => {
      const r = await A.api("wearOutfit", { id, date });
      A.toast(`${plural(r.worn, "pièce")} portée${r.worn > 1 ? "s" : ""} le ${A.fmtDate(r.date)}${r.skipped ? ` (${r.skipped} ignorée${r.skipped > 1 ? "s" : ""})` : ""}`);
      A.refresh();
    };
    A.$("#wear", root).onclick = () => wear(A.today());
    A.$("#wear-date", root).onclick = () => A.openModal({
      title: "Porter la tenue à une date",
      html: `<form novalidate><label class="field"><span>Date</span><input type="date" name="date" value="${A.today()}" /></label>
        <div class="hint">Chaque pièce reçoit un port à cette date (une seule fois par jour).</div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`,
      onMount(m, close) {
        A.$("[data-cancel]", m).onclick = close;
        A.$("form", m).onsubmit = (e) => { e.preventDefault(); const d = e.target.elements.date.value; close(); wear(d); };
      },
    });
    A.$("#edit", root).onclick = () => A.openOutfitForm({ outfit: o });
    A.$("#del", root).onclick = async () => {
      if (await A.confirm(`Supprimer la tenue « ${o.name} » ? Les pièces et leur historique de ports sont conservés.`)) {
        await A.api("deleteOutfit", id); A.state.outfitId = null; A.toast("Tenue supprimée"); A.refresh();
      }
    };
  }

  // Création / modification : choisir les pièces dans la garde-robe
  A.openOutfitForm = async ({ outfit = null, itemIds = [], name = "" } = {}) => {
    const items = await A.api("listItems", { status: "owned", sort: "name" });
    const selected = outfit ? outfit.items.filter((i) => i.status === "owned").map((i) => i.id) : [...itemIds];
    A.openModal({
      title: outfit ? "Modifier la tenue" : "Nouvelle tenue", wide: false,
      html: `<form novalidate>
        <label class="field"><span>Nom</span><input type="text" name="name" maxlength="80" placeholder="Ex. : Look bureau, Week-end décontracté…" value="${A.esc(outfit ? outfit.name : name)}" /></label>
        <label class="field"><span>Notes (facultatif)</span><input type="text" name="notes" maxlength="500" value="${A.esc(outfit ? outfit.notes : "")}" /></label>
        <div class="field"><span>Pièces <b id="count"></b></span>
          <div class="toolbar" style="margin:6px 0"><input type="search" id="pfilter" placeholder="Filtrer…" />
            <select id="pcat"><option value="">Toutes les catégories</option>${A.state.categories.map((c) => `<option value="${c.id}">${A.esc(c.emoji)} ${A.esc(c.name)}</option>`).join("")}</select></div>
          <div class="pick-grid" id="pgrid">${items.length ? items.map((i) => `<button type="button" class="tile" data-id="${i.id}" data-cat="${i.category_id || ""}" data-t="${A.esc((i.name + " " + (i.brand || "")).toLowerCase())}">
            <div class="th">${i.cover ? `<img data-photo="${A.esc(i.cover)}" data-thumb="1" alt="" />` : `<span>${A.esc(i.category_emoji || "👕")}</span>`}</div><div class="nm">${A.esc(i.name)}</div></button>`).join("") : `<div class="muted" style="padding:12px">Ta garde-robe est vide : ajoute d'abord des vêtements.</div>`}</div>
        </div>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">${outfit ? "Enregistrer" : "Créer"}</button></div></form>`,
      onMount(modal, close) {
        const f = A.$("form", modal), err = A.$(".form-error", modal);
        A.$("[data-cancel]", modal).onclick = close;
        A.hydratePhotos(modal);
        const paint = () => {
          modal.querySelectorAll(".tile").forEach((t) => t.classList.toggle("on", selected.includes(Number(t.dataset.id))));
          A.$("#count", modal).textContent = selected.length ? `(${plural(selected.length, "choisie")})` : "";
        };
        paint();
        modal.querySelectorAll(".tile").forEach((t) => (t.onclick = () => {
          const id = Number(t.dataset.id), i = selected.indexOf(id);
          if (i >= 0) selected.splice(i, 1); else selected.push(id);
          paint();
        }));
        const filter = () => {
          const q = A.$("#pfilter", modal).value.trim().toLowerCase(), c = A.$("#pcat", modal).value;
          modal.querySelectorAll(".tile").forEach((t) => (t.hidden = (q && !t.dataset.t.includes(q)) || (c && t.dataset.cat !== c)));
        };
        A.$("#pfilter", modal).oninput = filter; A.$("#pcat", modal).onchange = filter;
        f.onsubmit = async (e) => {
          e.preventDefault();
          const data = { name: f.elements.name.value, notes: f.elements.notes.value, item_ids: selected };
          try {
            const id = outfit ? (await A.api("updateOutfit", outfit.id, data), outfit.id) : await A.api("addOutfit", data);
            close(); A.toast(outfit ? "Tenue modifiée" : "Tenue créée");
            A.state.outfitId = id; A.state.view = "outfits"; A.refresh();
          } catch (e2) { err.textContent = A.errMsg(e2); }
        };
      },
    });
  };
})(window.Orion);
