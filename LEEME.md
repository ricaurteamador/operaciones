# IPSUPPORT · Operaciones — Guía de instalación

Tiempo: unos 20 minutos, una sola vez. Costo: $0. No necesitas instalar nada en tu PC.

## Antes de empezar
Abre `index.html` desde GitHub Pages (paso 3) sin configurar nada: la app arranca en **modo demostración**
(los datos quedan solo en ese navegador). Sirve para probarla mientras haces los pasos 1 y 2.

## Paso 1 · Crear el proyecto en Firebase (gratis, sin tarjeta)
1. Entra a https://console.firebase.google.com con **ricaurte.amador@gmail.com** → *Crear un proyecto*.
   Nombre: `ipsupport-operaciones`. Google Analytics: puedes desactivarlo.
2. Menú *Compilación → Authentication → Comenzar → Google* → Habilitar → correo de asistencia: el tuyo → Guardar.
3. Menú *Compilación → Firestore Database → Crear base de datos* → modo **producción** → ubicación sugerida `nam5 (United States)` → Crear.
4. En Firestore, pestaña **Reglas**: borra todo, pega el contenido del archivo `firestore.rules` y pulsa **Publicar**.
5. Ícono de engranaje → *Configuración del proyecto* → abajo, *Tus apps* → ícono **</>** (Web) → apodo `web` → Registrar.
   Te muestra un bloque `firebaseConfig = { apiKey: ..., authDomain: ..., ... }`. Cópialo.

## Paso 2 · Pegar la configuración
Abre `config.js` y reemplaza los valores vacíos de `firebase:` con los que copiaste (apiKey, authDomain, projectId,
storageBucket, messagingSenderId, appId). Guarda.
Estos valores **no son contraseñas**: Firebase los diseñó para ir en código público. La protección está en las reglas.

## Paso 3 · Publicar en GitHub Pages
1. En https://github.com/new crea un repositorio **público** llamado `operaciones` (sin README).
2. En la página del repositorio vacío: *uploading an existing file* → arrastra **todo el contenido** de esta carpeta
   (index.html, programacion.html, config.js, firestore.rules, styles.css, sw.js, manifest.webmanifest app.js, data.js, logic.js y los íconos) → *Commit changes*.
3. *Settings → Pages* → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
   En 1–2 minutos queda en: **https://ricaurteamador.github.io/operaciones/**

## Paso 4 · Autorizar tu dirección en Firebase
Firebase → *Authentication → Configuración → Dominios autorizados → Agregar dominio* → `ricaurteamador.github.io` → Agregar.
(Si no lo haces, el botón "Entrar con Google" muestra un error de dominio.)

## Paso 5 · Primer uso
1. Abre https://ricaurteamador.github.io/operaciones/ → *Entrar con Google* con ricaurte.amador@gmail.com.
2. En **Hoy** pulsa **Cargar datos iniciales** (siglas de clientes, equipos, carro, escaleras, maletas, andamio).
3. **Ajustes → Usuarios**: agrega al gerente (rol Administrador) y a los 7 técnicos con su Gmail (marca los 3 líderes).
4. **Ajustes → Clientes**: completa nombre y zona de cada sigla (activa el aviso de distancia) y marca los del grupo GHT.
5. **Ajustes → Recordatorio diario**: crea la alarma de las 2:00 pm en tu Google Calendar.

## Instalar en Android (tú y el equipo)
Abrir el link en **Chrome** → menú ⋮ → *Agregar a la pantalla principal* / *Instalar app*.
Funciona sin señal: lo que se marque se guarda en el celular y se envía al volver la conexión.

## Cambiar algo después
Edita el archivo en GitHub (ícono del lápiz) → *Commit*. La app se actualiza sola en 1–2 minutos.
Si cambias `firestore.rules`, vuelve a pegarlo en Firebase → Firestore → Reglas → Publicar.

## Qué ve cada quien
| | Administrador | Líder / Técnico | Link público (sin cuenta) |
|---|---|---|---|
| Despacho, calendario, bandeja, ajustes | Sí | No | No |
| Proyectos, checklist, qué falta, bitácora | Sí (todo) | Ver y marcar | No |
| Material: cantidades | Sí | Sí | Sí |
| Material: proveedor y costo | Sí | **No** | **No** |
| Programación publicada | Sí | Sí | Sí |
