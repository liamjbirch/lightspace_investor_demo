import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Check } from 'lucide-react';

interface Language {
  code: string;
  name: string;
  flag: string;
}

const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'es', name: 'Español', flag: '🇪🇸' },
  { code: 'fr', name: 'Français', flag: '🇫🇷' },
];

export default function LanguageSelector() {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentLanguage = LANGUAGES.find(lang => lang.code === i18n.language) || LANGUAGES[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const changeLanguage = (langCode: string) => {
    i18n.changeLanguage(langCode);
    setIsOpen(false);

    // Dispatch custom event to notify VoiceInput components
    window.dispatchEvent(new CustomEvent('languageChanged', { detail: { language: langCode } }));
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2.5 backdrop-blur-xl bg-white/80 border border-gray-200/50 rounded-[16px] text-[14px] font-semibold text-gray-900 hover:bg-gray-50 transition-all shadow-sm active:scale-95"
        aria-label={t('language.select')}
      >
        <Globe className="w-4 h-4 text-gray-600" strokeWidth={2.5} />
        <span className="text-[24px]">{currentLanguage.flag}</span>
        <span className="hidden sm:inline">{currentLanguage.name}</span>
      </button>

      {isOpen && (
        <div className="absolute top-full right-0 mt-2 w-48 backdrop-blur-3xl bg-white/95 rounded-[20px] border border-gray-200/50 shadow-2xl overflow-hidden z-50 animate-scale-in">
          <div className="p-2">
            {LANGUAGES.map((lang) => {
              const isActive = lang.code === i18n.language;

              return (
                <button
                  key={lang.code}
                  onClick={() => changeLanguage(lang.code)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-[14px] text-[14px] font-semibold transition-all ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <span className="text-[26px]">{lang.flag}</span>
                  <span className="flex-1 text-left">{lang.name}</span>
                  {isActive && (
                    <Check className="w-4 h-4 text-blue-600" strokeWidth={2.5} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
