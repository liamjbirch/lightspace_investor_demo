import { useState } from 'react';
import {
  CreditCard,
  Users,
  Check,
  Shield,
  Download,
  Calendar,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

export default function Settings() {
  const [currentPlan] = useState<'free' | 'pro' | 'enterprise'>('free');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  // Current subscription details (mock data - will come from Stripe)
  const subscription = {
    plan: 'Free',
    status: 'active',
    seats: 1,
    nextBillingDate: 'N/A',
    amount: 0,
  };

  const plans = [
    {
      id: 'free',
      name: 'Free',
      description: 'Perfect for trying out DocuScout',
      price: { monthly: 0, annual: 0 },
      features: [
        '1 user seat',
        '50 quotes per month',
        'Email integration',
        'Basic AI assistance',
        'Community support',
      ],
      cta: currentPlan === 'free' ? 'Current Plan' : 'Downgrade',
      popular: false,
    },
    {
      id: 'pro',
      name: 'Professional',
      description: 'For growing teams that need more power',
      price: { monthly: 99, annual: 990 },
      seats: 1,
      features: [
        '$99 per user seat per month',
        'Unlimited quotes',
        'Advanced AI features',
        'Custom business rules',
        'Priority support',
        'Email & voice quoting',
        'Analytics & reporting',
        'API access',
      ],
      cta: currentPlan === 'pro' ? 'Current Plan' : 'Upgrade to Pro',
      popular: true,
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      description: 'Custom solution for large organizations',
      price: { monthly: null, annual: null },
      features: [
        'Unlimited user seats',
        'Unlimited quotes',
        'Dedicated account manager',
        'Custom integrations',
        'Advanced security & compliance',
        'SLA guarantee',
        'Custom AI training',
        'White-label options',
        'On-premise deployment available',
      ],
      cta: 'Contact Sales',
      popular: false,
    },
  ];

  const handleUpgrade = (planId: string) => {
    if (planId === 'enterprise') {
      window.open('mailto:sales@docuscout.com?subject=Enterprise Plan Inquiry', '_blank');
    } else {
      alert('Stripe integration needed: Redirect to Stripe Checkout for plan: ' + planId);
      // After Stripe integration:
      // stripeCheckout({ planId, billingCycle })
    }
  };

  const handleManageSubscription = () => {
    alert('Stripe integration needed: Redirect to Stripe Customer Portal');
    // After Stripe integration:
    // window.location.href = stripeCustomerPortalUrl
  };

  return (
    <div className="relative pb-16">
      {/* Header */}
      <div className="mb-8 sm:mb-10 lg:mb-12">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-gray-900/5 backdrop-blur-xl rounded-full mb-3 sm:mb-4">
          <CreditCard className="w-3.5 h-3.5 text-gray-700" strokeWidth={2} />
          <span className="text-[11px] font-semibold text-gray-700 tracking-wide uppercase">
            Billing & Subscription
          </span>
        </div>
        <p className="text-[18px] sm:text-[20px] lg:text-[22px] text-gray-600 max-w-2xl mt-2">
          Manage your subscription, billing details, and invoices
        </p>
      </div>

      {/* Current Subscription Card */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 mb-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-semibold text-gray-900 mb-1">Current Plan</h2>
            <p className="text-gray-600">You are currently on the {subscription.plan} plan</p>
          </div>
          {subscription.plan !== 'Free' && (
            <button
              onClick={handleManageSubscription}
              className="px-6 py-3 bg-gray-900 text-white rounded-xl font-semibold hover:bg-gray-800 transition-all flex items-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              Manage Subscription
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 bg-gray-50 rounded-xl">
            <div className="flex items-center gap-2 text-gray-600 mb-1">
              <Shield className="w-4 h-4" />
              <span className="text-sm font-medium">Status</span>
            </div>
            <p className="text-xl font-bold text-gray-900 capitalize">{subscription.status}</p>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl">
            <div className="flex items-center gap-2 text-gray-600 mb-1">
              <Users className="w-4 h-4" />
              <span className="text-sm font-medium">Seats</span>
            </div>
            <p className="text-xl font-bold text-gray-900">{subscription.seats} seat{subscription.seats > 1 ? 's' : ''}</p>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl">
            <div className="flex items-center gap-2 text-gray-600 mb-1">
              <CreditCard className="w-4 h-4" />
              <span className="text-sm font-medium">Amount</span>
            </div>
            <p className="text-xl font-bold text-gray-900">
              {subscription.amount === 0 ? 'Free' : `$${subscription.amount}/mo`}
            </p>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl">
            <div className="flex items-center gap-2 text-gray-600 mb-1">
              <Calendar className="w-4 h-4" />
              <span className="text-sm font-medium">Next Billing</span>
            </div>
            <p className="text-xl font-bold text-gray-900">{subscription.nextBillingDate}</p>
          </div>
        </div>
      </div>

      {/* Billing Cycle Toggle */}
      <div className="flex items-center justify-center gap-4 mb-8">
        <button
          onClick={() => setBillingCycle('monthly')}
          className={`px-6 py-3 rounded-xl font-semibold transition-all ${
            billingCycle === 'monthly'
              ? 'bg-gray-900 text-white'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Monthly
        </button>
        <button
          onClick={() => setBillingCycle('annual')}
          className={`px-6 py-3 rounded-xl font-semibold transition-all relative ${
            billingCycle === 'annual'
              ? 'bg-gray-900 text-white'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Annual
          <span className="absolute -top-2 -right-2 px-2 py-0.5 bg-green-500 text-white text-xs font-bold rounded-full">
            Save 17%
          </span>
        </button>
      </div>

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-12">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`relative bg-white rounded-2xl border-2 p-6 sm:p-8 transition-all hover:shadow-xl ${
              plan.popular
                ? 'border-blue-500 shadow-lg'
                : 'border-gray-200'
            }`}
          >
            {plan.popular && (
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 bg-blue-500 text-white text-sm font-bold rounded-full">
                Most Popular
              </div>
            )}

            <div className="mb-6">
              <h3 className="text-2xl font-bold text-gray-900 mb-2">{plan.name}</h3>
              <p className="text-gray-600 text-sm mb-4">{plan.description}</p>

              {plan.price.monthly !== null ? (
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-bold text-gray-900">
                    ${billingCycle === 'monthly' ? plan.price.monthly : Math.floor(plan.price.annual / 12)}
                  </span>
                  <span className="text-gray-600">/month</span>
                </div>
              ) : (
                <div className="text-3xl font-bold text-gray-900">Custom</div>
              )}

              {plan.id === 'pro' && (
                <p className="text-sm text-gray-600 mt-2">
                  ${plan.price.monthly} per user seat
                </p>
              )}

              {billingCycle === 'annual' && plan.price.annual !== null && plan.id === 'pro' && (
                <p className="text-sm text-green-600 font-semibold mt-2">
                  ${plan.price.annual}/seat/year (save 17%)
                </p>
              )}
            </div>

            <ul className="space-y-3 mb-8">
              {plan.features.map((feature, index) => (
                <li key={index} className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                  <span className="text-gray-700 text-sm">{feature}</span>
                </li>
              ))}
            </ul>

            <button
              onClick={() => handleUpgrade(plan.id)}
              disabled={currentPlan === plan.id}
              className={`w-full py-3 px-6 rounded-xl font-semibold transition-all ${
                currentPlan === plan.id
                  ? 'bg-gray-100 text-gray-600 cursor-not-allowed'
                  : plan.popular
                  ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-200'
                  : 'bg-gray-900 text-white hover:bg-gray-800'
              }`}
            >
              {plan.cta}
            </button>
          </div>
        ))}
      </div>

      {/* Additional Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Payment Methods */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6">
          <h3 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-blue-600" />
            Payment Methods
          </h3>
          <p className="text-gray-600 mb-4">
            Manage your payment methods and billing information
          </p>
          <button
            onClick={handleManageSubscription}
            className="px-4 py-2 bg-gray-100 text-gray-900 rounded-xl font-semibold hover:bg-gray-200 transition-all flex items-center gap-2"
          >
            Manage Payment Methods
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>

        {/* Invoices */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6">
          <h3 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Download className="w-5 h-5 text-blue-600" />
            Invoices
          </h3>
          <p className="text-gray-600 mb-4">
            Download your billing invoices and payment history
          </p>
          <button
            onClick={handleManageSubscription}
            className="px-4 py-2 bg-gray-100 text-gray-900 rounded-xl font-semibold hover:bg-gray-200 transition-all flex items-center gap-2"
          >
            View Invoices
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* FAQ Section */}
      <div className="mt-12 bg-blue-50 rounded-2xl border border-blue-200 p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="text-lg font-semibold text-gray-900 mb-2">Need help with billing?</h4>
            <p className="text-gray-700 mb-3">
              Contact our support team at <a href="mailto:billing@docuscout.com" className="text-blue-600 font-semibold hover:underline">billing@docuscout.com</a> or view our <a href="#" className="text-blue-600 font-semibold hover:underline">FAQ</a> for common questions.
            </p>
            <div className="space-y-2 text-sm text-gray-600">
              <p>• All plans include a 14-day money-back guarantee</p>
              <p>• You can upgrade, downgrade, or cancel at any time</p>
              <p>• Annual plans save 17% compared to monthly billing</p>
              <p>• Enterprise plans include custom pricing and features</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
