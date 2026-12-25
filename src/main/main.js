const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage, nativeTheme, net } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const AdmZip = require("adm-zip");

const config = require("./config");
const db = require("./db");
const updater = require("./updater");
const weather = require("./weather");

let win = null;
let tray = null;
// Au démarrage de l'ordinateur, Windows relance l'application avec cet argument : elle reste alors dans la zone de notification
const LOGIN_OPTIONS = { args: ["--hidden"] };
const startHidden = process.argv.includes("--hidden") || (process.platform === "darwin" && app.getLoginItemSettings().wasOpenedAtLogin);

let quitting = false; // vrai quand l'utilisateur quitte vraiment l'application

const iconFile = () =>
  path.join(__dirname, "../../build", process.platform === "win32" ? "icon.ico" : "icon.png");

function showWindow() {
  if (!win || win.isDestroyed()) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", showWindow);
}

app.on("before-quit", () => {
  quitting = true;
});

/* ---------- Photos : stockées en fichiers JPEG dans le dossier de données ---------- */

const photosDir = () => path.join(app.getPath("userData"), "photos");
const dbFile = () => path.join(app.getPath("userData"), "orion.db");
const isJpeg = (b) => b && b.length > 3 && b.length <= 12 * 1024 * 1024 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

// Supprime les photos qui ne sont plus rattachées à aucun vêtement
function cleanupPhotos() {
  try {
    const used = new Set(db.api.photoFiles());
    for (const f of fs.readdirSync(photosDir())) {
      const m = /^([A-Za-z0-9-]+?)(_t)?\.jpg$/.exec(f);
      if (m && !used.has(m[1])) fs.unlinkSync(path.join(photosDir(), f));
    }
  } catch (e) {
    console.error("[photos] ménage impossible :", e.message);
  }
}


