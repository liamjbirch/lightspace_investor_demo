// src/components/VoiceQuoteAssistant.tsx
import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Phone, Loader2, CheckCircle, AlertCircle, User } from 'lucide-react';

interface VoiceQuoteAssistantProps {
  onQuoteCreated?: (quoteNumber: string) => void;
  onTicketCreated?: (ticketNumber: string) => void;
}

export const VoiceQuoteAssistant: React.FC<VoiceQuoteAssistantProps> = ({
  onQuoteCreated,
  onTicketCreated,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [response, setResponse] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');

  const recognitionRef = useRef<any>(null);
  const finalTranscriptRef = useRef('');

  useEffect(() => {
    // Check if Web Speech API is available
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      let interim = '';
      let final = finalTranscriptRef.current;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcriptSegment = event.results[i][0].transcript;

        if (event.results[i].isFinal) {
          final += transcriptSegment + ' ';
          finalTranscriptRef.current = final;
        } else {
          interim += transcriptSegment;
        }
      }

      setTranscript(final);
      setInterimTranscript(interim);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);

      if (event.error === 'no-speech') {
        setError('No speech detected. Please try again.');
      } else if (event.error === 'network') {
        setError('Network error. Please check your connection.');
      } else {
        setError(`Error: ${event.error}`);
      }

      setIsListening(false);
    };

    recognition.onend = () => {
      console.log('Speech recognition ended');
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const startListening = () => {
    if (!recognitionRef.current) {
      setError('Speech recognition not initialized');
      return;
    }

    try {
      finalTranscriptRef.current = '';
      setTranscript('');
      setInterimTranscript('');
      setError(null);
      setResponse(null);

      recognitionRef.current.start();
      setIsListening(true);
    } catch (error) {
      console.error('Failed to start recognition:', error);
      setError('Failed to start speech recognition');
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
  };

  const processVoiceQuote = async () => {
    if (!transcript.trim()) {
      setError('No speech captured. Please try again.');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');

      const response = await fetch('/api/voice-quote/process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          transcript: transcript.trim(),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to process voice quote');
      }

      const data = await response.json();
      setResponse(data);

      // Call callbacks
      if (data.success && data.quoteNumber && onQuoteCreated) {
        onQuoteCreated(data.quoteNumber);
      }

      if (data.success && data.ticketNumber && onTicketCreated) {
        onTicketCreated(data.ticketNumber);
      }

      // Speak the response if available
      if (data.responsePrompt && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(data.responsePrompt);
        utterance.lang = 'en-US';
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
      }
    } catch (error) {
      console.error('Voice quote processing failed:', error);
      setError('Failed to process your request. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="voice-quote-assistant bg-white rounded-lg shadow-lg p-6 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-blue-100 rounded-full">
          <Phone className="w-6 h-6 text-blue-600" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Voice Quote Assistant</h2>
          <p className="text-sm text-gray-600">Speak your quote request and I'll help you</p>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {/* Microphone Control */}
      <div className="flex justify-center mb-6">
        <button
          onClick={isListening ? stopListening : startListening}
          disabled={isProcessing}
          className={`
            relative p-8 rounded-full transition-all duration-300
            ${isListening
              ? 'bg-red-500 hover:bg-red-600 animate-pulse'
              : 'bg-blue-500 hover:bg-blue-600'
            }
            ${isProcessing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            shadow-lg hover:shadow-xl transform hover:scale-105
          `}
        >
          {isListening ? (
            <MicOff className="w-12 h-12 text-white" />
          ) : (
            <Mic className="w-12 h-12 text-white" />
          )}

          {isListening && (
            <span className="absolute -top-2 -right-2 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-red-500"></span>
            </span>
          )}
        </button>
      </div>

      <p className="text-center text-sm text-gray-600 mb-6">
        {isListening ? (
          <span className="text-red-600 font-medium">🎤 Listening... Click to stop</span>
        ) : (
          <span>Click the microphone to start speaking</span>
        )}
      </p>

      {/* Transcript Display */}
      {(transcript || interimTranscript) && (
        <div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <h3 className="text-sm font-medium text-gray-700 mb-2">Transcript:</h3>
          <p className="text-gray-900">
            {transcript}
            {interimTranscript && (
              <span className="text-gray-500 italic">{interimTranscript}</span>
            )}
          </p>
        </div>
      )}

      {/* Process Button */}
      {transcript && !isListening && !response && (
        <button
          onClick={processVoiceQuote}
          disabled={isProcessing}
          className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg
                   disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <CheckCircle className="w-5 h-5" />
              Create Quote
            </>
          )}
        </button>
      )}

      {/* Response Display */}
      {response && response.success && (
        <div className={`mt-6 p-4 rounded-lg border ${
          response.routedToHuman
            ? 'bg-yellow-50 border-yellow-200'
            : 'bg-green-50 border-green-200'
        }`}>
          <div className="flex items-start gap-3">
            {response.routedToHuman ? (
              <User className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            ) : (
              <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
            )}
            <div className="flex-1">
              <h4 className="font-medium text-gray-900 mb-2">
                {response.routedToHuman ? 'Human Follow-up Requested' : 'Quote Created!'}
              </h4>
              <p className="text-sm text-gray-700 mb-3">{response.responsePrompt}</p>

              {response.quoteNumber && (
                <div className="text-sm">
                  <span className="font-medium">Quote Number:</span>{' '}
                  <a
                    href={`/quotes/${response.quoteNumber}`}
                    className="text-blue-600 hover:text-blue-800 underline"
                  >
                    {response.quoteNumber}
                  </a>
                  {response.total && (
                    <span className="ml-4">
                      <span className="font-medium">Total:</span> ${(response.total || 0).toFixed(2)}
                    </span>
                  )}
                </div>
              )}

              {response.ticketNumber && (
                <div className="text-sm mt-2">
                  <span className="font-medium">Ticket Number:</span>{' '}
                  <span className="font-mono text-gray-900">{response.ticketNumber}</span>
                  <p className="text-xs text-gray-600 mt-1">
                    A team member will contact you within 2 hours
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Try Again Button */}
      {response && (
        <button
          onClick={() => {
            setResponse(null);
            setTranscript('');
            setInterimTranscript('');
            finalTranscriptRef.current = '';
            setError(null);
          }}
          className="w-full mt-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium rounded-lg transition-colors"
        >
          Start New Request
        </button>
      )}

      {/* Instructions */}
      <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
        <h4 className="text-sm font-medium text-blue-900 mb-2">💡 Tips for best results:</h4>
        <ul className="text-xs text-blue-800 space-y-1">
          <li>• Speak clearly and at a normal pace</li>
          <li>• Mention product names and quantities</li>
          <li>• Include your email or phone if you want updates</li>
          <li>• Say "I need to speak to a human" if you have complex requirements</li>
          <li>• If urgent, say "this is urgent" and a team member will prioritize your request</li>
        </ul>
      </div>

      {/* Also available by phone */}
      <div className="mt-4 text-center text-sm text-gray-600">
        <p>You can also call us at:</p>
        <a href="tel:+18005550123" className="text-lg font-medium text-blue-600 hover:text-blue-800">
          1-800-555-0123
        </a>
        <p className="text-xs mt-1">Available 24/7</p>
      </div>
    </div>
  );
};
