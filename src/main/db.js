// Base SQLite d'Orion : catégories, vêtements (garde-robe, envies, sortis), photos, portés
const Database = require("better-sqlite3");

let db = null;

const DEFAULT_CATEGORIES = [
  ["Hauts", "👕", "#6fa8dc"],
  ["Pulls & gilets", "🧶", "#8b78d0"],
  ["Pantalons & shorts", "👖", "#4fb3c9"],
  ["Robes & jupes", "👗", "#c27bc4"],
  ["Vestes & manteaux", "🧥", "#e0894f"],
  ["Chaussures", "👟", "#4fb98a"],
  ["Accessoires", "🧣", "#e0c25f"],
  ["Sous-vêtements", "🩲", "#a3b45f"],
  ["Sport", "🏃", "#7fd1c8"],
  ["Autre", "📦", "#8b8fa3"],
];

const SEASONS = [["spring", "Printemps"], ["summer", "Été"], ["autumn", "Automne"], ["winter", "Hiver"]];
const REASONS = [["given", "Donné"], ["sold", "Vendu"], ["worn", "Usé / abîmé"], ["lost", "Perdu"]];
const STATUSES = ["wishlist", "owned", "retired"];
const PHOTO_RE = /^[A-Za-z0-9-]{8,64}$/;

function init(file) {
  db = new Database(file);
  db.pragma("foreign_keys = ON");
  migrate();
  return db;
}

function close() {
  if (db) db.close();
  db = null;
}

function migrate() {
  const version = db.pragma("user_version", { simple: true });
  if (version < 1) {
    db.exec(`
      CREATE TABLE categories (
        id    INTEGER PRIMARY KEY AUTOINCREMENT,
        name  TEXT NOT NULL UNIQUE,
        emoji TEXT NOT NULL DEFAULT '📦',
        color TEXT NOT NULL DEFAULT '#ee8fb5'
      );
      CREATE TABLE items (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        name           TEXT NOT NULL,
        brand          TEXT NOT NULL DEFAULT '',
        category_id    INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        color          TEXT NOT NULL DEFAULT '',
        size           TEXT NOT NULL DEFAULT '',
        material       TEXT NOT NULL DEFAULT '',
        seasons        TEXT NOT NULL DEFAULT '',          -- vide = toutes saisons ; sinon spring,summer,autumn,winter
        status         TEXT NOT NULL DEFAULT 'owned' CHECK (status IN ('wishlist','owned','retired')),
        price          REAL CHECK (price IS NULL OR price >= 0),   -- NULL = prix inconnu
        purchase_date  TEXT,
        store          TEXT NOT NULL DEFAULT '',
        url            TEXT NOT NULL DEFAULT '',
        priority       INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),  -- envies : 1 = haute
        retired_date   TEXT,
        retired_reason TEXT,
        sold_price     REAL,
        notes          TEXT NOT NULL DEFAULT '',
        created_at     TEXT NOT NULL DEFAULT (date('now'))
      );
      CREATE INDEX idx_items_status ON items(status);
      CREATE TABLE item_photos (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id  INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        file     TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_photos_item ON item_photos(item_id);
      CREATE TABLE wears (
        id      INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        date    TEXT NOT NULL
      );
      CREATE INDEX idx_wears_item ON wears(item_id, date);
    `);
    const ins = db.prepare("INSERT INTO categories (name, emoji, color) VALUES (?, ?, ?)");
    for (const c of DEFAULT_CATEGORIES) ins.run(...c);
    db.pragma("user_version = 1");
  }
}

/* ---------- Utilitaires ---------- */

const pad = (n) => String(n).padStart(2, "0");
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return localDate(new Date(y, m - 1, d + n));
};
const round2 = (n) => Math.round(Number(n) * 100) / 100;
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const dateOrNull = (v) => (isDate(v) ? v : null);
const priceOrNull = (v) => {
  if (v === "" || v == null) return null;
  const n = round2(v);
  if (!Number.isFinite(n) || n < 0) throw new Error("Le prix doit être un nombre positif ou nul.");
  return n;
};

