import { useState, useEffect } from 'react';
import { X, Phone, MessageSquare, MessageCircle, Sparkles, ChevronRight, Check } from 'lucide-react';

interface OnboardingStep {
  id: string;
  icon: any;
  title: string;
  description: string;
  example: string;
  color: string;
  bgColor: string;
  gradient: string;
}

const steps: OnboardingStep[] = [
  {
    id: 'phone',
    icon: Phone,
    title: 'Call Your AI Assistant',
    description: 'Create quotes hands-free while driving or in meetings. Just call and speak naturally.',
    example: 'Call: +1 (555) 123-4567\n"Create a quote for Acme Corp with 10 laptops"',
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    gradient: 'from-blue-500 to-blue-600',
  },
  {
    id: 'sms',
    icon: MessageSquare,
    title: 'Text Quick Commands',
    description: 'Send SMS for fast updates and status checks. Get instant responses with smart formatting.',
    example: 'Text: +1 (555) 123-4567\n"STATUS: Q-12345"\n\nor\n\n"CREATE QUOTE: Acme, 5x LAP-001"',
    color: 'text-green-600',
    bgColor: 'bg-green-50',
    gradient: 'from-green-500 to-green-600',
  },
  {
    id: 'slack',
    icon: MessageCircle,
    title: 'Use Slack Commands',
    description: 'Collaborate with your team using slash commands or chat with @DocuScout bot.',
    example: '/quote create customer: Acme\n\nor\n\n@DocuScout what\'s the status of Q-12345?',
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
    gradient: 'from-purple-500 to-purple-600',
  },
];

