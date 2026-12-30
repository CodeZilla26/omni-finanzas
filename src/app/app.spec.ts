import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { App } from './app';
import { routes } from './app.routes';
import { AuthService, AuthUserProfile } from './services/auth.service';
import { FinanceService } from './services/finance.service';
import { ToastService } from './services/toast.service';

describe('App', () => {
  function setup(user: AuthUserProfile | null = {
    uid: 'uid-demo',
    email: 'demo@omnivault.dev',
    displayName: 'Usuario Demo',
    photoURL: null,
  }) {
    const mockAuthService = {
      authReady: signal(true),
      user: signal<AuthUserProfile | null>(user),
      isSigningIn: signal(false),
      authError: signal<string | null>(null),
      isAuthenticated: signal(user !== null),
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
    };

    const mockFinanceService = {
      apiError: signal<string | null>(null),
      isLoading: signal(false),
      hasLoaded: signal(true),
      isModalOpen: signal(false),
      editingTransaction: signal(null),
      modalPreset: signal(null),
      currency: signal('S/.'),
      accounts: signal([]),
      categories: signal([]),
      loadAllData: vi.fn(),
      openModal: vi.fn(),
      closeModal: vi.fn(),
      exportToCsv: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: mockAuthService },
        { provide: FinanceService, useValue: mockFinanceService },
      ],
    });

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return { fixture, app: fixture.componentInstance, mockAuthService, mockFinanceService };
  }

  it('should create the app shell cleanly when authenticated', () => {
    const { fixture, app } = setup();
    expect(app).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-header')).toBeTruthy();
  });

  it('should show Google sign-in screen when not authenticated', () => {
    const { fixture, mockAuthService } = setup(null);
    const btn = fixture.nativeElement.querySelector('button.btn-google') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    expect(btn.textContent).toContain('Continuar con Google');

    btn.click();
    expect(mockAuthService.signInWithGoogle).toHaveBeenCalled();
  });

  it('renders floating toast with Deshacer action and invokes callback on click', async () => {
    const { fixture } = setup();
    const toastService = TestBed.inject(ToastService);
    const onUndo = vi.fn().mockResolvedValue(undefined);

    toastService.show('Movimiento eliminado', {
      tone: 'info',
      actionLabel: 'Deshacer',
      onAction: onUndo,
    });
    fixture.detectChanges();

    const msg = fixture.nativeElement.querySelector('.toast-msg') as HTMLElement;
    const actionBtn = fixture.nativeElement.querySelector('.toast-action-btn') as HTMLButtonElement;
    expect(msg?.textContent).toContain('Movimiento eliminado');
    expect(actionBtn?.textContent?.trim()).toBe('Deshacer');

    actionBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('.toast-pill')).toBeNull();
  });
});
