import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../../app.routes';
import { AuthService, AuthUserProfile } from '../../services/auth.service';
import { FinanceService } from '../../services/finance.service';
import { HeaderComponent } from './header.component';

describe('HeaderComponent (OmniWallet 3-View Navigation)', () => {
  function setup() {
    const mockAuthService = {
      user: signal<AuthUserProfile | null>({
        uid: 'uid-demo',
        email: 'demo@omnivault.dev',
        displayName: 'Usuario Demo',
        photoURL: null,
      }),
      signOut: vi.fn(),
    };

    const mockFinanceService = {
      exportToCsv: vi.fn(),
      openModal: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: mockAuthService },
        { provide: FinanceService, useValue: mockFinanceService },
      ],
    });

    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, mockFinanceService, mockAuthService };
  }

  it('shows OmniWallet brand and exactly 3 routed views (/hoy, /historial, /cuentas)', () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent || '';

    expect(text).toContain('OmniWallet');
    expect(text).toContain('Hoy');
    expect(text).toContain('Historial');
    expect(text).toContain('Cuentas');
    expect(text).not.toContain('Presupuestos');
    expect(text).not.toContain('Dashboard');
    expect(text).not.toContain('Despensa');

    const navLinks = Array.from(el.querySelectorAll('.sidebar-nav a.nav-item')).map((a) =>
      a.getAttribute('href')
    );
    expect(navLinks).toEqual(['/hoy', '/historial', '/cuentas']);
  });

  it('exports CSV directly from the sidebar footer', () => {
    const { fixture, mockFinanceService } = setup();

    const exportBtn = fixture.nativeElement.querySelector('button[aria-label="Exportar historial en CSV"]') as HTMLButtonElement;
    expect(exportBtn).toBeTruthy();

    exportBtn.click();
    expect(mockFinanceService.exportToCsv).toHaveBeenCalled();
  });

  it('allows signing out from the sidebar user panel', () => {
    const { fixture, mockAuthService } = setup();

    const logoutBtn = fixture.nativeElement.querySelector('button[aria-label="Cerrar sesión"]') as HTMLButtonElement;
    expect(logoutBtn).toBeTruthy();

    logoutBtn.click();
    expect(mockAuthService.signOut).toHaveBeenCalled();
  });
});
