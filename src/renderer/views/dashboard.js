// Tableau de bord : chiffres clés, derniers ajouts, pièces les plus / jamais portées, envies prioritaires
(function (A) {
  const miniGrid = (items) => `<div class="cards mini">${items.map((i) => A.itemCard(i, { mini: true })).join("")}</div>`;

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

      const worn = A.$("#worn", root);
      worn.innerHTML = d.mostWorn.length
        ? d.mostWorn.map((i) => `<div class="pay-row"><span class="item-name">${A.esc(i.category_emoji || "👕")} ${A.esc(i.name)}<small>${A.esc(i.brand || "")}</small></span>
            <span style="text-align:right">${i.wear_count} ×<div class="sub">${i.cost_per_wear != null ? A.money(i.cost_per_wear) + " / port" : ""}</div></span></div>`).join("")
        : `<div class="empty" style="padding:18px">Ouvre une fiche et clique sur « Porté aujourd'hui » pour suivre ce que tu mets vraiment.</div>`;
      A.hydratePhotos(root); A.bindCards(root);
    },
  };
})(window.Orion);
