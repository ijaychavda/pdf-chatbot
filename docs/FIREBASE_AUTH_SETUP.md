# Firebase Authentication Setup

Firebase authentication is wired in code. Add your Firebase project keys to turn it on.

## 1. Create a Firebase project

1. Open Firebase Console → create/select a project.
2. Add a **Web app** and copy the config values.
3. Authentication → Sign-in method → enable **Google**.

## 2. Frontend keys

Copy `frontend/.env.example` to `frontend/.env.local` and fill:

```dotenv
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
API_PROXY_TARGET=http://127.0.0.1:8000
```

When these are present, the login page shows **Continue with Google (Firebase)**.

## 3. Backend keys

Copy `backend/.env.example` to `backend/.env` and fill:

```dotenv
FIREBASE_PROJECT_ID=your-project
# Optional (only needed for future server-side Firebase Admin SDK features):
# FIREBASE_SERVICE_ACCOUNT_FILE=/absolute/path/to/service-account.json
# FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}
```

ID token verification validates RS256 signatures directly against Google's public JWKs (`securetoken@system.gserviceaccount.com`), so `FIREBASE_PROJECT_ID` is sufficient for sign-in without downloading a private service-account key.

## 4. How it works

- Frontend: `frontend/src/lib/firebase.ts` signs in with a Google popup and returns a Firebase ID token.
- Frontend: `firebaseLogin()` in `frontend/src/lib/backend.ts` posts the ID token to `POST /api/v1/auth/firebase`.
- Backend: `backend/app/services/firebase_auth.py` verifies the token signature, issuer, audience and expiry against Google's public keys.
- Backend: `POST /api/v1/auth/firebase` creates/links the user and issues the same httpOnly session cookies as password login.
- Without keys, the endpoint returns `501 Not Implemented` and the login page hides the Firebase button.

## Notes

- Existing accounts with MFA enabled must keep signing in with password + MFA.
- Signup gates (`signup_open`, `invite_only`, `maintenance_mode`) and account status checks apply.
- Google Cloud OAuth redirect flow remains available separately via `OAUTH_GOOGLE_CLIENT_ID/SECRET`.
