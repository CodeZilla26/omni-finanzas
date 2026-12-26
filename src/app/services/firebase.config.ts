import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore/lite';

export const firebaseConfig = {
  apiKey: 'AIzaSyDcoMn5UIiW_7Ern_bTGMptNDOk1eyt2IM',
  authDomain: 'omnivault-c9238.firebaseapp.com',
  projectId: 'omnivault-c9238',
  storageBucket: 'omnivault-c9238.firebasestorage.app',
  messagingSenderId: '529365223021',
  appId: '1:529365223021:web:550ffd457f6b34e827e164',
  measurementId: 'G-JVH34DWGG7',
};

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestoreDb = getFirestore(firebaseApp);

// Cargar Analytics de forma diferida solo en navegadores compatibles (ahorra peso en el bundle inicial)
if (typeof window !== 'undefined') {
  void import('firebase/analytics')
    .then(async ({ getAnalytics, isSupported }) => {
      if (await isSupported()) {
        getAnalytics(firebaseApp);
      }
    })
    .catch(() => {
      // Analytics opcional
    });
}
