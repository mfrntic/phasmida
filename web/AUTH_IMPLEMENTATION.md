# Bearer Token Authentication Implementation - Phasmida Web

## Overview

Trebam refaktorisan i optimizovan login flow koji koristi **Bearer Token pristup** sa **sessionStorage** čuvanjem. Ovo je čist, sigurno i proširivo za budućnost Redux Toolkita i OAuth-a.

## Architecture

### Token Storage
- **sessionStorage** → JWT token (brisan na close browser-a)
- **Context** → Auth state (token, user, isAuthenticated, isLoading)
- **Cookie** → Session marker za middleware (samo za routing, ne za JWT validaciju)

### Authentication Flow

```
LOGIN:
1. User submits email + password
2. loginWithCoreApi() → POST /auth/login
3. Core API returns: { access_token, token_type, expires_in, user }
4. Frontend calls: auth.login(token, user)
5. Token sprema se u sessionStorage
6. Session marker cookie se postavlja (middleware)
7. Redirect na /admin

SUBSEQUENT REQUESTS:
1. Component koristi useAuth() hook → dobija token
2. Koristi createAuthenticatedFetch(token) za fetch wrapper
3. Wrapper automatski dodaje: Authorization: Bearer <token>
4. Backend validira JWT i vraća podatke

LOGOUT:
1. User klikne "Sign Out"
2. auth.logout() obriše token i user
3. sessionStorage se očisti
4. Cookie se očisti
5. Redirect na home page
```

## New Files Created

### 1. **lib/auth-context.js**
React Context + AuthProvider komponenta
- Upravlja JWT tokenom, user podatcima, loading stanjem
- Sprema token u sessionStorage pri login-u
- Sprema session marker cookie (za middleware)
- Obriše sve pri logout-u

**API:**
```javascript
{
  token,           // JWT string ili null
  user,            // { id, email, role } ili null
  isAuthenticated, // boolean
  isLoading,       // boolean (tijekom restoration)
  login(token, user),      // Sprema token i user
  logout(),                // Obriše token i user
  updateUser(user),        // Update user podatke
}
```

### 2. **lib/use-auth.js**
Hook za pristup auth context-u

**Korištenje:**
```javascript
const auth = useAuth();
// auth.token, auth.user, auth.isAuthenticated, auth.login(), etc.
```

### 3. **lib/create-authenticated-fetch.js**
Fetch wrapper koji automatski dodaje Bearer token

**Korištenje:**
```javascript
const authedFetch = createAuthenticatedFetch(token);
const response = await authedFetch('/api/endpoint');
```

### 4. **lib/use-authenticated-api.js**
Helper hook koji kombinira useAuth() sa createAuthenticatedFetch()

### 5. **lib/use-authenticated-fetch.js** (NEW)
Hook sa 401 error handling-om i automatskim redirect-om na login
- Wraps createAuthenticatedFetch sa 401 response detection
- Poziva auth.logout() i redirect-a na /login?expired=true
- Koristi se umjesto raw createAuthenticatedFetch za zaštitu ruta

**Korištenje:**
```javascript
const authedFetch = useAuthenticatedFetch();
const response = await authedFetch('/api/endpoint');
// Ako je 401, automatski redirect na login
```

### 6. **lib/get-token-from-request.js** (NEW)
Server-side helper za budućnost (nije korišten sada)
- Trebat će za server components koji trebaju JWT

### 7. **tests/AUTH_IMPLEMENTATION_TEST_GUIDE.md**
Detaljni test plan sa checklist-om i primjerima

### 8. **app/api/internal/auth/verify/route.js**
Demo API route za testiranje Bearer token-a

## Updated Files

### 1. **app/layout.js**
- Dodao AuthProvider wrapper oko djece

### 2. **app/login/page.js**
- Koristi `useAuth()` hook umjesto `saveClientAuthSession()`
- Ekstrahira token iz response-a: `result.payload.access_token`
- Poziva `auth.login(token, user)` da spremi token
- Token se sprema u sessionStorage, session cookie se postavlja

### 3. **app/components/Header.js**
- Koristi `useAuth()` hook umjesto localStorage čitanja
- Prikazuje `auth.user?.email` umjesto displayName-a
- Logout koristi `auth.logout()` koji čisti sve

### 4. **lib/client-auth.js**
- Refaktorisan da bude "legacy adapter"
- `saveClientAuthSession()` → uklonjena (koristi auth context)
- `getClientAuthSession()` → vraća null (koristi useAuth hook)
- `clearClientAuthSession()` → zadržana za middleware support
- Sve je dokumentirano sa migration notama

### 5. **app/admin/devices/page.js**
- Refaktorisana iz placeholder-a u pravi primjer
- Koristi `useAuth()` hook za token
- Koristi `createAuthenticatedFetch()` za API pozive
- Prikazuje error i loading state-ove
- Demonstrira kako se Bearer token šalje u zahtjevima

