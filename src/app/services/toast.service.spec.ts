import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a toast and auto-dismisses it after duration', () => {
    vi.useFakeTimers();
    const service = TestBed.inject(ToastService);

    service.show('Gasto registrado');
    expect(service.current()?.message).toBe('Gasto registrado');
    expect(service.current()?.tone).toBe('success');

    vi.advanceTimersByTime(3200);
    expect(service.current()).toBeNull();
  });

  it('executes action callback via triggerAction and closes the toast', async () => {
    const service = TestBed.inject(ToastService);
    const undoFn = vi.fn().mockResolvedValue(undefined);

    service.show('Movimiento eliminado', {
      tone: 'info',
      actionLabel: 'Deshacer',
      onAction: undoFn,
    });
    expect(service.current()?.actionLabel).toBe('Deshacer');

    await service.triggerAction();
    expect(undoFn).toHaveBeenCalledTimes(1);
    expect(service.isActionBusy()).toBe(false);
    expect(service.current()).toBeNull();
  });

  it('preserves a replacement toast emitted inside an action callback', async () => {
    const service = TestBed.inject(ToastService);

    service.show('Movimiento eliminado', {
      tone: 'info',
      actionLabel: 'Deshacer',
      onAction: () => {
        service.show('Movimiento restaurado');
      },
    });

    await service.triggerAction();
    expect(service.current()?.message).toBe('Movimiento restaurado');
  });

  it('dismisses the toast immediately when dismiss is called', () => {
    const service = TestBed.inject(ToastService);
    service.show('Cuenta creada');
    expect(service.current()).not.toBeNull();

    service.dismiss();
    expect(service.current()).toBeNull();
  });
});
