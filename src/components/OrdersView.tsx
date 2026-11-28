import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Package,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  Language,
  Listing,
  Order,
  OrderStatus,
  PaymentRecord,
  UserProfile,
} from '../types/marketplace';
import { formatETB } from '../i18n/translations';
import { updateOrderStatus } from '../lib/firestoreService';

interface OrdersViewProps {
  profile: UserProfile | null;
  orders: Order[];
  payments: PaymentRecord[];
  listings: Listing[];
  lang: Language;
  defaultScope?: 'buyer' | 'seller';
  onOpenAuth: () => void;
  onPayForOrder: (order: Order) => void;
  onNotify: (msg: string) => void;
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: 'text-amber-700 bg-amber-50 border-amber-200',
  confirmed: 'text-sky-700 bg-sky-50 border-sky-200',
  processing: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  delivered: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  cancelled: 'text-slate-600 bg-slate-100 border-slate-200',
};

export const OrdersView: React.FC<OrdersViewProps> = ({
  profile,
  orders,
  payments,
  lang,
  defaultScope = 'buyer',
  onOpenAuth,
  onPayForOrder,
  onNotify,
}) => {
  const [scope, setScope] = useState<'buyer' | 'seller'>(defaultScope);
  const [busyId, setBusyId] = useState<string | null>(null);

  const buyerOrders = useMemo(
    () => (profile ? orders.filter((o) => o.buyerId === profile.uid) : []),
    [orders, profile]
  );

  const sellerOrders = useMemo(
    () => (profile ? orders.filter((o) => o.sellerId === profile.uid) : []),
    [orders, profile]
  );

  const paymentByOrderId = useMemo(() => {
    const map = new Map<string, PaymentRecord>();
    for (const p of payments) {
      if (p.orderId) map.set(p.orderId, p);
    }
    return map;
  }, [payments]);

  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14 text-center">
        <ShoppingBag className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-slate-950">
          {lang === 'am' ? 'ትዕዛዞች እና የግዢ ታሪክ' : 'Orders & Purchase History'}
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
          {lang === 'am'
            ? 'ትዕዛዞችዎን እና የቴሌብር ክፍያ ሁኔታን ለመከታተል እባክዎ ይመዝገቡ ወይም ይግቡ።'
            : 'Register or sign in to place orders, track delivery progress, and view Telebirr payment confirmations.'}
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 min-h-[44px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
        >
          {lang === 'am' ? 'ተመዝገብ / ግባ' : 'Register / Log In'}
        </button>
      </div>
    );
  }

  const activeList = scope === 'buyer' ? buyerOrders : sellerOrders;

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    setBusyId(order.id);
    try {
      await updateOrderStatus(order, nextStatus, profile, false);
      onNotify(
        lang === 'am'
          ? `የትዕዛዝ ሁኔታ ወደ ${nextStatus} ተቀይሯል።`
          : `Order updated to ${nextStatus}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-950">
            {lang === 'am' ? 'ትዕዛዞች እና የግዢ ታሪክ' : 'Orders & Purchase History'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {lang === 'am'
              ? 'ትዕዛዞችዎን እና ከሻጮች ጋር ያሉ ግብይቶችን በቀጥታ ይከታተሉ።'
              : 'Track your buyer purchase history, delivery status, and seller order fulfillment.'}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setScope('buyer')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              scope === 'buyer' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'am' ? `የእኔ ግዢዎች (${buyerOrders.length})` : `My Purchases (${buyerOrders.length})`}
          </button>
          <button
            type="button"
            onClick={() => setScope('seller')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              scope === 'seller' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'am' ? `የደንበኛ ትዕዛዞች (${sellerOrders.length})` : `Customer Orders (${sellerOrders.length})`}
          </button>
        </div>
      </div>

      {activeList.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-12 text-center">
          <Package className="w-9 h-9 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">
            {scope === 'buyer'
              ? lang === 'am'
                ? 'እስካሁን ምንም ትዕዛዝ አላስቀመጡም።'
                : 'You have not placed any orders yet.'
              : lang === 'am'
                ? 'እስካሁን ከገዢዎች የመጣ ትዕዛዝ የለም።'
                : 'No incoming customer orders yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((order) => {
            const linkedPayment = paymentByOrderId.get(order.id);
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row gap-4"
              >
                <img
                  src={order.listingImage}
                  alt={order.listingTitle}
                  referrerPolicy="no-referrer"
                  className="w-full sm:w-28 h-36 sm:h-28 rounded-xl object-cover bg-slate-100 shrink-0"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono text-slate-400">#{order.id}</p>
                      <h3 className="text-base font-bold text-slate-950 line-clamp-1">
                        {order.listingTitle}
                      </h3>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold uppercase ${STATUS_STYLE[order.status]}`}
                    >
                      {order.status === 'delivered' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : order.status === 'cancelled' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : order.status === 'processing' ? (
                        <Truck className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {order.status}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                    <span className="font-bold text-emerald-700 text-sm tabular-nums">
                      {formatETB(order.totalETB, lang)}
                    </span>
                    <span>Qty: {order.quantity}</span>
                    <span>
                      {scope === 'buyer'
                        ? `${lang === 'am' ? 'ሻጭ' : 'Seller'}: ${order.sellerName}`
                        : `${lang === 'am' ? 'ገዢ' : 'Buyer'}: ${order.buyerName}${order.buyerPhone ? ` (${order.buyerPhone})` : ''}`}
                    </span>
                    <span>
                      {lang === 'am' ? 'ከተማ' : 'City'}: {order.deliveryCity}
                    </span>
                  </div>

                  {order.buyerNote && (
                    <p className="mt-2 text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2">
                      Note: {order.buyerNote}
                    </p>
                  )}

                  {/* Linked Telebirr Payment Status */}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs">
                      {linkedPayment ? (
                        <span className="font-semibold text-slate-700">
                          Telebirr Ref: <span className="font-mono">{linkedPayment.referenceCode}</span> ·{' '}
                          <span
                            className={
                              linkedPayment.status === 'confirmed'
                                ? 'text-emerald-700 font-bold'
                                : linkedPayment.status === 'rejected'
                                  ? 'text-red-700 font-bold'
                                  : 'text-amber-700 font-bold'
                            }
                          >
                            {linkedPayment.status.replace('_', ' ')}
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {order.sellerTelebirrPhone
                            ? `Seller Telebirr: ${order.sellerTelebirrPhone}`
                            : lang === 'am'
                              ? 'ክፍያ ገና አልተላከም'
                              : 'Payment not submitted yet'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {scope === 'buyer' && !linkedPayment && order.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => onPayForOrder(order)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          {lang === 'am' ? 'በቴሌብር ይክፈሉ' : 'Pay with Telebirr'}
                        </button>
                      )}

                      {scope === 'buyer' && order.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleStatusChange(order, 'cancelled')}
                          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          {lang === 'am' ? 'ትዕዛዝ ሰርዝ' : 'Cancel Order'}
                        </button>
                      )}

                      {scope === 'seller' && order.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleStatusChange(order, 'confirmed')}
                            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Confirm Order
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleStatusChange(order, 'cancelled')}
                            className="px-3 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {scope === 'seller' && order.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleStatusChange(order, 'processing')}
                          className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                        >
                          Mark Processing
                        </button>
                      )}

                      {scope === 'seller' &&
                        (order.status === 'confirmed' || order.status === 'processing') && (
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleStatusChange(order, 'delivered')}
                            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Mark Delivered
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
