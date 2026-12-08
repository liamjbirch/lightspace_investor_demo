import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit2, X, Save } from 'lucide-react';
import {
  getCustomerTiers,
  createCustomerTier,
  updateCustomerTier,
  deleteCustomerTier,
  type CustomerTier,
} from '../services/customerTiersApiService';

type Props = {
  onClose: () => void;
  onContinue?: () => void;
  continueLabel?: string;
};

export default function CustomerTiersModal({
  onClose,
  onContinue,
  continueLabel = 'Continue',
}: Props) {
  const [tiers, setTiers] = useState<CustomerTier[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    description: '',
    discountPercent: '',
    active: true,
  });

  const loadTiers = async () => {
    setLoading(true);

    try {
      const res = await getCustomerTiers();

      if (res?.success && Array.isArray(res.data)) {
        setTiers(res.data);
      } else {
        setTiers([]);
      }
    } catch (error) {
      console.error('Error loading customer tiers:', error);
      setTiers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTiers();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: '',
      description: '',
      discountPercent: '',
      active: true,
    });
  };

  const handleEdit = (tier: CustomerTier) => {
    setEditingId(tier.id);
    setForm({
      name: tier.name || '',
      description: tier.description || '',
      discountPercent: String(tier.discountPercent ?? 0),
      active: tier.active !== false,
    });
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      alert('Customer tier name is required');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        discountPercent: Number(form.discountPercent || 0),
        active: form.active,
      };

      const res = editingId
        ? await updateCustomerTier(editingId, payload)
        : await createCustomerTier(payload);

      if (!res?.success) {
        alert(res?.error || 'Could not save customer tier');
        return;
      }

      resetForm();
      await loadTiers();
    } catch (error) {
      console.error('Error saving customer tier:', error);
      alert('Could not save customer tier');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tier: CustomerTier) => {
    if (!confirm(`Delete customer tier "${tier.name}"?`)) return;

    try {
      const res = await deleteCustomerTier(tier.id);

      if (!res?.success) {
        alert(res?.error || 'Could not delete customer tier');
        return;
      }

      await loadTiers();
    } catch (error) {
      console.error('Error deleting customer tier:', error);
      alert('Could not delete customer tier');
    }
  };

  const activeTiersCount = tiers.filter((tier) => tier.active).length;

  return (
    <div className="fixed inset-0 bg-black/20 backdrop-blur-3xl flex items-center justify-center p-4 sm:p-6 z-50 animate-fade-in">
      <div className="backdrop-blur-3xl bg-white/95 rounded-[28px] shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-white/20 animate-scale-in">
        <div className="p-6 border-b border-gray-200/50 flex items-center justify-between">
          <div>
            <h2 className="text-[20px] font-semibold text-gray-900">
              Customer Tiers
            </h2>
            <p className="text-[13px] text-gray-600 mt-1">
              Create customer tiers before using customer-tier business rules.
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-all"
          >
            <X className="w-5 h-5 text-gray-600" strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-[18px] p-4">
            <h3 className="text-[15px] font-semibold text-blue-900 mb-1">
              Why customer tiers?
            </h3>
            <p className="text-[13px] text-blue-700">
              These tiers can be used by business rules like “VIP customers get
              30% discount” or “Distributors receive special pricing”.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[13px] font-semibold text-gray-900 mb-2">
                Tier Name *
              </label>
              <input
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Gold, VIP, Distributor..."
                className="w-full px-4 py-2.5 rounded-[14px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-900 mb-2">
                Discount %
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.discountPercent}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    discountPercent: e.target.value,
                  }))
                }
                placeholder="10"
                className="w-full px-4 py-2.5 rounded-[14px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-900 mb-2">
                Status
              </label>
              <select
                value={form.active ? 'active' : 'inactive'}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    active: e.target.value === 'active',
                  }))
                }
                className="w-full px-4 py-2.5 rounded-[14px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-[14px]"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-semibold text-gray-900 mb-2">
              Description
            </label>
            <textarea
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              placeholder="Optional description..."
              rows={2}
              className="w-full px-4 py-2.5 rounded-[14px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-[14px]"
            />
          </div>

          <div className="flex justify-end gap-3">
            {editingId && (
              <button
                onClick={resetForm}
                className="px-4 py-2.5 bg-gray-100 text-gray-900 rounded-[14px] text-[14px] font-semibold hover:bg-gray-200"
              >
                Cancel Edit
              </button>
            )}

            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-[14px] text-[14px] font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {editingId ? (
                <Save className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Tier'}
            </button>
          </div>

          <div className="border border-gray-200 rounded-[18px] overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex justify-between">
              <h3 className="text-[14px] font-semibold text-gray-900">
                Existing Tiers
              </h3>
              <span className="text-[12px] text-gray-600">
                {activeTiersCount} active / {tiers.length} total
              </span>
            </div>

            {loading ? (
              <div className="p-6 text-center text-[14px] text-gray-600">
                Loading customer tiers...
              </div>
            ) : tiers.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-[14px] font-semibold text-gray-900 mb-1">
                  No customer tiers yet
                </p>
                <p className="text-[13px] text-gray-600">
                  Add at least one tier to continue with customer-tier rules.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {tiers.map((tier) => (
                  <div
                    key={tier.id}
                    className="p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-[14px] font-semibold text-gray-900">
                          {tier.name}
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            tier.active
                              ? 'bg-green-50 text-green-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {tier.active ? 'Active' : 'Inactive'}
                        </span>
                      </div>

                      <p className="text-[12px] text-gray-600 mt-1">
                        {tier.discountPercent}% discount
                        {tier.description ? ` • ${tier.description}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(tier)}
                        className="p-2 hover:bg-blue-50 rounded-[10px]"
                        title="Edit tier"
                      >
                        <Edit2 className="w-4 h-4 text-blue-600" />
                      </button>

                      <button
                        onClick={() => handleDelete(tier)}
                        className="p-2 hover:bg-red-50 rounded-[10px]"
                        title="Delete tier"
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-6 border-t border-gray-200/50 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-gray-100 text-gray-900 rounded-[18px] text-[14px] font-semibold hover:bg-gray-200"
          >
            Close
          </button>

          {onContinue && (
            <button
              onClick={onContinue}
              disabled={tiers.length === 0}
              className="px-5 py-2.5 bg-gray-900 text-white rounded-[18px] text-[14px] font-semibold hover:bg-gray-800 disabled:opacity-50"
            >
              {continueLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}