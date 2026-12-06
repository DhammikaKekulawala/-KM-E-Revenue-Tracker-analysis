// Public configuration (safe to ship in the browser bundle).
// Set these in .env locally and in Vercel -> Project -> Settings -> Environment Variables.
export const API_URL = (import.meta.env.VITE_API_URL || '').trim()
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
