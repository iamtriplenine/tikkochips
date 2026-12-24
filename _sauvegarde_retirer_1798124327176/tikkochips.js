// Site Tikko Chips : module isole. Tables tikko_*, routes /api/tikko/*.
// N'utilise ni maf_users ni les sessions MAF.
import crypto from "node:crypto";
import { promisify } from "node:util";
import { Router } from "express";
import { pool } from "./db.js";
import { createTikkoPush } from "./tikkoPush.js"; // TIKKO-WEBPUSH-V1

const scrypt = promisify(crypto.scrypt);
const SECRET =
  process.env.TOKEN_SECRET ||
  crypto.createHash("sha256").update("tikko|" + (process.env.DATABASE_URL || "dev")).digest("hex");
const SESSION_DAYS = 90;

let tableReady = null;
function ensureTable() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!tableReady) {
    tableReady = pool
      .query(
        `create table if not exists tikko_users (
           id serial primary key,
           name text not null,
           contact text not null,
           contact_key text not null unique,
           pass_salt text not null,
           pass_hash text not null,
           balance integer not null default 0,
           bonus_balance integer not null default 0,
           created_at timestamptz not null default now()
         )`
      )
      .then(() =>
        pool.query(
          `alter table tikko_users add column if not exists ref_code text unique;
           alter table tikko_users add column if not exists referred_by integer;
           alter table tikko_users add column if not exists avatar text;
           alter table tikko_users add column if not exists bonus_balance integer not null default 0;
           alter table tikko_users add column if not exists badge boolean not null default false;
           alter table tikko_users add column if not exists wd_balance integer not null default 0;
           alter table tikko_users add column if not exists session_ver integer not null default 0;
           alter table tikko_users add column if not exists logged_out_at timestamptz;
           alter table tikko_users add column if not exists relogin_at timestamptz`
        )
      )
      .catch((error) => {
        tableReady = null;
        throw error;
      });
  }
  return tableReady;
}

// Session signee, propre a Tikko (cle derivee + champ site) : un jeton MAF n'est pas valable ici.
const b64 = (value) => Buffer.from(value).toString("base64url");
const sign = (data) => crypto.createHmac("sha256", SECRET + "|tikko").update(data).digest("base64url");
function makeToken(userId, ver = 0) { // TIKKO-SESSION-V1
  const payload = b64(JSON.stringify({ site: "tikko", uid: userId, ver, exp: Date.now() + SESSION_DAYS * 864e5 }));
  return `${payload}.${sign(payload)}`;
}
function readToken(token) {
  const [payload, sig] = String(token || "").split(".");
  if (!payload || !sig) return null;
  const good = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (good.length !== got.length || !crypto.timingSafeEqual(good, got)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (data.site !== "tikko" || !Number.isInteger(data.uid) || data.exp < Date.now()) return null;
    return data.uid;
  } catch {
    return null;
  }
}

// Limite simple : 20 essais / 15 min / adresse.
const hits = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [key, hit] of hits) if (hit.reset < now) hits.delete(key);
}, 600000).unref();
function limited(req) {
  const now = Date.now();
  const hit = hits.get(req.ip);
  if (!hit || hit.reset < now) {
    hits.set(req.ip, { n: 1, reset: now + 15 * 60000 });
    return false;
  }
  hit.n += 1;
  return hit.n > 20;
}

// Numero de telephone uniquement : chiffres, "+" initial accepte, espaces/points/tirets ignores.
function contactKey(raw) {
  let phone = String(raw || "").trim().replace(/[\s.\-()]/g, "");
  if (phone.startsWith("00")) phone = "+" + phone.slice(2);
  return /^\+?\d{8,15}$/.test(phone) ? phone : null;
}
async function hashCode(password, salt) {
  return (await scrypt(String(password), salt, 64)).toString("hex");
}
const publicUser = (row) => ({ id: row.id, name: row.name, contact: row.contact, isAdmin: isAdminPhone(row.contact), balance: row.balance, bonusBalance: row.bonus_balance || 0, badge: Boolean(row.badge), wdBalance: row.wd_balance || 0, refCode: row.ref_code, avatar: row.avatar || null, createdAt: row.created_at });
const REF_BONUS = 600;

// Code de parrainage a 6 chiffres, unique ; attribue aussi aux anciens comptes
async function ensureRefCode(user) {
  if (!user || user.ref_code) return user;
  for (let i = 0; i < 10; i += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    const { rows } = await pool.query(
      "update tikko_users set ref_code = $1 where id = $2 and ref_code is null and not exists (select 1 from tikko_users where ref_code = $1) returning *",
      [code, user.id]
    );
    if (rows[0]) return rows[0];
  }
  return user;
}
const DUMMY_SALT = "0".repeat(32);

export const tikkoRouter = Router();
const tikkoPush = createTikkoPush(pool);

