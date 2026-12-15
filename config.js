// CONFIGURACIÓN — el único archivo que debes editar.
// 1) Pega aquí el bloque "firebaseConfig" que te da Firebase (Configuración del proyecto → Tus apps → Web).
//    Mientras esté vacío, la app funciona en MODO DEMOSTRACIÓN (los datos quedan solo en ese navegador).
// 2) Estos valores NO son contraseñas: Firebase los diseñó para ir en el código público.
//    La seguridad real está en el archivo firestore.rules.
export const CONFIG = {
  nombreApp: 'Soporte y Telecomunicaciones IPSUPPORT S.A.S',
  nombreCorto: 'IPSUPPORT',
  administradorInicial: 'ricaurte.amador@gmail.com',
  firebase: {
    apiKey: 'AIzaSyDQdg4WsW-Ntv0Uc1UaA8394qHNnYhpO_s',
    authDomain: 'ipsupport-operaciones.firebaseapp.com',
    projectId: 'ipsupport-operaciones',
    storageBucket: 'ipsupport-operaciones.firebasestorage.app',
    messagingSenderId: '38810546269',
    appId: '1:38810546269:web:1df44f79fb580ae9a85db4'
  }
};
