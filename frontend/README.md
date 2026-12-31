# BunotiQ frontend

Pharmacy point-of-sale and dispensary workspace built with Next.js 16, React 19
and Tailwind CSS 4.

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The frontend calls the API
on `/api/v1`. In development `next.config.ts` rewrites `/api/v1/*` to the API
on `http://127.0.0.1:8000`, so **the backend only needs to be running** — the
browser still sees a single origin, so the session cookie stays first-party
and no CORS is involved.

For a separately hosted API (for example a Vercel frontend calling an API on
another domain), set `NEXT_PUBLIC_API_BASE` — see `frontend/.env.example`.
Next.js proxies `/api/v1/*` to that API server-side, so the browser still only
talks to its own origin and the session cookie stays first-party (required in
private/incognito windows and by browsers that block third-party cookies).
By default, same-origin production relies on the `/api/*` path being routed to
the FastAPI process.

Other scripts:

```bash
npm run lint
npm run build
npm run start
```

## Signing in

The sign-in screen talks to the **real** API. It posts
`POST /api/v1/auth/login` and the server answers with an opaque session token
in an `HttpOnly` cookie.

- `src/lib/api/auth.ts` — the auth client: sign in, sign out, who am I, the
  password flows.
- `src/components/auth/session-provider.tsx` — holds the signed-in staff
  member for the tree below it, and exposes `can(permission)`.
- `src/components/auth/login-form.tsx` — the sign-in form. A failure shows
  the reason and **stays** on the screen; it never opens the workspace.
- `src/components/auth/forgot-password-form.tsx` — the password reset. There
  is **no email** in this system, so the reset token is minted by a manager on
  the shop computer (`python -m app.cli issue-reset-token`) and typed in here.

**There is no self-registration.** The owner account is created by a command,
on the machine, by the person who owns it (`python -m app.cli create-owner`);
every other account is created by a manager on the **Staff** screen. An account
that anybody can create is an account that anybody can create.

> The permissions the frontend holds are a **UI aid** — they decide whether to
> draw a button. The server re-checks every request regardless, and the
> server's decision is the one that counts. Hiding a button is not access
> control.

## Online-only

The app talks to the API for every screen. When the server cannot be
reached the screen reports the failure and offers a retry.

- `src/lib/api/client.ts` — the shared API client (session cookie, CSRF
  header, typed errors).
- `src/components/i18n/message-provider.tsx` — the `en` / `bn` message
  provider; the active locale is kept in browser local storage and on the
  staff member's profile.
- `src/lib/i18n/` — the message catalogue. Two locales, `en` and `bn`, with
  **identical key sets**. Keep both bundles in sync when adding a key.

## Design notes

The interface is intentionally quiet and clinical rather than card-heavy. A few
rules keep it consistent:

- **Type** — Instrument Sans for the interface, Newsreader for page titles,
  IBM Plex Mono for codes and references.
- **Colour** — warm paper surfaces, evergreen for primary actions, and a single
  lime signal reserved for the active order panel and selected states. Semantic
  tones (`positive`, `warning`, `negative`, `info`) are used only for meaning.
- **Shape** — 4–5px control corners, hairline rules, and flat panels. Avoid
  adding new radius values or decorative shadows.
- **Motion** — only the chart draw, the period cross-fade and user-triggered
  surfaces animate. Entrance animation is limited to one page-level fade.
- **Interaction** — every link, button, select, checkbox and switch shows a
  pointer; disabled controls show `not-allowed`. All controls keep a visible
  keyboard focus ring.

The design tokens live in `src/app/globals.css`. Shared primitives are in
`src/components/ui`, `src/components/layout` and `src/components/inventory`.

## Security notes

- No credentials, API keys or secrets in client source.
- No `dangerouslySetInnerHTML`; the small theme bootstrap is an inline
  `next/script` in the root layout.
- Only the colour theme and the UI locale are stored in `localStorage`.
- Form fields have length limits, correct `autocomplete` hints and per-field
  password visibility toggles.
- Security headers (`CSP`, `frame-ancestors`, `nosniff`, referrer and
  permissions policy) are configured in `next.config.ts`.
- The session token is an `HttpOnly` cookie. The client never sees it, so
  there is nothing in JavaScript's reach to steal. The CSRF token is returned
  in the login/session response body (and in a readable cookie when
  same-origin), kept in memory by the API client, and checked by the server
  against the cookie it set.
