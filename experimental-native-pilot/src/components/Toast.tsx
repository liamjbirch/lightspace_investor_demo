import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { useEffect } from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastProps {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
  onClose: (id: string) => void;
}

export function Toast({ id, message, type, duration = 5000, onClose }: ToastProps) {
  useEffect(() => {
    if (duration > 0) {
      const timer = setTimeout(() => {
        onClose(id);
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [id, duration, onClose]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-5 h-5 text-green-600" strokeWidth={2.5} />;
      case 'error':
        return <AlertCircle className="w-5 h-5 text-red-600" strokeWidth={2.5} />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-amber-600" strokeWidth={2.5} />;
      case 'info':
        return <Info className="w-5 h-5 text-blue-600" strokeWidth={2.5} />;
    }
  };

  const getColorClasses = () => {
    switch (type) {
      case 'success':
        return 'border-green-200/50 bg-green-50/90';
      case 'error':
        return 'border-red-200/50 bg-red-50/90';
      case 'warning':
        return 'border-amber-200/50 bg-amber-50/90';
      case 'info':
        return 'border-blue-200/50 bg-blue-50/90';
    }
  };

  return (
    <div
      className={`
        flex items-start gap-3 p-4 rounded-2xl border shadow-lg backdrop-blur-2xl
        ${getColorClasses()}
        animate-slide-in-right
        transition-all duration-300 ease-out
        hover:scale-[1.02] hover:shadow-xl
      `}
      style={{
        minWidth: '320px',
        maxWidth: '420px',
        willChange: 'transform, opacity',
      }}
    >
      {/* Icon */}
      <div className="flex-shrink-0 mt-0.5">
        {getIcon()}
      </div>

      {/* Message */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 leading-relaxed">
          {message}
        </p>
      </div>

      {/* Close Button */}
      <button
        onClick={() => onClose(id)}
        className="flex-shrink-0 p-1 rounded-lg hover:bg-white/50 transition-colors"
        aria-label="Close notification"
      >
        <X className="w-4 h-4 text-gray-600" strokeWidth={2} />
      </button>
    </div>
  );
}
