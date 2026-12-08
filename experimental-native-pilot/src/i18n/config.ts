import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';

// Language detection configuration
const languageDetector = new LanguageDetector();
languageDetector.init({
  order: ['localStorage', 'navigator'],
  caches: ['localStorage'],
  lookupLocalStorage: 'i18nextLng',
});

i18n
  .use(languageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      es: { translation: es },
      fr: { translation: fr },
    },
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false, // React already escapes
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
    },
  });

export default i18n;

// Language codes for voice recognition
export const VOICE_LANGUAGE_CODES = {
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
} as const;

// Get voice language code for current language
export const getVoiceLanguageCode = (lang: string): string => {
  return VOICE_LANGUAGE_CODES[lang as keyof typeof VOICE_LANGUAGE_CODES] || VOICE_LANGUAGE_CODES.en;
};