## Security Features

✅ **Token Storage**: sessionStorage (brisan na close browser-a)  
✅ **XSS Protection**: Token nije dostupan kao `document.cookie`  
✅ **HTTP Requests**: Token se šalje samo kao Authorization header  
✅ **CORS**: Already configured sa `credentials: true`  
✅ **SameSite**: Cookie flag je `Lax`  
✅ **Session Marker**: Cookie-based routing za middleware  

## Testing

Trebali su ove testove:

```javascript
// ✅ Login stores token
const auth = await login('user@example.com', 'password');
assert(sessionStorage.getItem('phasmida.auth.token') === auth.token);

// ✅ useAuth() returns token
const { token, isAuthenticated } = useAuth();
assert(token === sessionStorage.getItem('phasmida.auth.token'));

// ✅ createAuthenticatedFetch adds Authorization header
const fetch = createAuthenticatedFetch(token);
// Network request headers contain: Authorization: Bearer <token>

// ✅ Logout clears everything
auth.logout();
assert(sessionStorage.getItem('phasmida.auth.token') === null);
assert(document.cookie.includes('phasmida_auth_session') === false);

// ✅ Page refresh restores session
// sessionStorage persists across refreshes within same tab
// localStorage cleared on new tab open
```

Vidjeti [AUTH_IMPLEMENTATION_TEST_GUIDE.md](tests/AUTH_IMPLEMENTATION_TEST_GUIDE.md) za kompletan checklist.

## Future Improvements

### Phase 2: Token Refresh
- Implement refresh token endpoint na backend-u
- Automatski refresh token prije expiracije
- Handle 401 responses sa transparent retry-em

### Phase 3: Server Components
- Implementirati `getTokenFromRequest()` helper
- Server components mogu pristupiti JWT-u iz request-a
- Forward token na Core API sa Bearer header-om

### Phase 4: Redux Integration
- Zamijeni auth context sa Redux slice-om
- useAuth() hook koristi Redux state umjesto context-a
- Token refresh logika u Redux middleware-u

### Phase 5: OAuth Support
- Add OAuth provider buttons (Google, GitHub, etc.)
- Same token storage + usage pattern
- Unified auth interface

## Common Tasks

### How to use JWT token in a component with 401 error handling:

```javascript
'use client';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';

export function MyComponent() {
  async function fetchData() {
    const authedFetch = useAuthenticatedFetch();
    const response = await authedFetch('/api/data');
    // If 401, automatically redirects to /login?expired=true
    return response.json();
  }
  
  return <button onClick={fetchData}>Fetch</button>;
}
```

### How to use JWT token without 401 error handling:

```javascript
'use client';
import { useAuth } from '@/lib/use-auth';
import { createAuthenticatedFetch } from '@/lib/create-authenticated-fetch';

export function MyComponent() {
  const auth = useAuth();
  
  async function fetchData() {
    const authedFetch = createAuthenticatedFetch(auth.token);
    const response = await authedFetch('/api/data');
    return response.json();
  }
  
  return <button onClick={fetchData}>Fetch</button>;
}
```

### How to check if user is authenticated:

```javascript
const auth = useAuth();
if (!auth.isAuthenticated) return <p>Not logged in</p>;
```

### How to logout:

```javascript
const auth = useAuth();
auth.logout(); // Clears token, user, and session cookie
```

## Troubleshooting

**Q: Token ne persists nakon page refresh?**  
A: sessionStorage se čuva samo za istu tab. Kad otvorite novu tab, sessionStorage je prazan. To je correct ponašanje - token trebao biti session-scoped.

**Q: useAuth() hook vraća null?**  
A: useAuth() trebao biti korišten samo u `'use client'` komponentama. Ako ga koristiš u server component-u, trebalo bi koristiti `getTokenFromRequest()` helper (trebalo trebati implementirati).

**Q: Token se ne šalje u Authorization header?**  
A: Trebalo trebali biti korištiš createAuthenticatedFetch(token) wrapper umjesto direktnog fetch()-a. Ili trebalo trebali biti ručno dodaj Authorization header.

**Q: Logout ne radi?**  
A: Trebalo trebali biti pozva `auth.logout()` iz useAuth() hook-a, ne `clearClientAuthSession()` (to je legacy).

## References

- [lib/auth-context.js](lib/auth-context.js) - Context implementation
- [lib/use-auth.js](lib/use-auth.js) - Hook implementation
- [lib/create-authenticated-fetch.js](lib/create-authenticated-fetch.js) - Fetch wrapper
- [app/login/page.js](app/login/page.js) - Login flow example
- [app/components/Header.js](app/components/Header.js) - Header usage example
- [app/admin/devices/page.js](app/admin/devices/page.js) - Protected page example
- [tests/AUTH_IMPLEMENTATION_TEST_GUIDE.md](tests/AUTH_IMPLEMENTATION_TEST_GUIDE.md) - Test guide
