# Notifica di fine recupero

Server minimo su Cloudflare (piano gratuito). Riceve solo l'indirizzo per le notifiche e l'orario.

1. `npx wrangler login`
2. Generare la coppia di chiavi VAPID (P-256): la pubblica in `wrangler.jsonc`, la privata (JWK) con `npx wrangler secret put VAPID_PRIVATE_KEY`. La privata non va mai nel repo.
3. `npx wrangler deploy`
4. Nel repo, tra le variabili di build: `VITE_PUSH_SERVER` (indirizzo del worker) e `VITE_PUSH_KEY` (chiave pubblica).

Finché le due variabili mancano, l'app non mostra l'opzione.