/* ---------- Réseau : météo (Open-Meteo). Seul ce processus accède à Internet ; l'interface n'a aucun accès direct. ---------- */

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await net.fetch(url, { signal: ctrl.signal, headers: { "User-Agent": `Orion/${app.getVersion()} (https://github.com/Pajamhara/orion)` } });
    if (!r.ok) throw new Error(`Le service météo a répondu par une erreur (${r.status}).`);
    return await r.json();
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Le service météo ne répond pas. Réessaie dans un instant.");
    if (/net::|fetch failed|ENOTFOUND|ECONN/i.test(String(e.message))) throw new Error("Impossible de joindre le service météo : vérifie ta connexion Internet.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

let weatherCache = null;
const localDay = () => new Date().toLocaleDateString("sv-SE");
async function currentWeather(city) {
  const key = `${city.lat},${city.lon},${localDay()}`;
  if (weatherCache && weatherCache.key === key && Date.now() - weatherCache.at < 30 * 60 * 1000) return weatherCache.data;
  const data = await weather.fetchForecast(fetchJson, city);
  weatherCache = { key, at: Date.now(), data };
  return data;
}
const slim = (i) => ({ id: i.id, name: i.name, brand: i.brand, size: i.size, category_name: i.category_name, category_emoji: i.category_emoji, category_color: i.category_color, cover: i.cover, role: i.role, wear_count: i.wear_count, last_worn: i.last_worn });

/* ---------- API exposée au renderer ---------- */

const api = {
  ...db.api,

  // Les modifications de vêtements déclenchent le ménage des photos devenues inutiles
  addItem: (data) => { const id = db.api.addItem(data); cleanupPhotos(); return id; },
  updateItem: (id, data) => { db.api.updateItem(id, data); cleanupPhotos(); },
  deleteItem: (id) => { const r = db.api.deleteItem(id); cleanupPhotos(); return r; },

  // Reçoit une photo déjà redimensionnée par l'interface (grande version + miniature)
  savePhoto: ({ full, thumb }) => {
    const f = Buffer.from(full || []), t = Buffer.from(thumb || []);
    if (!isJpeg(f) || !isJpeg(t)) throw new Error("Image invalide.");
    const id = crypto.randomUUID();
    fs.mkdirSync(photosDir(), { recursive: true });
    fs.writeFileSync(path.join(photosDir(), `${id}.jpg`), f);
    fs.writeFileSync(path.join(photosDir(), `${id}_t.jpg`), t);
    return id;
  },

  // Renvoie une photo sous forme d'URL de données (null si elle n'existe pas)
  getPhoto: (file, thumb) => {
    if (!db.PHOTO_RE.test(String(file))) return null;
    const p = path.join(photosDir(), `${file}${thumb ? "_t" : ""}.jpg`);
    return fs.existsSync(p) ? "data:image/jpeg;base64," + fs.readFileSync(p).toString("base64") : null;
  },

  version: () => app.getVersion(),
  getConfig: () => config.get(),
  setConfig: (patch) => {
    const c = config.save(patch || {});
    if (patch && patch.theme) nativeTheme.themeSource = c.theme;
    return c;
  },

  checkUpdates: () => updater.check({ isManual: true }),
  // Météo et suggestion du jour
  searchCity: ({ q }) => weather.searchCity(fetchJson, q),
  setCity: (c) => { config.save({ city: c || null }); weatherCache = null; return config.get().city; },
  suggestToday: async ({ shuffle = 0 } = {}) => {
    const city = config.get().city;
    if (!city) return { configured: false };
    const w = await currentWeather(city);
    const { items, outfits } = db.api.suggestionData();
    const seed = Math.floor(Date.now() / 86400000) * 1000 + (Number(shuffle) | 0); // change chaque jour, et à chaque « autre suggestion »
    const s = weather.suggest({ weather: w, items, outfits, today: localDay(), seed });
    return {
      configured: true, city, weather: w,
      suggestion: { ...s, items: s.items.map(slim), outfits: s.outfits.map((o) => ({ id: o.id, name: o.name, items: o.items.map(slim) })) },
    };
  },

  updateDownload: () => updater.download(),
  updateInstall: () => updater.install(),
  updateOpenPage: () => updater.openPage(),

  exportItemsCsv: async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Exporter la garde-robe",
      defaultPath: `orion-garde-robe-${stamp}.csv`,
      filters: [{ name: "Fichier CSV", extensions: ["csv"] }],
    });
    if (canceled || !filePath) return false;
    const STATUS = { owned: "Garde-robe", wishlist: "Envie", retired: "Sorti" };
    const REASON = { given: "Donné", sold: "Vendu", worn: "Usé", lost: "Perdu" };
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const num = (n) => (n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","));
    const head = ["Nom", "Marque", "Catégorie", "Couleur", "Taille", "Matière", "Statut", "Prix", "Date d'achat", "Magasin", "Portés", "Coût par port", "Motif de sortie", "Prix de vente", "Notes"];
    const rows = db.api.listItems({}).map((i) => [
      i.name, i.brand, i.category_name, i.color, i.size, i.material, STATUS[i.status], num(i.price), i.purchase_date, i.store,
      i.wear_count, num(i.cost_per_wear), REASON[i.retired_reason], num(i.sold_price), i.notes,
    ]);
    // BOM UTF-8 + point-virgule : s'ouvre correctement dans Excel en français
    const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
    fs.writeFileSync(filePath, csv, "utf8");
    return true;
  },

  // Sauvegarde = un fichier .zip contenant la base ET toutes les photos
  backup: async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Sauvegarder les données Orion",
      defaultPath: `orion-sauvegarde-${stamp}.zip`,
      filters: [{ name: "Sauvegarde Orion", extensions: ["zip"] }],
    });
    if (canceled || !filePath) return false;
    const tmp = path.join(app.getPath("temp"), `orion-${Date.now()}.db`);
    await db.backupTo(tmp);
    try {
      const zip = new AdmZip();
      zip.addFile("orion.db", fs.readFileSync(tmp));
      if (fs.existsSync(photosDir())) {
        for (const f of fs.readdirSync(photosDir())) {
          if (/^[A-Za-z0-9-]+(_t)?\.jpg$/.test(f)) zip.addFile(`photos/${f}`, fs.readFileSync(path.join(photosDir(), f)));
        }
      }
      zip.writeZip(filePath);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return true;
  },

  restore: async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Restaurer une sauvegarde Orion",
      filters: [{ name: "Sauvegarde Orion", extensions: ["zip"] }],
      properties: ["openFile"],
    });
    if (canceled || !filePaths[0]) return false;

    // Vérifie que l'archive contient bien une base Orion valide
    const Database = require("better-sqlite3");
    const tmp = path.join(app.getPath("temp"), `orion-restore-${Date.now()}.db`);
    let entries;
    try {
      const zip = new AdmZip(filePaths[0]);
      entries = zip.getEntries();
      const dbEntry = entries.find((e) => e.entryName === "orion.db");
      if (!dbEntry) throw new Error("base absente");
      fs.writeFileSync(tmp, dbEntry.getData());
      const probe = new Database(tmp, { readonly: true, fileMustExist: true });
      probe.prepare("SELECT 1 FROM items LIMIT 1").get();
      probe.prepare("SELECT 1 FROM categories LIMIT 1").get();
      probe.close();
    } catch {
      fs.rmSync(tmp, { force: true });
      dialog.showErrorBox("Fichier invalide", "Ce fichier n'est pas une sauvegarde Orion valide.");
      return false;
    }

    const { response } = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Restaurer la sauvegarde",
      message: "Les données et les photos actuelles seront remplacées.",
      detail: "Orion va redémarrer après la restauration.",
      buttons: ["Restaurer", "Annuler"],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) {
      fs.rmSync(tmp, { force: true });
      return false;
    }

    db.close();
    fs.copyFileSync(tmp, dbFile());
    fs.rmSync(tmp, { force: true });
    // Remplace les photos ; seuls les noms de fichiers attendus sont extraits (pas de chemins arbitraires)
    fs.rmSync(photosDir(), { recursive: true, force: true });
    fs.mkdirSync(photosDir(), { recursive: true });
    for (const e of entries) {
      const m = /^photos\/([A-Za-z0-9-]+(?:_t)?\.jpg)$/.exec(e.entryName);
      if (m && !e.isDirectory) fs.writeFileSync(path.join(photosDir(), m[1]), e.getData());
    }
    app.relaunch();
    app.exit(0);
    return true;
  },
};

