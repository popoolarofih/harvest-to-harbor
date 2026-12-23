import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

// Web config values are identifiers, not secrets: access is controlled by firestore.rules.
// Next.js inlines NEXT_PUBLIC_ variables at build time, so each must be written out in full.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** Without a Firebase project the game is unchanged: saves stay in the browser and no cloud option is shown. */
export const cloudConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);

export interface Firebase { auth: Auth; db: Firestore; authSdk: typeof import('firebase/auth'); dbSdk: typeof import('firebase/firestore') }
let loading: Promise<Firebase> | null = null;

/** Downloads the SDK on first use, so players who never turn on cloud saves never load it. */
export function loadFirebase(): Promise<Firebase> {
  loading ??= (async () => {
    const [{ initializeApp }, authSdk, dbSdk] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
    const app = initializeApp(config), auth = authSdk.getAuth(app), db = dbSdk.getFirestore(app);
    if (process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === '1') {
      authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      dbSdk.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
    const firebase = { auth, db, authSdk, dbSdk };
    // Lets a browser test sign in without Google's pop-up. Only ever present when pointed at the local emulators.
    if (process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === '1') Object.assign(window, { __firebase: firebase });
    return firebase;
  })();
  loading.catch(() => { loading = null; }); // let a failed download be tried again
  return loading;
}
