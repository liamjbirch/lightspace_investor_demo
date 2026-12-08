/**
 * Translation Service
 * Handles real-time translation of user input and AI responses
 */

// Simple translation mappings for voice commands and common phrases
const translations: Record<string, Record<string, string>> = {
  // Spanish to English
  es: {
    // Voice commands
    'crear cotización': 'create quote',
    'nueva cotización': 'new quote',
    'necesito': 'I need',
    'quiero': 'I want',
    'cotizar': 'quote',
    'unidades': 'units',
    'producto': 'product',
    'productos': 'products',
    'descuento': 'discount',
    'precio': 'price',
    'total': 'total',
    'cantidad': 'quantity',
    'cliente': 'customer',

    // Common phrases
    'hola': 'hello',
    'gracias': 'thank you',
    'por favor': 'please',
    'sí': 'yes',
    'no': 'no',
  },

  // French to English
  fr: {
    // Voice commands
    'créer devis': 'create quote',
    'nouveau devis': 'new quote',
    "j'ai besoin": 'I need',
    'je veux': 'I want',
    'devis': 'quote',
    'unités': 'units',
    'produit': 'product',
    'produits': 'products',
    'remise': 'discount',
    'prix': 'price',
    'total': 'total',
    'quantité': 'quantity',
    'client': 'customer',

    // Common phrases
    'bonjour': 'hello',
    'merci': 'thank you',
    's\'il vous plaît': 'please',
    'oui': 'yes',
    'non': 'no',
  }
};

/**
 * Translate text from source language to English for AI processing
 */
export function translateToEnglish(text: string, sourceLang: string): string {
  if (sourceLang === 'en') return text;

  const langMap = translations[sourceLang];
  if (!langMap) return text;

  let translatedText = text.toLowerCase();

  // Replace known phrases
  Object.entries(langMap).forEach(([source, target]) => {
    const regex = new RegExp(source, 'gi');
    translatedText = translatedText.replace(regex, target);
  });

  return translatedText;
}

/**
 * Detect if text contains non-English characters
 */
export function detectLanguage(text: string): 'en' | 'es' | 'fr' {
  // Spanish-specific characters
  const spanishChars = /[áéíóúñü¿¡]/i;
  if (spanishChars.test(text)) return 'es';

  // French-specific characters
  const frenchChars = /[àâäçèéêëîïôùûü]/i;
  if (frenchChars.test(text)) return 'fr';

  // Spanish words
  const spanishWords = /\b(necesito|quiero|cotizar|producto|descuento|cantidad)\b/i;
  if (spanishWords.test(text)) return 'es';

  // French words
  const frenchWords = /\b(besoin|veux|devis|produit|remise|quantité)\b/i;
  if (frenchWords.test(text)) return 'fr';

  return 'en';
}

/**
 * Smart translation that preserves context
 */
export function smartTranslate(text: string, currentLang: string): string {
  // If current language is English, no translation needed
  if (currentLang === 'en') return text;

  // Detect actual language of input
  const detectedLang = detectLanguage(text);

  // If input is in a different language than system language, translate
  if (detectedLang !== 'en' && detectedLang !== currentLang) {
    return translateToEnglish(text, detectedLang);
  }

  // If input matches current language, translate to English for AI
  if (detectedLang === currentLang) {
    return translateToEnglish(text, currentLang);
  }

  return text;
}

export default {
  translateToEnglish,
  detectLanguage,
  smartTranslate,
};
