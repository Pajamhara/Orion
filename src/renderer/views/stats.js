// Statistiques : par catégorie, par année, par marque, rentabilité (coût par port)
(function (A) {
  const TABS = [["categories", "Par catégorie"], ["years", "Par année"], ["brands", "Par marque"], ["wears", "Rentabilité"]];
  const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;

  const renderers = {
    async categories(el) {
      const rows = await A.api("spendByCategory");
      if (!rows.length) return (el.innerHTML = A.emptyState("Aucun vêtement dans ta garde-robe pour l'instant."));
      const total = rows.reduce((t, r) => t + r.n, 0);
      el.innerHTML = `<div class="card-head"><h2>Garde-robe par catégorie</h2><span class="muted">${plural(total, "pièce")}</span></div><div id="bars"></div>`;
      A.charts.hbars(A.$("#bars", el), rows.map((r) => ({
        label: `${r.emoji} ${r.name}`, color: r.color, value: r.n,
        display: `${plural(r.n, "pièce")}${r.value ? " · " + A.money(r.value) : ""}`,
        tip: `<div class="tt-title">${A.esc(r.emoji)} ${A.esc(r.name)}</div>` + A.ttLine("Pièces", r.n) + A.ttLine("Part", A.pct((r.n / total) * 100)) + A.ttLine("Valeur", A.money(r.value)) + (r.n ? A.ttLine("Prix moyen", A.money(r.value / r.n)) : ""),
      })));
    },
    async years(el) {
      const rows = await A.api("spendByYear");
      if (!rows.length) return (el.innerHTML = A.emptyState("Renseigne la date d'achat de tes vêtements pour voir tes dépenses par année."));
      el.innerHTML = `<div class="card-head"><h2>Achats par année</h2></div><div class="chart" id="chart"></div>
        <table style="margin-top:14px"><thead><tr><th>Année</th><th class="num">Pièces</th><th class="num">Total</th><th class="num">Moyenne</th></tr></thead>
        <tbody>${rows.slice().reverse().map((r) => `<tr><td>${r.year}</td><td class="num">${r.n}</td><td class="num money">${A.money(r.total)}</td><td class="num">${A.money(r.total / r.n)}</td></tr>`).join("")}</tbody></table>`;
      A.charts.bars(A.$("#chart", el), {
        labels: rows.map((r) => r.year), height: 260, series: [{ name: "Achats", color: A.cssVar("--accent"), values: rows.map((r) => r.total) }],
        tooltip: (i) => `<div class="tt-title">${rows[i].year}</div>` + A.ttLine("Total", A.money(rows[i].total)) + A.ttLine("Pièces", rows[i].n),
      });
    },
    async brands(el) {
      const rows = await A.api("byBrand");
      if (!rows.length) return (el.innerHTML = A.emptyState("Renseigne la marque de tes vêtements pour voir tes marques préférées."));
      el.innerHTML = `<div class="card-head"><h2>Marques les plus présentes</h2></div><div id="bars"></div>`;
      A.charts.hbars(A.$("#bars", el), rows.map((r) => ({
        label: r.brand, color: A.cssVar("--accent"), value: r.n, display: `${plural(r.n, "pièce")}${r.value ? " · " + A.money(r.value) : ""}`,
        tip: `<div class="tt-title">${A.esc(r.brand)}</div>` + A.ttLine("Pièces", r.n) + A.ttLine("Valeur", A.money(r.value)),
      })));
    },
    async wears(el) {
      const rows = await A.api("wearRanking");
      if (!rows.length) return (el.innerHTML = A.emptyState("Aucun port enregistré. Dans la fiche d'un vêtement, clique sur « Porté aujourd'hui »."));
      el.innerHTML = `<div class="card-head"><h2>Les plus portés</h2><span class="muted">Le coût par port baisse à chaque fois que tu portes la pièce</span></div><div id="bars"></div>`;
      A.charts.hbars(A.$("#bars", el), rows.map((r) => ({
        label: r.name, color: r.category_color || A.cssVar("--accent"), value: r.wear_count,
        display: `${r.wear_count} ×${r.cost_per_wear != null ? " · " + A.money(r.cost_per_wear) + "/port" : ""}`,
        tip: `<div class="tt-title">${A.esc(r.name)}</div>` + A.ttLine("Portés", r.wear_count) + A.ttLine("Dernier port", r.last_worn ? A.fmtDate(r.last_worn) : "—") +
          (r.price != null ? A.ttLine("Prix", A.money(r.price)) : "") + (r.cost_per_wear != null ? A.ttLine("Coût par port", A.money(r.cost_per_wear)) : ""),
      })));
    },
  };

  A.views.stats = {
    async render(root) {
      const tab = A.state.statsTab;
      root.innerHTML = `<div class="page-head"><h1>Statistiques</h1></div>
        <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>
        <section class="card" id="stats-body"></section>`;
      root.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { A.state.statsTab = b.dataset.tab; A.refresh(); }));
      await renderers[tab](A.$("#stats-body", root));
    },
  };
})(window.Orion);
