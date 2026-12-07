/**
 * Entorno de PRODUCCIÓN (ng build).
 * Cambia `apiBaseUrl` por la URL pública de tu API desplegada.
 */
export const environment = {
  production: true,
  apiBaseUrl: 'https://mealprep-cpav.onrender.com',
  /** Canal WebSocket (mismo servidor que la API). Equivale a WS_URL de .env.example. */
  wsUrl: 'wss://mealprep-cpav.onrender.com',
};
