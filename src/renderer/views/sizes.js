// Tailles : ce que tu portes habituellement, marque par marque et catégorie par catégorie
(function (A) {
  const FIT = { small: "Taille petit (prendre plus grand)", normal: "Taille normalement", large: "Taille grand (prendre plus petit)" };
  const sizesText = (sizes) => sizes.map((s) => `${A.esc(s.size)}${s.n > 1 ? ` <span class="muted">(${s.n})</span>` : ""}`).join(" · ");

  A.views.sizes = {
    async render(root) {
      const ov = await A.api("sizesOverview");
      root.innerHTML = `
        <div class="page-head"><h1>Tailles</h1></div>
        ${ov.categories.length ? `<section class="card"><div class="card-head"><h2>Tes tailles habituelles</h2><span class="muted">toutes marques confondues</span></div>
          <div class="chips">${ov.categories.map((c) => `<span class="mini acc" title="${c.sizes.map((s) => s.size + " ×" + s.n).join(", ")}">${A.esc(c.emoji)} ${A.esc(c.name)} : <b>${A.esc(c.usual)}</b></span>`).join("")}</div></section>` : ""}
        <section class="card">
          <div class="card-head"><h2>Par marque</h2><span class="muted">${ov.brands.length} marque(s)</span></div>
          <div class="toolbar"><input type="search" id="q" placeholder="Filtrer les marques…" /></div>
          <div id="brands">${ov.brands.length ? ov.brands.map((b, i) => `<div class="brand" data-i="${i}" data-name="${A.esc(b.brand.toLowerCase())}">
            <div class="brand-head"><b>${A.esc(b.brand)}</b><span class="muted">${b.total} pièce${b.total > 1 ? "s" : ""}</span></div>
            <div class="brand-sizes">${b.categories.length ? b.categories.map((c) => `<div>${A.esc(c.emoji)} ${A.esc(c.name)} : ${sizesText(c.sizes)}</div>`).join("") : `<span class="muted">Aucune pièce avec une taille renseignée</span>`}</div>
            <div class="brand-fit"><select data-fit aria-label="Coupe de ${A.esc(b.brand)}">${Object.entries(FIT).map(([k, v]) => `<option value="${k}" ${b.fit === k ? "selected" : ""}>${v}</option>`).join("")}</select>
              <input type="text" data-note maxlength="300" placeholder="Note (ex. : manches longues, épaules étroites…)" value="${A.esc(b.note)}" /></div></div>`).join("")
            : A.emptyState("Aucune taille renseignée. Indique la marque et la taille de tes vêtements : Orion retrouvera ce que tu prends habituellement chez chaque marque et te le rappellera quand tu en ajoutes un.")}</div>
        </section>
        <section class="card"><div class="card-head"><h2>Ajouter une note sur une marque</h2></div>
          <form id="brand-form" novalidate><div class="row" style="align-items:end">
            <label class="field"><span>Marque</span><input type="text" name="brand" maxlength="60" placeholder="Ex. : Zara" /></label>
            <label class="field"><span>Coupe</span><select name="fit">${Object.entries(FIT).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
            <label class="field" style="flex:2"><span>Note</span><input type="text" name="note" maxlength="300" /></label>
            <label class="field" style="flex:none"><span>&nbsp;</span><button class="btn primary">Ajouter</button></label></div>
            <div class="form-error" id="brand-error"></div></form></section>`;

      A.$("#q", root).oninput = (e) => root.querySelectorAll(".brand").forEach((b) => (b.hidden = !b.dataset.name.includes(e.target.value.trim().toLowerCase())));
      root.querySelectorAll(".brand").forEach((el) => {
        const b = ov.brands[Number(el.dataset.i)];
        const save = async () => {
          await A.api("setBrandNote", { brand: b.brand, fit: A.$("[data-fit]", el).value, note: A.$("[data-note]", el).value });
          A.toast("Enregistré");
        };
        A.$("[data-fit]", el).onchange = save; A.$("[data-note]", el).onchange = save;
      });
      A.$("#brand-form", root).onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        try { await A.api("setBrandNote", { brand: f.elements.brand.value, fit: f.elements.fit.value, note: f.elements.note.value }); A.toast("Marque enregistrée"); A.refresh(); }
        catch (err) { A.$("#brand-error", root).textContent = A.errMsg(err); }
      };
    },
  };
})(window.Orion);
