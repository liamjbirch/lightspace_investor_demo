import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getVoiceLanguageCode } from '../i18n/config';

interface VoiceInputProps {
  onTranscript: (transcript: string) => void;
  onError?: (error: string) => void;
  disabled?: boolean;
  startLabel?: string;
  stopLabel?: string;
  className?: string;
}

export default function VoiceInput({ onTranscript, onError, disabled = false, startLabel, stopLabel, className }: VoiceInputProps) {
  const { i18n, t } = useTranslation();
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [currentLang, setCurrentLang] = useState(i18n.language);
  const recognitionRef = useRef<any>(null);
  const finalTranscriptRef = useRef<string>('');
  const isManualStopRef = useRef(false);
  const silenceTimeoutRef = useRef<number | null>(null);

  // Listen for language changes
  useEffect(() => {
    const handleLanguageChange = (event: CustomEvent) => {
      const newLang = event.detail.language;
      setCurrentLang(newLang);

      // Update recognition language if it's already initialized
      if (recognitionRef.current) {
        const voiceLang = getVoiceLanguageCode(newLang);
        recognitionRef.current.lang = voiceLang;
        console.log('Voice recognition language updated to:', voiceLang);
      }
    };

    window.addEventListener('languageChanged', handleLanguageChange as EventListener);
    return () => window.removeEventListener('languageChanged', handleLanguageChange as EventListener);
  }, []);

  useEffect(() => {
    // Check if browser supports Web Speech API
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      onError?.(t('voice.notSupported'));
      return;
    }

    // Initialize speech recognition
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = getVoiceLanguageCode(currentLang);
    recognition.maxAlternatives = 1;

    console.log('Initialized voice recognition with language:', recognition.lang);

    recognition.onresult = (event: any) => {
      // Clear silence timeout since we're receiving speech
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
      }

      let interimTranscript = '';

      // Process all results from the last finalized index
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;

        if (event.results[i].isFinal) {
          // Add to accumulated final transcript
          finalTranscriptRef.current += transcript + ' ';
        } else {
          // Build interim transcript
          interimTranscript += transcript;
        }
      }

      // Send the complete accumulated final + current interim
      const fullTranscript = (finalTranscriptRef.current + interimTranscript).trim();

      onTranscript(fullTranscript);

      // Set silence timeout to auto-stop after 2 seconds of no speech
      silenceTimeoutRef.current = window.setTimeout(() => {
        if (isListening && recognitionRef.current) {
          console.log('Auto-stopping due to silence');
          isManualStopRef.current = true;
          try {
            recognitionRef.current.stop();
          } catch (e) {
            console.error('Error stopping on silence:', e);
          }
        }
      }, 2000);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);

      // Don't show error for aborted (user stopped manually)
      if (event.error === 'aborted') {
        return;
      }

      if (event.error === 'no-speech') {
        // Don't show error, just stop listening
        setIsListening(false);
      } else if (event.error === 'not-allowed') {
        onError?.(t('voice.micDenied'));
        setIsListening(false);
      } else if (event.error !== 'no-speech') {
        onError?.(`${t('voice.error')}: ${event.error}`);
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      // Clear any pending silence timeout
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
        silenceTimeoutRef.current = null;
      }

      // Only restart if we're still supposed to be listening and it wasn't a manual stop
      if (isListening && !isManualStopRef.current) {
        console.log('Recognition ended unexpectedly, restarting...');
        try {
          recognition.start();
        } catch (e) {
          console.error('Failed to restart recognition:', e);
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }

      // Reset manual stop flag
      isManualStopRef.current = false;
    };

    recognitionRef.current = recognition;

    return () => {
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
      }
      if (recognitionRef.current) {
        isManualStopRef.current = true;
        try {
          recognitionRef.current.stop();
        } catch (e) {
          // Ignore cleanup errors
        }
      }
    };
  }, [onTranscript, onError, isListening, currentLang, t]);

  const toggleListening = () => {
    if (!isSupported || disabled) return;

    if (isListening) {
      // User manually stopping
      isManualStopRef.current = true;

      // Clear any pending silence timeout
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
        silenceTimeoutRef.current = null;
      }

      try {
        recognitionRef.current?.stop();
      } catch (error) {
        console.error('Failed to stop recognition:', error);
      }

      setIsListening(false);
    } else {
      // Starting new session - reset transcript accumulator
      finalTranscriptRef.current = '';
      isManualStopRef.current = false;

      // Stop any existing recognition first
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          // Ignore stop errors
        }
      }

      // Small delay before starting to ensure clean state
      setTimeout(() => {
        try {
          recognitionRef.current?.start();
          setIsListening(true);
        } catch (error: any) {
          console.error('Failed to start recognition:', error);

          // Handle "already started" error gracefully
          if (error.message?.includes('already started')) {
            setIsListening(true);
          } else {
            onError?.(t('voice.error'));
            setIsListening(false);
          }
        }
      }, 100);
    }
  };

  if (!isSupported) {
    return (
      <div className="flex items-center justify-center p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
        <p className="text-sm text-yellow-800">
          {t('voice.notSupported')}
        </p>
      </div>
    );
  }

  const defaultClassName = `
    flex items-center justify-center gap-3 px-8 py-4 rounded-full font-semibold transition-all
    ${isListening
      ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse'
      : 'bg-primary-600 hover:bg-primary-700 text-white'
    }
    ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
  `;

  const buttonClassName = className
    ? `${className} ${isListening ? 'animate-pulse' : ''} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`
    : defaultClassName;

  // Use provided labels or fall back to translations
  const displayStartLabel = startLabel || t('voice.startInput');
  const displayStopLabel = stopLabel || t('voice.stopRecording');

  return (
    <button
      onClick={toggleListening}
      disabled={disabled}
      className={buttonClassName}
    >
      {isListening ? (
        <>
          <MicOff className="w-6 h-6" />
          <span>{displayStopLabel}</span>
        </>
      ) : (
        <>
          <Mic className="w-6 h-6" />
          <span>{displayStartLabel}</span>
        </>
      )}
    </button>
  );
}
