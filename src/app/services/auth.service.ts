import { Injectable, computed, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { firebaseAuth } from './firebase.config';

export interface AuthUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  readonly user = signal<AuthUserProfile | null>(null);
  readonly authReady = signal<boolean>(false);
  readonly isSigningIn = signal<boolean>(false);
  readonly authError = signal<string | null>(null);

  readonly isAuthenticated = computed<boolean>(() => this.user() !== null);

  private readonly googleProvider = new GoogleAuthProvider();

  constructor() {
    this.googleProvider.setCustomParameters({ prompt: 'select_account' });

    onAuthStateChanged(
      firebaseAuth,
      (fbUser: User | null) => {
        if (fbUser) {
          this.user.set({
            uid: fbUser.uid,
            email: fbUser.email || 'usuario@omnivault.dev',
            displayName: fbUser.displayName || 'Usuario OmniWallet',
            photoURL: fbUser.photoURL,
          });
        } else {
          this.user.set(null);
        }
        this.authReady.set(true);
      },
      (err) => {
        console.error('[AuthService] Error escuchando sesión de Firebase:', err);
        this.authError.set('No se pudo verificar la sesión con Firebase Auth.');
        this.authReady.set(true);
      }
    );
  }

  getCurrentUid(): string | null {
    return this.user()?.uid ?? firebaseAuth.currentUser?.uid ?? null;
  }

  async signInWithGoogle(): Promise<boolean> {
    this.isSigningIn.set(true);
    this.authError.set(null);

    try {
      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle();
        const idToken = result.credential?.idToken;
        if (!idToken) {
          this.authError.set(
            'No se recibió el token de Google. Verifica google-services.json y la huella SHA-1 en Firebase Console.'
          );
          return false;
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(firebaseAuth, credential);
        return true;
      }

      await signInWithPopup(firebaseAuth, this.googleProvider);
      return true;
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      const msgLower = (fbErr?.message || '').toLowerCase();
      if (
        fbErr?.code === 'auth/popup-closed-by-user' ||
        msgLower.includes('cancel') ||
        msgLower.includes('12501')
      ) {
        this.authError.set('Cancelaste el inicio de sesión antes de completarlo.');
      } else if (fbErr?.code === 'auth/unauthorized-domain') {
        this.authError.set(
          'Este dominio no está autorizado en Firebase Auth. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.'
        );
      } else if (fbErr?.code === 'auth/operation-not-allowed') {
        this.authError.set(
          'El proveedor Google no está habilitado aún en Firebase Console → Authentication → Sign-in method.'
        );
      } else {
        this.authError.set(
          fbErr?.message || 'No fue posible iniciar sesión con Google. Intenta de nuevo.'
        );
      }
      return false;
    } finally {
      this.isSigningIn.set(false);
    }
  }

  async signOut(): Promise<void> {
    this.authError.set(null);
    if (Capacitor.isNativePlatform()) {
      try {
        await FirebaseAuthentication.signOut();
      } catch {
        // Ignorar si ya no había sesión nativa
      }
    }
    await firebaseSignOut(firebaseAuth);
  }
}
