import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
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
  imports: [RouterOutlet, HeaderComponent, ExpenseModalComponent, IconComponent],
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

  signInWithGoogle(): void {
    void this.authService.signInWithGoogle();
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