ipcMain.handle("api", (_event, name, ...args) => {
  if (!Object.prototype.hasOwnProperty.call(api, name)) throw new Error(`API inconnue : ${name}`);
  return api[name](...args);
});

/* ---------- Fenêtre ---------- */

function createWindow() {
  const cfg = config.get();
  nativeTheme.themeSource = cfg.theme;

  const iconPath = iconFile();
  win = new BrowserWindow({
    width: cfg.windowWidth,
    height: cfg.windowHeight,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: cfg.theme === "dark" ? "#181116" : "#fbf4f7",
    title: `Orion v${app.getVersion()}`,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadFile(path.join(__dirname, "../renderer/index.html"));
  win.once("ready-to-show", () => { if (!startHidden || !tray) win.show(); });

  // Garde la version dans le titre de la fenêtre
  win.on("page-title-updated", (e) => e.preventDefault());

  // Fermer la fenêtre = réduire dans la zone de notification (sauf « Quitter »)
  win.on("close", (e) => {
    if (quitting || !config.get().closeToTray) return;
    e.preventDefault();
    win.hide();
    if (tray && !config.get().trayHintShown && process.platform === "win32") {
      config.save({ trayHintShown: true });
      tray.displayBalloon({
        iconType: "info",
        title: "Orion continue de tourner",
        content: "Clique sur l'icône de la zone de notification pour rouvrir l'application, ou fais un clic droit pour la quitter.",
      });
    }
  });

  // Mémorise la taille de la fenêtre
  let timer = null;
  win.on("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!win || win.isDestroyed() || win.isMaximized() || win.isMinimized()) return;
      const [w, h] = win.getSize();
      config.save({ windowWidth: w, windowHeight: h });
    }, 400);
  });

  // Les liens externes s'ouvrent dans le navigateur
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) require("electron").shell.openExternal(url);
    return { action: "deny" };
  });

  // Vérifie les mises à jour au démarrage, puis toutes les 6 heures (l'appli reste ouverte)
  updater.init(win);
  win.webContents.once("did-finish-load", () => setTimeout(() => updater.check(), 2500));
  if (!updateTimer) updateTimer = setInterval(() => updater.check(), 6 * 60 * 60 * 1000);
}

let updateTimer = null;

function createTray() {
  const file = iconFile();
  if (!fs.existsSync(file)) return;
  // Windows lit directement l'.ico multi-tailles ; macOS/Linux ont besoin d'une petite image
  tray = new Tray(process.platform === "win32" ? file : nativeImage.createFromPath(file).resize({ width: 18, height: 18 }));
  tray.setToolTip(`Orion v${app.getVersion()}`);
  const items = [{ label: `Ouvrir ${app.getName()}`, click: showWindow }];
  // Le démarrage automatique n'existe que sous Windows et macOS, et n'a de sens que pour l'application installée
  if (process.platform !== "linux") {
    items.push({
      label: "Lancer au démarrage de l'ordinateur",
      type: "checkbox",
      enabled: app.isPackaged,
      checked: app.getLoginItemSettings(LOGIN_OPTIONS).openAtLogin,
      click: (item) => app.setLoginItemSettings({ ...LOGIN_OPTIONS, openAtLogin: item.checked }),
    });
  }
  items.push({
    label: "Quitter",
    click: () => {
      quitting = true;
      app.quit();
    },
  });
  tray.setContextMenu(Menu.buildFromTemplate(items));
  tray.on("click", showWindow);
}

app.whenReady().then(() => {
  config.init(app.getPath("userData"));
  db.init(dbFile());
  fs.mkdirSync(photosDir(), { recursive: true });
  cleanupPhotos();
  Menu.setApplicationMenu(null);
  createWindow();
  createTray();
  app.on("activate", showWindow); // clic sur l'icône du Dock (macOS)
});

app.on("window-all-closed", () => {
  // Avec la réduction en zone de notification, cet événement n'arrive qu'à la vraie fermeture
  if (quitting || !config.get().closeToTray) {
    db.close();
    if (process.platform !== "darwin") app.quit();
  }
});

app.on("will-quit", () => db.close());
