import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import EmailSettings from '../components/EmailSettings';
import EmailInbox from '../components/EmailInbox';

export default function EmailAssistant() {
  const [showSettings, setShowSettings] = useState(false);

  // If settings view is active, render settings page
  if (showSettings) {
    return (
      <div className="min-h-screen bg-white">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="mb-6">
            <button
              onClick={() => setShowSettings(false)}
              className="flex items-center gap-2 text-sm font-medium text-gray-700 hover:text-gray-900 mb-4 transition-all"
            >
              <ArrowRight className="w-4 h-4 rotate-180" strokeWidth={2} />
              Back to Inbox
            </button>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-900 mb-2">
              Email Settings
            </h1>
            <p className="text-base sm:text-lg text-gray-600">
              Connect your email accounts and configure smart labeling
            </p>
          </div>

          <EmailSettings />
        </div>
      </div>
    );
  }

  return (
    <EmailInbox />
  );
}