function need(cond, message) {
  if (!cond) throw new Error(message);
}

function cleanItem(d) {
  const name = str(d.name, 120);
  need(name, "Le nom est obligatoire.");
  const status = STATUSES.includes(d.status) ? d.status : "owned";
  const seasonCodes = SEASONS.map((s) => s[0]);
  const seasons = (Array.isArray(d.seasons) ? d.seasons : String(d.seasons || "").split(","))
    .filter((s) => seasonCodes.includes(s))
    .join(",");
  const priority = [1, 2, 3].includes(Number(d.priority)) ? Number(d.priority) : 2;
  return {
    name,
    brand: str(d.brand, 60),
    category_id: d.category_id ? Number(d.category_id) : null,
    color: str(d.color, 40),
    size: str(d.size, 20),
    material: str(d.material, 60),
    seasons: seasons.split(",").length === 4 ? "" : seasons, // les 4 saisons cochées = toutes saisons
    status,
    price: priceOrNull(d.price),
    purchase_date: dateOrNull(d.purchase_date),
    store: str(d.store, 80),
    url: str(d.url, 300),
    priority,
    notes: str(d.notes, 1000),
  };
}

function setPhotos(itemId, files) {
  db.prepare("DELETE FROM item_photos WHERE item_id = ?").run(itemId);
  const ins = db.prepare("INSERT INTO item_photos (item_id, file, position) VALUES (?, ?, ?)");
  (Array.isArray(files) ? files : []).filter((f) => PHOTO_RE.test(String(f))).slice(0, 12).forEach((f, i) => ins.run(itemId, f, i));
}

/* ---------- Requêtes ---------- */

const ITEM_SELECT = `
  SELECT i.*, c.name AS category_name, c.emoji AS category_emoji, c.color AS category_color,
    (SELECT file FROM item_photos p WHERE p.item_id = i.id ORDER BY position, id LIMIT 1) AS cover,
    (SELECT COUNT(*) FROM item_photos p WHERE p.item_id = i.id) AS photo_count,
    (SELECT COUNT(*) FROM wears w WHERE w.item_id = i.id) AS wear_count,
    (SELECT MAX(date) FROM wears w WHERE w.item_id = i.id) AS last_worn
  FROM items i LEFT JOIN categories c ON c.id = i.category_id`;

const SORTS = {
  recent: "COALESCE(i.purchase_date, i.created_at) DESC, i.id DESC",
  price_desc: "(i.price IS NULL), i.price DESC, i.id DESC",
  price_asc: "(i.price IS NULL), i.price ASC, i.id DESC",
  worn: "wear_count DESC, i.id DESC",
  unworn: "wear_count ASC, COALESCE(i.purchase_date, i.created_at) ASC",
  name: "i.name COLLATE NOCASE",
  priority: "i.priority ASC, (i.price IS NULL), i.price ASC, i.id DESC",
};

const withCpw = (r) => ({ ...r, cost_per_wear: r.price != null && r.wear_count > 0 ? r.price / r.wear_count : null });

