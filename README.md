# OmniWallet

Aplicación web de finanzas personales construida con **Angular 22 (zoneless + Signals)**, **Firebase Authentication (Google)** y **Cloud Firestore** (`omnivault-c9238`).

## Vistas principales
- **Hoy (`/hoy`)**: saldo disponible total (cuentas y efectivo), chips de cuentas, tarjeta de transporte con tarifa automática (Lun–Sáb vs. Domingo/Feriado) + recarga desde Efectivo, pulso del mes y últimos 5 movimientos.
- **Historial (`/historial`)**: búsqueda, filtro por tipo, cuenta, categoría y día exacto, además de edición y eliminación de movimientos.
- **Cuentas (`/cuentas`)**: gestión de cuentas bancarias, tarjetas, billeteras digitales, efectivo y tarjetas de transporte.

## Estructura en Cloud Firestore
Cada usuario autenticado con Google accede únicamente a su bóveda privada (protegida con `firestore.rules`):
- `usuarios/{uid}` — preferencias y moneda
- `usuarios/{uid}/cuentas`
- `usuarios/{uid}/categorias`
- `usuarios/{uid}/transacciones`

## Desarrollo y pruebas

```bash
npm start
npx ng test --watch=false
npm run build
```