export default function MultiChannelOnboarding() {
  const [isOpen, setIsOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  // Check if user has seen onboarding
  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem('hasSeenMultiChannelOnboarding');
    if (!hasSeenOnboarding) {
      // Show after a short delay for better UX
      setTimeout(() => setIsOpen(true), 1000);
    }
  }, []);

  const handleNext = () => {
    setCompletedSteps(new Set([...completedSteps, currentStep]));
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handleSkip = () => {
    localStorage.setItem('hasSeenMultiChannelOnboarding', 'true');
    setIsOpen(false);
  };

  const handleComplete = () => {
    localStorage.setItem('hasSeenMultiChannelOnboarding', 'true');
    setIsOpen(false);
  };

  const handleStepClick = (index: number) => {
    setCurrentStep(index);
  };

  if (!isOpen) return null;

  const step = steps[currentStep];
  const Icon = step.icon;
  const progress = ((currentStep + 1) / steps.length) * 100;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
      <div className="card w-full max-w-4xl max-h-[90vh] overflow-hidden animate-slideUp">
        {/* Close Button */}
        <button
          onClick={handleSkip}
          className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-lg transition-colors z-10"
          aria-label="Close"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>

        {/* Progress Bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gray-200">
          <div
            className={`h-full bg-gradient-to-r ${step.gradient} transition-all duration-500`}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="p-8 pt-12">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-full text-sm font-semibold mb-4 animate-float">
              <Sparkles className="w-4 h-4" />
              New Feature
            </div>
            <h2 className="text-4xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 bg-clip-text text-transparent mb-3">
              Create Quotes Anywhere, Anytime
            </h2>
            <p className="text-lg text-gray-600">
              Your AI assistant is now available via phone, SMS, and Slack
            </p>
          </div>

          {/* Step Indicators */}
          <div className="flex items-center justify-center gap-4 mb-8">
            {steps.map((s, index) => {
              const StepIcon = s.icon;
              const isActive = index === currentStep;
              const isCompleted = completedSteps.has(index);

              return (
                <button
                  key={s.id}
                  onClick={() => handleStepClick(index)}
                  className={`
                    relative flex items-center justify-center w-16 h-16 rounded-2xl
                    transition-all duration-300
                    ${isActive
                      ? `bg-gradient-to-br ${s.gradient} text-white scale-110`
                      : isCompleted
                      ? 'bg-green-100 text-green-600'
                      : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                    }
                  `}
                >
                  {isCompleted ? (
                    <Check className="w-6 h-6" />
                  ) : (
                    <StepIcon className="w-6 h-6" />
                  )}
                  {isActive && (
                    <span className="absolute inset-0 rounded-2xl bg-current animate-ping opacity-25" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Content */}
          <div className="grid md:grid-cols-2 gap-8 mb-8">
            {/* Left: Description */}
            <div>
              <div className={`inline-flex items-center gap-2 px-3 py-1.5 ${step.bgColor} rounded-full mb-4`}>
                <Icon className={`w-4 h-4 ${step.color}`} />
                <span className={`text-sm font-semibold ${step.color}`}>
                  Channel {currentStep + 1} of {steps.length}
                </span>
              </div>

              <h3 className="text-3xl font-bold text-gray-900 mb-4">
                {step.title}
              </h3>

              <p className="text-lg text-gray-600 mb-6 leading-relaxed">
                {step.description}
              </p>

              {/* Benefits */}
              <div className="space-y-3">
                {currentStep === 0 && (
                  <>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-blue-600" />
                      </div>
                      <p className="text-gray-700">Hands-free quote creation</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-blue-600" />
                      </div>
                      <p className="text-gray-700">Natural speech recognition</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-blue-600" />
                      </div>
                      <p className="text-gray-700">Perfect for calls and meetings</p>
                    </div>
                  </>
                )}
                {currentStep === 1 && (
                  <>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-green-600" />
                      </div>
                      <p className="text-gray-700">Quick status updates</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-green-600" />
                      </div>
                      <p className="text-gray-700">Works on any phone</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-green-600" />
                      </div>
                      <p className="text-gray-700">Emoji-rich, easy to read</p>
                    </div>
                  </>
                )}
                {currentStep === 2 && (
                  <>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-purple-600" />
                      </div>
                      <p className="text-gray-700">Team collaboration built-in</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-purple-600" />
                      </div>
                      <p className="text-gray-700">Rich formatting and buttons</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-4 h-4 text-purple-600" />
                      </div>
                      <p className="text-gray-700">Notifications to your workspace</p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Right: Example */}
            <div>
              <div className="relative">
                <div className="absolute -inset-1 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-3xl blur opacity-20 animate-pulse" />
                <div className="relative bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-3xl p-6 border border-gray-700/50">
                  {/* Terminal Header */}
                  <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-700">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-red-500" />
                      <div className="w-3 h-3 rounded-full bg-yellow-500" />
                      <div className="w-3 h-3 rounded-full bg-green-500" />
                    </div>
                    <span className="text-xs font-mono text-gray-400 uppercase tracking-wide ml-2">
                      Example
                    </span>
                  </div>

                  {/* Example Content */}
                  <div className="font-mono text-sm leading-relaxed">
                    <pre className="text-green-400 whitespace-pre-wrap">
                      {step.example}
                    </pre>
                  </div>

                  {/* Animated Cursor */}
                  <div className="inline-block w-2 h-4 bg-green-400 animate-pulse ml-1 mt-2" />
                </div>
              </div>

              {/* Quick Tip */}
              <div className={`mt-6 p-4 ${step.bgColor} rounded-2xl border border-current border-opacity-20`}>
                <p className={`text-sm font-semibold ${step.color} flex items-start gap-2`}>
                  <Sparkles className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    {currentStep === 0 && 'Tip: Speak clearly and naturally. The AI understands context!'}
                    {currentStep === 1 && 'Tip: Text "HELP" anytime to see all available commands.'}
                    {currentStep === 2 && 'Tip: Use /quotehelp in Slack to see all slash commands.'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-6 border-t border-gray-200">
            <button
              onClick={handleSkip}
              className="px-6 py-3 text-gray-600 hover:text-gray-900 font-semibold transition-colors"
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-3">
              {currentStep > 0 && (
                <button
                  onClick={() => setCurrentStep(currentStep - 1)}
                  className="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-all duration-300"
                >
                  Back
                </button>
              )}

              <button
                onClick={handleNext}
                className={`
                  px-8 py-3 bg-gradient-to-r ${step.gradient} text-white font-semibold rounded-xl
                  hover:scale-105 active:scale-95
                  transition-all duration-300
                  flex items-center gap-2
                `}
              >
                {currentStep === steps.length - 1 ? (
                  <>
                    <Check className="w-5 h-5" />
                    Get Started
                  </>
                ) : (
                  <>
                    Next
                    <ChevronRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
