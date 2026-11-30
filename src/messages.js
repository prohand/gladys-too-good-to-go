// -----------------------------------------------------------------------------
// User-facing texts shown by the code (connection status, action messages,
// widget). Multi-language objects: Gladys picks the user's language, `en` is
// the fallback.
// -----------------------------------------------------------------------------

export const MESSAGES = {
  LOGGED_OUT: {
    en: 'Not logged in: send the login e-mail from the Configuration screen.',
    fr: "Non connecté : envoyez l'e-mail de connexion depuis l'écran Configuration.",
    de: 'Nicht angemeldet: Senden Sie die Anmelde-E-Mail über die Konfiguration.',
    es: 'Sin sesión: envíe el correo de inicio de sesión desde la Configuración.',
  },
  LOGIN_PENDING: {
    en: 'Waiting for the login: click the link of the e-mail or type its PIN code.',
    fr: "Connexion en attente : cliquez sur le lien de l'e-mail ou saisissez son code PIN.",
    de: 'Anmeldung ausstehend: Klicken Sie auf den Link der E-Mail oder geben Sie den PIN ein.',
    es: 'Inicio de sesión pendiente: pulse el enlace del correo o escriba su código PIN.',
  },
  SESSION_EXPIRED: {
    en: 'The Too Good To Go session expired: log in again.',
    fr: 'La session Too Good To Go a expiré : reconnectez-vous.',
    de: 'Die Too Good To Go-Sitzung ist abgelaufen: Melden Sie sich erneut an.',
    es: 'La sesión de Too Good To Go ha caducado: vuelva a iniciar sesión.',
  },
  BLOCKED: {
    en: 'Too Good To Go is limiting the requests: retrying later. Raise the refresh interval if it lasts.',
    fr: "Too Good To Go limite les requêtes : nouvel essai plus tard. Augmentez l'intervalle si cela dure.",
    de: 'Too Good To Go begrenzt die Anfragen: neuer Versuch später. Erhöhen Sie das Intervall, falls es anhält.',
    es: 'Too Good To Go limita las solicitudes: se reintentará. Aumente el intervalo si persiste.',
  },
  UNAVAILABLE: {
    en: 'Too Good To Go cannot be reached: retrying later.',
    fr: 'Too Good To Go est injoignable : nouvel essai plus tard.',
    de: 'Too Good To Go ist nicht erreichbar: neuer Versuch später.',
    es: 'No se puede contactar con Too Good To Go: se reintentará.',
  },
  EMAIL_MISSING: {
    en: 'Enter the e-mail address of your Too Good To Go account, save, then try again.',
    fr: 'Saisissez l’adresse e-mail de votre compte Too Good To Go, enregistrez, puis réessayez.',
    de: 'Geben Sie die E-Mail-Adresse Ihres Too Good To Go-Kontos ein, speichern Sie und versuchen Sie es erneut.',
    es: 'Introduzca el correo de su cuenta de Too Good To Go, guarde y vuelva a intentarlo.',
  },
  NO_ACCOUNT: {
    en: 'This e-mail address has no Too Good To Go account.',
    fr: "Cette adresse e-mail n'a pas de compte Too Good To Go.",
    de: 'Zu dieser E-Mail-Adresse gibt es kein Too Good To Go-Konto.',
    es: 'Este correo no tiene una cuenta de Too Good To Go.',
  },
  EMAIL_SENT: {
    en: 'E-mail sent: open it on a computer and click its link, or type its PIN code below.',
    fr: 'E-mail envoyé : ouvrez-le sur un ordinateur et cliquez sur le lien, ou saisissez son code PIN ci-dessous.',
    de: 'E-Mail gesendet: Öffnen Sie sie am Computer und klicken Sie auf den Link, oder geben Sie den PIN unten ein.',
    es: 'Correo enviado: ábralo en un ordenador y pulse el enlace, o escriba su código PIN abajo.',
  },
  NO_PENDING_LOGIN: {
    en: 'No login in progress: send the login e-mail first.',
    fr: "Aucune connexion en cours : envoyez d'abord l'e-mail de connexion.",
    de: 'Keine Anmeldung im Gange: Senden Sie zuerst die Anmelde-E-Mail.',
    es: 'No hay inicio de sesión en curso: envíe primero el correo.',
  },
  INVALID_PIN: {
    en: 'This PIN code is wrong or expired.',
    fr: 'Ce code PIN est erroné ou expiré.',
    de: 'Dieser PIN ist falsch oder abgelaufen.',
    es: 'Este código PIN es incorrecto o ha caducado.',
  },
  LOGGED_OUT_DONE: {
    en: 'Logged out of Too Good To Go.',
    fr: 'Déconnecté de Too Good To Go.',
    de: 'Von Too Good To Go abgemeldet.',
    es: 'Sesión de Too Good To Go cerrada.',
  },
};

/**
 * "Connected: N followed stores, M with bags", in every language.
 * @param {{ favorites: number, stores_with_bags: number, total_bags: number }} summary
 */
export function connectedMessage({ favorites, stores_with_bags: withBags, total_bags: bags }) {
  return {
    en: `Connected: ${favorites} followed store(s), ${withBags} with bags (${bags} bag(s) in total).`,
    fr: `Connecté : ${favorites} magasin(s) suivi(s), ${withBags} avec des paniers (${bags} panier(s) au total).`,
    de: `Verbunden: ${favorites} verfolgte(s) Geschäft(e), ${withBags} mit Tüten (${bags} Tüte(n) insgesamt).`,
    es: `Conectado: ${favorites} tienda(s) seguida(s), ${withBags} con packs (${bags} pack(s) en total).`,
  };
}
