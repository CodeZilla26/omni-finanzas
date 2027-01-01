# Guía para generar el APK de OmniWallet con GitHub Actions

El proyecto ya está configurado con **Capacitor 9** (`appId: com.omniwallet.app`), **`@capacitor-firebase/authentication`** (Google Sign-In nativo + SDK web de Firebase) y el workflow `.github/workflows/android-apk.yml`.

Para que el APK salga firmado y el **Inicio de sesión con Google** funcione en tu celular, haz esta configuración **una sola vez**:

---

## Paso 1: Generar tu keystore de firma (`.jks`) y obtener su `SHA-1`

Ejecuta en PowerShell (necesitas tener Java/JDK instalado; si no tienes Java en tu PC, puedes usar el JDK de Android Studio o Temurin 21):

```powershell
keytool -genkey -v -keystore omniwallet-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias omniwallet
```

> Guarda en un lugar seguro el archivo `omniwallet-release.jks` y las contraseñas que elijas. **No lo subas al repositorio** (ya está en `.gitignore`).

Luego obtén la huella **SHA-1** (y opcionalmente **SHA-256**):

```powershell
keytool -list -v -keystore omniwallet-release.jks -alias omniwallet
```

Copia el valor que aparece junto a `SHA1:` (formato `AA:BB:CC:...`).

---

## Paso 2: Registrar la app Android en Firebase Console

1. Entra a **Firebase Console** → proyecto **`omnivault-c9238`** → **Configuración del proyecto (Project settings)**.
2. En **Tus apps**, haz clic en **Agregar app → Android**.
3. Llena:
   - **Nombre del paquete de Android:** `com.omniwallet.app`
   - **Sobrenombre de la app:** `OmniWallet Android`
   - **Certificado de firma SHA-1:** pega el `SHA1` del Paso 1.
4. Descarga el archivo **`google-services.json`**.
5. Verifica que en **Authentication → Sign-in method** el proveedor **Google** esté habilitado.

---

## Paso 3: Convertir archivos a Base64 y guardar los Secrets en GitHub

En PowerShell, convierte ambos archivos a Base64 (una sola línea, sin saltos):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json")) | Set-Clipboard
# Pega esto en el secret GOOGLE_SERVICES_JSON_BASE64

[Convert]::ToBase64String([IO.File]::ReadAllBytes("omniwallet-release.jks")) | Set-Clipboard
# Pega esto en el secret ANDROID_KEYSTORE_BASE64
```

En tu repositorio de GitHub ve a **Settings → Secrets and variables → Actions → New repository secret** y crea estos **5 secrets**:

| Secret | Valor |
| --- | --- |
| `GOOGLE_SERVICES_JSON_BASE64` | Base64 de `google-services.json` |
| `ANDROID_KEYSTORE_BASE64` | Base64 de `omniwallet-release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | Contraseña del keystore que creaste en el Paso 1 |
| `ANDROID_KEY_ALIAS` | `omniwallet` (el alias usado en `-alias`) |
| `ANDROID_KEY_PASSWORD` | Contraseña de la llave (normalmente igual a la del keystore) |

---

## Paso 4: Generar y descargar tu `.apk`

Tienes dos formas:
- **Manual:** en GitHub ve a **Actions → Build Android APK (OmniWallet) → Run workflow**, elige `release` y la versión (ej. `1.0.0`). Al terminar (~3–4 min), descarga el `.apk` desde la sección **Artifacts**.
- **Por Release automático:** crea un tag y súbelo:
  ```powershell
  git tag v1.0.0
  git push origin v1.0.0
  ```
  El workflow compilará el APK y creará automáticamente un **GitHub Release** con el archivo `OmniWallet-v1.0.0-release.apk` listo para descargar en tu celular.
