import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, X, Save, Tag, Sparkles } from 'lucide-react';
import { interactionLogger } from '../services/interactionLogger';

interface CustomLabel {
  id: string;
  name: string;
  color: string;
  instructions: string;
}

const PRESET_COLORS = [
  { name: 'Blue', value: 'bg-blue-100 text-blue-700 border-blue-200' },
  { name: 'Green', value: 'bg-green-100 text-green-700 border-green-200' },
  { name: 'Yellow', value: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  { name: 'Red', value: 'bg-red-100 text-red-700 border-red-200' },
  { name: 'Purple', value: 'bg-purple-100 text-purple-700 border-purple-200' },
  { name: 'Pink', value: 'bg-pink-100 text-pink-700 border-pink-200' },
  { name: 'Indigo', value: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
  { name: 'Orange', value: 'bg-orange-100 text-orange-700 border-orange-200' },
];

export default function EmailInboxConfig() {
  const navigate = useNavigate();

  // Quote Detection Settings
  const [quoteRules, setQuoteRules] = useState<string[]>([]);
  const [quoteNaturalLanguage, setQuoteNaturalLanguage] = useState('');
  const [newQuoteRule, setNewQuoteRule] = useState('');

  // Reply Detection Settings
  const [replyInstructions, setReplyInstructions] = useState('');

  // Custom Labels
  const [customLabels, setCustomLabels] = useState<CustomLabel[]>([]);
  const [showNewLabelForm, setShowNewLabelForm] = useState(false);
  const [newLabel, setNewLabel] = useState({
    name: '',
    color: PRESET_COLORS[0].value,
    instructions: ''
  });

  // Load settings from localStorage
  useEffect(() => {
    const savedQuoteRules = localStorage.getItem('quoteDetectionRules');
    if (savedQuoteRules) {
      try {
        setQuoteRules(JSON.parse(savedQuoteRules));
      } catch (e) {
        console.error('Error loading quote rules:', e);
      }
    }

    const savedQuoteNL = localStorage.getItem('quoteDetectionNaturalLanguage');
    if (savedQuoteNL) {
      setQuoteNaturalLanguage(savedQuoteNL);
    }

    const savedReplyInstructions = localStorage.getItem('replyDetectionInstructions');
    if (savedReplyInstructions) {
      setReplyInstructions(savedReplyInstructions);
    }

    const savedCustomLabels = localStorage.getItem('customEmailLabels');
    if (savedCustomLabels) {
      try {
        setCustomLabels(JSON.parse(savedCustomLabels));
      } catch (e) {
        console.error('Error loading custom labels:', e);
      }
    }
  }, []);

  const handleAddQuoteRule = () => {
    if (newQuoteRule.trim()) {
      const updatedRules = [...quoteRules, newQuoteRule.trim()];
      setQuoteRules(updatedRules);
      localStorage.setItem('quoteDetectionRules', JSON.stringify(updatedRules));
      setNewQuoteRule('');
    }
  };

  const handleRemoveQuoteRule = (index: number) => {
    const updatedRules = quoteRules.filter((_, i) => i !== index);
    setQuoteRules(updatedRules);
    localStorage.setItem('quoteDetectionRules', JSON.stringify(updatedRules));
  };

  const handleSaveQuoteNaturalLanguage = () => {
    localStorage.setItem('quoteDetectionNaturalLanguage', quoteNaturalLanguage);
    // Log config update
    interactionLogger.logConfigUpdate('quoteDetectionNaturalLanguage', quoteNaturalLanguage);
  };

  const handleSaveReplyInstructions = () => {
    localStorage.setItem('replyDetectionInstructions', replyInstructions);
    // Log config update
    interactionLogger.logConfigUpdate('replyDetectionInstructions', replyInstructions);

    // Show success message
    alert('✅ Reply instructions saved! These will be automatically applied when you create new email replies.');
  };

  const handleAddCustomLabel = () => {
    if (newLabel.name.trim() && newLabel.instructions.trim()) {
      const label: CustomLabel = {
        id: Date.now().toString(),
        name: newLabel.name.trim(),
        color: newLabel.color,
        instructions: newLabel.instructions.trim()
      };

      const updatedLabels = [...customLabels, label];
      setCustomLabels(updatedLabels);
      localStorage.setItem('customEmailLabels', JSON.stringify(updatedLabels));

      // Log label creation interaction
      interactionLogger.logLabelCreated(
        label.name,
        label.color,
        label.instructions
      );

      // Reset form
      setNewLabel({
        name: '',
        color: PRESET_COLORS[0].value,
        instructions: ''
      });
      setShowNewLabelForm(false);
    }
  };

  const handleRemoveCustomLabel = (id: string) => {
    const updatedLabels = customLabels.filter(l => l.id !== id);
    setCustomLabels(updatedLabels);
    localStorage.setItem('customEmailLabels', JSON.stringify(updatedLabels));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate('/email')}
            className="inline-flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Inbox
          </button>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Sales Assistant Configuration</h1>
          <p className="text-gray-600">Configure how your inbox categorizes and filters emails</p>
        </div>

        {/* Quote Detection Section */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Quote Detection</h2>
              <p className="text-sm text-gray-600">Define rules to identify quote requests</p>
            </div>
          </div>

          {/* Keyword Rules */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-900 mb-3">
              Keyword Rules
            </label>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={newQuoteRule}
                onChange={(e) => setNewQuoteRule(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleAddQuoteRule()}
                placeholder="e.g., 'pricing information', 'quote needed'"
                className="flex-1 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <button
                onClick={handleAddQuoteRule}
                className="px-4 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {quoteRules.map((rule, index) => (
                <div
                  key={index}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-sm border border-blue-200"
                >
                  <span>{rule}</span>
                  <button
                    onClick={() => handleRemoveQuoteRule(index)}
                    className="hover:bg-blue-100 rounded p-0.5 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Natural Language Instructions */}
          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-3">
              Natural Language Instructions
            </label>
            <textarea
              value={quoteNaturalLanguage}
              onChange={(e) => setQuoteNaturalLanguage(e.target.value)}
              placeholder="Describe in plain English what types of emails should be marked as quote requests..."
              rows={4}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            />
            <button
              onClick={handleSaveQuoteNaturalLanguage}
              className="mt-3 px-4 py-2 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              Save Instructions
            </button>
          </div>
        </section>

        {/* Reply Detection Section */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-green-600" strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Reply Needed Detection</h2>
              <p className="text-sm text-gray-600">Define which emails require a response</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-3">
              Reply Style & Guidelines (Applied to ALL Replies)
            </label>
            <p className="text-sm text-gray-600 mb-3">
              ✨ These instructions will be automatically applied when you create email replies using AI.
            </p>
            <textarea
              value={replyInstructions}
              onChange={(e) => setReplyInstructions(e.target.value)}
              placeholder="Examples:
• Always be professional and friendly
• Include a clear call-to-action
• Keep replies concise (under 150 words)
• Mention our product benefits naturally
• Always sign off with company tagline
• Use enthusiastic but professional tone"
              rows={6}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none font-mono"
            />
            <div className="mt-3 flex items-center gap-3">
              <button
                onClick={handleSaveReplyInstructions}
                className="px-4 py-2 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                Save Instructions
              </button>
              <p className="text-xs text-gray-500 italic">
                💡 These guidelines are applied automatically to every reply you create
              </p>
            </div>
          </div>
        </section>

        {/* Custom Labels Section */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center">
                <Tag className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">Custom Labels</h2>
                <p className="text-sm text-gray-600">Create custom filters for your inbox</p>
              </div>
            </div>
            {!showNewLabelForm && (
              <button
                onClick={() => setShowNewLabelForm(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                New Label
              </button>
            )}
          </div>

          {/* New Label Form */}
          {showNewLabelForm && (
            <div className="mb-6 p-4 bg-gray-50 rounded-xl border border-gray-200">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">
                    Label Name
                  </label>
                  <input
                    type="text"
                    value={newLabel.name}
                    onChange={(e) => setNewLabel({ ...newLabel, name: e.target.value })}
                    placeholder="e.g., 'Hot Leads', 'Follow Up'"
                    className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">
                    Color
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_COLORS.map((color) => (
                      <button
                        key={color.value}
                        onClick={() => setNewLabel({ ...newLabel, color: color.value })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${color.value} ${
                          newLabel.color === color.value
                            ? 'ring-2 ring-blue-500 ring-offset-2'
                            : 'opacity-60 hover:opacity-100'
                        }`}
                      >
                        {color.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">
                    Filter Instructions
                  </label>
                  <textarea
                    value={newLabel.instructions}
                    onChange={(e) => setNewLabel({ ...newLabel, instructions: e.target.value })}
                    placeholder="Describe which emails should have this label..."
                    rows={3}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleAddCustomLabel}
                    disabled={!newLabel.name.trim() || !newLabel.instructions.trim()}
                    className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Create Label
                  </button>
                  <button
                    onClick={() => {
                      setShowNewLabelForm(false);
                      setNewLabel({
                        name: '',
                        color: PRESET_COLORS[0].value,
                        instructions: ''
                      });
                    }}
                    className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Existing Custom Labels */}
          <div className="space-y-3">
            {customLabels.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-8">
                No custom labels yet. Create one to get started!
              </p>
            ) : (
              customLabels.map((label) => (
                <div
                  key={label.id}
                  className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex items-start justify-between gap-4"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className={`px-3 py-1 rounded-lg text-xs font-semibold border ${label.color}`}>
                        {label.name}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600">{label.instructions}</p>
                  </div>
                  <button
                    onClick={() => handleRemoveCustomLabel(label.id)}
                    className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4 text-gray-500" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
