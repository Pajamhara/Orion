// Garde-robe (pièces possédées ou sorties) et Envies (liste d'achats envisagés)
(function (A) {
  const SORTS = {
    recent: "Plus récents", price_desc: "Prix décroissant", price_asc: "Prix croissant",
    worn: "Les plus portés", unworn: "Les moins portés", name: "Nom",
  };
  const WISH_SORTS = { priority: "Priorité", price_asc: "Prix croissant", price_desc: "Prix décroissant", recent: "Plus récentes", name: "Nom" };

  const options = (map, sel) => Object.entries(map).map(([v, l]) => `<option value="${v}" ${sel === v ? "selected" : ""}>${A.esc(l)}</option>`).join("");
  const catOptions = (sel) => `<option value="">Toutes les catégories</option>` +
    A.state.categories.map((c) => `<option value="${c.id}" ${String(sel) === String(c.id) ? "selected" : ""}>${A.esc(c.emoji)} ${A.esc(c.name)}</option>`).join("");

  /* ================= Garde-robe ================= */
  A.views.wardrobe = {
    async render(root) {
      const f = A.state.wardrobe;
      root.innerHTML = `
        <div class="page-head"><h1>Garde-robe</h1>
          <div class="head-actions"><button class="btn" id="export">Exporter en CSV</button><button class="btn primary" id="add">＋ Vêtement</button></div></div>
        <section class="card">
          <div class="toolbar">
            <div class="segmented inline" role="group" aria-label="Affichage">
              <button type="button" data-st="owned" class="${f.status === "owned" ? "on" : ""}">Ma garde-robe</button>
              <button type="button" data-st="retired" class="${f.status === "retired" ? "on" : ""}">Sortis</button>
            </div>
            <input type="search" id="q" placeholder="Rechercher : nom, marque, couleur, taille, magasin…" value="${A.esc(f.q)}" />
            <select id="cat">${catOptions(f.category_id)}</select>
            <select id="season"><option value="">Toutes saisons</option>${A.state.meta.seasons.map((s) => `<option value="${s.code}" ${f.season === s.code ? "selected" : ""}>${A.esc(s.label)}</option>`).join("")}</select>
            <select id="sort">${options(SORTS, f.sort)}</select>
          </div>
          <div id="summary" class="muted" style="margin-bottom:12px"></div>
          <div id="results"></div>
        </section>`;

      A.$("#add", root).onclick = () => A.openItemForm({ status: "owned" });
      A.$("#export", root).onclick = async () => { if (await A.api("exportItemsCsv")) A.toast("Garde-robe exportée"); };
      root.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => { f.status = b.dataset.st; A.refresh(); }));

      const out = A.$("#results", root), sum = A.$("#summary", root);
      const q = A.$("#q", root), cat = A.$("#cat", root), season = A.$("#season", root), sort = A.$("#sort", root);
      let timer, seq = 0;
      const run = async () => {
        const mine = ++seq;
        f.q = q.value; f.category_id = cat.value; f.season = season.value; f.sort = sort.value;
        const rows = await A.api("listItems", { status: f.status, q: f.q, category_id: f.category_id || null, season: f.season || null, sort: f.sort });
        if (mine !== seq) return;
        const filtered = f.q || f.category_id || f.season;
        if (!rows.length) {
          sum.textContent = "";
          out.innerHTML = A.emptyState(
            filtered ? "Aucun vêtement ne correspond à ces critères."
              : f.status === "retired" ? "Aucune pièce sortie pour l'instant."
              : "Ta garde-robe est vide. Ajoute tes vêtements avec leurs photos pour les retrouver en un coup d'œil.",
            filtered || f.status === "retired" ? "" : "＋ Ajouter un vêtement", "empty-add");
          const b = A.$("#empty-add", out); if (b) b.onclick = () => A.openItemForm({ status: "owned" });
          return;
        }
        const total = rows.reduce((t, r) => t + (r.price || 0), 0);
        const unpriced = rows.filter((r) => r.price == null).length;
        sum.innerHTML = `${rows.length} pièce(s)${total ? ` · valeur <b class="money">${A.money(total)}</b>` : ""}${unpriced ? ` · ${unpriced} sans prix` : ""}`;
        out.innerHTML = `<div class="cards">${rows.map((r) => A.itemCard(r)).join("")}</div>`;
        A.hydratePhotos(out); A.bindCards(out);
      };
      q.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 180); };
      [cat, season, sort].forEach((el) => (el.onchange = run));
      run();
    },
  };

  /* ================= Envies ================= */
  A.views.wishlist = {
    async render(root) {
      const f = A.state.wishlist;
      root.innerHTML = `
        <div class="page-head"><h1>Envies</h1>
          <div class="head-actions"><button class="btn primary" id="add">＋ Envie</button></div></div>
        <section class="card">
          <div class="toolbar">
            <input type="search" id="q" placeholder="Rechercher une envie…" value="${A.esc(f.q)}" />
            <select id="cat">${catOptions(f.category_id)}</select>
            <select id="sort">${options(WISH_SORTS, f.sort)}</select>
          </div>
          <div id="summary" class="muted" style="margin-bottom:12px"></div>
          <div id="results"></div>
        </section>`;

      A.$("#add", root).onclick = () => A.openItemForm({ status: "wishlist" });
      const out = A.$("#results", root), sum = A.$("#summary", root);
      const q = A.$("#q", root), cat = A.$("#cat", root), sort = A.$("#sort", root);
      let timer, seq = 0;
      const run = async () => {
        const mine = ++seq;
        f.q = q.value; f.category_id = cat.value; f.sort = sort.value;
        const rows = await A.api("listItems", { status: "wishlist", q: f.q, category_id: f.category_id || null, sort: f.sort });
        if (mine !== seq) return;
        if (!rows.length) {
          sum.textContent = "";
          out.innerHTML = A.emptyState(f.q || f.category_id ? "Aucune envie ne correspond." : "Aucune envie pour l'instant. Note ici les pièces que tu hésites à acheter, avec une photo, le prix et le lien.", f.q || f.category_id ? "" : "＋ Ajouter une envie", "empty-add");
          const b = A.$("#empty-add", out); if (b) b.onclick = () => A.openItemForm({ status: "wishlist" });
          return;
        }
        const total = rows.reduce((t, r) => t + (r.price || 0), 0);
        sum.innerHTML = `${rows.length} envie(s) · budget <b class="money">${A.money(total)}</b>`;
        out.innerHTML = `<div class="cards">${rows.map((r) => A.itemCard(r)).join("")}</div>`;
        A.hydratePhotos(out); A.bindCards(out);
      };
      q.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 180); };
      cat.onchange = run; sort.onchange = run;
      run();
    },
  };
})(window.Orion);
