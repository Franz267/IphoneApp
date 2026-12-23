// Server minimo per la notifica di fine recupero di FitPulse.
// Riceve { endpoint, at, seq } e all'ora "at" manda una notifica vuota: il testo
// lo mette il telefono. Un oggetto per telefono, che si cancella dopo l'invio.
import { DurableObject } from 'cloudflare:workers';

const MAX_AHEAD = 60 * 60 * 1000;

// Solo i server di notifica veri: altrimenti chiunque potrebbe usarlo per chiamare altri siti
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function validEndpoint(value) {
  if (typeof value !== 'string' || value.length > 1000) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (s) => new TextEncoder().encode(s);

// Firma VAPID: dimostra al server di Apple/Google che la notifica è nostra
export async function vapidHeader(endpoint, publicKey, privateJwk, subject, now = Date.now()) {
  const key = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64url(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(text(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${b64url(sig)}, k=${publicKey}`;
}

export class Rest extends DurableObject {
  async set({ endpoint, at, seq }) {
    const last = (await this.ctx.storage.get('seq')) ?? 0;
    if (seq < last) return;
    await this.ctx.storage.put({ seq, endpoint });
    // Annullato: resta solo l'ordine delle richieste, e si pulisce tra un'ora
    await this.ctx.storage.put('send', at !== null);
    await this.ctx.storage.setAlarm(at ?? Date.now() + MAX_AHEAD);
  }

  async alarm() {
    const { endpoint, send } = Object.fromEntries(await this.ctx.storage.get(['endpoint', 'send']));
    // Prima si pulisce: se l'invio fallisce, un avviso in ritardo non serve più
    await this.ctx.storage.deleteAll();
    if (!send) return;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidHeader(endpoint, this.env.VAPID_PUBLIC_KEY, JSON.parse(this.env.VAPID_PRIVATE_KEY), this.env.ORIGIN),
        TTL: '60',
        Urgency: 'high'
      }
    });
    if (!res.ok) console.warn('push', res.status, await res.text());
  }
}

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ORIGIN,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Max-Age': '86400'
    };
    const reply = (status) => new Response(null, { status, headers: cors });
    if (request.method === 'OPTIONS') return reply(204);
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/rest') return reply(404);
    if (request.headers.get('Origin') !== env.ORIGIN) return reply(403);
    const body = await request.json().catch(() => null);
    const now = Date.now();
    if (!body || !validEndpoint(body.endpoint)) return reply(400);
    if (!Number.isFinite(body.seq) || body.seq > now + 5 * 60 * 1000) return reply(400);
    if (body.at !== null && !(Number.isFinite(body.at) && body.at > now - 5000 && body.at < now + MAX_AHEAD)) return reply(400);
    await env.REST.get(env.REST.idFromName(body.endpoint)).set({ endpoint: body.endpoint, at: body.at, seq: body.seq });
    return reply(204);
  }
};
