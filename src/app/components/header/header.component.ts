import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { FinanceService } from '../../services/finance.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent {
  private financeService = inject(FinanceService);
  private authService = inject(AuthService);

  readonly user = this.authService.user;

  exportData(): void {
    this.financeService.exportToCsv();
  }

  onOpenModal(): void {
    this.financeService.openModal();
  }

  signOut(): void {
    void this.authService.signOut();
  }
}
