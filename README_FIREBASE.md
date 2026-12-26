# 🔥 Guía de Activación y Despliegue en Firebase — OmniWallet (`omnivault-c9238`)

Tu app de finanzas (`finanzas-dashboard`) ya está migrada de Django/MySQL local a **Cloud Firestore + Firebase Auth (Google)**, lista para usarse 24/7 desde el celular o cualquier PC sin tener tu laptop encendida.

---

## ✅ 3 Pasos Rápidos en Firebase Console (única vez)

Abre [Firebase Console → `omnivault-c9238`](https://console.firebase.google.com/project/omnivault-c9238):

### 1. Habilitar inicio de sesión con Google
1. Ve a **Build → Authentication → Get started**.
2. En **Sign-in method**, activa **Google**, selecciona tu correo de soporte y guarda.
3. *(Opcional)* En **Settings → Authorized domains**, `localhost` y `omnivault-c9238.web.app` vienen autorizados por defecto.

### 2. Crear Cloud Firestore y publicar las reglas privadas
1. Ve a **Build → Firestore Database → Create database**.
2. Elige una ubicación cercana (ej. `southamerica-east1` o `us-east1`) y selecciona **Start in production mode**.
3. Ve a la pestaña **Rules**, pega el contenido exacto de [`firestore.rules`](./firestore.rules) y pulsa **Publish**:
   ```javascript
   rules_version = '2';

   service cloud.firestore {
     match /databases/{database}/documents {
       match /usuarios/{userId}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
       match /{document=**} {
         allow read, write: if false;
       }
     }
   }
   ```

### 3. Importar tus datos reales de MySQL (1 clic)
1. Ejecuta localmente:
   ```powershell
   cd "c:\Users\Lenovo\Documents\PROYECTOS\finanzas-dashboard"
   npm start
   ```
2. Abre `http://localhost:4200` e inicia sesión con **Continuar con Google**.
3. En el banner superior (o en el botón **Importar JSON** del menú lateral), selecciona el archivo recién exportado:
   `migracion_mysql_finanzas.json` *(contiene tus 4 cuentas, 13 categorías y 169 movimientos reales de MySQL)*.
4. En ~1 segundo toda tu historia financiera queda guardada en Cloud Firestore con tus mismos saldos exactos. *(La importación es idempotente: usa los mismos UUIDs y no duplica registros).*

---

## 📱 Publicar en Internet Gratis para Usarlo desde tu Celular (Firebase Hosting)

Una vez probado en local, puedes desplegar OmniWallet en `https://omnivault-c9238.web.app` con:

```powershell
# 1. Instalar Firebase CLI (solo la primera vez)
npm install -g firebase-tools

# 2. Iniciar sesión con tu cuenta de Google en la CLI
firebase login

# 3. Compilar Angular para producción y subir a Firebase Hosting + Reglas
cd "c:\Users\Lenovo\Documents\PROYECTOS\finanzas-dashboard"
npm run build
firebase deploy
```

Luego abre `https://omnivault-c9238.web.app` en tu celular (y en Chrome/Safari puedes elegir **"Añadir a pantalla de inicio"** para usarlo como app móvil!).
