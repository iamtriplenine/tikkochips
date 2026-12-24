// Web Push (VAPID + chiffrement aes128gcm, RFC 8030 / 8291 / 8292) pour le module Tikko.
// Aucune dependance externe : uniquement le module "crypto" de Node.
import crypto from "node:crypto";

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const unb64u = (s) => Buffer.from(String(s || ""), "base64url");
const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, len));

// Chiffre un message pour un abonnement push (RFC 8291). opts : seulement pour les tests.
export function encryptWebPush(plaintext, uaPublic, authSecret, opts = {}) {
  const ecdh = crypto.createECDH("prime256v1");
  if (opts.asPrivate) ecdh.setPrivateKey(opts.asPrivate);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const salt = opts.salt || crypto.randomBytes(16);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hkdf(authSecret, shared, keyInfo, 32);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header[20] = asPublic.length;
  return Buffer.concat([header, asPublic, encrypted]);
}

// Signature VAPID (JWT ES256) pour l'origine du service push (RFC 8292).
export function vapidAuthorization(endpoint, keys, subject) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const key = crypto.createPrivateKey({ key: { kty: "EC", crv: "P-256", x: keys.x, y: keys.y, d: keys.d }, format: "jwk" });
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" });
  const pub = b64u(Buffer.concat([Buffer.from([4]), unb64u(keys.x), unb64u(keys.y)]));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${pub}`;
}

// Textes des notifications de retrait.
const WITHDRAWAL_MESSAGES = {
  created: {
    title: "Demande de retrait enregistrée !",
    body: "Merci d'avoir lancé votre retrait. Votre demande est actuellement en cours de vérification et sera traitée dans les meilleurs délais. Merci de faire preuve de patience.",
  },
  approved: {
    title: "Bonne nouvelle !",
    body: "Votre demande de retrait a été validée et traitée. Merci de votre confiance envers Tikko Invest.",
  },
  rejected: {
    title: "Retrait refusé",
    body: "Votre demande de retrait a été refusée. Veuillez consulter les détails dans votre espace Tikko Invest ou contacter l'assistance si nécessaire.",
  },
};

export function createTikkoPush(pool) {
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@tikkoinvest.app";
  let ready = null;
  let keys = null;

  function ensure() {
    if (!ready) {
      ready = (async () => {
        await pool.query(`
          create table if not exists tikko_push_config (k text primary key, v text not null);
          create table if not exists tikko_push_subs (
            id bigserial primary key,
            user_id integer not null,
            endpoint text not null unique,
            p256dh text not null,
            auth text not null,
            ua text,
            created_at timestamptz not null default now(),
            last_ok timestamptz
          );
          create index if not exists tikko_push_subs_user on tikko_push_subs (user_id);
          create table if not exists tikko_push_log (k text primary key, created_at timestamptz not null default now())
        `);
        const envPub = process.env.VAPID_PUBLIC_KEY;
        const envPriv = process.env.VAPID_PRIVATE_KEY;
        if (envPub && envPriv) {
          const pub = unb64u(envPub);
          keys = { x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: envPriv };
          return;
        }
        const found = await pool.query("select v from tikko_push_config where k = 'vapid'");
        if (!found.rows[0]) {
          const pair = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
          await pool.query("insert into tikko_push_config (k, v) values ('vapid', $1) on conflict (k) do nothing", [JSON.stringify({ x: pair.x, y: pair.y, d: pair.d })]);
        }
        keys = JSON.parse((await pool.query("select v from tikko_push_config where k = 'vapid'")).rows[0].v);
      })().catch((error) => {
        ready = null;
        throw error;
      });
    }
    return ready;
  }

  async function publicKey() {
    await ensure();
    return b64u(Buffer.concat([Buffer.from([4]), unb64u(keys.x), unb64u(keys.y)]));
  }

  async function subscribe(userId, sub, userAgent) {
    const endpoint = String(sub?.endpoint || "");
    const p256dh = String(sub?.keys?.p256dh || "");
    const auth = String(sub?.keys?.auth || "");
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || unb64u(p256dh).length !== 65 || unb64u(auth).length < 8) return false;
    await ensure();
    await pool.query(
      `insert into tikko_push_subs (user_id, endpoint, p256dh, auth, ua) values ($1, $2, $3, $4, $5)
       on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua`,
      [userId, endpoint, p256dh, auth, userAgent || null]
    );
    return true;
  }

  async function unsubscribe(userId, endpoint) {
    await ensure();
    await pool.query("delete from tikko_push_subs where user_id = $1 and endpoint = $2", [userId, String(endpoint || "")]);
  }

  async function sendOne(sub, payload) {
    const body = encryptWebPush(Buffer.from(JSON.stringify(payload)), unb64u(sub.p256dh), unb64u(sub.auth));
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidAuthorization(sub.endpoint, keys, subject),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "high",
      },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404 || res.status === 410) {
      await pool.query("delete from tikko_push_subs where id = $1", [sub.id]);
      return false;
    }
    if (!res.ok) {
      console.error("tikko push refuse:", res.status);
      return false;
    }
    await pool.query("update tikko_push_subs set last_ok = now() where id = $1", [sub.id]);
    return true;
  }

  async function sendToUser(userId, payload) {
    await ensure();
    const { rows } = await pool.query("select id, endpoint, p256dh, auth from tikko_push_subs where user_id = $1", [userId]);
    await Promise.all(rows.map((sub) => sendOne(sub, payload).catch((error) => console.error("tikko push:", error.message))));
  }

  // stage : "created" | "approved" | "rejected". Une seule notification par retrait et par etape.
  async function notifyWithdrawal(userId, withdrawalId, stage) {
    try {
      const message = WITHDRAWAL_MESSAGES[stage];
      if (!message || !Number.isInteger(userId) || !Number.isInteger(withdrawalId)) return;
      await ensure();
      const first = await pool.query("insert into tikko_push_log (k) values ($1) on conflict (k) do nothing returning k", [`wd:${withdrawalId}:${stage}`]);
      if (!first.rows[0]) return;
      await sendToUser(userId, {
        title: message.title,
        body: message.body,
        tag: `wd-${withdrawalId}-${stage}`,
        url: "/",
        icon: "/icon-192.png",
      });
    } catch (error) {
      console.error("tikko push retrait:", error.message);
    }
  }

  return { publicKey, subscribe, unsubscribe, sendToUser, notifyWithdrawal };
}
