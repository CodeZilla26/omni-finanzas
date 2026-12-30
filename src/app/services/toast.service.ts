import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type ToastTone = 'success' | 'info' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
}

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  private destroyRef = inject(DestroyRef);
  private nextId = 1;
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly current = signal<ToastItem | null>(null);
  readonly isActionBusy = signal<boolean>(false);

  constructor() {
    this.destroyRef.onDestroy(() => this.clearTimer());
  }

  show(
    message: string,
    options?: {
      tone?: ToastTone;
      actionLabel?: string;
      onAction?: () => void | Promise<void>;
      durationMs?: number;
    }
  ): void {
    this.clearTimer();
    this.isActionBusy.set(false);
    const hasAction = Boolean(options?.actionLabel && options?.onAction);
    const duration = options?.durationMs ?? (hasAction ? 5500 : 3200);

    this.current.set({
      id: this.nextId++,
      message,
      tone: options?.tone ?? 'success',
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    });

    this.timer = setTimeout(() => {
      this.current.set(null);
      this.timer = null;
    }, duration);
  }

  async triggerAction(): Promise<void> {
    const toast = this.current();
    if (!toast?.onAction || this.isActionBusy()) return;

    this.clearTimer();
    this.isActionBusy.set(true);
    try {
      await toast.onAction();
    } finally {
      this.isActionBusy.set(false);
      // Si la acción no reemplazó el toast por uno nuevo, cerrarlo
      if (this.current()?.id === toast.id) {
        this.current.set(null);
      }
    }
  }

  dismiss(): void {
    this.clearTimer();
    this.current.set(null);
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
