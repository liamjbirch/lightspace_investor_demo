import { CheckCircle, X, Mail, Search, Zap } from 'lucide-react';

interface VoiceConfirmationModalProps {
  isOpen: boolean;
  intent: string;
  entity?: string;
  transcript: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function VoiceConfirmationModal({
  isOpen,
  intent,
  entity,
  transcript,
  onConfirm,
  onCancel
}: VoiceConfirmationModalProps) {
  if (!isOpen) return null;

  // Get action details based on intent
  const getActionDetails = () => {
    switch (intent) {
      case 'reply_to_email':
        return {
          icon: Mail,
          title: 'Reply to Email',
          description: `Draft a reply to ${entity}`,
          color: 'from-blue-500 to-blue-600',
          bgColor: 'bg-blue-50',
          borderColor: 'border-blue-200/50'
        };
      case 'search_quote':
        return {
          icon: Search,
          title: 'Search Quote',
          description: `Find quotes for ${entity}`,
          color: 'from-purple-500 to-purple-600',
          bgColor: 'bg-purple-50',
          borderColor: 'border-purple-200/50'
        };
      case 'create_quote_for':
        return {
          icon: Zap,
          title: 'Create Quote',
          description: `Start new quote for ${entity}`,
          color: 'from-green-500 to-green-600',
          bgColor: 'bg-green-50',
          borderColor: 'border-green-200/50'
        };
      default:
        return {
          icon: CheckCircle,
          title: 'Confirm Action',
          description: entity || 'Proceed with this action?',
          color: 'from-gray-500 to-gray-600',
          bgColor: 'bg-gray-50',
          borderColor: 'border-gray-200/50'
        };
    }
  };

  const details = getActionDetails();
  const Icon = details.icon;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-in fade-in duration-300">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-gray-900/60 backdrop-blur-md"
        onClick={onCancel}
      />

      {/* Modal */}
      <div className="relative max-w-lg w-full backdrop-blur-2xl bg-white/95 rounded-3xl border border-gray-200/50 overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-500">
        {/* Close Button */}
        <button
          onClick={onCancel}
          className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-all duration-300 z-10"
        >
          <X className="w-4 h-4 text-gray-700" strokeWidth={2} />
        </button>

        {/* Header with Icon */}
        <div className={`relative bg-gradient-to-br ${details.color} p-8 text-white`}>
          <div className="flex items-center gap-4 mb-3">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-xl flex items-center justify-center">
              <Icon className="w-7 h-7" strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight">{details.title}</h2>
              <p className="text-white/80 text-[13px] mt-0.5">Confirm this action</p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-8">
          {/* Action Description */}
          <div className={`${details.bgColor} ${details.borderColor} border rounded-2xl p-6 mb-6`}>
            <p className="text-[15px] font-semibold text-gray-900 mb-2">
              {details.description}
            </p>
            {entity && (
              <div className="flex items-center gap-2 mt-3">
                <div className="w-8 h-8 rounded-full bg-white border-2 border-gray-200 flex items-center justify-center">
                  <span className="text-[13px] font-semibold text-gray-700">
                    {entity[0].toUpperCase()}
                  </span>
                </div>
                <span className="text-[14px] font-medium text-gray-700">{entity}</span>
              </div>
            )}
          </div>

          {/* Voice Transcript */}
          <div className="bg-gray-50 rounded-2xl p-4 mb-6 border border-gray-200/50">
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-2">
              You said:
            </p>
            <p className="text-[14px] text-gray-900 italic">"{transcript}"</p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            {/* Cancel */}
            <button
              onClick={onCancel}
              className="flex-1 px-6 py-3.5 rounded-2xl text-[14px] font-semibold tracking-tight transition-all duration-300 bg-gray-100 text-gray-900 hover:bg-gray-200"
            >
              Cancel
            </button>

            {/* Confirm */}
            <button
              onClick={onConfirm}
              className={`flex-1 px-6 py-3.5 rounded-2xl text-[14px] font-semibold tracking-tight transition-all duration-300 bg-gradient-to-br ${details.color} text-white hover:scale-105`}
            >
              Confirm
            </button>
          </div>

          {/* Pro Tip */}
          <div className="mt-6 flex items-start gap-3 text-[12px] text-gray-600 bg-gray-50/50 rounded-xl p-3">
            <span className="text-[16px]">💡</span>
            <p>
              <span className="font-semibold">Pro Tip:</span> Voice commands execute actions directly for a faster workflow.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
