// Tableau de bord : chiffres clés, derniers ajouts, pièces les plus / jamais portées, envies prioritaires
(function (A) {
  const miniGrid = (items) => `<div class="cards mini">${items.map((i) => A.itemCard(i, { mini: true })).join("")}</div>`;


  const ROLE = { top: "Haut", knit: "Pull / gilet", outer: "Veste / manteau", bottom: "Bas", dress: "Robe", shoes: "Chaussures", accessory: "Accessoire" };

  // « Que mettre aujourd'hui ? » : météo du jour + pièces de la garde-robe adaptées
  async function todayCard(el, shuffle = 0) {
    const head = (extra = "") => `<div class="card-head"><h2>Que mettre aujourd'hui ?</h2><div class="head-actions">${extra}</div></div>`;
    let r;
    try { r = await A.api("suggestToday", { shuffle }); }
    catch (e) {
      el.innerHTML = head() + `<div class="warn">${A.esc(A.errMsg(e))}</div><div class="head-actions"><button class="btn small" id="retry">Réessayer</button><button class="btn small" id="city">Changer de ville</button></div>`;
      A.$("#retry", el).onclick = () => todayCard(el, shuffle); A.$("#city", el).onclick = () => A.openCityPicker(() => todayCard(el, 0));
      return;
    }
    if (!r.configured) {
      el.innerHTML = head() + `<p class="muted" style="margin:0 0 12px">Choisis ta ville : Orion regarde la météo du jour et te propose une tenue adaptée dans ta garde-robe.</p><button class="btn primary" id="city">📍 Choisir ma ville</button>`;
      A.$("#city", el).onclick = () => A.openCityPicker(() => todayCard(el, 0));
      return;
    }
    const w = r.weather, s = r.suggestion;
    el.innerHTML = head(`<button class="btn small" id="city" title="Changer de ville">📍 ${A.esc(r.city.name)}</button><button class="btn small" id="again">🔄 Autre suggestion</button>`) + `
      <div class="weather"><span class="big">${w.icon}</span><div><b>${A.esc(w.label)}</b>, ${Math.round(w.tMin)} à ${Math.round(w.tMax)} °C <span class="muted">(ressenti ${Math.round(s.feel)} °C)</span>
        <div class="sub">${w.rainProb >= 20 ? `Pluie : ${Math.round(w.rainProb)} % · ` : ""}Vent jusqu'à ${Math.round(w.windMax)} km/h</div></div></div>
      ${s.items.length ? `<div class="sug-grid">${s.items.map((i) => `<button class="sug-item" data-id="${i.id}"><div class="th">${i.cover ? `<img data-photo="${A.esc(i.cover)}" data-thumb="1" alt="" />` : `<span>${A.esc(i.category_emoji || "👕")}</span>`}</div>
        <div class="nm">${A.esc(i.name)}</div><div class="sub">${A.esc(ROLE[i.role] || "")}</div></button>`).join("")}</div>
        <div class="head-actions" style="margin:12px 0"><button class="btn primary" id="wear-now">✅ Je porte ça</button><button class="btn" id="save-outfit">💾 Enregistrer comme tenue</button></div>` : ""}
      <ul class="reasons">${s.reasons.map((x) => `<li>${A.esc(x)}</li>`).join("")}</ul>
      ${s.outfits.length ? `<div class="subbox"><b>Tes tenues qui conviennent</b>${s.outfits.map((o) => `<div class="pay-row"><span>👔 ${A.esc(o.name)} <span class="muted">· ${o.items.length} pièces</span></span><button class="btn small" data-wear-outfit="${o.id}">Porter</button></div>`).join("")}</div>` : ""}`;
    A.hydratePhotos(el);
    A.$("#city", el).onclick = () => A.openCityPicker(() => todayCard(el, 0));
    A.$("#again", el).onclick = () => todayCard(el, shuffle + 1);
    el.querySelectorAll(".sug-item").forEach((b) => (b.onclick = () => A.openItemDetail(Number(b.dataset.id))));
    const wearNow = A.$("#wear-now", el);
    if (wearNow) {
      wearNow.onclick = async () => { for (const i of s.items) await A.api("addWear", { item_id: i.id }); A.toast(`${s.items.length} pièces portées aujourd'hui`); A.refresh(); };
      A.$("#save-outfit", el).onclick = () => A.openOutfitForm({ itemIds: s.items.map((i) => i.id), name: `Tenue du ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}` });
    }
    el.querySelectorAll("[data-wear-outfit]").forEach((b) => (b.onclick = async () => { const x = await A.api("wearOutfit", { id: Number(b.dataset.wearOutfit) }); A.toast(`${x.worn} pièces portées aujourd'hui`); A.refresh(); }));
  }

  A.views.dashboard = {
    async render(root) {
      const d = await A.api("dashboard");
      const empty = d.ownedCount === 0 && d.wishCount === 0 && d.retiredCount === 0;

      root.innerHTML = `
        <div class="page-head"><h1>Tableau de bord</h1>
          <div class="head-actions"><button class="btn" id="add-wish">＋ Envie</button><button class="btn primary" id="add">＋ Vêtement</button></div></div>
        ${empty ? `<section class="card">${A.emptyState("Bienvenue dans Orion ! Ajoute tes vêtements avec leurs photos, leur prix et leur date d'achat, et note ici les pièces que tu hésites à acheter. Orion te montre ce que vaut ta garde-robe, ce que tu portes vraiment et ce que tu ne mets jamais.", "＋ Ajouter mon premier vêtement", "first")}</section>` : `
        <div class="kpis four">
          <div class="kpi"><div class="label">Pièces en garde-robe</div><div class="value">${d.ownedCount}</div><div class="sub">${d.unpriced ? d.unpriced + " sans prix" : "&nbsp;"}</div></div>
          <div class="kpi money"><div class="label">Valeur de la garde-robe</div><div class="value">${A.money(d.ownedValue)}</div><div class="sub">prix d'achat cumulé</div></div>
          <div class="kpi"><div class="label">Achats ${A.esc(d.today.slice(0, 4))}</div><div class="value">${A.money(d.yearSpent)}</div><div class="sub">${d.yearCount} pièce(s)</div></div>
          <div class="kpi money"><div class="label">Budget des envies</div><div class="value">${A.money(d.wishTotal)}</div><div class="sub">${d.wishCount} envie(s)</div></div>
        </div>
        <section class="card" id="today"><div class="card-head"><h2>Que mettre aujourd'hui ?</h2></div><div class="muted">Chargement de la météo…</div></section>
        ${d.recent.length ? `<section class="card"><div class="card-head"><h2>Derniers ajouts</h2></div>${miniGrid(d.recent)}</section>` : ""}
        <div class="grid-2">
          <section class="card"><div class="card-head"><h2>Les plus portés</h2></div><div id="worn"></div></section>
          <section class="card"><div class="card-head"><h2>Jamais portés</h2><span class="muted">depuis plus de 2 mois</span></div>
            ${d.unworn.length ? miniGrid(d.unworn) : `<div class="empty" style="padding:18px">Rien à signaler : tout a été porté.</div>`}</section>
        </div>
        ${d.topWishes.length ? `<section class="card"><div class="card-head"><h2>Envies prioritaires</h2></div>${miniGrid(d.topWishes)}</section>` : ""}`}`;

      A.$("#add", root).onclick = () => A.openItemForm({ status: "owned" });
      A.$("#add-wish", root).onclick = () => A.openItemForm({ status: "wishlist" });
      const first = A.$("#first", root); if (first) first.onclick = () => A.openItemForm({ status: "owned" });
      if (empty) return;
      todayCard(A.$("#today", root));

      const worn = A.$("#worn", root);
      worn.innerHTML = d.mostWorn.length
        ? d.mostWorn.map((i) => `<div class="pay-row"><span class="item-name">${A.esc(i.category_emoji || "👕")} ${A.esc(i.name)}<small>${A.esc(i.brand || "")}</small></span>
            <span style="text-align:right">${i.wear_count} ×<div class="sub">${i.cost_per_wear != null ? A.money(i.cost_per_wear) + " / port" : ""}</div></span></div>`).join("")
        : `<div class="empty" style="padding:18px">Ouvre une fiche et clique sur « Porté aujourd'hui » pour suivre ce que tu mets vraiment.</div>`;
      A.hydratePhotos(root); A.bindCards(root);
    },
  };
})(window.Orion);