tikkoRouter.post("/register", async (req, res) => {
  try {
    if (limited(req)) return res.status(429).json({ error: "Trop d'essais. Reessaie plus tard." });
    await ensureTable();
    const name = String(req.body?.name || "").trim();
    const contact = String(req.body?.contact || "").trim();
    const password = String(req.body?.password || "");
    const key = contactKey(contact);
    if (name.length < 2 || name.length > 60) return res.status(400).json({ error: "Nom invalide (2 a 60 caracteres)." });
    if (!key) return res.status(400).json({ error: "Numero de telephone invalide." });
    if (password.length < 8 || password.length > 72) return res.status(400).json({ error: "Mot de passe : 8 a 72 caracteres." });
    // Ancien format (numero local sans indicatif) : on evite les doublons avec les anciens comptes
    const legacyKey = contactKey(req.body?.local);
    if (legacyKey && legacyKey !== key) {
      const old = await pool.query("select 1 from tikko_users where contact_key = $1", [legacyKey]);
      if (old.rows[0]) return res.status(409).json({ error: "Ce numero a deja un compte. Connecte-toi." });
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = await hashCode(password, salt);
    const ref = String(req.body?.ref || "").trim();
    let parentId = null;
    if (/^\d{6}$/.test(ref)) {
      const parent = await pool.query("select id from tikko_users where ref_code = $1", [ref]);
      parentId = parent.rows[0]?.id ?? null;
    }
    // TIKKO-FLASH-V2 : filleul partenaire (ne compte pas dans Equipe)
    const flashRef = String(req.body?.flash || "").trim();
    let flashParentId = null;
    if (/^\d{6}$/.test(flashRef)) {
      await ensureFlash();
      const parent = await pool.query("select id from tikko_users where ref_code = $1", [flashRef]);
      flashParentId = parent.rows[0]?.id ?? null;
      if (flashParentId) parentId = null;
    }
    const { rows } = await pool.query(
      `insert into tikko_users (name, contact, contact_key, pass_salt, pass_hash, referred_by, balance)
       values ($1,$2,$3,$4,$5,$6,$7) on conflict (contact_key) do nothing returning *`,
      [name, contact, key, salt, hash, parentId, parentId ? REF_BONUS : 0]
    );
    if (!rows[0]) return res.status(409).json({ error: "Ce numero a deja un compte. Connecte-toi." });
    if (flashParentId) await pool.query("update tikko_users set flash_referrer_id = $1 where id = $2", [flashParentId, rows[0].id]);
    const user = await ensureRefCode(rows[0]);
    res.json({ token: makeToken(user.id, user.session_ver || 0), user: publicUser(user) });
  } catch (error) {
    console.error("tikko register:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/login", async (req, res) => {
  try {
    if (limited(req)) return res.status(429).json({ error: "Trop d'essais. Reessaie plus tard." });
    await ensureTable();
    // Numero international (+225...) ; on accepte aussi l'ancien format local des comptes existants
    const keys = [contactKey(req.body?.contact), contactKey(req.body?.local)].filter(Boolean);
    const password = String(req.body?.password || "");
    const { rows } = keys.length ? await pool.query("select * from tikko_users where contact_key = any($1)", [keys]) : { rows: [] };
    let user = null;
    for (const row of rows) {
      const hash = await hashCode(password, row.pass_salt);
      if (hash.length === row.pass_hash.length && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(row.pass_hash))) { user = row; break; }
    }
    if (!rows.length) await hashCode(password, DUMMY_SALT);
    if (!user) return res.status(401).json({ error: "Identifiants incorrects." });
    if (user.logged_out_at && !user.relogin_at) await pool.query("update tikko_users set relogin_at = now() where id = $1", [user.id]);
    res.json({ token: makeToken(user.id, user.session_ver || 0), user: publicUser(await ensureRefCode(user)) });
  } catch (error) {
    console.error("tikko login:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.get("/me", async (req, res) => {
  try {
    await ensureTable();
    const uid = readToken((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
    if (!uid) return res.status(401).json({ error: "Session expiree." });
    await ensureOrders();
    await payDueRewards(uid);
    const { rows } = await pool.query("select * from tikko_users where id = $1", [uid]);
    if (!rows[0] || (rows[0].session_ver || 0) !== tokenVer((req.headers.authorization || "").replace(/^Bearer\s+/i, ""))) return res.status(401).json({ error: "Session expiree." });
    res.json({ user: publicUser(await ensureRefCode(rows[0])) });
  } catch (error) {
    console.error("tikko me:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// Profil : utilisateur connecte, changement de nom et de mot de passe.
function tokenVer(token) {
  try { return Number(JSON.parse(Buffer.from(String(token).split(".")[0], "base64url").toString()).ver) || 0; } catch { return 0; }
}
async function currentUser(req) {
  const uid = readToken((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!uid) return null;
  const { rows } = await pool.query("select * from tikko_users where id = $1", [uid]);
  if (rows[0] && (rows[0].session_ver || 0) !== tokenVer((req.headers.authorization || "").replace(/^Bearer\s+/i, ""))) return null;
  return rows[0] || null;
}

tikkoRouter.post("/profile", async (req, res) => {
  try {
    await ensureTable();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    res.status(403).json({ error: "Le nom ne peut pas etre modifie." });
  } catch (error) {
    console.error("tikko profile:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/password", async (req, res) => {
  try {
    await ensureTable();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    if (limited(req)) return res.status(429).json({ error: "Trop d'essais. Reessaie plus tard." });
    const current = String(req.body?.current || "");
    const next = String(req.body?.next || "");
    if (next.length < 8 || next.length > 72) return res.status(400).json({ error: "Nouveau mot de passe : 8 a 72 caracteres." });
    const hash = await hashCode(current, user.pass_salt);
    const ok = hash.length === user.pass_hash.length && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(user.pass_hash));
    if (!ok) return res.status(401).json({ error: "Mot de passe actuel incorrect." });
    const salt = crypto.randomBytes(16).toString("hex");
    const newHash = await hashCode(next, salt);
    await pool.query("update tikko_users set pass_salt = $1, pass_hash = $2 where id = $3", [salt, newHash, user.id]);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko password:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});
// ---------- Produits (cartes d'investissement) + admin ----------
let productsReady = null;
function ensureProducts() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!productsReady) {
    productsReady = pool
      .query(
        `create table if not exists tikko_products (
           id serial primary key,
           name text not null,
           price integer not null,
           image text not null,
           created_at timestamptz not null default now()
         )`
      )
      .then(() =>
        pool.query(
          `alter table tikko_products add column if not exists flavor text;
           alter table tikko_products add column if not exists expiry date;
           alter table tikko_products add column if not exists origin text;
           alter table tikko_products add column if not exists max_per_user integer not null default 1;
           alter table tikko_products add column if not exists expiry_label text;
           alter table tikko_products add column if not exists reward_days integer not null default 0;
           alter table tikko_products add column if not exists reward_daily_points integer not null default 0;
           alter table tikko_products add column if not exists available boolean not null default true;
           alter table tikko_products add column if not exists limited boolean not null default false`
        )
      )
      .catch((error) => {
        productsReady = null;
        throw error;
      });
  }
  return productsReady;
}

const sha = (value) => crypto.createHash("sha256").update(String(value)).digest();
function isAdmin(req) {
  const good = sha(process.env.TIKKO_ADMIN_CODE || "1234");
  return crypto.timingSafeEqual(good, sha(req.headers["x-admin-code"] || ""));
}
function adminGuard(req, res) {
  if (isAdmin(req)) return true;
  if (limited(req)) res.status(429).json({ error: "Trop d'essais. Reessaie plus tard." });
  else res.status(403).json({ error: "Code incorrect." });
  return false;
}

tikkoRouter.get("/products", async (_req, res) => {
  try {
    await ensureProducts();
    const { rows } = await pool.query("select id, name, price, image, flavor, coalesce(expiry_label, to_char(expiry, 'DD/MM/YYYY')) as expiry, origin, max_per_user, reward_days, reward_daily_points, available, limited from tikko_products order by limited desc, price asc, id desc");
    res.json({ products: rows });
  } catch (error) {
    console.error("tikko products:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Panel admin reserve a certains numeros : TIKKO-ADMINPHONE-V1 ----------
const ADMIN_PHONES = ["0576754871", "0545258452", "0715462488"];
function isAdminPhone(contact) {
  const digits = String(contact || "").replace(/\D/g, "");
  return ADMIN_PHONES.some((p) => digits.endsWith(p));
}
tikkoRouter.use("/admin", async (req, res, next) => {
  try {
    await ensureTable();
    const me = await currentUser(req);
    if (!me || !isAdminPhone(me.contact)) return res.status(403).json({ error: "Acces refuse." });
    next();
  } catch (error) {
    console.error("tikko admin phone:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/check", (req, res) => {
  if (adminGuard(req, res)) res.json({ ok: true });
});

tikkoRouter.post("/admin/products", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureProducts();
    const name = String(req.body?.name || "").trim();
    const price = Number.parseInt(req.body?.price, 10);
    const image = String(req.body?.image || "");
    if (name.length < 2 || name.length > 60) return res.status(400).json({ error: "Nom invalide (2 a 60 caracteres)." });
    if (!Number.isInteger(price) || price < 1 || price > 100000000) return res.status(400).json({ error: "Prix invalide." });
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 2500000)
      return res.status(400).json({ error: "Image invalide ou trop lourde." });
    const maxPerUser = Number.parseInt(req.body?.maxPerUser, 10) || 1;
    const rewardDays = Number.parseInt(req.body?.rewardDays, 10) || 0;
    const rewardDailyPoints = Number.parseInt(req.body?.rewardDailyPoints, 10) || 0;
    if (maxPerUser < 1 || maxPerUser > 1000) return res.status(400).json({ error: "Limite d'achat invalide." });
    if (rewardDays < 0 || rewardDays > 3650 || rewardDailyPoints < 0 || rewardDailyPoints > 1000000 || ((rewardDays === 0) !== (rewardDailyPoints === 0))) return res.status(400).json({ error: "Paramètres de bonus invalides." });
    const available = req.body?.available !== false;
    const { rows } = await pool.query(
      `insert into tikko_products (name, price, image, max_per_user, reward_days, reward_daily_points, available, limited)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id, name, price, image, max_per_user, reward_days, reward_daily_points, available, limited`,
      [name, price, image, maxPerUser, rewardDays, rewardDailyPoints, available, req.body?.limited === true]
    );
    res.json({ product: rows[0] });
  } catch (error) {
    console.error("tikko add product:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/products/toggle", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureProducts();
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Produit invalide." });
    const { rows } = await pool.query("update tikko_products set available = $2 where id = $1 returning id, available", [id, req.body?.available !== false]);
    if (!rows[0]) return res.status(404).json({ error: "Ce produit n'existe plus." });
    res.json({ ok: true, id: rows[0].id, available: rows[0].available });
  } catch (error) {
    console.error("tikko toggle product:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/products/delete", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureProducts();
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Produit invalide." });
    await pool.query("delete from tikko_orders where product_id = $1", [id]); // TIKKO-DELPROD-V1
    await pool.query("delete from tikko_products where id = $1", [id]);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko delete product:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Historique des gains uniquement (sans dépôts/retraits) ----------
tikkoRouter.get("/earnings", async (req, res) => {
  try {
    await ensureOrders();
    await ensureDeposits();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    await payDueRewards(user.id);
    const { rows } = await pool.query(
      `select id, kind, amount, balance_type, description, created_at
         from tikko_earnings
        where user_id = $1
        order by created_at desc, id desc
        limit 100`,
      [user.id]
    );
    res.json({ earnings: rows });
  } catch (error) {
    console.error("tikko earnings:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Equipe : filleuls inscrits avec mon lien ----------
// Numero masque : 3 premiers + 2 derniers caracteres (TIKKO-WD-V1)
function maskPhone(value) {
  const s = String(value || "").trim();
  if (s.length <= 5) return "\u2022\u2022\u2022\u2022\u2022";
  return s.slice(0, 3) + "\u2022".repeat(Math.max(3, s.length - 5)) + s.slice(-2);
}
// TIKKO-RANK-V1 : classement des parrains (filleuls ayant un depot valide)
tikkoRouter.get("/ranking", async (req, res) => {
  try {
    await ensureTable();
    await ensureDeposits();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    const { rows } = await pool.query(
      `with stats as (
         select u.id, u.name,
                count(f.id)::int as referred,
                (count(f.id) filter (where exists (
                  select 1 from tikko_deposits d where d.user_id = f.id and d.status = 'approved'
                )))::int as active
           from tikko_users u join tikko_users f on f.referred_by = u.id
          group by u.id
       ), ranked as (
         select id, name, referred, active,
                (row_number() over (order by active desc, referred desc, id asc))::int as pos
           from stats where active > 0
       )
       select * from ranked where pos <= 10 or id = $1 order by pos`,
      [user.id]
    );
    const row = (r) => ({ pos: r.pos, name: r.name, active: r.active, referred: r.referred, isMe: r.id === user.id });
    res.json({
      top: rows.filter((r) => r.pos <= 10).map(row),
      me: rows.filter((r) => r.id === user.id).map(row)[0] || null,
    });
  } catch (error) {
    console.error("tikko ranking:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.get("/team", async (req, res) => {
  try {
    await ensureTable();
    await ensureDeposits();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    const { rows } = await pool.query(
      `select u.id, u.name, u.contact, u.created_at,
              coalesce(sum(rc.amount), 0)::int as referral_reward
         from tikko_users u
         left join tikko_referral_commissions rc on rc.referred_user_id = u.id
        where u.referred_by = $1
        group by u.id
        order by u.id desc`,
      [user.id]
    );
    res.json({
      levels: await referralLevels(user.id),
      refCode: (await ensureRefCode(user)).ref_code,
      bonus: REF_BONUS,
      commissionRate: Number((await readSettings()).referral_rate || 30),
      members: rows.map((r) => ({
        id: r.id, name: r.name, contact: maskPhone(r.contact), createdAt: r.created_at,
        referralReward: Number(r.referral_reward || 0),
      })),
    });
  } catch (error) {
    console.error("tikko team:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-FLASH-V2 : cagnotte partenaire, separee du parrainage Equipe (lien ?flash=).
// Gain = % du 1er depot valide du filleul, selon son rang. Les gains restent dans le portefeuille Partenaire.
const FLASH_TOTAL = 1000000;
const FLASH_RATES = [50, 60, 70, 80, 90, 100]; // au-dela du 6e : 100 %
let flashReady = null;
function ensureFlash() {
  flashReady ||= pool.query(
    `create table if not exists tikko_flash (id integer primary key, started_at timestamptz not null default now());
     alter table tikko_users add column if not exists flash_referrer_id integer;
     create table if not exists tikko_flash_gains (
       id serial primary key,
       deposit_id integer not null unique,
       referrer_id integer not null,
       referred_user_id integer not null unique,
       rate integer not null,
       amount integer not null,
       created_at timestamptz not null default now())`
  ).catch((error) => { flashReady = null; throw error; });
  return flashReady;
}

// Dans la transaction de validation du depot
async function payFlash(client, deposit) {
  // Verrou sur la cagnotte : deux validations simultanees ne peuvent pas la depasser
  const { rows: [flash] } = await client.query(
    "select now() < started_at + interval '7 days' as open from tikko_flash where id = 1 for update"
  );
  if (!flash?.open) return;
  const { rows: [filleul] } = await client.query("select flash_referrer_id as parent from tikko_users where id = $1", [deposit.user_id]);
  if (!filleul?.parent) return;
  const { rows: [dep] } = await client.query(
    "select count(*)::int as n from tikko_deposits where user_id = $1 and status = 'approved'", [deposit.user_id]
  );
  if (dep.n !== 1) return;
  const { rows: [sum] } = await client.query(
    "select coalesce(sum(amount), 0)::int as paid, (count(*) filter (where referrer_id = $1))::int as n from tikko_flash_gains",
    [filleul.parent]
  );
  const rate = FLASH_RATES[Math.min(sum.n, FLASH_RATES.length - 1)];
  const amount = Math.min(Math.floor((Number(deposit.amount) * rate) / 100), FLASH_TOTAL - sum.paid);
  if (amount <= 0) return;
  await client.query(
    `insert into tikko_flash_gains (deposit_id, referrer_id, referred_user_id, rate, amount)
     values ($1,$2,$3,$4,$5) on conflict do nothing`,
    [deposit.id, filleul.parent, deposit.user_id, rate, amount]
  );
}

// TIKKO-FLASH-V3 : remise a zero (numero admin + code admin)
tikkoRouter.post("/admin/flash/reset", async (req, res) => {
  if (!adminGuard(req, res)) return;
  let client;
  try {
    await ensureFlash();
    client = await pool.connect();
    await client.query("begin");
    await client.query("insert into tikko_flash (id) values (1) on conflict (id) do update set started_at = now()");
    await client.query("delete from tikko_flash_gains");
    await client.query("update tikko_users set flash_referrer_id = null where flash_referrer_id is not null");
    await client.query("commit");
    res.json({ ok: true });
  } catch (error) {
    await client?.query("rollback").catch(() => {});
    console.error("tikko flash reset:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    client?.release();
  }
});

tikkoRouter.get("/flash", async (req, res) => {
  try {
    await ensureTable();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    await ensureFlash();
    await pool.query("insert into tikko_flash (id) values (1) on conflict (id) do nothing");
    const { rows: [flash] } = await pool.query("select started_at + interval '7 days' as ends_at from tikko_flash where id = 1");
    const { rows: [sum] } = await pool.query(
      `select coalesce(sum(amount), 0)::int as paid,
              coalesce(sum(amount) filter (where referrer_id = $1), 0)::int as wallet,
              (count(*) filter (where referrer_id = $1))::int as n
         from tikko_flash_gains`,
      [user.id]
    );
    // TIKKO-FLASH-V4 : mes filleuls + classement commun a tous les participants
    const { rows: mine } = await pool.query(
      `select f.name, f.contact, g.amount, g.rate
         from tikko_users f
         left join tikko_flash_gains g on g.referred_user_id = f.id and g.referrer_id = $1
        where f.flash_referrer_id = $1
        order by g.id asc nulls last, f.id desc`,
      [user.id]
    );
    const { rows: ranking } = await pool.query(
      `with inv as (
         select flash_referrer_id as id, count(*)::int as invited
           from tikko_users where flash_referrer_id is not null group by 1
       ), gain as (
         select referrer_id as id, count(*)::int as n, sum(amount)::int as amount, max(id) as last
           from tikko_flash_gains group by 1
       )
       select id, u.name, coalesce(invited, 0) as invited, coalesce(n, 0) as n, coalesce(amount, 0) as amount
         from inv full join gain using (id) left join tikko_users u using (id)
        order by amount desc, n desc, last asc nulls last, id`
    );
    res.json({
      mine: mine.map((f) => ({ name: f.name, contact: maskPhone(f.contact), amount: f.amount, rate: f.rate })),
      ranking: ranking.map((r) => ({ name: r.name || "Compte supprimé", invited: r.invited, n: r.n, amount: r.amount, isMe: r.id === user.id })),
      total: FLASH_TOTAL,
      rates: FLASH_RATES,
      remaining: FLASH_TOTAL - sum.paid,
      count: sum.n,
      wallet: sum.wallet,
      endsAt: flash.ends_at,
      refCode: (await ensureRefCode(user)).ref_code,
    });
  } catch (error) {
    console.error("tikko flash:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Statistiques : visites + zones touchees ----------
let eventsReady = null;
function ensureEvents() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!eventsReady) {
    eventsReady = pool
      .query(
        `create table if not exists tikko_events (
           id bigserial primary key,
           type text not null,
           target text,
           created_at timestamptz not null default now()
         );
         create index if not exists tikko_events_created on tikko_events (created_at)`
      )
      .catch((error) => {
        eventsReady = null;
        throw error;
      });
  }
  return eventsReady;
}

tikkoRouter.post("/track", async (req, res) => {
  try {
    const type = req.body?.type === "visit" ? "visit" : req.body?.type === "tap" ? "tap" : null;
    if (!type) return res.status(400).json({ error: "Type invalide." });
    await ensureEvents();
    const target = type === "tap" ? String(req.body?.target || "").trim().slice(0, 60) || null : null;
    await pool.query("insert into tikko_events (type, target) values ($1,$2)", [type, target]);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko track:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-ONLINE-V1 : presence en direct (en memoire, rien en base)
const online = new Map();
// TIKKO-INSTALLED-V1 : retient les membres qui ont ouvert l'application depuis l'ecran d'accueil
let installColumn = null;
const ensureInstallColumn = () =>
  (installColumn ||= ensureTable()
    .then(() => pool.query("alter table tikko_users add column if not exists app_installed_at timestamptz"))
    .catch((error) => {
      installColumn = null;
      throw error;
    }));
async function markInstalled(userId) {
  await ensureInstallColumn();
  await pool.query("update tikko_users set app_installed_at = now() where id = $1 and app_installed_at is null", [userId]);
}
// TIKKO-ONLINEALERT-V1 : alerte admin a la connexion d'un membre (pas plus d'une fois par 30 minutes d'absence)
const lastSeen = new Map();
function alertOnline(me) {
  if (!me || isAdminPhone(me.contact)) return;
  const previous = lastSeen.get(me.id) || 0;
  lastSeen.set(me.id, Date.now());
  if (Date.now() - previous > 30 * 60000) notifyAdmins("🟢 Un membre est en ligne", `${me.name} est sur l’application.`);
}
const pruneOnline = () => {
  const limit = Date.now() - 70000;
  for (const [key, v] of online) if (v.at < limit) online.delete(key);
};
setInterval(pruneOnline, 60000);

tikkoRouter.post("/ping", async (req, res) => {
  try {
    const id = String(req.body?.id || "").slice(0, 40);
    if (!id) return res.status(400).json({ error: "Invalide." });
    if (req.body?.leave) online.delete(id);
    else if (online.has(id) || online.size < 20000) {
      await ensureTable();
      const me = req.headers.authorization ? await currentUser(req) : null;
      online.set(id, { at: Date.now(), userId: me?.id || null, name: me?.name || "", contact: me?.contact || "" }); // TIKKO-ONLINE-V2
      alertOnline(me);
      if (me && req.body?.standalone === true) await markInstalled(me.id); // TIKKO-INSTALLED-V1
    }
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko ping:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/online", (req, res) => {
  if (!adminGuard(req, res)) return;
  pruneOnline();
  const members = new Map();
  let visitors = 0;
  for (const v of online.values()) {
    if (v.userId) members.set(v.userId, { id: v.userId, name: v.name, contact: v.contact });
    else visitors += 1;
  }
  res.json({ total: members.size + visitors, members: members.size, list: [...members.values()] });
});

tikkoRouter.post("/admin/stats", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await Promise.all([ensureTable(), ensureProducts(), ensureEvents()]);
    const [totals, days, taps] = await Promise.all([
      pool.query(
        `select
           (select count(*) from tikko_events where type = 'visit' and created_at >= current_date)::int as visits_today,
           (select count(*) from tikko_events where type = 'visit' and created_at >= current_date - 6)::int as visits_week,
           (select count(*) from tikko_users)::int as users_total,
           (select count(*) from tikko_users where created_at >= current_date)::int as users_today,
           (select count(*) from tikko_users where referred_by is not null)::int as users_referred,
           (select count(*) from tikko_products)::int as products_total`
      ),
      pool.query(
        `select to_char(d, 'YYYY-MM-DD') as day,
                (select count(*) from tikko_events e
                  where e.type = 'visit' and e.created_at >= d and e.created_at < d + interval '1 day')::int as visits
           from generate_series((current_date - 6)::timestamp, current_date::timestamp, interval '1 day') as g(d)
          order by d`
      ),
      pool.query(
        `select target, count(*)::int as count from tikko_events
          where type = 'tap' and target is not null and created_at >= current_date - 6
          group by target order by count desc limit 10`
      ),
    ]);
    const sess = await pool.query("select id, name, contact, logged_out_at, relogin_at from tikko_users where logged_out_at is not null order by coalesce(relogin_at, logged_out_at) desc limit 200");
    const backRows = sess.rows.filter((r) => r.relogin_at);
    const offRows = sess.rows.filter((r) => !r.relogin_at);
    res.json({ totals: totals.rows[0], days: days.rows, taps: taps.rows, sessions: { off: offRows.length, back: backRows.length, off_list: offRows.slice(0, 50), back_list: backRows.slice(0, 50) } });
  } catch (error) {
    console.error("tikko stats:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Utilisateurs inscrits ----------
// TIKKO-PICKER-V1 : liste legere pour la recherche
tikkoRouter.post("/admin/users/pick", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureTable();
    const { rows } = await pool.query("select id, name, contact from tikko_users order by name limit 20000");
    res.json({ users: rows });
  } catch (error) {
    console.error("tikko users pick:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/users", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureTable();
    pruneOnline(); // TIKKO-ONLINETOP-V1 : les membres en ligne sont toujours dans la liste
    const liveIds = [...online.values()].map((v) => v.userId).filter(Boolean);
    const { rows } = await pool.query(
      `select u.id, u.name, u.contact, u.badge, u.balance, u.wd_balance, u.ref_code, u.created_at, p.name as parent_name,
              (select count(*) from tikko_users f where f.referred_by = u.id)::int as referrals
         from tikko_users u left join tikko_users p on p.id = u.referred_by
        order by (u.id = any($1::int[])) desc, u.id desc limit 500`,
      [liveIds]
    );
    res.json({ users: rows });
  } catch (error) {
    console.error("tikko users:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Recharges (depots manuels avec capture) ----------
const DEPOSIT_MIN = 3000;
const WD_DEPOSIT_MIN = 2000; // seuil depot pour debloquer le retrait (anciens depots a 2000 restent valides)
const FEES = { wave: 0, btc: 0 }; // frais en %
const SETTING_DEFAULTS = { wave_number: "", btc_address: "", referral_rate: "30", referral_rate_2: "0", referral_rate_3: "0", withdrawal_min: "1500" };
const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

let depositsReady = null;
function ensureDeposits() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!depositsReady) {
    depositsReady = ensureTable()
      .then(() =>
        pool.query(
          `create table if not exists tikko_settings (key text primary key, value text not null default '');
           create table if not exists tikko_deposits (
             id serial primary key,
             user_id integer not null,
             method text not null,
             amount integer not null,
             fee integer not null,
             total integer not null,
             proof text not null,
             status text not null default 'pending',
             created_at timestamptz not null default now(),
             processed_at timestamptz
           );
           create index if not exists tikko_deposits_user on tikko_deposits (user_id);
           create table if not exists tikko_referral_commissions (
             id bigserial primary key,
             deposit_id integer not null unique,
             referrer_id integer not null,
             referred_user_id integer not null,
             amount integer not null,
             created_at timestamptz not null default now()
           );
           create index if not exists tikko_referral_commissions_referrer
             on tikko_referral_commissions (referrer_id)`
        )
      )
      .catch((error) => {
        depositsReady = null;
        throw error;
      });
  }
  return depositsReady;
}

async function readSettings() {
  const { rows } = await pool.query("select key, value from tikko_settings");
  const out = { ...SETTING_DEFAULTS };
  rows.forEach((r) => {
    if (r.key in out) out[r.key] = r.value;
  });
  return out;
}
const feeOf = (method, amount) => Math.ceil((amount * (FEES[method] || 0)) / 100);

tikkoRouter.get("/deposit-info", async (_req, res) => {
  try {
    await ensureDeposits();
    const s = await readSettings();
    res.json({ waveNumber: s.wave_number, btcAddress: s.btc_address, min: DEPOSIT_MIN, fees: FEES });
  } catch (error) {
    console.error("tikko deposit-info:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.get("/deposits", async (req, res) => {
  try {
    await ensureDeposits();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    const { rows } = await pool.query(
      "select id, method, amount, fee, total, status, created_at from tikko_deposits where user_id = $1 order by id desc limit 30",
      [user.id]
    );
    res.json({ deposits: rows });
  } catch (error) {
    console.error("tikko my deposits:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-ADMINALERT-V1 : alerte push aux comptes administrateurs
async function notifyAdmins(title, body) {
  try {
    const { rows } = await pool.query("select id, contact from tikko_users");
    const ids = rows.filter((u) => isAdminPhone(u.contact)).map((u) => u.id);
    if (ids.length) await tikkoPush.broadcast(ids, { title, body });
  } catch (error) {
    console.error("tikko alerte admin:", error.message);
  }
}

tikkoRouter.post("/deposits", async (req, res) => {
  try {
    await ensureDeposits();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    const method = req.body?.method;
    const amount = Number.parseInt(req.body?.amount, 10);
    const proof = String(req.body?.proof || "");
    if (!(method in FEES)) return res.status(400).json({ error: "Moyen de paiement indisponible." });
    if (!Number.isInteger(amount) || amount < DEPOSIT_MIN || amount > 10000000)
      return res.status(400).json({ error: `Montant minimum : ${DEPOSIT_MIN} FCFA.` });
    if (!IMAGE_RE.test(proof) || proof.length > 2500000) return res.status(400).json({ error: "Capture invalide ou trop lourde." });
    const pending = await pool.query("select count(*)::int as n from tikko_deposits where user_id = $1 and status = 'pending'", [user.id]);
    if (pending.rows[0].n >= 3) return res.status(429).json({ error: "Tu as deja 3 recharges en attente de validation." });
    const fee = feeOf(method, amount);
    const { rows } = await pool.query(
      `insert into tikko_deposits (user_id, method, amount, fee, total, proof)
       values ($1,$2,$3,$4,$5,$6) returning id, method, amount, fee, total, status, created_at`,
      [user.id, method, amount, fee, amount + fee, proof]
    );
    notifyAdmins("💰 Nouveau dépôt à valider", `${user.name} : ${amount} FCFA`);
    res.json({ deposit: rows[0] });
  } catch (error) {
    console.error("tikko new deposit:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// Alerte admin (compteurs seulement, reserve aux numeros admin) : TIKKO-ALERTE-V1
tikkoRouter.post("/admin/alerts", async (_req, res) => {
  try {
    await Promise.all([ensureDeposits(), ensureWithdrawals(), ensureSupport()]);
    const count = async (table) =>
      (await pool.query(`select count(*)::int as count, coalesce(max(id), 0)::int as last from ${table} where status = 'pending'`)).rows[0];
    const support = (await pool.query("select count(*)::int as count, coalesce(max(id), 0)::int as last from tikko_support where not from_admin and not read")).rows[0]; // TIKKO-SUPPORTALERT-V1
    res.json({ deposits: await count("tikko_deposits"), withdrawals: await count("tikko_withdrawals"), support });
  } catch (error) {
    console.error("tikko admin alerts:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/deposits", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureDeposits();
    const status = ["pending", "approved", "rejected"].includes(req.body?.status) ? req.body.status : "pending";
    const { rows } = await pool.query(
      `select d.id, d.method, d.amount, d.fee, d.total, d.proof, d.status, d.created_at, d.processed_at, u.badge,
              u.name, u.contact
         from tikko_deposits d join tikko_users u on u.id = d.user_id
        where d.status = $1 order by u.badge desc, d.id desc limit 100`,
      [status]
    );
    res.json({ deposits: rows });
  } catch (error) {
    console.error("tikko admin deposits:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-TXNOTIF-V1 : notification personnelle automatique (depot / retrait valide ou refuse)
async function pushTxNotif(userId, n) {
  try {
    await ensureNotifs();
    await pool.query(
      "insert into tikko_notifications (user_id, title, body, color, kind, meta, action) values ($1, $2, $3, $4, $5, $6::jsonb, $7)",
      [userId, n.title, n.body, n.color || null, n.kind, JSON.stringify(n.meta || {}), n.action || null]
    );
    if (n.kind !== "withdrawal") tikkoPush.broadcast([userId], n); // TIKKO-PUSHADMIN-V1
  } catch (error) {
    console.error("tikko tx notif:", error.message);
  }
}

tikkoRouter.post("/admin/deposits/decide", async (req, res) => {

  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  const approve = req.body?.action === "approve";
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Depot invalide." });
  const rawAmount = req.body?.amount; // TIKKO-DEPAMT-V1
  const newAmount = rawAmount === undefined || rawAmount === null || rawAmount === "" ? null : Number(rawAmount);
  if (approve && newAmount !== null && (!Number.isInteger(newAmount) || newAmount < 1 || newAmount > 10000000)) return res.status(400).json({ error: "Montant invalide." });
  const client = await pool.connect();
  try {
    await ensureDeposits();
    await ensureFlash();
    await client.query("begin");
    const { rows } = await client.query(
      `select id, user_id, amount, method, fee from tikko_deposits
        where id = $1 and status = 'pending' for update`,
      [id]
    );
    if (!rows[0]) {
      await client.query("rollback");
      return res.status(409).json({ error: "Ce depot a deja ete traite." });
    }
    const deposit = rows[0];
    if (approve && newAmount !== null && newAmount !== Number(deposit.amount)) {
      await client.query("update tikko_deposits set amount = $1 where id = $2", [newAmount, id]);
      deposit.amount = newAmount;
    }
    await client.query(
      "update tikko_deposits set status = $1, processed_at = now() where id = $2",
      [approve ? "approved" : "rejected", id]
    );

    if (approve) {
      // Créditer le dépôt du filleul.
      await client.query(
        "update tikko_users set balance = balance + $1 where id = $2",
        [deposit.amount, deposit.user_id]
      );

      // Commission de 30 % uniquement sur le premier dépôt approuvé du filleul.
      await payReferralChain(client, deposit); // TIKKO-REF3-V1
      await payFlash(client, deposit); // TIKKO-FLASH-V2
    }

    await client.query("commit");
    await pushTxNotif(deposit.user_id, {
      kind: "deposit",
      action: "deposits",
      color: approve ? "green" : "red",
      title: approve ? "Depot valide" : "Depot refuse",
      body: approve ? "Ton depot a ete valide. Le montant a ete ajoute a ton solde." : "Ton depot n'a pas pu etre valide. Contacte l'assistance si besoin.",
      meta: { status: approve ? "approved" : "rejected", amount: Number(deposit.amount), fee: Number(deposit.fee || 0), method: deposit.method || null, ref: deposit.id },
    });
    res.json({ ok: true });

  } catch (error) {
    await client.query("rollback").catch(() => {});
    console.error("tikko decide deposit:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    client.release();
  }
});

tikkoRouter.post("/admin/settings", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureDeposits();
    if (req.body?.save) {
      const rate = Number(req.body?.referral_rate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100 || !/^\d{1,3}(?:\.\d{1,2})?$/.test(String(req.body?.referral_rate ?? ''))) {
        return res.status(400).json({ error: "Le taux de parrainage doit être compris entre 0 et 100 %." });
      }
            for (const k of ["referral_rate_2", "referral_rate_3"]) {
        const v = String(req.body?.[k] ?? "0");
        if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(v) || Number(v) > 100) return res.status(400).json({ error: "Les taux de parrainage doivent etre compris entre 0 et 100 %." });
      }
      const withdrawalMin = Number(req.body?.withdrawal_min);
      if (!Number.isSafeInteger(withdrawalMin) || withdrawalMin < 1 || withdrawalMin > 10000000) {
        return res.status(400).json({ error: "Le retrait minimum doit être un montant entier positif (1 à 10 000 000 FCFA)." });
      }
      for (const key of Object.keys(SETTING_DEFAULTS)) {
        const value = String(req.body?.[key] ?? SETTING_DEFAULTS[key]).trim().slice(0, 120);
        await pool.query(
          "insert into tikko_settings (key, value) values ($1,$2) on conflict (key) do update set value = excluded.value",
          [key, value]
        );
      }
    }
    res.json({ settings: await readSettings() });
  } catch (error) {
    console.error("tikko settings:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Achats de produits (deduits du solde) ----------
let ordersReady = null;
function ensureOrders() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!ordersReady) {
    ordersReady = Promise.all([ensureTable(), ensureProducts()])
      .then(() =>
        pool.query(
          `create table if not exists tikko_orders (
             id serial primary key,
             user_id integer not null,
             product_id integer not null,
             name text not null,
             price integer not null,
             created_at timestamptz not null default now(),
             reward_days integer not null default 0,
             reward_daily_points integer not null default 0,
             paid_days integer not null default 0
           );
           alter table tikko_orders add column if not exists reward_days integer not null default 0;
           alter table tikko_orders add column if not exists reward_daily_points integer not null default 0;
           alter table tikko_orders add column if not exists paid_days integer not null default 0;
           create index if not exists tikko_orders_user on tikko_orders (user_id);
           create table if not exists tikko_earnings (
             id bigserial primary key,
             user_id integer not null,
             kind text not null,
             amount integer not null,
             balance_type text not null,
             description text not null,
             created_at timestamptz not null default now()
           );
           create index if not exists tikko_earnings_user_created
             on tikko_earnings (user_id, created_at desc)`
        )
      )
      .catch((error) => {
        ordersReady = null;
        throw error;
      });
  }
  return ordersReady;
}

// Verse les bonus échus par tranches complètes de 24 h, sans double versement.
async function payDueRewards(userId) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(
      `select id, name, reward_days, reward_daily_points, paid_days, created_at
         from tikko_orders
        where user_id = $1 and reward_days > 0 and paid_days < reward_days
        order by id for update`,
      [userId]
    );
    let total = 0;
    for (const order of rows) {
      const elapsed = Math.floor((Date.now() - new Date(order.created_at).getTime()) / 86400000);
      const dueDays = Math.min(order.reward_days, Math.max(0, elapsed)) - order.paid_days;
      if (dueDays > 0) {
        const amount = dueDays * Number(order.reward_daily_points);
        await client.query("update tikko_orders set paid_days = paid_days + $1 where id = $2", [dueDays, order.id]);
        await client.query("update tikko_users set wd_balance = wd_balance + $1 where id = $2", [amount, userId]); // TIKKO-DAILYWD-V1
        await client.query(
          `insert into tikko_earnings (user_id, kind, amount, balance_type, description)
           values ($1, 'daily_reward', $2, 'withdrawable', $3)`,
          [userId, amount, `Revenu quotidien — ${order.name} (${dueDays} jour(s) validé(s))`]
        );
        total += amount;
      }
    }
    await client.query("commit");
    return total;
  } catch (error) { await client.query("rollback").catch(() => {}); throw error; }
  finally { client.release(); }
}

tikkoRouter.post("/buy", async (req, res) => {
  const productId = Number.parseInt(req.body?.productId, 10);
  if (!Number.isInteger(productId)) return res.status(400).json({ error: "Produit invalide." });
  let client;
  try {
    await ensureOrders();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    client = await pool.connect();
    await client.query("begin");
    const u = await client.query("select * from tikko_users where id = $1 for update", [me.id]);
    const p = await client.query("select id, name, price, max_per_user, reward_days, reward_daily_points, available from tikko_products where id = $1", [productId]);
    const product = p.rows[0];
    if (!product) {
      await client.query("rollback");
      return res.status(404).json({ error: "Ce produit n'existe plus." });
    }
    if (product.available === false) {
      await client.query("rollback");
      return res.status(409).json({ error: "Ce produit n'est pas disponible pour le moment." });
    }
    const bought = await client.query(
      "select count(*)::int as n from tikko_orders where user_id = $1 and product_id = $2",
      [me.id, productId]
    );
    if (bought.rows[0].n >= (product.max_per_user || 1)) {
      await client.query("rollback");
      return res.status(409).json({ error: "Tu as deja atteint la limite d'achat pour ce produit." });
    }
    if (u.rows[0].balance < product.price) {
      await client.query("rollback");
      return res.status(402).json({ error: "Solde insuffisant. Recharge ton compte." });
    }
    const upd = await client.query("update tikko_users set balance = balance - $1 where id = $2 returning *", [product.price, me.id]);
    const order = await client.query(
      `insert into tikko_orders (user_id, product_id, name, price, reward_days, reward_daily_points)
       values ($1,$2,$3,$4,$5,$6)
       returning id, product_id, created_at, reward_days, reward_daily_points, paid_days`,
      [me.id, productId, product.name, product.price, product.reward_days || 0, product.reward_daily_points || 0]
    );
    await client.query("commit");
    res.json({ user: publicUser(upd.rows[0]), order: order.rows[0] });
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko buy:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    if (client) client.release();
  }
});

let tikkoOrphansCleaned = false; // TIKKO-DELPROD-V1
tikkoRouter.get("/orders", async (req, res) => {
  try {
    await ensureOrders();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    if (!tikkoOrphansCleaned) { // TIKKO-DELPROD-V1
      await pool.query("delete from tikko_orders o where not exists (select 1 from tikko_products p where p.id = o.product_id)");
      tikkoOrphansCleaned = true;
    }
    await payDueRewards(me.id);
    const { rows } = await pool.query(
      `select o.id, o.product_id, o.name, o.price, o.created_at, o.reward_days, o.reward_daily_points, o.paid_days,
              p.image
         from tikko_orders o join tikko_products p on p.id = o.product_id
        where o.user_id = $1 order by o.id desc`,
      [me.id]
    );
    res.json({ orders: rows });
  } catch (error) {
    console.error("tikko orders:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Retraits (Wave, vers le numero du compte) ----------
let withdrawalsReady = null;
function ensureWithdrawals() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!withdrawalsReady) {
    withdrawalsReady = ensureTable()
      .then(() =>
        pool.query(
          `create table if not exists tikko_withdrawals (
             id serial primary key,
             user_id integer not null,
             method text not null default 'wave',
             amount integer not null,
             phone text not null,
             status text not null default 'pending',
             created_at timestamptz not null default now(),
             processed_at timestamptz
           );
           create index if not exists tikko_withdrawals_user on tikko_withdrawals (user_id);
           alter table tikko_withdrawals add column if not exists fee integer not null default 0;
           alter table tikko_withdrawals add column if not exists net integer;`
        )
      )
      .catch((error) => {
        withdrawalsReady = null;
        throw error;
      });
  }
  return withdrawalsReady;
}

// ---------- Frais de retrait : TIKKO-WDFEE-V1 ----------
const WD_FEE_PCT = 18;
const wdFeeOf = (amount) => Math.round((amount * WD_FEE_PCT) / 100);

// ---------- Condition de parrainage des retraits suivants : TIKKO-WDREF-V1 ----------
const wdReferralMsg = (required) =>
  required >= 2
    ? "Pour lancer ton 3e retrait, tu dois avoir parraine 2 personnes qui ont chacune deja effectue leur premier depot et possedent une machine (produit)."
    : "Pour lancer un nouveau retrait, tu dois avoir parraine au moins une personne qui a deja effectue son premier depot et possede une machine (produit).";
async function wdReferralGate(db, userId) {
  const r = await db.query(
    `select
       (select count(*)::int from tikko_withdrawals where user_id = $1 and status in ('approved', 'pending')) as done,
       (select count(*)::int from tikko_users f
         where f.referred_by = $1
           and exists(select 1 from tikko_deposits d where d.user_id = f.id and d.status = 'approved')
           and exists(select 1 from tikko_orders o where o.user_id = f.id)) as refs`,
    [userId]
  );
  const done = Number(r.rows[0]?.done) || 0;
  const refs = Number(r.rows[0]?.refs) || 0;
  const required = done >= 2 ? 2 : done >= 1 ? 1 : 0;
  return { needs: refs < required, required, refs, done };
}
// ---------- Numero de retrait (1 seule fois) + code PIN de retrait : TIKKO-WDPIN-V1 ----------
let wdSettingsReady = null;
function ensureWdSettings() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!wdSettingsReady) {
    wdSettingsReady = ensureWithdrawals()
      .then(() =>
        pool.query(
          `create table if not exists tikko_wd_settings (
             user_id integer primary key,
             phone text,
             pin_hash text,
             pin_fails integer not null default 0,
             pin_locked_until timestamptz,
             updated_at timestamptz not null default now()
           )`
        )
      )
      .catch((error) => {
        wdSettingsReady = null;
        throw error;
      });
  }
  return wdSettingsReady;
}
const digitsOnly = (value) => String(value || "").replace(/\D/g, "");
async function hashWdPin(pin) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + (await scrypt(pin, salt, 32)).toString("hex");
}
async function checkWdPin(userId, pin) {
  const { rows } = await pool.query("select pin_hash, pin_fails, pin_locked_until from tikko_wd_settings where user_id = $1", [userId]);
  const row = rows[0];
  if (!row?.pin_hash) return { ok: false, status: 403, error: "Cree d'abord ton code PIN de retrait." };
  if (row.pin_locked_until && new Date(row.pin_locked_until) > new Date()) {
    const mins = Math.max(1, Math.ceil((new Date(row.pin_locked_until) - new Date()) / 60000));
    return { ok: false, status: 429, error: `Trop d'essais. Reessaie dans ${mins} min.` };
  }
  if (!/^\d{4}$/.test(String(pin || ""))) return { ok: false, status: 400, error: "Saisis ton code PIN a 4 chiffres." };
  const [salt, hash] = row.pin_hash.split(":");
  const test = await scrypt(String(pin), salt, 32);
  const good = Buffer.from(hash, "hex");
  if (good.length === test.length && crypto.timingSafeEqual(good, test)) {
    if (row.pin_fails) await pool.query("update tikko_wd_settings set pin_fails = 0, pin_locked_until = null where user_id = $1", [userId]);
    return { ok: true };
  }
  const fails = (row.pin_fails || 0) + 1;
  if (fails >= 5) {
    await pool.query("update tikko_wd_settings set pin_fails = 0, pin_locked_until = now() + interval '15 minutes' where user_id = $1", [userId]);
    return { ok: false, status: 429, error: "Trop d'essais. Reessaie dans 15 min." };
  }
  await pool.query("update tikko_wd_settings set pin_fails = $2 where user_id = $1", [userId, fails]);
  return { ok: false, status: 401, error: `Code PIN incorrect. ${5 - fails} essai(s) restant(s).` };
}
async function wdEligible(db, userId) {
  const dep = await db.query("select exists(select 1 from tikko_deposits where user_id = $1 and status = 'approved' and amount >= $2) as ok", [userId, WD_DEPOSIT_MIN]);
  const owned = await db.query("select exists(select 1 from tikko_orders where user_id = $1) as ok", [userId]);
  return { hasDeposit: Boolean(dep.rows[0]?.ok), hasProduct: Boolean(owned.rows[0]?.ok) };
}

tikkoRouter.post("/withdrawal-setup", async (req, res) => {
  try {
    await ensureDeposits();
    await ensureOrders();
    await ensureWdSettings();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const el = await wdEligible(pool, me.id);
    if (!el.hasDeposit) return res.status(403).json({ error: "Tu dois effectuer un depot valide d'au moins " + WD_DEPOSIT_MIN + " FCFA avant de configurer ton retrait." });
    if (!el.hasProduct) return res.status(403).json({ error: "Tu dois acheter au moins un produit avant de configurer ton retrait." });
    const cur = (await pool.query("select phone, pin_hash from tikko_wd_settings where user_id = $1", [me.id])).rows[0] || {};
    const phone = digitsOnly(req.body?.phone);
    const pin = String(req.body?.pin || "");
    const useAccount = req.body?.useAccount === true; // TIKKO-WDPHONE-FIX-V1
    const newPhone = useAccount ? digitsOnly(me.contact) : phone;
    if (newPhone) {
      if (!useAccount && !/^\d{8,15}$/.test(newPhone)) return res.status(400).json({ error: "Numero de retrait invalide." });
      if (cur.phone) return res.status(403).json({ error: "Ton numero de retrait est deja enregistre et ne peut plus etre modifie." });
    }
    if (pin) {
      if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: "Le code PIN doit contenir 4 chiffres." });
      if (cur.pin_hash) return res.status(403).json({ error: "Ton code PIN est deja enregistre et ne peut plus etre modifie." });
    }
    if (!newPhone && !pin) return res.status(400).json({ error: "Rien a enregistrer." });
    const pinHash = pin ? await hashWdPin(pin) : null;
    await pool.query(
      `insert into tikko_wd_settings (user_id, phone, pin_hash) values ($1, $2, $3)
       on conflict (user_id) do update set
         phone = coalesce(tikko_wd_settings.phone, excluded.phone),
         pin_hash = coalesce(tikko_wd_settings.pin_hash, excluded.pin_hash),
         updated_at = now()`,
      [me.id, newPhone || null, pinHash]
    );
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko withdrawal-setup:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Suppression de traces (depots, retraits, revenus) : TIKKO-DELRECORDS-V1 ----------
tikkoRouter.post("/admin/records/delete", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureDeposits();
    await ensureWithdrawals();
    await ensureOrders();
    const kinds = {
      deposits: { table: "tikko_deposits", hasStatus: true },
      withdrawals: { table: "tikko_withdrawals", hasStatus: true },
      earnings: { table: "tikko_earnings", hasStatus: false },
    };
    const k = kinds[req.body?.kind];
    if (!k) return res.status(400).json({ error: "Type invalide." });
    const guard = k.hasStatus ? " and status <> 'pending'" : "";
    if (req.body?.all) {
      const userId = Number.parseInt(req.body?.userId, 10);
      if (!Number.isInteger(userId)) return res.status(400).json({ error: "Utilisateur invalide." });
      const r = await pool.query(`delete from ${k.table} where user_id = $1${guard}`, [userId]);
      return res.json({ ok: true, deleted: r.rowCount });
    }
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Element invalide." });
    const r = await pool.query(`delete from ${k.table} where id = $1${guard}`, [id]);
    if (!r.rowCount) return res.status(409).json({ error: k.hasStatus ? "Introuvable ou encore en attente : traite-le d'abord." : "Introuvable." });
    res.json({ ok: true, deleted: 1 });
  } catch (error) {
    console.error("tikko delete records:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/orders/delete", async (req, res) => { // TIKKO-DELORDER-V1
  try {
    if (!adminGuard(req, res)) return;
    await ensureOrders();
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Produit invalide." });
    const r = await pool.query("delete from tikko_orders where id = $1 returning id", [id]);
    if (!r.rows[0]) return res.status(404).json({ error: "Produit introuvable." });
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko delete order:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-CLEANUP-V1 : suppression groupee des comptes inactifs, avec sauvegarde cumulative
const CLEAN_TABLES = [
  ["tikko_orders", "user_id"], ["tikko_earnings", "user_id"], ["tikko_deposits", "user_id"], ["tikko_withdrawals", "user_id"],
  ["tikko_wd_settings", "user_id"], ["tikko_support", "user_id"], ["tikko_gift_claims", "user_id"], ["tikko_notifications", "user_id"],
  ["tikko_notif_reads", "user_id"], ["tikko_notif_scheduled", "user_id"], ["tikko_notif_reactions", "user_id"],
  ["tikko_notif_admin_reactions", "user_id"], ["tikko_balance_adjustments", "user_id"], ["tikko_push_subs", "user_id"],
  ["tikko_referral_commissions", "referrer_id"], ["tikko_referral_commissions", "referred_user_id"],
];
const tableExists = async (db, t) => Boolean((await db.query("select to_regclass($1) as t", ["public." + t])).rows[0].t);

async function cleanCandidates(db, hours) {
  const { rows } = await db.query(
    `select u.id, u.name, u.contact, u.balance from tikko_users u
      where u.created_at <= now() - make_interval(hours => $1)
        and not exists (select 1 from tikko_deposits d where d.user_id = u.id and d.status <> 'rejected')
        and not exists (select 1 from tikko_users f where f.referred_by = u.id)
        and not exists (select 1 from tikko_user_trash t where t.tbl = 'tikko_users' and t.data->>'referred_by' = u.id::text)
      order by u.id`,
    [hours]
  );
  // retrait en attente : a traiter avant de supprimer le compte
  const waiting = (await tableExists(db, "tikko_withdrawals"))
    ? new Set((await db.query("select user_id from tikko_withdrawals where status = 'pending'")).rows.map((r) => r.user_id))
    : new Set();
  return rows.filter((u) => !isAdminPhone(u.contact) && !waiting.has(u.id));
}

tikkoRouter.post("/admin/users/cleanup", async (req, res) => {
  if (!adminGuard(req, res)) return;
  let client = null;
  try {
    await ensureDeposits();
    await ensureOrders();
    await pool.query("create table if not exists tikko_user_trash (id bigserial primary key, user_id integer not null, tbl text not null, data jsonb not null, deleted_at timestamptz not null default now())");
    const action = req.body?.action;
    const hours = Math.min(100000, Math.max(0, Math.trunc(Number(req.body?.hours) || 0)));
    const saved = async () => (await pool.query("select count(*)::int as n from tikko_user_trash where tbl = 'tikko_users'")).rows[0].n;
    if (action === "preview") return res.json({ users: await cleanCandidates(pool, hours), saved: await saved() });
    if (action !== "delete" && action !== "restore") return res.json({ saved: await saved() });

    client = await pool.connect();
    await client.query("begin");
    let done = 0;
    let skipped = 0;
    const tables = [];
    for (const [t, col] of CLEAN_TABLES) if (await tableExists(client, t)) tables.push([t, col]);

    if (action === "delete") {
      // seulement les comptes affiches a l'admin ET toujours concernes
      const shown = new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number));
      const ids = (await cleanCandidates(client, hours)).map((u) => u.id).filter((id) => shown.has(id));
      const move = async (t, col) => {
        await client.query(`insert into tikko_user_trash (user_id, tbl, data) select ${col}, '${t}', to_jsonb(x) from ${t} x where ${col} = any($1::int[])`, [ids]);
        await client.query(`delete from ${t} where ${col} = any($1::int[])`, [ids]);
      };
      for (const [t, col] of tables) await move(t, col);
      await move("tikko_users", "id");
      done = ids.length;
    } else {
      const insert = (t, data) => {
        const cols = Object.keys(data).map((c) => `"${c.replace(/"/g, "")}"`).join(",");
        return client.query(`insert into ${t} (${cols}) select ${cols} from jsonb_populate_record(null::${t}, $1::jsonb) on conflict do nothing`, [JSON.stringify(data)]);
      };
      const users = (await client.query("select user_id, data from tikko_user_trash where tbl = 'tikko_users' order by user_id for update")).rows;
      for (const u of users) {
        const data = { ...u.data };
        const taken = await client.query("select 1 from tikko_users where id = $1 or contact_key = $2", [u.user_id, data.contact_key]);
        if (taken.rows[0]) { skipped += 1; continue; }
        if (data.referred_by && !(await client.query("select 1 from tikko_users where id = $1", [data.referred_by])).rows[0]) data.referred_by = null;
        if (!(await insert("tikko_users", data)).rowCount) { skipped += 1; continue; }
        const rows = (await client.query("select tbl, data from tikko_user_trash where user_id = $1 and tbl <> 'tikko_users' order by id", [u.user_id])).rows;
        for (const r of rows) if (tables.some(([t]) => t === r.tbl)) await insert(r.tbl, r.data);
        await client.query("delete from tikko_user_trash where user_id = $1", [u.user_id]);
        done += 1;
      }
    }
    await client.query("commit");
    res.json({ done, skipped, saved: await saved() });
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko cleanup:", error.message);
    res.status(500).json({ error: "Erreur serveur : " + error.message });
  } finally {
    if (client) client.release();
  }
});

// TIKKO-PUSHASK-V1 : etat des notifications d'un client et demande d'activation
const pushAskTable = () => pool.query("create table if not exists tikko_push_requests (user_id int primary key, requested_at timestamptz not null default now())");

tikkoRouter.post("/push/request", async (req, res) => {
  try {
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Non connecte." });
    await pushAskTable();
    if (req.body?.done) await pool.query("delete from tikko_push_requests where user_id = $1", [me.id]);
    const { rows } = await pool.query("select 1 from tikko_push_requests where user_id = $1", [me.id]);
    res.json({ requested: rows.length > 0 });
  } catch (error) {
    console.error("tikko push request:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/users/push-status", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await pushAskTable();
    const userId = Number.parseInt(req.body?.userId, 10);
    if (!userId) return res.status(400).json({ error: "Utilisateur invalide." });
    const exists = (await pool.query("select to_regclass('public.tikko_push_subs') as t")).rows[0].t;
    const active = exists ? (await pool.query("select 1 from tikko_push_subs where user_id = $1 limit 1", [userId])).rows.length > 0 : false;
    if (req.body?.ask && !active) await pool.query("insert into tikko_push_requests (user_id) values ($1) on conflict (user_id) do nothing", [userId]);
    const asked = await pool.query("select 1 from tikko_push_requests where user_id = $1", [userId]);
    await ensureInstallColumn(); // TIKKO-INSTALLED-V1
    const app = await pool.query("select app_installed_at from tikko_users where id = $1", [userId]);
    res.json({ active, requested: !active && asked.rows.length > 0, installed: Boolean(app.rows[0]?.app_installed_at) });
  } catch (error) {
    console.error("tikko push status:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/users/delete", async (req, res) => { // TIKKO-DELUSER-V1
  const client = await pool.connect();
  try {
    if (!adminGuard(req, res)) return;
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Utilisateur invalide." });
    const found = await client.query("select id, contact from tikko_users where id = $1", [id]);
    if (!found.rows[0]) return res.status(404).json({ error: "Utilisateur introuvable." });
    if (isAdminPhone(found.rows[0].contact)) return res.status(403).json({ error: "Un compte administrateur ne peut pas etre supprime." });
    const has = async (table) => Boolean((await client.query("select to_regclass($1) as t", ["public." + table])).rows[0].t);
    if (await has("tikko_withdrawals")) {
      const pend = await client.query("select count(*)::int as n from tikko_withdrawals where user_id = $1 and status = 'pending'", [id]);
      if (pend.rows[0].n > 0) return res.status(409).json({ error: "Cet utilisateur a un retrait en attente : traite-le d'abord." });
    }
    await client.query("begin");
    const targets = [
      ["tikko_orders", "user_id"], ["tikko_earnings", "user_id"], ["tikko_deposits", "user_id"],
      ["tikko_withdrawals", "user_id"], ["tikko_wd_settings", "user_id"], ["tikko_support", "user_id"],
      ["tikko_gift_claims", "user_id"], ["tikko_notifications", "user_id"], ["tikko_notif_reads", "user_id"],
      ["tikko_referral_commissions", "referrer_id"], ["tikko_referral_commissions", "referred_user_id"],
    ];
    for (const [table, col] of targets) {
      if (await has(table)) await client.query(`delete from ${table} where ${col} = $1`, [id]);
    }
    await client.query("update tikko_users set referred_by = null where referred_by = $1", [id]);
    await client.query("delete from tikko_users where id = $1", [id]);
    await client.query("commit");
    res.json({ ok: true });
  } catch (error) {
    await client.query("rollback").catch(() => {});
    console.error("tikko delete user:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    client.release();
  }
});

tikkoRouter.post("/admin/users/reset-wd-pin", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureWdSettings();
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Utilisateur invalide." });
    await pool.query("update tikko_wd_settings set pin_hash = null, pin_fails = 0, pin_locked_until = null where user_id = $1", [id]);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko reset wd pin:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.get("/withdrawal-info", async (req, res) => {
  try {
    await ensureDeposits();
    await ensureOrders();
    await ensureWdSettings();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const settings = await readSettings();
    const wds = (await pool.query("select phone, pin_hash from tikko_wd_settings where user_id = $1", [me.id])).rows[0] || {}; // TIKKO-WDPIN-V1
    const owned = await pool.query("select exists(select 1 from tikko_orders where user_id = $1) as has_product", [me.id]);
    const dep = await pool.query("select exists(select 1 from tikko_deposits where user_id = $1 and status = 'approved' and amount >= $2) as ok", [me.id, WD_DEPOSIT_MIN]); // TIKKO-WD-V1
    res.json({
      min: Math.max(1, Number.parseInt(settings.withdrawal_min, 10) || 1500),
      hasProduct: Boolean(owned.rows[0]?.has_product),
      hasDeposit: Boolean(dep.rows[0]?.ok),
      feePct: WD_FEE_PCT,
      ...(await wdReferralGate(pool, me.id).then((g) => ({ needsReferral: g.needs, requiredReferrals: g.required, qualifiedReferrals: g.refs }))),
      wdPhone: wds.phone || "",
      hasPin: Boolean(wds.pin_hash),
      canChangePhone: !wds.phone,
    });
  } catch (error) {
    console.error("tikko withdrawal-info:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.get("/withdrawals", async (req, res) => {
  try {
    await ensureWithdrawals();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const { rows } = await pool.query(
      "select id, method, amount, fee, coalesce(net, amount) as net, phone, status, created_at from tikko_withdrawals where user_id = $1 order by id desc limit 30",
      [me.id]
    );
    res.json({ withdrawals: rows });
  } catch (error) {
    console.error("tikko my withdrawals:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// Le montant est retire du solde des la demande ; rembourse si l'admin refuse
tikkoRouter.post("/withdrawals", async (req, res) => {
  const amount = Number.parseInt(req.body?.amount, 10);
  if (!Number.isInteger(amount) || amount < 1) return res.status(400).json({ error: "Montant invalide." });
  let client;
  try {
    await ensureWithdrawals();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    client = await pool.connect();
    await client.query("begin");
    const u = await client.query("select * from tikko_users where id = $1 for update", [me.id]);
    await ensureDeposits();
    await ensureOrders();
        const dep = await client.query("select exists(select 1 from tikko_deposits where user_id = $1 and status = 'approved' and amount >= $2) as ok", [me.id, WD_DEPOSIT_MIN]); // TIKKO-WD-V1
    if (!dep.rows[0]?.ok) {
      await client.query("rollback");
      return res.status(403).json({ error: "Tu dois effectuer un depot valide d'au moins " + WD_DEPOSIT_MIN + " FCFA avant de pouvoir retirer." });
    }
    const owned = await client.query("select exists(select 1 from tikko_orders where user_id = $1) as has_product", [me.id]);
    if (!owned.rows[0]?.has_product) {
      await client.query("rollback");
      return res.status(403).json({ error: "Tu dois acheter au moins un produit avant de pouvoir effectuer un retrait." });
    }
    const gate = await wdReferralGate(client, me.id); // TIKKO-WDREF-V1
    if (gate.needs) {
      await client.query("rollback");
      return res.status(403).json({ error: wdReferralMsg(gate.required) });
    }
    await ensureWdSettings(); // TIKKO-WDPIN-V1
    const pinCheck = await checkWdPin(me.id, req.body?.pin);
    if (!pinCheck.ok) {
      await client.query("rollback");
      return res.status(pinCheck.status).json({ error: pinCheck.error });
    }
    const wdPhone = (await client.query("select phone from tikko_wd_settings where user_id = $1", [me.id])).rows[0]?.phone || u.rows[0].contact;
    const settings = await readSettings();
    const withdrawalMin = Math.max(1, Number.parseInt(settings.withdrawal_min, 10) || 1500);
    if (amount < withdrawalMin) {
      await client.query("rollback");
      return res.status(400).json({ error: `Le retrait minimum est de ${withdrawalMin.toLocaleString("fr-FR")} FCFA.` });
    }
    if (u.rows[0].wd_balance < amount) {
      await client.query("rollback");
      return res.status(402).json({ error: "Solde insuffisant." });
    }
    const pending = await client.query(
      "select count(*)::int as n from tikko_withdrawals where user_id = $1 and status = 'pending'",
      [me.id]
    );
    if (pending.rows[0].n >= 3) {
      await client.query("rollback");
      return res.status(429).json({ error: "Tu as deja 3 retraits en attente." });
    }
    const upd = await client.query("update tikko_users set wd_balance = wd_balance - $1 where id = $2 returning *", [amount, me.id]);
    const w = await client.query(
      "insert into tikko_withdrawals (user_id, amount, fee, net, phone) values ($1,$2,$3,$4,$5) returning id, method, amount, fee, net, phone, status, created_at",
      [me.id, amount, wdFeeOf(amount), amount - wdFeeOf(amount), wdPhone]
    );
    await client.query("commit");
    tikkoPush.notifyWithdrawal(me.id, Number(w.rows[0].id), "created"); // apres le commit : demande enregistree
    notifyAdmins("💸 Nouveau retrait à traiter", `${me.name} a demandé un retrait.`);
    res.json({ user: publicUser(upd.rows[0]), withdrawal: w.rows[0] });
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko new withdrawal:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    if (client) client.release();
  }
});

tikkoRouter.post("/admin/withdrawals", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureWithdrawals();
    const status = ["pending", "approved", "rejected"].includes(req.body?.status) ? req.body.status : "pending";
    const { rows } = await pool.query(
      `select w.id, w.method, w.amount, w.fee, coalesce(w.net, w.amount) as net, w.phone, w.status, w.created_at, u.badge, u.name, u.wd_balance as balance
         from tikko_withdrawals w join tikko_users u on u.id = w.user_id
        where w.status = $1 order by u.badge desc, w.id desc limit 100`,
      [status]
    );
    res.json({ withdrawals: rows });
  } catch (error) {
    console.error("tikko admin withdrawals:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-ADMINWD-V1 : l'admin lance un retrait sur un compte (montant disponible), visible comme un retrait normal
tikkoRouter.post("/admin/users/launch-withdrawal", async (req, res) => {
  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  const amount = Number.parseInt(req.body?.amount, 10);
  if (!Number.isInteger(id) || !Number.isInteger(amount) || amount < 1) return res.status(400).json({ error: "Montant invalide." });
  let client;
  try {
    await ensureWithdrawals();
    await ensureWdSettings();
    client = await pool.connect();
    await client.query("begin");
    const u = await client.query("select * from tikko_users where id = $1 for update", [id]);
    if (!u.rows[0]) {
      await client.query("rollback");
      return res.status(404).json({ error: "Utilisateur introuvable." });
    }
    if (Number(u.rows[0].wd_balance) < amount) {
      await client.query("rollback");
      return res.status(402).json({ error: "Solde retirable insuffisant." });
    }
    const fee = wdFeeOf(amount);
    if (amount - fee <= 0) {
      await client.query("rollback");
      return res.status(400).json({ error: "Montant trop faible." });
    }
    const wdPhone = (await client.query("select phone from tikko_wd_settings where user_id = $1", [id])).rows[0]?.phone || u.rows[0].contact;
    const upd = await client.query("update tikko_users set wd_balance = wd_balance - $1 where id = $2 returning balance, wd_balance", [amount, id]);
    const w = await client.query(
      "insert into tikko_withdrawals (user_id, amount, fee, net, phone) values ($1,$2,$3,$4,$5) returning id, method, amount, fee, coalesce(net, amount) as net, phone, status, created_at, processed_at",
      [id, amount, fee, amount - fee, wdPhone]
    );
    await client.query("commit");
    res.json({ balance: upd.rows[0].balance, wd_balance: upd.rows[0].wd_balance, withdrawal: w.rows[0] });
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko admin launch withdrawal:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    if (client) client.release();
  }
});

// TIKKO-WEBPUSH-V1 : abonnements Push Web
tikkoRouter.get("/push/key", async (req, res) => {
  try {
    res.json({ key: await tikkoPush.publicKey() });
  } catch (error) {
    console.error("tikko push key:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/push/subscribe", async (req, res) => {
  try {
    await ensureTable();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const ok = await tikkoPush.subscribe(me.id, req.body?.subscription, String(req.headers["user-agent"] || "").slice(0, 200));
    if (!ok) return res.status(400).json({ error: "Abonnement invalide." });
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko push subscribe:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/push/unsubscribe", async (req, res) => {
  try {
    await ensureTable();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    await tikkoPush.unsubscribe(me.id, req.body?.endpoint);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko push unsubscribe:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/withdrawals/decide", async (req, res) => {

  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  const approve = req.body?.action === "approve";
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Retrait invalide." });
  const client = await pool.connect();
  try {
    await ensureWithdrawals();
    await client.query("begin");
    const { rows } = await client.query(
      "update tikko_withdrawals set status = $1, processed_at = now() where id = $2 and status = 'pending' returning id, user_id, amount, fee, coalesce(net, amount) as net, phone",
      [approve ? "approved" : "rejected", id]
    );
    if (!rows[0]) {
      await client.query("rollback");
      return res.status(409).json({ error: "Ce retrait a deja ete traite." });
    }
    if (!approve) await client.query("update tikko_users set wd_balance = wd_balance + $1 where id = $2", [rows[0].amount, rows[0].user_id]);
    await client.query("commit");
    await pushTxNotif(rows[0].user_id, {
      kind: "withdrawal",
      action: "withdrawals",
      color: approve ? "green" : "red",
      title: approve ? "Retrait effectue" : "Retrait refuse",
      body: approve ? "Ton retrait a ete valide et envoye au numero ci-dessous." : "Ton retrait a ete refuse. Le montant a ete remis dans ton solde retirable.",
      meta: { status: approve ? "approved" : "rejected", amount: Number(rows[0].amount), fee: Number(rows[0].fee || 0), net: Number(rows[0].net || rows[0].amount), phone: rows[0].phone || null, ref: rows[0].id },
    });
    tikkoPush.notifyWithdrawal(rows[0].user_id, id, approve ? "approved" : "rejected"); // apres le commit : statut definitif enregistre
    res.json({ ok: true });

  } catch (error) {
    await client.query("rollback").catch(() => {});
    console.error("tikko decide withdrawal:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    client.release();
  }
});

// ---------- Photo de profil ----------
tikkoRouter.post("/avatar", async (req, res) => {
  try {
    await ensureTable();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    const image = String(req.body?.image || "");
    if (!IMAGE_RE.test(image) || image.length > 400000) return res.status(400).json({ error: "Photo invalide ou trop lourde." });
    const { rows } = await pool.query("update tikko_users set avatar = $1 where id = $2 returning *", [image, user.id]);
    res.json({ user: publicUser(rows[0]) });
  } catch (error) {
    console.error("tikko avatar:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Cadeaux (codes) : TIKKO-GIFTS-V1 ----------
let giftsReady = null;
function ensureGifts() {
  if (!giftsReady) {
    giftsReady = ensureOrders()
      .then(() =>
        pool.query(
          `create table if not exists tikko_gifts (
             id serial primary key,
             code text not null,
             code_key text not null unique,
             amount integer not null,
             max_uses integer not null,
             used_count integer not null default 0,
             active boolean not null default true,
             created_at timestamptz not null default now()
           );
           alter table tikko_gifts add column if not exists expires_at timestamptz;
           update tikko_gifts set expires_at = (date_trunc('day', created_at at time zone 'UTC') + interval '1 day') at time zone 'UTC' where expires_at is null;
           create table if not exists tikko_gift_claims (
             gift_id integer not null,
             user_id integer not null,
             created_at timestamptz not null default now(),
             primary key (gift_id, user_id)
           )`
        )
      )
      .catch((error) => {
        giftsReady = null;
        throw error;
      });
  }
  return giftsReady;
}
const giftKey = (raw) => String(raw || "").trim().replace(/\s+/g, "").toUpperCase();
const GIFT_RE = /^[A-Z0-9_-]{3,32}$/;

tikkoRouter.post("/gifts/claim", async (req, res) => {
  let client;
  try {
    await ensureGifts();
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Session expiree." });
    const key = giftKey(req.body?.code);
    if (!GIFT_RE.test(key)) {
      if (limited(req)) return res.status(429).json({ error: "Trop d'essais. Reessaie plus tard." });
      return res.status(400).json({ error: "Code invalide." });
    }
    client = await pool.connect();
    await client.query("begin");
    const gift = (await client.query("select * from tikko_gifts where code_key = $1 for update", [key])).rows[0];
    let fail = null;
    if (!gift || !gift.active) fail = [404, "Code invalide ou expire."];
    else if (gift.expires_at && new Date(gift.expires_at) <= new Date()) fail = [410, "Ce cadeau a expire : les codes ne sont valables que le jour de leur publication (jusqu'a minuit)."]; // TIKKO-GIFTEXP-V1
    else if (gift.used_count >= gift.max_uses) fail = [410, "Ce cadeau est epuise : toutes les places ont ete prises."];
    else {
      const ins = await client.query(
        "insert into tikko_gift_claims (gift_id, user_id) values ($1, $2) on conflict do nothing returning gift_id",
        [gift.id, user.id]
      );
      if (!ins.rowCount) fail = [409, "Tu as deja recupere ce cadeau."];
    }
    if (fail) {
      await client.query("rollback");
      if (fail[0] === 404 && limited(req)) return res.status(429).json({ error: "Trop d'essais. Reessaie plus tard." });
      return res.status(fail[0]).json({ error: fail[1] });
    }
    await client.query("update tikko_gifts set used_count = used_count + 1 where id = $1", [gift.id]);
    const { rows } = await client.query("update tikko_users set balance = balance + $1 where id = $2 returning *", [gift.amount, user.id]);
    await client.query(
      `insert into tikko_earnings (user_id, kind, amount, balance_type, description)
       values ($1, 'gift', $2, 'real', $3)`,
      [user.id, gift.amount, `Cadeau — code ${gift.code}`]
    );
    await client.query("commit");
    res.json({ ok: true, amount: gift.amount, user: publicUser(rows[0]) });
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko gift claim:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    if (client) client.release();
  }
});

tikkoRouter.post("/admin/gifts", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureGifts();
    const { rows } = await pool.query(
      "select id, code, amount, max_uses, used_count, active, created_at, expires_at, (expires_at <= now()) as expired from tikko_gifts order by id desc limit 200"
    );
    res.json({ gifts: rows });
  } catch (error) {
    console.error("tikko admin gifts:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/gifts/save", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureGifts();
    const amount = Number.parseInt(req.body?.amount, 10);
    const maxUses = Number.parseInt(req.body?.maxUses, 10);
    if (!(amount > 0) || amount > 100000000) return res.status(400).json({ error: "Montant invalide." });
    if (!(maxUses > 0) || maxUses > 1000000) return res.status(400).json({ error: "Nombre de personnes invalide." });
    let code = giftKey(req.body?.code);
    if (!code) code = crypto.randomBytes(6).toString("base64url").replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase();
    if (!GIFT_RE.test(code)) return res.status(400).json({ error: "Code : 3 a 32 caracteres (lettres, chiffres, - ou _)." });
    try {
      // un ancien code expire peut etre reutilise : TIKKO-GIFTEXP-V1
      await pool.query("delete from tikko_gift_claims where gift_id in (select id from tikko_gifts where code_key = $1 and expires_at <= now())", [code]);
      await pool.query("delete from tikko_gifts where code_key = $1 and expires_at <= now()", [code]);
      await pool.query(
        "insert into tikko_gifts (code, code_key, amount, max_uses, expires_at) values ($1, $1, $2, $3, (date_trunc('day', now() at time zone 'UTC') + interval '1 day') at time zone 'UTC')",
        [code, amount, maxUses]
      );
    } catch (error) {
      if (error.code === "23505") return res.status(409).json({ error: "Ce code existe deja." });
      throw error;
    }
    const { rows } = await pool.query(
      "select id, code, amount, max_uses, used_count, active, created_at, expires_at, (expires_at <= now()) as expired from tikko_gifts order by id desc limit 200"
    );
    res.json({ gifts: rows });
  } catch (error) {
    console.error("tikko admin gift save:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/gifts/toggle", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureGifts();
    await pool.query("update tikko_gifts set active = not active where id = $1", [Number.parseInt(req.body?.id, 10) || 0]);
    const { rows } = await pool.query(
      "select id, code, amount, max_uses, used_count, active, created_at, expires_at, (expires_at <= now()) as expired from tikko_gifts order by id desc limit 200"
    );
    res.json({ gifts: rows });
  } catch (error) {
    console.error("tikko admin gift toggle:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/gifts/delete", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureGifts();
    const id = Number.parseInt(req.body?.id, 10) || 0;
    await pool.query("delete from tikko_gift_claims where gift_id = $1", [id]);
    await pool.query("delete from tikko_gifts where id = $1", [id]);
    const { rows } = await pool.query(
      "select id, code, amount, max_uses, used_count, active, created_at, expires_at, (expires_at <= now()) as expired from tikko_gifts order by id desc limit 200"
    );
    res.json({ gifts: rows });
  } catch (error) {
    console.error("tikko admin gift delete:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Lien Telegram des cadeaux : TIKKO-GIFTS-TG-V1 ----------
async function readGiftTelegram() {
  const { rows } = await pool.query("select value from tikko_settings where key = 'gift_telegram_link'");
  return rows[0]?.value || "";
}

tikkoRouter.get("/gifts/info", async (_req, res) => {
  try {
    await ensureDeposits();
    res.json({ telegram: await readGiftTelegram() });
  } catch (error) {
    console.error("tikko gifts info:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/gifts/telegram", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureDeposits();
    if (typeof req.body?.link === "string") {
      let link = req.body.link.trim();
      if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
      if (link && !/^https:\/\/(t\.me|telegram\.me|telegram\.dog)\/\S+$/i.test(link)) {
        return res.status(400).json({ error: "Lien Telegram invalide (ex. : https://t.me/nom_du_groupe)." });
      }
      await pool.query(
        "insert into tikko_settings (key, value) values ('gift_telegram_link', $1) on conflict (key) do update set value = excluded.value",
        [link.slice(0, 200)]
      );
    }
    res.json({ telegram: await readGiftTelegram() });
  } catch (error) {
    console.error("tikko gift telegram:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Parrainage 3 niveaux : TIKKO-REF3-V1 ----------
let refLevelsReady = null;
function ensureRefLevels() {
  if (!refLevelsReady) {
    refLevelsReady = ensureDeposits()
      .then(() =>
        pool.query(
          `alter table tikko_referral_commissions add column if not exists level integer not null default 1;
           do $$
           declare c text;
           begin
             for c in
               select con.conname from pg_constraint con
                where con.conrelid = 'tikko_referral_commissions'::regclass
                  and con.contype = 'u' and array_length(con.conkey, 1) = 1
             loop
               execute format('alter table tikko_referral_commissions drop constraint %I', c);
             end loop;
           end $$;
           create unique index if not exists tikko_ref_comm_deposit_level
             on tikko_referral_commissions (deposit_id, level)`
        )
      )
      .catch((error) => {
        refLevelsReady = null;
        throw error;
      });
  }
  return refLevelsReady;
}

// Verse les commissions des 3 niveaux au premier depot valide d'un utilisateur (dans la transaction du depot).
async function payReferralChain(client, deposit) {
  await ensureRefLevels();
  // Verrou sur l'utilisateur : deux validations simultanees ne peuvent pas payer deux fois.
  await client.query("select id from tikko_users where id = $1 for update", [deposit.user_id]);
  const approved = await client.query(
    "select count(*)::int as n from tikko_deposits where user_id = $1 and status = 'approved'",
    [deposit.user_id]
  );
  if (approved.rows[0].n !== 1) return;
  const s = await readSettings();
  const rates = [s.referral_rate, s.referral_rate_2, s.referral_rate_3].map((v) => Number(v) || 0);
  let current = deposit.user_id;
  const seen = new Set([current]);
  for (let level = 1; level <= 3; level += 1) {
    const r = await client.query("select referred_by from tikko_users where id = $1", [current]);
    const parent = r.rows[0]?.referred_by;
    if (!parent || seen.has(parent)) break;
    seen.add(parent);
    const rate = rates[level - 1];
    const commission = Math.floor((Number(deposit.amount) * rate) / 100);
    if (commission > 0) {
      const ins = await client.query(
        `insert into tikko_referral_commissions (deposit_id, referrer_id, referred_user_id, amount, level)
         values ($1,$2,$3,$4,$5) on conflict (deposit_id, level) do nothing returning id`,
        [deposit.id, parent, deposit.user_id, commission, level]
      );
      if (ins.rows[0]) {
        await client.query("update tikko_users set wd_balance = wd_balance + $1 where id = $2", [commission, parent]);
        await client.query(
          `insert into tikko_earnings (user_id, kind, amount, balance_type, description)
           values ($1, 'referral', $2, 'withdrawable', $3)`,
          [parent, commission, `Commission de parrainage niveau ${level} (${rate}% du premier depot)`]
        );
      }
    }
    current = parent;
  }
}

// Resume des 3 niveaux pour la page Equipe
async function referralLevels(userId) {
  await ensureRefLevels();
  const s = await readSettings();
  const rates = [s.referral_rate, s.referral_rate_2, s.referral_rate_3].map((v) => Number(v) || 0);
  const counts = await pool.query(
    `with recursive tree as (
       select id, 1 as level from tikko_users where referred_by = $1
       union all
       select u.id, t.level + 1 from tikko_users u join tree t on u.referred_by = t.id where t.level < 3
     ) select level, count(*)::int as n from tree group by level`,
    [userId]
  );
  const rewards = await pool.query(
    "select level, coalesce(sum(amount), 0)::int as total from tikko_referral_commissions where referrer_id = $1 group by level",
    [userId]
  );
  return [1, 2, 3].map((level) => ({
    level,
    rate: rates[level - 1],
    count: counts.rows.find((r) => Number(r.level) === level)?.n || 0,
    reward: rewards.rows.find((r) => Number(r.level) === level)?.total || 0,
  }));
}

ensureRefLevels().catch(() => {});

// TIKKO-ALLWD-V1 : une seule fois, tout le solde total existant passe dans le solde retirable
(async () => {
  let client;
  try {
    await ensureTable();
    client = await pool.connect();
    await client.query("begin");
    await client.query("create table if not exists tikko_migrations (k text primary key)");
    const m = await client.query("insert into tikko_migrations (k) values ('allwd1') on conflict do nothing returning k");
    if (m.rows[0]) {
      const r = await client.query("update tikko_users set wd_balance = wd_balance + balance, balance = 0 where balance > 0");
      console.log("tikko migration solde retirable:", r.rowCount, "comptes");
    }
    await client.query("commit");
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko migration solde:", error.message);
  } finally {
    if (client) client.release();
  }
})();

// TIKKO-WDBAL-V1 : l'admin transfere du solde total (non retirable) vers le solde retirable
tikkoRouter.post("/admin/users/transfer", async (req, res) => {
  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  const amount = Number(req.body?.amount);
  const back = req.body?.direction === "back"; // TIKKO-ALLWD-V1
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Utilisateur invalide." });
  if (!Number.isInteger(amount) || amount < 1 || amount > 100000000) return res.status(400).json({ error: "Montant invalide." });
  let client;
  try {
    await ensureTable();
    await ensureOrders();
    client = await pool.connect();
    await client.query("begin");
    const upd = await client.query(
      back ? "update tikko_users set balance = balance + $1, wd_balance = wd_balance - $1 where id = $2 and wd_balance >= $1 returning balance, wd_balance" : "update tikko_users set balance = balance - $1, wd_balance = wd_balance + $1 where id = $2 and balance >= $1 returning balance, wd_balance",
      [amount, id]
    );
    if (!upd.rows[0]) {
      await client.query("rollback");
      return res.status(402).json({ error: back ? "Solde retirable insuffisant." : "Solde total insuffisant." });
    }
    if (!back) await client.query(
      "insert into tikko_earnings (user_id, kind, amount, balance_type, description) values ($1, 'transfer', $2, 'withdrawable', $3)",
      [id, amount, "Transfert vers le solde retirable"]
    );
    await client.query("commit");
    res.json({ ok: true, balance: upd.rows[0].balance, wd_balance: upd.rows[0].wd_balance });
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko admin transfer:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    if (client) client.release();
  }
});

// TIKKO-BADGE-V1 : l'admin attribue ou retire le badge (compte prioritaire)
// TIKKO-SWEEP-V1
tikkoRouter.post("/admin/sweep-balances", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureTable();
    const r = await pool.query(
      "with old as (select id, balance from tikko_users where balance > 0 for update), u as (update tikko_users t set wd_balance = t.wd_balance + old.balance, balance = 0 from old where t.id = old.id returning old.balance as moved) select count(*)::int as accounts, coalesce(sum(moved), 0)::bigint as total from u"
    );
    res.json({ accounts: r.rows[0].accounts, total: Number(r.rows[0].total) });
  } catch (error) {
    console.error("tikko sweep:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-ADJ-V1 : correction manuelle d'un solde par l'admin (fraude), avec trace
tikkoRouter.post("/admin/users/adjust-balance", async (req, res) => {
  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  const delta = Math.trunc(Number(req.body?.delta));
  const col = req.body?.field === "total" ? "balance" : "wd_balance";
  const reason = String(req.body?.reason || "").slice(0, 200);
  if (!Number.isInteger(id) || !Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 100000000) {
    return res.status(400).json({ error: "Montant invalide." });
  }
  let client;
  try {
    await ensureTable();
    client = await pool.connect();
    await client.query("begin");
    await client.query("create table if not exists tikko_balance_adjustments (id bigserial primary key, user_id integer not null, field text not null, delta integer not null, before_value integer not null, after_value integer not null, reason text, created_at timestamptz not null default now())");
    const cur = await client.query("select balance, wd_balance from tikko_users where id = $1 for update", [id]);
    if (!cur.rows[0]) {
      await client.query("rollback");
      return res.status(404).json({ error: "Utilisateur introuvable." });
    }
    const before = Number(cur.rows[0][col]);
    const after = before + delta;
    if (after < 0) {
      await client.query("rollback");
      return res.status(400).json({ error: "Le solde ne peut pas devenir negatif." });
    }
    const up = await client.query("update tikko_users set " + col + " = $1 where id = $2 returning balance, wd_balance", [after, id]);
    await client.query("insert into tikko_balance_adjustments (user_id, field, delta, before_value, after_value, reason) values ($1, $2, $3, $4, $5, $6)", [id, col, delta, before, after, reason || null]);
    await client.query("commit");
    res.json({ balance: up.rows[0].balance, wd_balance: up.rows[0].wd_balance });
  } catch (error) {
    if (client) await client.query("rollback").catch(() => {});
    console.error("tikko adjust-balance:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  } finally {
    if (client) client.release();
  }
});

tikkoRouter.post("/admin/users/logout", async (req, res) => {

  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Utilisateur invalide." });
  try {
    await ensureTable();
    const r = await pool.query("update tikko_users set session_ver = session_ver + 1, logged_out_at = now(), relogin_at = null where id = $1 returning id" /* TIKKO-SESSSTATS-V1 */, [id]);
    if (!r.rows[0]) return res.status(404).json({ error: "Utilisateur introuvable." });
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko admin logout:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/users/set-password", async (req, res) => {
  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  const password = String(req.body?.password || "");
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Utilisateur invalide." });
  if (password.length < 8 || password.length > 72) return res.status(400).json({ error: "Mot de passe : 8 a 72 caracteres." });
  try {
    await ensureTable();
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = await hashCode(password, salt);
    const r = await pool.query("update tikko_users set pass_salt = $1, pass_hash = $2, session_ver = session_ver + 1, logged_out_at = now(), relogin_at = null where id = $3 returning id", [salt, hash, id]);
    if (!r.rows[0]) return res.status(404).json({ error: "Utilisateur introuvable." });
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko admin set-password:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/users/badge", async (req, res) => {
  if (!adminGuard(req, res)) return;
  const id = Number.parseInt(req.body?.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Utilisateur invalide." });
  const badge = req.body?.badge === true;
  try {
    await ensureTable();
    const r = await pool.query("update tikko_users set badge = $1 where id = $2 returning badge", [badge, id]);
    if (!r.rows[0]) return res.status(404).json({ error: "Utilisateur introuvable." });
    res.json({ ok: true, badge: r.rows[0].badge });
  } catch (error) {
    console.error("tikko admin badge:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Detail complet d'un utilisateur (admin) ---------- // TIKKO-ADMIN-DETAIL-V1
tikkoRouter.post("/admin/users/detail", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Utilisateur invalide." });
    await ensureDeposits();
    await ensureOrders();
    await ensureWithdrawals();
    await ensureWdSettings(); // TIKKO-WDPIN-V1
    const u = await pool.query(
      `select u.id, u.name, u.contact, u.badge, u.balance, u.wd_balance, u.bonus_balance, u.ref_code, u.created_at, p.name as parent_name
         from tikko_users u left join tikko_users p on p.id = u.referred_by where u.id = $1`,
      [id]
    );
    if (!u.rows[0]) return res.status(404).json({ error: "Utilisateur introuvable." });
    const [deposits, withdrawals, orders, earnings, referrals, sums] = await Promise.all([
      pool.query("select id, method, amount, fee, total, status, created_at, processed_at from tikko_deposits where user_id = $1 order by id desc limit 100", [id]),
      pool.query("select id, method, amount, fee, coalesce(net, amount) as net, phone, status, created_at, processed_at from tikko_withdrawals where user_id = $1 order by id desc limit 100", [id]),
      pool.query("select id, name, price, reward_days, reward_daily_points, paid_days, created_at from tikko_orders where user_id = $1 order by id desc limit 100", [id]),
      pool.query("select id, kind, amount, balance_type, description, created_at from tikko_earnings where user_id = $1 order by created_at desc, id desc limit 150", [id]),
      pool.query("select id, name, contact, created_at from tikko_users where referred_by = $1 order by id desc limit 100", [id]),
      pool.query(
        `select
           (select coalesce(sum(amount),0)::int from tikko_deposits where user_id = $1 and status = 'approved') as dep_ok,
           (select count(*)::int from tikko_deposits where user_id = $1 and status = 'approved') as dep_ok_n,
           (select coalesce(sum(amount),0)::int from tikko_deposits where user_id = $1 and status = 'pending') as dep_pending,
           (select coalesce(sum(amount),0)::int from tikko_withdrawals where user_id = $1 and status = 'approved') as wd_ok,
           (select coalesce(sum(amount),0)::int from tikko_withdrawals where user_id = $1 and status = 'pending') as wd_pending,
           (select coalesce(sum(price),0)::int from tikko_orders where user_id = $1) as spent,
           (select count(*)::int from tikko_orders where user_id = $1) as orders_n,
           (select coalesce(sum(amount),0)::int from tikko_earnings where user_id = $1 and kind <> 'transfer') as earned,
           (select coalesce(sum(amount),0)::int from tikko_referral_commissions where referrer_id = $1) as commissions,
           (select count(*)::int from tikko_users where referred_by = $1) as referrals_n`,
        [id]
      ),
    ]);
    const t = sums.rows[0];
    const wdRow = (await pool.query("select phone, pin_hash from tikko_wd_settings where user_id = $1", [id])).rows[0] || {};
    res.json({
      user: u.rows[0],
      totals: t,
      canWithdraw: { hasDeposit: t.dep_ok_n > 0, hasProduct: t.orders_n > 0 },
      wd: { phone: wdRow.phone || "", hasPin: Boolean(wdRow.pin_hash) },
      deposits: deposits.rows,
      withdrawals: withdrawals.rows,
      orders: orders.rows,
      earnings: earnings.rows,
      referrals: referrals.rows,
    });
  } catch (error) {
    console.error("tikko admin user detail:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Notifications (globales ou ciblees par telephone) ---------- // TIKKO-NOTIF-V1
let notifReady = null;
function ensureNotifs() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!notifReady) {
    notifReady = ensureTable()
      .then(() =>
        pool.query(
          `create table if not exists tikko_notifications (
             id bigserial primary key,
             user_id integer,
             title text not null,
             body text not null,
             created_at timestamptz not null default now()
           );
           create table if not exists tikko_notif_reads (
             user_id integer primary key,
             last_seen_id bigint not null default 0
           );
           create index if not exists tikko_notifications_user on tikko_notifications (user_id);
           alter table tikko_notifications add column if not exists color text;
           alter table tikko_notifications add column if not exists image text;
           alter table tikko_notifications add column if not exists image_key text;
           create table if not exists tikko_notif_scheduled (id bigserial primary key, user_id integer, title text not null, body text not null, color text, image text, image_key text, send_at timestamptz not null, created_at timestamptz not null default now());
           alter table tikko_notifications add column if not exists kind text;
           alter table tikko_notifications add column if not exists meta jsonb;
           alter table tikko_notifications add column if not exists action text;
           create table if not exists tikko_notif_reactions (
             notif_id bigint not null,
             user_id integer not null,
             emoji text not null,
             primary key (notif_id, user_id)
           );
           create table if not exists tikko_notif_admin_reactions (notif_id bigint not null, user_id integer not null, emoji text not null, n integer not null default 0, primary key (notif_id, user_id, emoji))`
        )
      )
      .catch((error) => {
        notifReady = null;
        throw error;
      });
  }
  return notifReady;
}

tikkoRouter.get("/notifications", async (req, res) => {
  try {
    await ensureNotifs();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const { rows } = await pool.query(
      `select id, title, body, created_at, color, kind, meta, action, (user_id is not null) as personal,
              case when image is not null then '/api/tikko/notifications/image/' || id::text || '/' || image_key end as image_url
         from tikko_notifications
        where (user_id = $1 or (user_id is null and created_at >= $2))
        order by id desc limit 50`,
      [me.id, me.created_at]
    );
    const seen = await pool.query("select last_seen_id from tikko_notif_reads where user_id = $1", [me.id]);
    const last = Number(seen.rows[0]?.last_seen_id || 0);
    // TIKKO-REACT-V1
    const ids = rows.map((n) => n.id);
    const counts = {};
    const mine = {};
    if (ids.length) {
      const rr = await pool.query("select notif_id, emoji, count(*)::int as n from tikko_notif_reactions where notif_id = any($1::bigint[]) group by notif_id, emoji", [ids]);
      rr.rows.forEach((x) => { (counts[x.notif_id] = counts[x.notif_id] || {})[x.emoji] = x.n; });
      // TIKKO-MULTIREACT-V1
      const ar = await pool.query("select notif_id, emoji, sum(n)::int as n from tikko_notif_admin_reactions where notif_id = any($1::bigint[]) group by notif_id, emoji", [ids]);
      ar.rows.forEach((x) => { const o = (counts[x.notif_id] = counts[x.notif_id] || {}); o[x.emoji] = (o[x.emoji] || 0) + x.n; });
      const mm = await pool.query("select notif_id, emoji from tikko_notif_reactions where user_id = $1 and notif_id = any($2::bigint[])", [me.id, ids]);
      mm.rows.forEach((x) => { mine[x.notif_id] = x.emoji; });
    }
    rows.forEach((n) => { n.reactions = counts[n.id] || {}; n.myReaction = mine[n.id] || null; });
    res.json({ notifications: rows, unread: rows.filter((n) => Number(n.id) > last).length, multi: isAdminPhone(me.contact) });
  } catch (error) {
    console.error("tikko notifications:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-NOTIFIMG-V1 : image d'une notification (adresse non devinable : id + cle aleatoire)
tikkoRouter.get("/notifications/image/:id/:key", async (req, res) => {
  try {
    await ensureNotifs();
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isSafeInteger(id)) return res.status(404).end();
    const r = await pool.query(
      "select image from tikko_notifications where id = $1 and image_key = $2 and image is not null",
      [id, String(req.params.key)]
    );
    const m = r.rows[0] && /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/.exec(r.rows[0].image);
    if (!m) return res.status(404).end();
    res.set("Content-Type", m[1]);
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    res.send(Buffer.from(m[2], "base64"));
  } catch (error) {
    console.error("tikko notif image:", error.message);
    res.status(500).end();
  }
});

tikkoRouter.post("/notifications/read", async (req, res) => {
  try {
    await ensureNotifs();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    await pool.query(
      `insert into tikko_notif_reads (user_id, last_seen_id)
       values ($1, coalesce((select max(id) from tikko_notifications where user_id = $1 or user_id is null), 0))
       on conflict (user_id) do update set last_seen_id = excluded.last_seen_id`,
      [me.id]
    );
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko notifications read:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// ---------- Reactions emoji sur les notifications : TIKKO-REACT-V1 ----------
const NOTIF_EMOJIS = ["heart", "like", "laugh", "wow", "fire"];
async function notifReactionState(notifId, userId) {
  const c = await pool.query("select emoji, count(*)::int as n from tikko_notif_reactions where notif_id = $1 group by emoji", [notifId]);
  const m = await pool.query("select emoji from tikko_notif_reactions where notif_id = $1 and user_id = $2", [notifId, userId]);
  const reactions = {};
  c.rows.forEach((r) => { reactions[r.emoji] = r.n; });
  const ac = await pool.query("select emoji, sum(n)::int as n from tikko_notif_admin_reactions where notif_id = $1 group by emoji", [notifId]);
  ac.rows.forEach((r) => { reactions[r.emoji] = (reactions[r.emoji] || 0) + r.n; });
  return { reactions, myReaction: m.rows[0]?.emoji || null };
}

tikkoRouter.post("/notifications/react", async (req, res) => {
  try {
    await ensureNotifs();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const id = Number(req.body?.id);
    const emoji = String(req.body?.emoji || "");
    if (!Number.isSafeInteger(id) || id < 1 || !NOTIF_EMOJIS.includes(emoji)) {
      return res.status(400).json({ error: "Reaction invalide." });
    }
    const n = await pool.query("select id from tikko_notifications where id = $1 and (user_id = $2 or user_id is null)", [id, me.id]);
    if (!n.rows[0]) return res.status(404).json({ error: "Notification introuvable." });
    if (isAdminPhone(me.contact)) {
      await pool.query("insert into tikko_notif_admin_reactions (notif_id, user_id, emoji, n) values ($1,$2,$3,1) on conflict (notif_id, user_id, emoji) do update set n = tikko_notif_admin_reactions.n + 1", [id, me.id, emoji]);
      return res.json({ id, ...(await notifReactionState(id, me.id)), multi: true });
    }
    const cur = await pool.query("select emoji from tikko_notif_reactions where notif_id = $1 and user_id = $2", [id, me.id]);
    if (cur.rows[0]?.emoji === emoji) {
      await pool.query("delete from tikko_notif_reactions where notif_id = $1 and user_id = $2", [id, me.id]);
    } else {
      await pool.query(
        "insert into tikko_notif_reactions (notif_id, user_id, emoji) values ($1,$2,$3) on conflict (notif_id, user_id) do update set emoji = excluded.emoji",
        [id, me.id, emoji]
      );
    }
    res.json({ id, ...(await notifReactionState(id, me.id)) });
  } catch (error) {
    console.error("tikko notif react:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});
tikkoRouter.post("/admin/notifications", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureNotifs();
    const { rows } = await pool.query(
      `select n.id, n.title, n.body, n.created_at, n.color, n.user_id,
              case when n.image is not null then '/api/tikko/notifications/image/' || n.id::text || '/' || n.image_key end as image_url, u.name as user_name, u.contact as user_contact
         from tikko_notifications n left join tikko_users u on u.id = n.user_id
        where n.kind is null
        order by n.id desc limit 100`
    );
    const sch = await pool.query(
      `select s.id, s.title, s.body, s.color, s.user_id, s.send_at, (s.image is not null) as has_image, u.name as user_name, u.contact as user_contact
         from tikko_notif_scheduled s left join tikko_users u on u.id = s.user_id
        order by s.send_at asc limit 100`
    );
    res.json({ notifications: rows, scheduled: sch.rows });
  } catch (error) {
    console.error("tikko admin notifications:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-NOTIFSCHED-V1 : notifications programmees (envoi automatique a l'heure prevue)
async function releaseDueNotifs() {
  try {
    await ensureNotifs();
    const released = await pool.query(
      "with due as (delete from tikko_notif_scheduled where send_at <= now() returning user_id, title, body, color, image, image_key, send_at) insert into tikko_notifications (user_id, title, body, color, image, image_key) select user_id, title, body, color, image, image_key from due order by send_at returning user_id, title, body"
    );
    for (const n of released.rows) await tikkoPush.broadcast(n.user_id === null ? null : [n.user_id], n);
  } catch (error) {
    console.error("tikko release scheduled notifs:", error.message);
  }
}
setTimeout(releaseDueNotifs, 8000);
setInterval(releaseDueNotifs, 20000);

// TIKKO-PUSHTPL-V1 : messages push enregistres, reutilisables en un clic pour tous les clients
let pushTplReady = null;
function ensurePushTemplates() {
  if (!pushTplReady) {
    pushTplReady = pool
      .query("create table if not exists tikko_push_templates (id bigserial primary key, title text not null, body text not null, created_at timestamptz not null default now(), last_used_at timestamptz not null default now(), unique (title, body))")
      .catch((error) => {
        pushTplReady = null;
        throw error;
      });
  }
  return pushTplReady;
}
async function savePushTemplate(title, body) {
  try {
    await ensurePushTemplates();
    await pool.query("insert into tikko_push_templates (title, body) values ($1, $2) on conflict (title, body) do update set last_used_at = now()", [title, body]);
  } catch (error) {
    console.error("tikko push template:", error.message);
  }
}

tikkoRouter.post("/admin/push/templates", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensurePushTemplates();
    const { rows } = await pool.query("select id, title, body, last_used_at from tikko_push_templates order by last_used_at desc, id desc limit 200");
    res.json({ templates: rows });
  } catch (error) {
    console.error("tikko push templates:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/push/templates/delete", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensurePushTemplates();
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Message invalide." });
    await pool.query("delete from tikko_push_templates where id = $1", [id]);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko push template delete:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/push/send", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    const title = String(req.body?.title || "").trim().slice(0, 80);
    const body = String(req.body?.body || "").trim().slice(0, 500);
    if (!title || !body) return res.status(400).json({ error: "Titre et message obligatoires." });
    let userIds = null;
    const unknown = [];
    if (req.body?.all !== true) {
      userIds = [];
      for (const phone of (Array.isArray(req.body?.phones) ? req.body.phones : []).slice(0, 500)) {
        const key = contactKey(String(phone));
        const found = key ? await pool.query("select id from tikko_users where contact_key = $1", [key]) : { rows: [] };
        if (found.rows[0]) userIds.push(found.rows[0].id);
        else unknown.push(String(phone));
      }
      if (!userIds.length) return res.status(404).json({ error: "Aucun utilisateur avec ces numeros." });
    }
    const sent = await tikkoPush.broadcast(userIds, { title, body });
    if (req.body?.all !== true) await savePushTemplate(title, body);
    res.json({ sent, unknown });
  } catch (error) {
    console.error("tikko admin push:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-GIFTSEND-V1 : code cadeau + notification + push en un clic
async function giftPrefs() {
  await pool.query("create table if not exists tikko_gift_sender (id int primary key, image text, amount int, max_uses int)");
  const { rows } = await pool.query("select image, amount, max_uses from tikko_gift_sender where id = 1");
  return rows[0] || {};
}

tikkoRouter.post("/admin/gifts/notif", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    const p = await giftPrefs();
    res.json({ image: p.image || "", amount: p.amount || "", maxUses: p.max_uses || "" });
  } catch (error) {
    console.error("tikko gift notif:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/gifts/notify", async (req, res) => {
  if (!adminGuard(req, res)) return;
  try {
    await ensureGifts();
    await ensureNotifs();
    const amount = Number.parseInt(req.body?.amount, 10);
    const maxUses = Number.parseInt(req.body?.maxUses, 10);
    const delayMin = Math.max(0, Math.trunc(Number(req.body?.delay_minutes) || 0));
    if (!(amount > 0) || amount > 100000000) return res.status(400).json({ error: "Montant invalide." });
    if (!(maxUses > 0) || maxUses > 1000000) return res.status(400).json({ error: "Nombre de personnes invalide." });
    if (delayMin > 60 * 24 * 30) return res.status(400).json({ error: "Delai trop long (30 jours maximum)." });
    const prefs = await giftPrefs();
    const image = req.body?.image === undefined ? prefs.image || "" : String(req.body.image);
    if (image && (image.length > 2500000 || !/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(image))) {
      return res.status(400).json({ error: "Image invalide ou trop lourde." });
    }
    await pool.query(
      "insert into tikko_gift_sender (id, image, amount, max_uses) values (1,$1,$2,$3) on conflict (id) do update set image = excluded.image, amount = excluded.amount, max_uses = excluded.max_uses",
      [image || null, amount, maxUses]
    );
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code = Array.from({ length: 8 }, () => chars[crypto.randomInt(chars.length)]).join("");
    // valable jusqu'a minuit du jour d'envoi
    await pool.query(
      "insert into tikko_gifts (code, code_key, amount, max_uses, expires_at) values ($1, $1, $2, $3, (date_trunc('day', (now() + make_interval(mins => $4)) at time zone 'UTC') + interval '1 day') at time zone 'UTC')",
      [code, amount, maxUses, delayMin]
    );
    const title = "🎁 Code cadeau du jour";
    const body = `🎁CODE CADEAU DU JOUR – TIKKO INVEST 🎁\n\nVoici votre petit bonus du jour ! 🔥\n\n🎟️ Code : ${code}\n\nConnectez-vous et profitez de votre cadeau ! 🚀❤️`;
    const key = image ? crypto.randomBytes(8).toString("hex") : null;
    if (delayMin > 0) {
      await pool.query("insert into tikko_notif_scheduled (user_id, title, body, image, image_key, send_at) values (null,$1,$2,$3,$4, now() + make_interval(mins => $5))", [title, body, image || null, key, delayMin]);
    } else {
      await pool.query("insert into tikko_notifications (user_id, title, body, image, image_key) values (null,$1,$2,$3,$4)", [title, body, image || null, key]);
      tikkoPush.broadcast(null, { title, body });
    }
    const { rows } = await pool.query("select id, code, amount, max_uses, used_count, active, created_at, expires_at, (expires_at <= now()) as expired from tikko_gifts order by id desc limit 200");
    res.json({ code, gifts: rows });
  } catch (error) {
    console.error("tikko gift notify:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/notifications/send", async (req, res) => {

  try {
    if (!adminGuard(req, res)) return;
    await ensureNotifs();
    const title = String(req.body?.title || "").trim().slice(0, 80);
    const body = String(req.body?.body || "").trim().slice(0, 500);
    const color = ["green", "red", "blue", "orange", "purple", "yellow"].includes(String(req.body?.color)) ? String(req.body.color) : null; // TIKKO-NOTIFCOLOR-V1
    const image = String(req.body?.image || ""); // TIKKO-NOTIFIMG-V1
    if (image && (image.length > 2500000 || !/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(image))) {
      return res.status(400).json({ error: "Image invalide ou trop lourde." });
    }
    if (!title || !body) return res.status(400).json({ error: "Titre et message obligatoires." });
    let userIds = [null]; // null = tout le monde
    const many = Array.isArray(req.body?.phones) ? req.body.phones.slice(0, 1000) : [];
    const phones = many.length ? many : [String(req.body?.phone || "").trim()].filter(Boolean);
    if (phones.length) {
      const keys = phones.map((p) => contactKey(String(p))).filter(Boolean);
      const found = await pool.query("select id from tikko_users where contact_key = any($1)", [keys]);
      if (!found.rows.length) return res.status(404).json({ error: "Aucun utilisateur avec ce numero." });
      userIds = found.rows.map((r) => r.id);
    }
    const imageKey = image ? crypto.randomBytes(8).toString("hex") : null;
    const delayMin = Math.trunc(Number(req.body?.delay_minutes) || 0);
    if (delayMin > 0) {
      if (delayMin > 60 * 24 * 30) return res.status(400).json({ error: "Delai trop long (30 jours maximum)." });
      await pool.query(
        "insert into tikko_notif_scheduled (user_id, title, body, image, image_key, color, send_at) select u, $2, $3, $4, $5, $6, now() + make_interval(mins => $7) from unnest($1::int[]) u",
        [userIds, title, body, image || null, imageKey, color, delayMin]
      );
      return res.json({ ok: true, scheduled: true });
    }
    await pool.query(
      "insert into tikko_notifications (user_id, title, body, image, image_key, color) select u, $2, $3, $4, $5, $6 from unnest($1::int[]) u",
      [userIds, title, body, image || null, imageKey, color]
    );
    tikkoPush.broadcast(userIds[0] === null ? null : userIds, { title, body });
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko admin notif send:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/notifications/scheduled/delete", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureNotifs();
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Notification invalide." });
    await pool.query("delete from tikko_notif_scheduled where id = $1", [id]);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko admin scheduled notif delete:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/notifications/delete", async (req, res) => {

  try {
    if (!adminGuard(req, res)) return;
    await ensureNotifs();
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Notification invalide." });
    await pool.query("delete from tikko_notifications where id = $1", [id]);
    await pool.query("delete from tikko_notif_reactions where notif_id = $1", [id]);
    await pool.query("delete from tikko_notif_admin_reactions where notif_id = $1", [id]);
    res.json({ ok: true });
  } catch (error) {
    console.error("tikko admin notif delete:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});


// ---------- Assistance (messages utilisateurs <-> admin) : TIKKO-SUPPORT-V1 ----------
let supportReady = null;
function ensureSupport() {
  if (!pool) return Promise.reject(new Error("Base de donnees non configuree."));
  if (!supportReady) {
    supportReady = ensureTable()
      .then(() =>
        pool.query(
          `create table if not exists tikko_support (
             id serial primary key,
             user_id integer not null,
             from_admin boolean not null default false,
             body text not null,
             read boolean not null default false,
             created_at timestamptz not null default now()
           );
           create index if not exists tikko_support_user on tikko_support (user_id);
           alter table tikko_support add column if not exists image text;
           alter table tikko_support add column if not exists image_key text;
           alter table tikko_support add column if not exists audio text;
           alter table tikko_support add column if not exists audio_key text;
           alter table tikko_support add column if not exists reply_to integer`
        )
      )
      .catch((error) => {
        supportReady = null;
        throw error;
      });
  }
  return supportReady;
}
const supportText = (raw) => String(raw || "").trim().slice(0, 1000);
// TIKKO-SUPPORTIMG-V1 : image jointe (null = pas d'image, false = image invalide)
const SUPPORT_IMG_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const supportImage = (raw) => {
  const s = String(raw || "");
  if (!s) return null;
  return s.length <= 2500000 && SUPPORT_IMG_RE.test(s) ? s : false;
};
const supportRows = (userId) => // TIKKO-VOICE-V1
  pool.query(
    `select s.id, s.from_admin, s.body, s.created_at,
            case when s.image is not null then '/api/tikko/support/image/' || s.id::text || '/' || s.image_key end as image_url,
            case when s.audio is not null then '/api/tikko/support/audio/' || s.id::text || '/' || s.audio_key end as audio_url,
            p.id as reply_to, p.from_admin as reply_from_admin, left(p.body, 140) as reply_body,
            p.image is not null as reply_has_image, p.audio is not null as reply_has_audio
       from tikko_support s left join tikko_support p on p.id = s.reply_to and p.user_id = s.user_id
      where s.user_id = $1 order by s.id asc limit 300`,
    [userId]
  );
const SUPPORT_AUDIO_RE = /^data:audio\/(webm|mp4|ogg|mpeg|aac)(;codecs=[A-Za-z0-9.,"-]+)?;base64,[A-Za-z0-9+/=]+$/;
const supportAudio = (raw) => {
  const s = String(raw || "");
  if (!s) return null;
  return s.length <= 2500000 && SUPPORT_AUDIO_RE.test(s) ? s : false;
};
// le message cite doit appartenir a la meme conversation
const supportReplyId = async (raw, userId) => {
  const id = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) return null;
  const r = await pool.query("select 1 from tikko_support where id = $1 and user_id = $2", [id, userId]);
  return r.rows.length ? id : null;
};
// lecture par morceaux (obligatoire pour iPhone)
tikkoRouter.get("/support/audio/:id/:key", async (req, res) => {
  try {
    await ensureSupport();
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isSafeInteger(id)) return res.status(404).end();
    const r = await pool.query("select audio from tikko_support where id = $1 and audio_key = $2 and audio is not null", [id, String(req.params.key)]);
    const value = r.rows[0]?.audio || "";
    const cut = value.indexOf(";base64,");
    if (cut < 0) return res.status(404).end();
    const data = Buffer.from(value.slice(cut + 8), "base64");
    res.set("Content-Type", value.slice(5, cut).split(";")[0]);
    res.set("Accept-Ranges", "bytes");
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (!range || (!range[1] && !range[2])) return res.send(data);
    const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
    if (start > end) return res.status(416).set("Content-Range", `bytes */${data.length}`).end();
    res.status(206).set("Content-Range", `bytes ${start}-${end}/${data.length}`);
    res.send(data.subarray(start, end + 1));
  } catch (error) {
    console.error("tikko support audio:", error.message);
    res.status(500).end();
  }
});

tikkoRouter.get("/support/image/:id/:key", async (req, res) => {
  try {
    await ensureSupport();
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isSafeInteger(id)) return res.status(404).end();
    const r = await pool.query(
      "select image from tikko_support where id = $1 and image_key = $2 and image is not null",
      [id, String(req.params.key)]
    );
    const m = r.rows[0] && /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/.exec(r.rows[0].image);
    if (!m) return res.status(404).end();
    res.set("Content-Type", m[1]);
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    res.send(Buffer.from(m[2], "base64"));
  } catch (error) {
    console.error("tikko support image:", error.message);
    res.status(500).end();
  }
});

tikkoRouter.get("/support", async (req, res) => {
  try {
    await ensureSupport();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    await pool.query("update tikko_support set read = true where user_id = $1 and from_admin and not read", [me.id]);
    const { rows } = await supportRows(me.id);
    res.json({ messages: rows });
  } catch (error) {
    console.error("tikko support:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/support", async (req, res) => {
  try {
    await ensureSupport();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const text = supportText(req.body?.text);
    const img = supportImage(req.body?.image);
    if (img === false) return res.status(400).json({ error: "Image invalide ou trop lourde." });
    const voice = supportAudio(req.body?.audio);
    if (voice === false) return res.status(400).json({ error: "Vocal invalide ou trop long." });
    if (!text && !img && !voice) return res.status(400).json({ error: "Message vide." });
    const recent = await pool.query("select count(*)::int as n from tikko_support where user_id = $1 and not from_admin and created_at > now() - interval '1 minute'", [me.id]);
    if (recent.rows[0].n >= 5) return res.status(429).json({ error: "Trop de messages. Patiente une minute." });
    await pool.query(
      "insert into tikko_support (user_id, body, image, image_key, audio, audio_key, reply_to) values ($1, $2, $3, $4, $5, $6, $7)",
      [me.id, text, img, img ? crypto.randomBytes(8).toString("hex") : null, voice, voice ? crypto.randomBytes(8).toString("hex") : null, await supportReplyId(req.body?.replyTo, me.id)]
    );
    notifyAdmins("💬 Nouveau message d’assistance", `${me.name} : ${text.slice(0, 120) || (voice ? "(vocal)" : "(image)")}`);
    const { rows } = await supportRows(me.id);
    res.json({ messages: rows });
  } catch (error) {
    console.error("tikko support send:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

// TIKKO-MSGDEL-V1 : le client supprime ses messages, l'admin supprime tous les messages
tikkoRouter.post("/support/delete", async (req, res) => {
  try {
    await ensureSupport();
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: "Session expiree." });
    const id = Number.parseInt(req.body?.id, 10);
    if (!Number.isSafeInteger(id) || id > 2147483647) return res.status(400).json({ error: "Message invalide." });
    await pool.query("delete from tikko_support where id = $1 and user_id = $2 and not from_admin", [id, me.id]);
    const { rows } = await supportRows(me.id);
    res.json({ messages: rows });
  } catch (error) {
    console.error("tikko support delete:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/support/delete", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureSupport();
    const id = Number.parseInt(req.body?.id, 10);
    const userId = Number.parseInt(req.body?.userId, 10);
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(userId) || id > 2147483647) return res.status(400).json({ error: "Message invalide." });
    await pool.query("delete from tikko_support where id = $1 and user_id = $2", [id, userId]);
    const { rows } = await supportRows(userId);
    res.json({ messages: rows });
  } catch (error) {
    console.error("tikko admin support delete:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/support/threads", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureSupport();
    const { rows } = await pool.query(
      `select u.id, u.name, u.contact,
              max(s.created_at) as last_at,
              count(*) filter (where not s.from_admin and not s.read)::int as unread,
              (select coalesce(nullif(body, ''), case when audio is not null then '[Vocal]' else '[Image]' end) from tikko_support x where x.user_id = u.id order by x.id desc limit 1) as last_body
         from tikko_support s join tikko_users u on u.id = s.user_id
        group by u.id order by max(s.created_at) desc limit 200`
    );
    res.json({ threads: rows });
  } catch (error) {
    console.error("tikko admin support threads:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/support/thread", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureSupport();
    const userId = Number.parseInt(req.body?.userId, 10);
    if (!Number.isInteger(userId)) return res.status(400).json({ error: "Utilisateur invalide." });
    await pool.query("update tikko_support set read = true where user_id = $1 and not from_admin and not read", [userId]);
    const { rows } = await supportRows(userId);
    res.json({ messages: rows });
  } catch (error) {
    console.error("tikko admin support thread:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});

tikkoRouter.post("/admin/support/reply", async (req, res) => {
  try {
    if (!adminGuard(req, res)) return;
    await ensureSupport();
    const userId = Number.parseInt(req.body?.userId, 10);
    const text = supportText(req.body?.text);
    if (!Number.isInteger(userId)) return res.status(400).json({ error: "Utilisateur invalide." });
    const img = supportImage(req.body?.image);
    if (img === false) return res.status(400).json({ error: "Image invalide ou trop lourde." });
    const voice = supportAudio(req.body?.audio);
    if (voice === false) return res.status(400).json({ error: "Vocal invalide ou trop long." });
    if (!text && !img && !voice) return res.status(400).json({ error: "Message vide." });
    await pool.query(
      "insert into tikko_support (user_id, from_admin, body, image, image_key, audio, audio_key, reply_to) values ($1, true, $2, $3, $4, $5, $6, $7)",
      [userId, text, img, img ? crypto.randomBytes(8).toString("hex") : null, voice, voice ? crypto.randomBytes(8).toString("hex") : null, await supportReplyId(req.body?.replyTo, userId)]
    );
    tikkoPush.broadcast([userId], { title: "💬 L’assistance vous a répondu", body: "Ouvrez l’application pour lire la réponse." });
    const { rows } = await supportRows(userId);
    res.json({ messages: rows });
  } catch (error) {
    console.error("tikko admin support reply:", error.message);
    res.status(500).json({ error: "Erreur serveur." });
  }
});
