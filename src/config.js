// Réglages globaux de l'app (faciles à modifier)
export const BRAND = 'Tikko Chips'
export const CURRENCY = '€'
export const TOKEN_KEY = 'tikko_token'
// Adresse du backend : définir VITE_API_URL en production (ex : https://xxx.onrender.com)
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')
