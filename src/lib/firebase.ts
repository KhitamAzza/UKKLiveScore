import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getAuth } from 'firebase/auth';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// The judge page uses a separately named app, so it keeps its own login
// and an admin signed in on the same browser doesn't affect it.
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const judgePath = `${base}/judge`.toLowerCase();
const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
const isJudge = path === judgePath;

const app = isJudge ? initializeApp(config, 'judge') : initializeApp(config);

export const db = getDatabase(app);
export const auth = getAuth(app);