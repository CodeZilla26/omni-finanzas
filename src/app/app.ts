import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterOutlet } from '@angular/router';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { ExpenseModalComponent } from './components/expense-modal/expense-modal.component';
import { HeaderComponent } from './components/header/header.component';
import { IconComponent } from './components/icon/icon.component';
import { AuthService } from './services/auth.service';
import { FinanceService } from './services/finance.service';
import { ToastService } from './services/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, FormsModule, HeaderComponent, ExpenseModalComponent, IconComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private authService = inject(AuthService);
  private financeService = inject(FinanceService);
  private toastService = inject(ToastService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly authReady = this.authService.authReady;
  readonly user = this.authService.user;
  readonly isSigningIn = this.authService.isSigningIn;
  readonly authError = this.authService.authError;

  readonly apiError = this.financeService.apiError;
  readonly isLoading = this.financeService.isLoading;
  readonly hasLoaded = this.financeService.hasLoaded;
  readonly isModalOpen = this.financeService.isModalOpen;

  readonly toast = this.toastService.current;
  readonly isToastActionBusy = this.toastService.isActionBusy;

  // Login / Sign Up form state
  readonly authMode = signal<'login' | 'register'>('login');
  readonly showPassword = signal<boolean>(false);
  readonly localAuthError = signal<string | null>(null);
  readonly authNotice = signal<string | null>(null);
  authName = '';
  authEmail = '';
  authPassword = '';
  authConfirmPassword = '';

  constructor() {
    if (Capacitor.isNativePlatform()) {
      void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
      void StatusBar.setBackgroundColor({ color: '#10100f' }).catch(() => undefined);

      const backHandlePromise = CapacitorApp.addListener('backButton', () => {
        if (this.financeService.isModalOpen()) {
          this.financeService.closeModal();
          return;
        }
        if (this.router.url !== '/hoy' && this.router.url !== '/') {
          void this.router.navigateByUrl('/hoy');
          return;
        }
        void CapacitorApp.exitApp();
      });

      this.destroyRef.onDestroy(() => {
        void backHandlePromise.then((handle) => handle.remove()).catch(() => undefined);
      });
    }
  }

  setAuthMode(mode: 'login' | 'register'): void {
    this.authMode.set(mode);
    this.localAuthError.set(null);
    this.authNotice.set(null);
    this.authService.clearError();
  }

  toggleShowPassword(): void {
    this.showPassword.update((v) => !v);
  }

  async submitAuthForm(): Promise<void> {
    this.localAuthError.set(null);
    this.authNotice.set(null);

    if (this.authMode() === 'register') {
      if (this.authPassword.length < 6) {
        this.localAuthError.set('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (this.authPassword !== this.authConfirmPassword) {
        this.localAuthError.set('Las contraseñas no coinciden.');
        return;
      }
      const ok = await this.authService.signUpWithEmail(
        this.authEmail,
        this.authPassword,
        this.authName
      );
      if (ok) {
        this.authPassword = '';
        this.authConfirmPassword = '';
      }
      return;
    }

    const ok = await this.authService.signInWithEmail(this.authEmail, this.authPassword);
    if (ok) {
      this.authPassword = '';
    }
  }

  async requestPasswordReset(): Promise<void> {
    this.localAuthError.set(null);
    this.authNotice.set(null);
    const ok = await this.authService.sendPasswordReset(this.authEmail);
    if (ok) {
      this.authNotice.set(
        'Te enviamos un enlace a tu correo para restablecer la contraseña (revisa también Spam).'
      );
    }
  }

  retryConnection(): void {
    void this.financeService.loadAllData();
  }

  triggerToastAction(): void {
    void this.toastService.triggerAction();
  }

  dismissToast(): void {
    this.toastService.dismiss();
  }
}