const api = {
  meta: () => ({
    seasons: SEASONS.map(([code, label]) => ({ code, label })),
    reasons: REASONS.map(([code, label]) => ({ code, label })),
  }),

  /* ----- Catégories ----- */
  listCategories: () =>
    db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM items i WHERE i.category_id = c.id AND i.status = 'owned') AS owned_count
         FROM categories c ORDER BY c.id`
      )
      .all(),

  addCategory: ({ name, emoji, color }) => {
    name = str(name, 40);
    need(name, "Le nom est obligatoire.");
    return db
      .prepare("INSERT INTO categories (name, emoji, color) VALUES (?, ?, ?)")
      .run(name, str(emoji || "📦", 8), /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#ee8fb5").lastInsertRowid;
  },

  deleteCategory: (id) => db.prepare("DELETE FROM categories WHERE id = ?").run(id).changes,

  /* ----- Vêtements ----- */
  listItems: ({ q, category_id, status, season, sort } = {}) => {
    const where = [];
    const p = {};
    if (STATUSES.includes(status)) { where.push("i.status = @st"); p.st = status; }
    if (category_id) { where.push("i.category_id = @cat"); p.cat = Number(category_id); }
    if (season && SEASONS.some((s) => s[0] === season)) { where.push("(i.seasons = '' OR i.seasons LIKE '%' || @season || '%')"); p.season = season; }
    if (q && String(q).trim()) {
      p.like = `%${String(q).trim().replace(/,/g, ".").replace(/[%_]/g, "")}%`;
      where.push(
        `(i.name LIKE @like OR i.brand LIKE @like OR i.color LIKE @like OR i.size LIKE @like OR i.material LIKE @like
          OR i.store LIKE @like OR i.notes LIKE @like OR c.name LIKE @like OR CAST(i.price AS TEXT) LIKE @like)`
      );
    }
    return db
      .prepare(`${ITEM_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${SORTS[sort] || SORTS.recent}`)
      .all(p)
      .map(withCpw);
  },

  getItem: (id) => {
    const item = db.prepare(`${ITEM_SELECT} WHERE i.id = ?`).get(id);
    need(item, "Vêtement introuvable.");
    return {
      ...withCpw(item),
      photos: db.prepare("SELECT file FROM item_photos WHERE item_id = ? ORDER BY position, id").all(id).map((r) => r.file),
      wears: db.prepare("SELECT id, date FROM wears WHERE item_id = ? ORDER BY date DESC, id DESC LIMIT 200").all(id),
    };
  },

  addItem: (data) =>
    db.transaction(() => {
      const c = cleanItem(data);
      const id = db
        .prepare(
          `INSERT INTO items (name, brand, category_id, color, size, material, seasons, status, price, purchase_date,
             store, url, priority, notes)
           VALUES (@name, @brand, @category_id, @color, @size, @material, @seasons, @status, @price, @purchase_date,
             @store, @url, @priority, @notes)`
        )
        .run(c).lastInsertRowid;
      setPhotos(id, data.photos);
      return id;
    })(),

  updateItem: (id, data) =>
    db.transaction(() => {
      const cur = db.prepare("SELECT status FROM items WHERE id = ?").get(id);
      need(cur, "Vêtement introuvable.");
      const c = cleanItem({ ...data, status: cur.status }); // le statut ne change que par les actions dédiées
      db.prepare(
        `UPDATE items SET name=@name, brand=@brand, category_id=@category_id, color=@color, size=@size, material=@material,
           seasons=@seasons, price=@price, purchase_date=@purchase_date, store=@store, url=@url, priority=@priority, notes=@notes
         WHERE id=@id`
      ).run({ ...c, id });
      if (Array.isArray(data.photos)) setPhotos(id, data.photos);
    })(),

  deleteItem: (id) => db.prepare("DELETE FROM items WHERE id = ?").run(id).changes,

  // Une envie devient un achat : prix réellement payé, date, magasin
  markPurchased: ({ id, price, date, store }) => {
    const d = isDate(date) ? date : localDate();
    return db
      .prepare(
        `UPDATE items SET status = 'owned', price = ?, purchase_date = ?, store = COALESCE(NULLIF(?, ''), store)
         WHERE id = ?`
      )
      .run(priceOrNull(price), d, str(store, 80), id).changes;
  },

  // Sortie de la garde-robe : donné, vendu, usé, perdu
  retireItem: ({ id, reason, date, sold_price }) => {
    need(REASONS.some((r) => r[0] === reason), "Motif invalide.");
    return db
      .prepare("UPDATE items SET status = 'retired', retired_reason = ?, retired_date = ?, sold_price = ? WHERE id = ?")
      .run(reason, isDate(date) ? date : localDate(), reason === "sold" ? priceOrNull(sold_price) : null, id).changes;
  },

  restoreItem: (id) =>
    db.prepare("UPDATE items SET status = 'owned', retired_reason = NULL, retired_date = NULL, sold_price = NULL WHERE id = ?").run(id).changes,

  /* ----- Portés ----- */
  addWear: ({ item_id, date }) => {
    const d = isDate(date) ? date : localDate();
    const existing = db.prepare("SELECT id FROM wears WHERE item_id = ? AND date = ?").get(item_id, d);
    if (existing) return existing.id;
    return db.prepare("INSERT INTO wears (item_id, date) VALUES (?, ?)").run(item_id, d).lastInsertRowid;
  },

  deleteWear: (id) => db.prepare("DELETE FROM wears WHERE id = ?").run(id).changes,

  /* ----- Tableau de bord et statistiques ----- */
  dashboard: () => {
    const today = localDate();
    const owned = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(price), 0) AS value, COALESCE(SUM(price IS NULL), 0) AS unpriced FROM items WHERE status = 'owned'").get();
    const wish = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(price), 0) AS total FROM items WHERE status = 'wishlist'").get();
    const year = db
      .prepare("SELECT COALESCE(SUM(price), 0) AS v, COUNT(*) AS n FROM items WHERE status != 'wishlist' AND substr(purchase_date, 1, 4) = ?")
      .get(today.slice(0, 4));
    const limit = addDays(today, -60);
    const ownedItems = api.listItems({ status: "owned", sort: "recent" });
    return {
      today,
      ownedCount: owned.n,
      ownedValue: owned.value,
      unpriced: owned.unpriced,
      wishCount: wish.n,
      wishTotal: wish.total,
      yearSpent: year.v,
      yearCount: year.n,
      retiredCount: db.prepare("SELECT COUNT(*) AS n FROM items WHERE status = 'retired'").get().n,
      recent: ownedItems.slice(0, 6),
      // Pièces jamais portées depuis plus de 60 jours : candidates au tri
      unworn: ownedItems.filter((i) => i.wear_count === 0 && (i.purchase_date || i.created_at) <= limit).slice(0, 6),
      mostWorn: ownedItems.filter((i) => i.wear_count > 0).sort((a, b) => b.wear_count - a.wear_count).slice(0, 5),
      topWishes: api.listItems({ status: "wishlist", sort: "priority" }).slice(0, 4),
    };
  },

  spendByCategory: () =>
    db
      .prepare(
        `SELECT i.category_id AS id, COALESCE(c.name, 'Sans catégorie') AS name, COALESCE(c.emoji, '📦') AS emoji,
                COALESCE(c.color, '#8b8fa3') AS color, COUNT(*) AS n, COALESCE(SUM(i.price), 0) AS value
         FROM items i LEFT JOIN categories c ON c.id = i.category_id
         WHERE i.status = 'owned' GROUP BY i.category_id ORDER BY n DESC, value DESC`
      )
      .all(),

  spendByYear: () =>
    db
      .prepare(
        `SELECT substr(purchase_date, 1, 4) AS year, COALESCE(SUM(price), 0) AS total, COUNT(*) AS n
         FROM items WHERE status != 'wishlist' AND purchase_date IS NOT NULL GROUP BY year ORDER BY year`
      )
      .all(),

  byBrand: () =>
    db
      .prepare(
        `SELECT brand, COUNT(*) AS n, COALESCE(SUM(price), 0) AS value FROM items
         WHERE status = 'owned' AND brand != '' GROUP BY brand COLLATE NOCASE ORDER BY n DESC, value DESC LIMIT 15`
      )
      .all(),

  wearRanking: () =>
    api
      .listItems({ status: "owned", sort: "worn" })
      .filter((i) => i.wear_count > 0)
      .slice(0, 20),

  // Fichiers de photos référencés (utilisé par le ménage des photos orphelines)
  photoFiles: () => db.prepare("SELECT DISTINCT file FROM item_photos").all().map((r) => r.file),
};

function backupTo(file) {
  return db.backup(file);
}

module.exports = { init, close, backupTo, api, DEFAULT_CATEGORIES, PHOTO_RE };
