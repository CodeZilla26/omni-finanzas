import { Routes } from '@angular/router';
import { TodayViewComponent } from './components/today-view/today-view.component';

export const routes: Routes = [
  { path: '', redirectTo: 'hoy', pathMatch: 'full' },
  { path: 'hoy', component: TodayViewComponent, title: 'OmniWallet | Hoy' },
  {
    path: 'historial',
    loadComponent: () =>
      import('./components/expense-list/expense-list.component').then((m) => m.ExpenseListComponent),
    title: 'OmniWallet | Historial',
  },
  {
    path: 'cuentas',
    loadComponent: () =>
      import('./components/accounts-view/accounts-view.component').then((m) => m.AccountsViewComponent),
    title: 'OmniWallet | Cuentas',
  },
  { path: '**', redirectTo: 'hoy' },
];
