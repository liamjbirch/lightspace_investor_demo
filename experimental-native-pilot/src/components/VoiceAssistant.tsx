import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Mic, Volume2, HelpCircle, X } from 'lucide-react';
import { parseVoiceNavigation, getContextualHints } from '../services/voiceNavigationService';
import type { VoiceNavigationCommand } from '../services/voiceNavigationService';
import VoiceConfirmationModal from './VoiceConfirmationModal';

export default function VoiceAssistant() {
  const navigate = useNavigate();
  const location = useLocation();

  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [pendingCommand, setPendingCommand] = useState<VoiceNavigationCommand | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);

  const recognitionRef = useRef<any>(null);
  const feedbackTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    // Initialize speech recognition
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcriptPart = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcriptPart;
        } else {
          interimTranscript += transcriptPart;
        }
      }

      setTranscript(finalTranscript || interimTranscript);

      if (finalTranscript) {
        handleVoiceCommand(finalTranscript);
      }
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      if (event.error !== 'aborted' && event.error !== 'no-speech') {
        showFeedback(`❌ ${event.error}`, 3000);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      setTranscript('');
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {
          // Ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    // Update contextual hints when location changes
    setHints(getContextualHints(location.pathname));
  }, [location.pathname]);

  const handleVoiceCommand = (command: string) => {
    const result = parseVoiceNavigation(command, location.pathname);

    if (result.confidence < 0.5) {
      showFeedback('❓ Sorry, I didn\'t understand that. Try "Help" for commands.', 4000);
      return;
    }

    // Check if command requires context that isn't available (page-specific actions)
    if (result.contextRequired) {
      // Emit custom event for page-specific handlers to catch
      const event = new CustomEvent('voiceCommand', { detail: result });
      window.dispatchEvent(event);

      // Show feedback
      showFeedback(`🎤 Command received: ${result.action}...`, 2000);
      return;
    }

    // Check if command requires confirmation
    if (result.requiresConfirmation) {
      setPendingCommand(result);
      setShowConfirmation(true);
      showFeedback('🔔 Please confirm this action...', 2000);
      return;
    }

    // Execute non-confirmation commands immediately
    executeCommand(result);
  };

  const executeCommand = (result: VoiceNavigationCommand) => {
    switch (result.intent) {
      case 'navigate':
        if (result.target) {
          showFeedback(`✅ Navigating to ${result.target.replace('/', '')}...`, 2000);
          setTimeout(() => {
            navigate(result.target!);
          }, 500);
        }
        break;

      case 'help':
        setShowHelp(true);
        showFeedback('📚 Showing voice commands...', 2000);
        break;

      case 'close_modal':
        // Emit event for modals to close
        const closeEvent = new CustomEvent('voiceCloseModal');
        window.dispatchEvent(closeEvent);
        showFeedback('✅ Closing...', 1500);
        break;

      case 'refresh':
        // Refresh current page
        showFeedback('🔄 Refreshing...', 1500);
        window.location.reload();
        break;

      case 'reply_to_email':
        // Navigate to email with specific person filter
        showFeedback(`✅ Opening email to reply to ${result.entity}...`, 2000);
        setTimeout(() => {
          navigate('/email', { state: { replyTo: result.entity } });
        }, 500);
        break;

      case 'search_quote':
        // Navigate to dashboard with search filter
        showFeedback(`✅ Searching quotes for ${result.entity}...`, 2000);
        setTimeout(() => {
          navigate('/dashboard', { state: { searchQuery: result.entity } });
        }, 500);
        break;

      case 'create_quote_for':
        // Navigate to new quote with pre-filled customer
        showFeedback(`✅ Creating quote for ${result.entity}...`, 2000);
        setTimeout(() => {
          navigate('/new', { state: { customer: result.entity } });
        }, 500);
        break;

      case 'query':
        showFeedback('❓ Try saying "Go to..." or "Help" for commands', 3000);
        break;
    }
  };

  const handleConfirmAction = () => {
    if (pendingCommand) {
      executeCommand(pendingCommand);
      setShowConfirmation(false);
      setPendingCommand(null);
    }
  };

  const handleCancelAction = () => {
    showFeedback('❌ Action cancelled', 2000);
    setShowConfirmation(false);
    setPendingCommand(null);
  };

  const showFeedback = (message: string, duration: number) => {
    setFeedback(message);

    if (feedbackTimeoutRef.current) {
      clearTimeout(feedbackTimeoutRef.current);
    }

    feedbackTimeoutRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, duration);
  };

  const toggleListening = () => {
    if (!isSupported) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch (e) {
        console.error('Error stopping recognition:', e);
      }
      setIsListening(false);
    } else {
      try {
        recognitionRef.current?.start();
        setIsListening(true);
        showFeedback('🎤 Listening... Speak your command', 2000);
      } catch (error: any) {
        console.error('Failed to start recognition:', error);
        showFeedback('❌ Microphone access denied', 3000);
      }
    }
  };

  if (!isSupported) {
    return null; // Hide if not supported
  }

  return (
    <>
      {/* Voice Confirmation Modal */}
      {pendingCommand && (
        <VoiceConfirmationModal
          isOpen={showConfirmation}
          intent={pendingCommand.intent}
          entity={pendingCommand.entity}
          transcript={pendingCommand.transcript}
          onConfirm={handleConfirmAction}
          onCancel={handleCancelAction}
        />
      )}

      {/* Voice Button - Top Right Header Position */}
      <div className="fixed top-20 right-4 sm:right-6 lg:right-8 z-40">
        {/* Feedback Tooltip - Below button */}
        {feedback && (
          <div className="absolute top-full right-0 mt-2 animate-slide-up">
            <div className="backdrop-blur-3xl bg-white/95 dark:bg-gray-900/80 px-4 py-2.5 rounded-[16px] shadow-xl border border-black/5 dark:border-white/10 max-w-xs">
              <p className="text-[12px] font-semibold text-gray-900 dark:text-white tracking-tight">{feedback}</p>
            </div>
          </div>
        )}

        {/* Transcript Display - Below button */}
        {transcript && isListening && (
          <div className="absolute top-full right-0 mt-2 animate-slide-up">
            <div className="backdrop-blur-3xl bg-gradient-to-br from-blue-500/95 to-blue-600/95 px-4 py-2.5 rounded-[16px] shadow-xl border border-white/20 max-w-xs">
              <p className="text-[12px] font-semibold text-white tracking-tight">{transcript}</p>
            </div>
          </div>
        )}

        {/* Main Voice Button - Compact header style */}
        <button
          onClick={toggleListening}
          className={`
            group relative w-12 h-12 sm:w-14 sm:h-14 rounded-full transition-all duration-300 shadow-lg
            ${isListening
              ? 'bg-gradient-to-br from-red-500 to-red-600 scale-105 animate-pulse'
              : 'bg-white hover:bg-gray-50 border-2 border-gray-200 hover:border-gray-300'
            }
          `}
          title="Voice Commands"
        >
          {/* Ripple Effect when Listening */}
          {isListening && (
            <div className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-25" />
          )}

          {/* Icon */}
          <div className="relative flex items-center justify-center w-full h-full">
            {isListening ? (
              <Volume2 className="w-5 h-5 sm:w-6 sm:h-6 text-white" strokeWidth={2.5} />
            ) : (
              <Mic className="w-5 h-5 sm:w-6 sm:h-6 text-gray-700 group-hover:text-gray-900 group-hover:scale-110 transition-all" strokeWidth={2.5} />
            )}
          </div>

          {/* Glow Effect */}
          <div className={`
            absolute inset-0 rounded-full transition-opacity duration-300
            ${isListening ? 'opacity-100' : 'opacity-0'}
            bg-gradient-to-br from-red-500/30 to-red-600/30 blur-lg -z-10
          `} />
        </button>

        {/* Help Button - Small indicator */}
        <button
          onClick={() => setShowHelp(true)}
          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 shadow-md transition-all duration-300 flex items-center justify-center hover:scale-110"
          title="Voice Commands Help"
        >
          <HelpCircle className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
        </button>
      </div>

      {/* Help Modal - iOS 2025 Style */}
      {showHelp && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/20 backdrop-blur-3xl animate-fade-in" style={{ backdropFilter: 'blur(40px) saturate(180%)' }}>
          <div className="relative max-w-2xl w-full backdrop-blur-3xl bg-white/80 dark:bg-gray-900/80 rounded-[28px] shadow-2xl border border-white/20 dark:border-white/10 overflow-hidden animate-scale-in" style={{ backdropFilter: 'blur(60px) saturate(200%)' }}>
            {/* Header - iOS Style */}
            <div className="relative bg-gradient-to-br from-gray-50/50 to-white/50 dark:from-gray-800/50 dark:to-gray-900/50 backdrop-blur-2xl p-8 border-b border-black/5 dark:border-white/10">
              <button
                onClick={() => setShowHelp(false)}
                className="absolute top-6 right-6 w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center transition-all backdrop-blur-xl"
              >
                <X className="w-5 h-5 text-gray-700 dark:text-white" strokeWidth={2.5} />
              </button>

              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-[18px] bg-gradient-to-br from-blue-500 to-blue-600 shadow-lg flex items-center justify-center">
                  <Mic className="w-7 h-7 text-white" strokeWidth={2.5} />
                </div>
                <div>
                  <h2 className="text-[28px] font-bold tracking-tight text-gray-900 dark:text-white">Voice Commands</h2>
                  <p className="text-gray-600 dark:text-gray-400 text-[14px] font-medium">Control everything with your voice</p>
                </div>
              </div>
            </div>

            {/* Content - iOS Style Scrolling */}
            <div className="p-8 max-h-[60vh] overflow-y-auto">
              {/* Navigation Commands */}
              <div className="mb-8">
                <h3 className="text-[15px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4 px-1">Navigation</h3>
                <div className="space-y-2">
                  {[
                    { cmd: 'Go to dashboard', desc: 'Return to your command center' },
                    { cmd: 'Create new quote', desc: 'Start creating a quote with AI' },
                    { cmd: 'Show email', desc: 'Open your email assistant' },
                    { cmd: 'Open analytics', desc: 'View performance insights' },
                    { cmd: 'Show settings', desc: 'Access settings and catalog' }
                  ].map((item, i) => (
                    <div key={i} className="flex items-start gap-3 p-4 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-[18px] border border-black/5 dark:border-white/5 hover:border-blue-500/20 hover:bg-white/80 dark:hover:bg-gray-800/80 transition-all">
                      <div className="w-8 h-8 rounded-full bg-blue-500/10 dark:bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                        <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400" strokeWidth={2.5} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-semibold text-gray-900 dark:text-white tracking-tight">{item.cmd}</p>
                        <p className="text-[13px] text-gray-600 dark:text-gray-400 mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Smart Actions */}
              <div className="mb-8">
                <h3 className="text-[15px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4 px-1">Smart Actions</h3>
                <div className="space-y-2">
                  {[
                    { cmd: 'Reply to Sarah Chen', desc: 'Draft a reply to a specific person', badge: 'New' },
                    { cmd: 'Find quote for ACME Corp', desc: 'Search quotes by company name', badge: 'New' },
                    { cmd: 'Create quote for TechCorp', desc: 'Start a new quote for a customer', badge: 'New' }
                  ].map((item, i) => (
                    <div key={i} className="flex items-start gap-3 p-4 bg-gradient-to-br from-purple-500/10 to-pink-500/10 dark:from-purple-500/20 dark:to-pink-500/20 backdrop-blur-xl rounded-[18px] border border-purple-500/20 dark:border-purple-400/20 hover:border-purple-500/40 transition-all">
                      <div className="w-8 h-8 rounded-full bg-purple-500/20 dark:bg-purple-500/30 flex items-center justify-center flex-shrink-0">
                        <Mic className="w-4 h-4 text-purple-600 dark:text-purple-400" strokeWidth={2.5} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="text-[15px] font-semibold text-gray-900 dark:text-white tracking-tight">{item.cmd}</p>
                          {item.badge && (
                            <span className="px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-400 bg-purple-100 dark:bg-purple-500/20 rounded-full">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-gray-600 dark:text-gray-400">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Contextual Hints */}
              {hints.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-[15px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4 px-1">Try These Now</h3>
                  <div className="space-y-2">
                    {hints.map((hint, i) => (
                      <div key={i} className="flex items-center gap-3 text-[13px] p-3 bg-blue-500/5 dark:bg-blue-500/10 backdrop-blur-xl rounded-[14px] border border-blue-500/10 dark:border-blue-400/10">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 flex-shrink-0" />
                        <span className="text-gray-700 dark:text-gray-300 font-medium">{hint}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tips - iOS Card Style */}
              <div className="bg-gradient-to-br from-blue-500 to-blue-600 p-6 rounded-[20px] shadow-lg">
                <h3 className="text-[17px] font-bold mb-3 text-white flex items-center gap-2">
                  <span>💡</span>
                  <span>Pro Tips</span>
                </h3>
                <ul className="space-y-2.5 text-[14px] text-white/90">
                  <li className="flex items-start gap-2">
                    <span className="text-white/60 mt-0.5">•</span>
                    <span>Speak naturally - the AI understands context</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-white/60 mt-0.5">•</span>
                    <span>Commands execute immediately for faster workflow</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-white/60 mt-0.5">•</span>
                    <span>Click the voice button or say "Help" anytime</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-white/60 mt-0.5">•</span>
                    <span>Commands work from anywhere in the app</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
