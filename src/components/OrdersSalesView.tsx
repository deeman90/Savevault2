import { ArrowLeft } from 'lucide-react';
import type { OrderRecord } from '../types';
import { formatDate } from '../utils/format';

interface OrdersSalesViewProps {
  orders: OrderRecord[];
  onBack: () => void;
  onGoToProducts: () => void;
}

export function OrdersSalesView({
  orders,
  onBack,
  onGoToProducts,
}: OrdersSalesViewProps) {
  const totalRevenueCents = orders
    .filter((o) => o.status === 'paid')
    .reduce((sum, o) => sum + o.amountCents, 0);

  const checkoutLinkCount = orders.filter((o) => o.source === 'checkout_link').length;

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
              Orders &amp; Sales
            </h1>
            <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
              Track your product sales and revenue
            </p>
          </div>
        </div>

        <div className="font-mono text-sm tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
          {orders.length} {orders.length === 1 ? 'order' : 'orders'}
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl px-6 py-16 text-center bg-white/50 dark:bg-[#14161A]/60">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
            No orders yet
          </h2>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Orders will appear here once customers start purchasing your products
          </p>
          <button
            type="button"
            onClick={onGoToProducts}
            className="mt-5 inline-flex items-center px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer transition-colors"
          >
            Share a Product Link
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Gross Revenue</div>
              <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                ${(totalRevenueCents / 100).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
            </div>

            <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Completed Orders</div>
              <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                {orders.length.toLocaleString()}
              </div>
            </div>

            <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Direct Link Sales</div>
              <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                {checkoutLinkCount.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#14161A] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {orders.map((order) => (
                <div key={order.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-950 dark:text-zinc-100 truncate">
                        {order.customerName}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {order.customerEmail}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        {order.priceLabel}
                      </div>
                      <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        {order.status === 'paid' ? 'Paid' : 'Refunded'}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {order.productName}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="truncate">
                      <span className="font-mono">{order.id}</span> ·{' '}
                      {order.source === 'checkout_link' ? 'Checkout Link' : 'Whop Store'}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatDate(order.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-sm">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        {order.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-zinc-950 dark:text-zinc-100">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {order.customerEmail}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-zinc-800 dark:text-zinc-200">
                        {order.productName}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        {order.source === 'checkout_link' ? 'Checkout Link' : 'Whop Store'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {order.status === 'paid' ? 'Paid' : 'Refunded'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-medium text-zinc-950 dark:text-zinc-50 text-right whitespace-nowrap">
                        {order.priceLabel}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-zinc-500 dark:text-zinc-400 text-right whitespace-nowrap">
                        {formatDate(order.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
