import React, { useState } from 'react';
import { useCart } from '../context/CartContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { dbService } from '../services/dbService.ts';
import { analyticsService } from '../services/analyticsService.ts';
import { auth } from '../lib/firebase.ts';
import { Order, ShippingAddress } from '../types/index.ts';
import { demoModeEnabled } from '../lib/testVariables.ts';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  navigate: (path: string, param?: string) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({ isOpen, onClose, navigate }) => {
  const {
    items,
    subtotal,
    volumeDiscount,
    partnerDiscount,
    shipping,
    tax,
    finalTotal,
    activeReferral,
    coldChainNotice,
    clearCart
  } = useCart();
  const { currentUser } = useAuth();

  const [loading, setLoading] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [fullName, setFullName] = useState<string>(currentUser?.displayName || '');
  const [email, setEmail] = useState<string>(currentUser?.email || '');
  const [phone, setPhone] = useState<string>('');
  const [addressLine1, setAddressLine1] = useState<string>('');
  const [addressLine2, setAddressLine2] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [state, setState] = useState<string>('');
  const [postalCode, setPostalCode] = useState<string>('');
  const [country, setCountry] = useState<string>('');
  const [medicalConsent, setMedicalConsent] = useState<boolean>(false);

  // Simulated Stripe Test Payment State (in-memory only; never persisted)
  const [paymentMethod, setPaymentMethod] = useState<'stripe_sim' | 'invoice'>('stripe_sim');
  const [cardholderName, setCardholderName] = useState<string>(currentUser?.displayName || '');
  const [cardNumber, setCardNumber] = useState<string>('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState<string>('12/28');
  const [cardCvc, setCardCvc] = useState<string>('424');
  const [billingZip, setBillingZip] = useState<string>('10001');
  const [simProcessingStage, setSimProcessingStage] = useState<string | null>(null);
  const [simReceipt, setSimReceipt] = useState<{
    method: 'stripe_sim' | 'invoice';
    transactionId: string;
    brand: string;
    last4: string;
    paidSimulated: boolean;
  } | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      setCompletedOrder(null);
      setSimReceipt(null);
      setSimProcessingStage(null);
      setCheckoutError(null);
      return;
    }
    if (currentUser) {
      setFullName((prev) => prev || currentUser.displayName || '');
      setEmail((prev) => prev || currentUser.email || '');
      setPhone((prev) => prev || currentUser.phone || '');
      setCardholderName((prev) => prev || currentUser.displayName || '');
    }
  }, [isOpen, currentUser]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const formatCardNumber = (raw: string) =>
    raw
      .replace(/\D/g, '')
      .slice(0, 16)
      .replace(/(.{4})/g, '$1 ')
      .trim();

  const formatExpiry = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) {
      return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    return digits;
  };

  const detectCardBrand = (digits: string) => {
    if (digits.startsWith('4')) return 'Visa';
    if (/^5[1-5]/.test(digits)) return 'Mastercard';
    if (/^3[47]/.test(digits)) return 'Amex';
    return 'Card';
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (!medicalConsent) {
      setCheckoutError('Please confirm the clinical compliance statement before proceeding.');
      return;
    }
    if (!currentUser && !demoModeEnabled) {
      setCheckoutError('Sign in before submitting an order so it can be saved to your account.');
      return;
    }

    const digitsOnly = cardNumber.replace(/\D/g, '');
    const expiryClean = cardExpiry.replace(/\D/g, '');
    const cvcClean = cardCvc.replace(/\D/g, '');

    if (paymentMethod === 'stripe_sim') {
      if (!cardholderName.trim()) {
        setCheckoutError('Enter a name on card for the Stripe test simulation.');
        return;
      }
      if (digitsOnly.length < 15 || digitsOnly.length > 16) {
        setCheckoutError('Enter a valid 15–16 digit test card number (e.g. 4242 4242 4242 4242).');
        return;
      }
      if (expiryClean.length !== 4 || Number(expiryClean.slice(0, 2)) < 1 || Number(expiryClean.slice(0, 2)) > 12) {
        setCheckoutError('Enter a valid expiry date in MM/YY format.');
        return;
      }
      if (cvcClean.length < 3 || cvcClean.length > 4) {
        setCheckoutError('Enter a valid 3–4 digit test CVC.');
        return;
      }
    }

    setLoading(true);
    setSimProcessingStage(
      paymentMethod === 'stripe_sim'
        ? 'Authorizing simulated Stripe test payment...'
        : 'Submitting order request...'
    );

    try {
      if (paymentMethod === 'stripe_sim') {
        await new Promise((resolve) => setTimeout(resolve, 1100));
        if (digitsOnly.endsWith('0002')) {
          setCheckoutError(
            'Your card was declined (simulated Stripe test decline). Use test card 4242 4242 4242 4242 or switch to Invoice Request.'
          );
          setSimProcessingStage(null);
          setLoading(false);
          return;
        }
      }

      const shippingAddress: ShippingAddress = {
        fullName,
        addressLine1,
        addressLine2,
        city,
        state,
        postalCode,
        country,
        phone
      };

      // Compute partner commission if referral exists
      let partnerCommission = 0;
      let commissionStatus: 'NONE' | 'PENDING' = 'NONE';
      if (activeReferral) {
        const eligibleSales = Math.max(0, subtotal - volumeDiscount - partnerDiscount);
        partnerCommission = Number(
          (eligibleSales * activeReferral.commissionRate).toFixed(2)
        );
        commissionStatus = 'PENDING';
      }

      const orderData: Omit<Order, 'id' | 'orderNumber' | 'createdAt'> = {
        customerUid: auth.currentUser?.uid || currentUser?.uid || 'guest-cust-id',
        customerName: fullName,
        customerEmail: email,
        shippingAddress,
        items,
        subtotal,
        volumeDiscount,
        partnerDiscount,
        shipping,
        tax,
        total: finalTotal,
        status: 'PENDING',
        paymentStatus: paymentMethod === 'stripe_sim' ? 'PAID' : 'PENDING',
        partnerId: activeReferral?.partnerId,
        partnerSlug: activeReferral?.partnerSlug,
        partnerName: activeReferral?.partnerName,
        referralSource: activeReferral
          ? activeReferral.referralSource || `partner_url:${activeReferral.partnerSlug}`
          : undefined,
        partnerCommission,
        commissionStatus,
        coldChainLogged: false
      };

      const created = await dbService.createOrder(orderData);
      analyticsService.trackOrderRequestSubmitted(created.orderNumber, created.total, created.partnerSlug);

      const simId =
        paymentMethod === 'stripe_sim'
          ? `pi_test_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
          : `inv_req_${created.orderNumber}`;

      setSimReceipt({
        method: paymentMethod,
        transactionId: simId,
        brand: paymentMethod === 'stripe_sim' ? detectCardBrand(digitsOnly) : 'Invoice',
        last4: paymentMethod === 'stripe_sim' ? digitsOnly.slice(-4) : '',
        paidSimulated: paymentMethod === 'stripe_sim'
      });
      setCompletedOrder(created);
      clearCart();
    } catch (err) {
      console.error('Failed to create order', err);
      setCheckoutError('Unable to finalize order right now. Please try again.');
    } finally {
      setSimProcessingStage(null);
      setLoading(false);
    }
  };

  const handleFinish = () => {
    setCompletedOrder(null);
    setSimReceipt(null);
    onClose();
    navigate('customer-portal');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0c2340]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => { if (!loading) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Clinical Checkout"
    >
      <div
        className="relative bg-[#fffdfb] w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#dfd7c7] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Order Completed View */}
        {completedOrder ? (
          <div className="p-6 sm:p-8 text-center space-y-6 overflow-y-auto pb-[calc(24px+env(safe-area-inset-bottom))]">
            <div className="w-16 h-16 rounded-full bg-[#dfd7c7] text-[#c5a059] flex items-center justify-center mx-auto shadow-sm">
              <span className="material-symbols-outlined text-[36px]">verified</span>
            </div>

            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-[#c5a059] text-[#fffdfb] text-xs font-semibold uppercase tracking-wider mb-2">
                {simReceipt?.paidSimulated ? 'Payment Simulated • Test Mode' : 'Order Request Submitted'}
              </span>
              <h2 className="font-serif text-2xl text-[#0c2340] font-bold">
                Thank You, {completedOrder.customerName}
              </h2>
              <p className="text-xs text-[#5a6b7c] mt-1">
                Order reference: <strong className="text-[#0c2340]">{completedOrder.orderNumber}</strong>
              </p>
            </div>

            {/* Payment & Cold Chain Receipt Box */}
            <div className="bg-[#f6f4ee] rounded-xl p-4 border border-[#dfd7c7] text-left space-y-3">
              {simReceipt?.paidSimulated ? (
                <div className="flex items-start gap-3 pb-3 border-b border-[#dfd7c7]/70">
                  <span className="material-symbols-outlined text-emerald-700 text-[22px]">credit_score</span>
                  <div className="text-xs min-w-0">
                    <p className="font-semibold text-[#0c2340]">
                      Simulated Stripe Payment Approved ({simReceipt.brand} •••• {simReceipt.last4})
                    </p>
                    <p className="text-[#5a6b7c] mt-0.5 break-all">
                      Test Transaction ID: <code className="font-mono text-[#0c2340]">{simReceipt.transactionId}</code>
                    </p>
                    <p className="text-[11px] text-[#5a6b7c] mt-0.5">
                      Simulation only — no real card was charged or stored.
                    </p>
                  </div>
                </div>
              ) : null}
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[#c5a059] text-[24px]">ac_unit</span>
                <div className="text-xs">
                  <p className="font-semibold text-[#0c2340]">
                    {simReceipt?.paidSimulated ? 'Queued for Cold-Chain Dispatch' : 'Fulfillment Pending'}
                  </p>
                  <p className="text-[#5a6b7c] mt-0.5">
                    {simReceipt?.paidSimulated
                      ? 'Your test order is recorded in the portal and queued for fulfillment review and tracking updates.'
                      : 'No payment is collected at this stage. The order request is pending review; the team will confirm an invoice and next steps before fulfillment.'}
                  </p>
                  {completedOrder.partnerName && (
                    <p className="mt-2 text-[#c5a059] font-medium flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">store</span>
                      Attributed to partner: {completedOrder.partnerName}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Summary Details */}
            <div className="border border-[#dfd7c7] rounded-xl overflow-hidden text-xs">
              <div className="bg-[#f6f4ee] px-4 py-2 font-semibold text-[#0c2340] flex justify-between">
                <span>Items ({completedOrder.items.length})</span>
                <span>Total: ${completedOrder.total.toFixed(2)}</span>
              </div>
              <div className="p-4 space-y-2 bg-white text-left divide-y divide-[#dfd7c7]/40">
                {completedOrder.items.map((it, idx) => (
                  <div key={idx} className="pt-2 first:pt-0 flex justify-between items-center text-[#5a6b7c]">
                    <span>
                      {it.productName} ({it.selectedStrength.label}) × {it.quantity}
                    </span>
                    <span className="font-medium text-[#0c2340]">
                      ${(it.unitPrice * it.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={handleFinish}
                className="flex-1 py-3 px-4 rounded-xl bg-[#c5a059] text-[#fffdfb] text-xs font-semibold uppercase tracking-wider hover:bg-[#0c2340] transition-colors cursor-pointer"
              >
                Track in Customer Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedOrder(null);
                  onClose();
                  navigate('shop');
                }}
                className="py-3 px-4 rounded-xl border border-[#dfd7c7] text-[#5a6b7c] hover:bg-[#f6f4ee] text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Close &amp; Return to Shop
              </button>
            </div>
          </div>
        ) : (
          /* Checkout Form */
          <div className="flex flex-col flex-1 min-h-0">
            {/* Pinned Modal Header */}
            <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[#dfd7c7] bg-[#f6f4ee] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white border border-[#dfd7c7] p-0.5 shadow-xs flex items-center justify-center shrink-0">
                  <img src="/images/whw-logo.webp" alt="Whole Harbor Wellness" className="w-full h-full object-contain" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-serif text-lg font-semibold text-[#0c2340] truncate">
                    Clinical Checkout &amp; Dispatch
                  </h2>
                  <p className="text-[11px] text-[#5a6b7c] truncate">
                    Cold-chain insured pharmaceutical-grade fulfillment
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                aria-label="Cancel checkout"
                className="w-10 h-10 rounded-full bg-white border border-[#dfd7c7] flex items-center justify-center text-[#5a6b7c] hover:text-[#0c2340] hover:border-[#0c2340] transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form id="whw-checkout-form" onSubmit={handlePlaceOrder} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
              
              {/* Partner Attribution Banner */}
              {activeReferral && (
                <div className="p-3 bg-[#5a6b7c]/15 border border-[#5a6b7c]/40 rounded-xl flex items-center justify-between text-xs text-[#c5a059]">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px]">verified</span>
                    <span>
                      Partner VIP: <strong>{activeReferral.partnerName}</strong> ({(activeReferral.discountRate * 100).toFixed(0)}% Off)
                    </span>
                  </div>
                  <span className="font-semibold text-[#c5a059]">VIP Applied</span>
                </div>
              )}

              {/* Shipping Details */}
              <div>
                <h3 className="text-xs uppercase font-bold tracking-wider text-[#5a6b7c] mb-3 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#c5a059]">local_shipping</span>
                  1. Delivery Destination
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[#5a6b7c] font-medium mb-1">Full Legal Name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#5a6b7c] font-medium mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[#5a6b7c] font-medium mb-1">Street Address</label>
                    <input
                      type="text"
                      required
                      value={addressLine1}
                      onChange={(e) => setAddressLine1(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[#5a6b7c] font-medium mb-1">Apartment, suite, etc. (optional)</label>
                    <input
                      type="text"
                      value={addressLine2}
                      onChange={(e) => setAddressLine2(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#5a6b7c] font-medium mb-1">Phone (optional)</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#5a6b7c] font-medium mb-1">City</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[#5a6b7c] font-medium mb-1">State</label>
                      <input
                        type="text"
                        required
                        value={state}
                        onChange={(e) => setState(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#5a6b7c] font-medium mb-1">Postal Code</label>
                      <input
                        type="text"
                        required
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[#5a6b7c] font-medium mb-1">Country</label>
                    <input
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Section (Stripe Test Mode Simulation) */}
              <div className="pt-2 border-t border-[#dfd7c7]/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs uppercase font-bold tracking-wider text-[#5a6b7c] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#c5a059]">credit_card</span>
                    2. Payment Method
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                    Stripe Test Simulation
                  </span>
                </div>

                {/* Method Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('stripe_sim');
                      setCheckoutError(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'stripe_sim'
                        ? 'bg-[#0c2340] text-white border-[#0c2340]'
                        : 'bg-white text-[#0c2340] border-[#dfd7c7] hover:border-[#c5a059]'
                    }`}
                  >
                    <span className="font-semibold block">Card (Simulated Stripe)</span>
                    <span className={`text-[10px] block mt-0.5 ${paymentMethod === 'stripe_sim' ? 'text-[#dfd7c7]' : 'text-[#5a6b7c]'}`}>
                      Test card flow • No real charge
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('invoice');
                      setCheckoutError(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'invoice'
                        ? 'bg-[#0c2340] text-white border-[#0c2340]'
                        : 'bg-white text-[#0c2340] border-[#dfd7c7] hover:border-[#c5a059]'
                    }`}
                  >
                    <span className="font-semibold block">Invoice Request</span>
                    <span className={`text-[10px] block mt-0.5 ${paymentMethod === 'invoice' ? 'text-[#dfd7c7]' : 'text-[#5a6b7c]'}`}>
                      Submit now • Confirm before dispatch
                    </span>
                  </button>
                </div>

                {paymentMethod === 'stripe_sim' ? (
                  <div className="bg-[#f6f4ee] p-4 rounded-xl border border-[#dfd7c7] space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#0c2340]">
                        Simulated Card Checkout (Demo Only)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCardNumber('4242 4242 4242 4242');
                            setCardExpiry('12/28');
                            setCardCvc('424');
                            setCheckoutError(null);
                          }}
                          className="px-2 py-1 rounded-md bg-white border border-[#dfd7c7] hover:border-emerald-600 text-[10px] font-semibold text-emerald-700 cursor-pointer"
                        >
                          Use Success 4242
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCardNumber('4000 0000 0000 0002');
                            setCardExpiry('12/28');
                            setCardCvc('002');
                            setCheckoutError(null);
                          }}
                          className="px-2 py-1 rounded-md bg-white border border-[#dfd7c7] hover:border-red-600 text-[10px] font-semibold text-red-700 cursor-pointer"
                        >
                          Use Decline 0002
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[#5a6b7c] font-medium mb-1">Name on Test Card</label>
                        <input
                          type="text"
                          value={cardholderName}
                          onChange={(e) => setCardholderName(e.target.value)}
                          placeholder="Jane Doe"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[#5a6b7c] font-medium mb-1">Test Card Number</label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            value={cardNumber}
                            onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                            placeholder="4242 4242 4242 4242"
                            className="w-full pl-3 pr-16 py-2 rounded-lg bg-white border border-[#dfd7c7] font-mono text-[#0c2340] focus:outline-[#c5a059]"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase text-[#5a6b7c]">
                            {detectCardBrand(cardNumber.replace(/\D/g, ''))}
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[#5a6b7c] font-medium mb-1">Expiry</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                            placeholder="MM/YY"
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] font-mono text-[#0c2340] focus:outline-[#c5a059]"
                          />
                        </div>
                        <div>
                          <label className="block text-[#5a6b7c] font-medium mb-1">CVC</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={4}
                            value={cardCvc}
                            onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="424"
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] font-mono text-[#0c2340] focus:outline-[#c5a059]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[#5a6b7c] font-medium mb-1">Billing ZIP</label>
                        <input
                          type="text"
                          autoComplete="off"
                          value={billingZip}
                          onChange={(e) => setBillingZip(e.target.value)}
                          placeholder="10001"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#dfd7c7] text-[#0c2340] focus:outline-[#c5a059]"
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-[#5a6b7c]">
                      Simulated Stripe test mode only — no real card is charged, transmitted, or stored. Do not enter a real card number.
                      {coldChainNotice && <span className="block mt-1">{coldChainNotice}</span>}
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#f6f4ee] p-4 rounded-xl border border-[#dfd7c7] text-xs text-[#0c2340]">
                    Order request only: no payment is collected here. Submitting records a request for review; the team will confirm an invoice and next steps before fulfillment.
                    {coldChainNotice && <p className="mt-2 text-[#5a6b7c]">{coldChainNotice}</p>}
                  </div>
                )}
              </div>

              {/* Clinical Compliance Checkbox */}
              <div className="pt-2 border-t border-[#dfd7c7]/60">
                <label className="flex items-start gap-2.5 text-xs text-[#5a6b7c] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={medicalConsent}
                    onChange={(e) => setMedicalConsent(e.target.checked)}
                    className="mt-0.5 rounded text-[#c5a059] focus:ring-[#c5a059]"
                  />
                  <span>
                    I confirm that I am authorized to receive this research-backed metabolic protocol, and acknowledge cold-chain storage instructions upon arrival.
                  </span>
                </label>
              </div>

              {/* Investment Summary */}
              <div className="bg-[#f6f4ee] p-4 rounded-xl border border-[#dfd7c7] space-y-1.5 text-xs">
                <div className="flex justify-between text-[#5a6b7c]">
                  <span>Subtotal</span>
                  <span>${subtotal.toFixed(2)}</span>
                </div>
                {volumeDiscount > 0 && (
                  <div className="flex justify-between text-[#c5a059] font-medium">
                    <span>Volume Savings</span>
                    <span>-${volumeDiscount.toFixed(2)}</span>
                  </div>
                )}
                {partnerDiscount > 0 && (
                  <div className="flex justify-between text-[#c5a059] font-medium">
                    <span>Partner VIP Discount</span>
                    <span>-${partnerDiscount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#5a6b7c]">
                  <span>Cold-Chain Courier</span>
                  <span>{shipping === 0 ? 'FREE' : `$${shipping.toFixed(2)}`}</span>
                </div>
                <div className="flex justify-between text-[#5a6b7c]">
                  <span>Estimated Tax</span>
                  <span>${tax.toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-[#dfd7c7] flex justify-between font-serif font-bold text-sm text-[#0c2340]">
                  <span>Total Order Investment</span>
                  <span>${finalTotal.toFixed(2)}</span>
                </div>
              </div>

              {checkoutError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
                  <span>{checkoutError}</span>
                </div>
              )}

            </form>

            {/* Pinned Responsive Footer */}
            <div className="shrink-0 px-5 sm:px-6 py-3.5 pb-[calc(14px+env(safe-area-inset-bottom))] border-t border-[#dfd7c7] bg-[#f6f4ee] flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="sm:w-36 py-3 px-4 rounded-xl bg-white border border-[#dfd7c7] text-[#0c2340] hover:border-[#0c2340] text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="whw-checkout-form"
                disabled={loading || items.length === 0}
                className="flex-1 py-3.5 px-4 rounded-xl bg-[#c5a059] text-[#fffdfb] text-xs font-semibold uppercase tracking-wider hover:bg-[#0c2340] disabled:opacity-50 transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    {simProcessingStage || 'Processing...'}
                  </span>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">
                      {paymentMethod === 'stripe_sim' ? 'lock' : 'verified_user'}
                    </span>
                    <span>
                      {paymentMethod === 'stripe_sim'
                        ? `Pay $${finalTotal.toFixed(2)} (Stripe Test)`
                        : `Submit Order Request ($${finalTotal.toFixed(2)})`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
