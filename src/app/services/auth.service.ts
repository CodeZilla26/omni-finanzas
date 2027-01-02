import { Injectable, computed, signal } from '@angular/core';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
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

  constructor() {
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

  clearError(): void {
    this.authError.set(null);
  }

  async signInWithEmail(email: string, password: string): Promise<boolean> {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      this.authError.set('Ingresa tu correo electrónico y contraseña.');
      return false;
    }

    this.isSigningIn.set(true);
    this.authError.set(null);

    try {
      await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      return true;
    } catch (err: unknown) {
      this.authError.set(this.mapAuthError(err));
      return false;
    } finally {
      this.isSigningIn.set(false);
    }
  }

  async signUpWithEmail(
    email: string,
    password: string,
    displayName?: string
  ): Promise<boolean> {
    const cleanEmail = email.trim();
    const cleanName = (displayName || '').trim();
    if (!cleanEmail || !password) {
      this.authError.set('Completa tu correo electrónico y contraseña.');
      return false;
    }
    if (password.length < 6) {
      this.authError.set('La contraseña debe tener al menos 6 caracteres.');
      return false;
    }

    this.isSigningIn.set(true);
    this.authError.set(null);

    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
        this.user.set({
          uid: cred.user.uid,
          email: cred.user.email || cleanEmail,
          displayName: cleanName,
          photoURL: cred.user.photoURL,
        });
      }
      return true;
    } catch (err: unknown) {
      this.authError.set(this.mapAuthError(err));
      return false;
    } finally {
      this.isSigningIn.set(false);
    }
  }

  async sendPasswordReset(email: string): Promise<boolean> {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      this.authError.set(
        'Escribe tu correo electrónico arriba para enviarte el enlace de recuperación.'
      );
      return false;
    }

    this.isSigningIn.set(true);
    this.authError.set(null);

    try {
      await sendPasswordResetEmail(firebaseAuth, cleanEmail);
      return true;
    } catch (err: unknown) {
      this.authError.set(this.mapAuthError(err));
      return false;
    } finally {
      this.isSigningIn.set(false);
    }
  }

  async signOut(): Promise<void> {
    this.authError.set(null);
    await firebaseSignOut(firebaseAuth);
  }

  private mapAuthError(err: unknown): string {
    const fbErr = err as { code?: string; message?: string };

    switch (fbErr?.code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Correo o contraseña incorrectos.';
      case 'auth/invalid-email':
        return 'El formato del correo electrónico no es válido.';
      case 'auth/email-already-in-use':
        return 'Ya existe una cuenta con este correo. Inicia sesión con tu contraseña.';
      case 'auth/weak-password':
        return 'La contraseña debe tener al menos 6 caracteres.';
      case 'auth/too-many-requests':
        return 'Demasiados intentos seguidos. Espera unos minutos e intenta de nuevo.';
      case 'auth/network-request-failed':
        return 'Sin conexión a internet. Verifica tu red e intenta de nuevo.';
      case 'auth/operation-not-allowed':
        return 'El acceso con correo y contraseña no está habilitado en Firebase Console → Authentication → Sign-in method.';
      default:
        return fbErr?.message || 'No fue posible completar el acceso. Intenta de nuevo.';
    }
  }
}
