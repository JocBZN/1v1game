import { currentLang } from './i18n';

/** "RO" → "România" in the game's language (the browser knows every country name). */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames([currentLang(), 'en'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
