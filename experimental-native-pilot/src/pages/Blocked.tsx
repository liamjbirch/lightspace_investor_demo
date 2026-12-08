import { useEffect, useState } from 'react';
import { Globe, Shield, MapPin } from 'lucide-react';

export default function Blocked() {
  const [country, setCountry] = useState<string>('');

  useEffect(() => {
    // Get country from URL params
    const params = new URLSearchParams(window.location.search);
    setCountry(params.get('country') || 'your region');
  }, []);

  const countryNames: Record<string, string> = {
    US: 'United States',
    GB: 'United Kingdom',
    NL: 'Netherlands',
    MX: 'Mexico',
    CA: 'Canada',
  };

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-6">
      {/* Animated gradient background */}
      <div className="gradient-mesh" />

      {/* Content */}
      <div className="relative z-10 max-w-2xl w-full">
        <div className="backdrop-blur-2xl bg-white/95 rounded-[32px] border border-gray-200/50 p-8 sm:p-12">
          {/* Icon */}
          <div className="flex justify-center mb-8">
            <div className="relative">
              <div className="w-24 h-24 rounded-[24px] bg-gradient-to-br from-gray-900 to-gray-700 flex items-center justify-center">
                <Shield className="w-12 h-12 text-white" strokeWidth={2} />
              </div>
              <div className="absolute -bottom-2 -right-2 w-10 h-10 rounded-full bg-red-500 flex items-center justify-center border-4 border-white">
                <MapPin className="w-5 h-5 text-white" strokeWidth={2.5} />
              </div>
            </div>
          </div>

          {/* Title */}
          <h1 className="text-[32px] sm:text-[40px] leading-[1.05] font-semibold tracking-tighter text-gray-900 mb-4 text-center">
            Access Restricted
          </h1>

          {/* Message */}
          <div className="space-y-4 mb-8">
            <p className="text-[17px] sm:text-[19px] text-gray-600 text-center leading-relaxed">
              DocuScout QuoteOS is currently available only in select regions.
            </p>

            {/* Current Location */}
            <div className="backdrop-blur-xl bg-gray-50 rounded-2xl p-6 border border-gray-200/50">
              <div className="flex items-center gap-3 mb-3">
                <Globe className="w-5 h-5 text-gray-700" strokeWidth={2} />
                <h3 className="text-[15px] font-semibold text-gray-900">Your Location</h3>
              </div>
              <p className="text-[15px] text-gray-700">
                Detected region: <span className="font-semibold">{country}</span>
              </p>
            </div>

            {/* Available Regions */}
            <div className="backdrop-blur-xl bg-blue-50 rounded-2xl p-6 border border-blue-200/50">
              <div className="flex items-center gap-3 mb-3">
                <MapPin className="w-5 h-5 text-blue-700" strokeWidth={2} />
                <h3 className="text-[15px] font-semibold text-blue-900">Available Regions</h3>
              </div>
              <ul className="space-y-2">
                {Object.entries(countryNames).map(([code, name]) => (
                  <li key={code} className="flex items-center gap-2 text-[14px] text-blue-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 flex-shrink-0" />
                    <span>{name} ({code})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Info */}
          <div className="text-center">
            <p className="text-[14px] text-gray-500 mb-4">
              We're working on expanding to more regions. Check back soon!
            </p>

            {/* Contact */}
            <a
              href="mailto:support@docuscout.com"
              className="inline-flex items-center gap-2 px-6 py-3 bg-gray-900 text-white text-[15px] font-semibold rounded-full hover:bg-gray-800 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]-900/20"
            >
              Contact Support
            </a>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center">
          <p className="text-[13px] text-gray-500">
            © 2024 DocuScout QuoteOS. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
