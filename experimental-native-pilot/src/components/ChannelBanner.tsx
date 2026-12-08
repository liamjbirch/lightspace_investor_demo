import { useState } from 'react';
import { Phone, MessageSquare, MessageCircle, Sparkles, X, HelpCircle } from 'lucide-react';

interface ChannelBannerProps {
  onShowHelp: () => void;
}

export default function ChannelBanner({ onShowHelp }: ChannelBannerProps) {
  const [isDismissed, setIsDismissed] = useState(() => {
    return localStorage.getItem('channelBannerDismissed') === 'true';
  });

  const handleDismiss = () => {
    localStorage.setItem('channelBannerDismissed', 'true');
    setIsDismissed(true);
  };

  if (isDismissed) {
    // Show minimal floating button instead
    return (
      <button
        onClick={onShowHelp}
        className="fixed bottom-6 right-6 z-50 p-4 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-full hover:scale-110 active:scale-95 transition-all duration-300 animate-float"
        aria-label="Show multi-channel help"
      >
        <HelpCircle className="w-6 h-6" />
      </button>
    );
  }

  return (
    <div className="relative overflow-hidden">
      {/* Animated Background */}
      <div className="absolute inset-0 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 opacity-10 animate-meshMove" />

      <div className="card p-6 mb-6 relative">
        {/* Close Button */}
        <button
          onClick={handleDismiss}
          className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-lg transition-colors"
          aria-label="Dismiss banner"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>

        <div className="flex items-start gap-6">
          {/* Icon */}
          <div className="flex-shrink-0">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl blur-lg opacity-50 animate-pulse" />
              <div className="relative p-4 bg-gradient-to-br from-blue-500 to-purple-500 rounded-2xl text-white">
                <Sparkles className="w-8 h-8" />
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-full text-xs font-bold uppercase tracking-wide">
                <Sparkles className="w-3 h-3" />
                New Feature
              </span>
            </div>

            <h3 className="text-2xl font-bold text-gray-900 mb-2">
              Create Quotes from Anywhere
            </h3>

            <p className="text-gray-600 mb-4 max-w-2xl">
              Your AI assistant is now available via phone, SMS, and Slack. Create quotes hands-free, on-the-go, or collaborate with your team.
            </p>

            {/* Channel Pills */}
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 rounded-full border border-blue-200">
                <Phone className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-semibold text-blue-700">Call +1 (555) 123-4567</span>
              </div>

              <div className="flex items-center gap-2 px-4 py-2 bg-green-50 rounded-full border border-green-200">
                <MessageSquare className="w-4 h-4 text-green-600" />
                <span className="text-sm font-semibold text-green-700">Text +1 (555) 123-4567</span>
              </div>

              <div className="flex items-center gap-2 px-4 py-2 bg-purple-50 rounded-full border border-purple-200">
                <MessageCircle className="w-4 h-4 text-purple-600" />
                <span className="text-sm font-semibold text-purple-700">Use /quote in Slack</span>
              </div>
            </div>

            {/* CTA */}
            <button
              onClick={onShowHelp}
              className="btn-primary flex items-center gap-2"
            >
              <HelpCircle className="w-5 h-5" />
              See How It Works
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
