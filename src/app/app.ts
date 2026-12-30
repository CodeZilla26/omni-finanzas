import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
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
