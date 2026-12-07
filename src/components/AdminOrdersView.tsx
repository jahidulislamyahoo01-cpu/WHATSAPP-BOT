import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Search,
  Truck,
  CheckCircle2,
  Plus,
  Trash2,
  Edit2,
  Phone,
  RefreshCw,
  Download,
  Calendar,
  User,
  X,
  FileText,
} from 'lucide-react';
import { CapturedOrder } from '../types';

interface AdminOrdersViewProps {
  authToken: string;
  showToast: (msg: string) => void;
}

export const AdminOrdersView: React.FC<AdminOrdersViewProps> = ({ authToken, showToast }) => {
  const [orders, setOrders] = useState<CapturedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [bookingOrderId, setBookingOrderId] = useState<string | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteOrderId) return;
    const t = setTimeout(() => setConfirmDeleteOrderId(null), 4000);
    return () => clearTimeout(t);
  }, [confirmDeleteOrderId]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<CapturedOrder | null>(null);

  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formProduct, setFormProduct] = useState('');
  const [formQty, setFormQty] = useState(1);
  const [formCod, setFormCod] = useState(790);
  const [formLocation, setFormLocation] = useState<'inside_dhaka' | 'outside_dhaka'>('inside_dhaka');
  const [formDeliveryCharge, setFormDeliveryCharge] = useState(70);
  const [formNotes, setFormNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadOrders = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch('/api/admin/orders', {
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders(false);
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadOrders(true);
    }, 15000);
    const handleAgentRefresh = () => {
      loadOrders(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadOrders(true);
      }
    };
    window.addEventListener('giftghor:admin-data-updated', handleAgentRefresh);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener('giftghor:admin-data-updated', handleAgentRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authToken]);

  const openCreateModal = () => {
    setEditingOrder(null);
    setFormName('');
    setFormPhone('');
    setFormAddress('');
    setFormProduct('Gift Ghor Product');
    setFormQty(1);
    setFormCod(790);
    setFormLocation('inside_dhaka');
    setFormDeliveryCharge(70);
    setFormNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (order: CapturedOrder) => {
    setEditingOrder(order);
    setFormName(order.customerName || '');
    setFormPhone(order.customerPhone);
    setFormAddress(order.customerAddress);
    setFormProduct(order.productName);
    setFormQty(order.quantity);
    setFormCod(order.codAmount);
    setFormLocation(order.deliveryLocation);
    setFormDeliveryCharge(order.deliveryCharge);
    setFormNotes(order.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPhone.trim() || !formProduct.trim()) {
      showToast('Customer phone and product name are required');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingOrder) {
        const payload = {
          customerName: formName,
          customerPhone: formPhone,
          customerAddress: formAddress,
          productName: formProduct,
          quantity: Number(formQty),
          codAmount: Number(formCod),
          deliveryLocation: formLocation,
          deliveryCharge: Number(formDeliveryCharge),
          totalAmount: Number(formCod) + Number(formDeliveryCharge),
          notes: formNotes,
        };

        const res = await fetch(`/api/admin/orders/${editingOrder.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          showToast('Order updated successfully!');
          setIsModalOpen(false);
          loadOrders();
        } else {
          showToast('Failed to update order');
        }
      } else {
        const payload = {
          customerName: formName,
          customerPhone: formPhone,
          customerAddress: formAddress,
          productName: formProduct,
          quantity: Number(formQty),
          codAmount: Number(formCod),
          deliveryLocation: formLocation,
          deliveryCharge: Number(formDeliveryCharge),
          notes: formNotes,
        };

        const res = await fetch('/api/admin/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          showToast('Order created');
          setIsModalOpen(false);
          loadOrders();
        } else {
          showToast('Failed to create order');
        }
      }
    } catch {
      showToast('Error saving order');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (res.ok) {
        showToast(`Order status set to ${newStatus}`);
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: newStatus as any } : o))
        );
      }
    } catch {
      showToast('Failed to change status');
    }
  };

  const handleBookSteadfast = async (order: CapturedOrder) => {
    if (!order.customerPhone || !order.customerAddress) {
      showToast('Customer phone and address are required for Steadfast booking!');
      return;
    }

    setBookingOrderId(order.id);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/book-steadfast`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Steadfast Consignment booked! #${data.consignment_id || ''}`);
        loadOrders();
      } else {
        showToast(data.error || 'Failed to book with Steadfast');
      }
    } catch {
      showToast('Network error while booking Steadfast');
    } finally {
      setBookingOrderId(null);
    }
  };

  const handleDeleteOrder = async (id: string) => {
    setConfirmDeleteOrderId(null);
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });

      if (res.ok) {
        showToast('Order deleted');
        setOrders((prev) => prev.filter((o) => o.id !== id));
      } else {
        showToast('Failed to delete order');
      }
    } catch {
      showToast('Failed to delete order');
    }
  };

  const exportToCSV = () => {
    if (orders.length === 0) {
      showToast('No orders to export');
      return;
    }

    const headers = ['Order Number', 'Date', 'Customer Name', 'Phone', 'Address', 'Product', 'Qty', 'COD Amount', 'Delivery Zone', 'Delivery Charge', 'Total Amount', 'Status', 'Steadfast Consignment', 'Steadfast Tracking', 'Source'];
    const rows = orders.map((o) => [
      o.orderNumber,
      new Date(o.createdAt).toLocaleDateString(),
      `"${(o.customerName || '').replace(/"/g, '""')}"`,
      `"${o.customerPhone}"`,
      `"${(o.customerAddress || '').replace(/"/g, '""')}"`,
      `"${o.productName.replace(/"/g, '""')}"`,
      o.quantity,
      o.codAmount,
      o.deliveryLocation,
      o.deliveryCharge,
      o.totalAmount,
      o.status,
      o.steadfastConsignmentId || '',
      o.steadfastTrackingCode || '',
      o.source,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `giftghor_orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Orders exported to CSV');
  };

  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      o.orderNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.customerName && o.customerName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      o.customerPhone.includes(searchQuery) ||
      o.productName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.customerAddress && o.customerAddress.toLowerCase().includes(searchQuery.toLowerCase()));

    if (statusFilter === 'all') return matchesSearch;
    return matchesSearch && o.status === statusFilter;
  });

  const totalRevenue = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#0F0F10]">
            Orders
          </h2>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={openCreateModal}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Manual Order</span>
          </button>

          <button
            onClick={exportToCSV}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827] flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            title="Export CSV"
          >
            <Download className="w-3.5 h-3.5 text-[#6B7280]" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          <button
            onClick={() => loadOrders(false)}
            disabled={loading}
            className="p-2 rounded-lg text-[#6B7280] hover:text-[#0F0F10] bg-white border border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors shrink-0 cursor-pointer"
            title="Refresh Orders"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#0F0F10]' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
          <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] block">
            Total Orders
          </span>
          <span className="text-[22px] font-semibold text-[#0F0F10] mt-1 block font-mono tabular-nums">
            {orders.length}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
          <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] block">
            Total Value (COD)
          </span>
          <span className="text-[22px] font-semibold text-[#10B981] mt-1 block font-mono tabular-nums">
            ৳{totalRevenue.toLocaleString()}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
          <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] block">
            Steadfast Booked
          </span>
          <span className="text-[22px] font-semibold text-[#2563EB] mt-1 block font-mono tabular-nums">
            {orders.filter((o) => o.status === 'steadfast_booked').length}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
          <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] block">
            Pending
          </span>
          <span className="text-[22px] font-semibold text-[#D97706] mt-1 block font-mono tabular-nums">
            {orders.filter((o) => o.status === 'pending').length}
          </span>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-white p-2.5 rounded-xl border border-[#E5E7EB]">
        <div className="relative w-full md:w-80">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, phone, customer, product..."
            className="w-full text-xs pl-9 pr-3 py-2 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#111827] placeholder-[#6B7280] transition-colors"
          />
        </div>

        <div className="flex items-center gap-1 bg-[#F3F4F6] p-1 rounded-lg overflow-x-auto w-full md:w-auto scrollbar-hide">
          {['all', 'confirmed', 'steadfast_booked', 'pending', 'delivered', 'cancelled'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors capitalize cursor-pointer ${
                statusFilter === tab
                  ? 'bg-white text-[#0F0F10] border border-[#E5E7EB] font-semibold'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {tab.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        {loading && orders.length === 0 ? (
          <div className="p-12 text-center text-[#6B7280] text-xs flex flex-col items-center gap-2.5">
            <RefreshCw className="w-5 h-5 animate-spin text-[#0F0F10]" />
            <span className="font-medium">Loading orders...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-[#6B7280] text-xs">
            <ShoppingBag className="w-7 h-7 text-[#D1D5DB] mx-auto mb-2" />
            <p className="font-medium text-[#111827] text-sm">No orders found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#111827] tabular-nums">
              <thead className="bg-[#F9FAFB] text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Courier</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F9FAFB] transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#0F0F10]">{order.orderNumber}</div>
                      <div className="text-[11px] text-[#6B7280] font-mono flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3 text-[#6B7280]" />
                        <span>{new Date(order.createdAt).toLocaleDateString()}</span>
                      </div>
                      <span className="inline-block px-1.5 py-0.5 rounded bg-[#F9FAFB] border border-[#E5E7EB] text-[#6B7280] font-mono text-[10px] mt-1">
                        {order.source === 'chat' ? 'AI Chat' : 'Manual'}
                      </span>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#111827] flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#6B7280]" />
                        <span>{order.customerName || 'Guest'}</span>
                      </div>
                      <a
                        href={`tel:${order.customerPhone}`}
                        className="text-[11px] font-mono text-[#2563EB] hover:underline flex items-center gap-1 mt-0.5"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{order.customerPhone}</span>
                      </a>
                    </td>

                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-[12px] text-[#111827] leading-relaxed line-clamp-2" title={order.customerAddress}>
                        {order.customerAddress || <span className="text-[#6B7280]">Pending</span>}
                      </div>
                      <span className="text-[11px] font-mono text-[#6B7280] mt-0.5 inline-block">
                        {order.deliveryLocation === 'inside_dhaka' ? 'Inside Dhaka (৳70)' : 'Outside Dhaka (৳130)'}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-medium text-[#111827] line-clamp-1">{order.productName}</div>
                      <div className="text-[11px] font-mono text-[#6B7280]">Qty: {order.quantity} · ৳{order.codAmount}</div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-sm text-[#10B981]">৳{order.totalAmount}</div>
                      <div className="text-[11px] font-mono text-[#6B7280]">Fee: ৳{order.deliveryCharge}</div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <select
                        value={order.status}
                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                        className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border outline-none cursor-pointer bg-white ${
                          order.status === 'confirmed'
                            ? 'text-[#10B981] border-[#E5E7EB]'
                            : order.status === 'steadfast_booked'
                            ? 'text-[#2563EB] border-[#E5E7EB]'
                            : order.status === 'delivered'
                            ? 'text-[#0F0F10] border-[#E5E7EB]'
                            : order.status === 'cancelled'
                            ? 'text-[#DC2626] border-[#E5E7EB]'
                            : 'text-[#D97706] border-[#E5E7EB]'
                        }`}
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="steadfast_booked">Steadfast Booked</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {order.status === 'steadfast_booked' ? (
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-[#10B981] border border-emerald-200 w-fit">
                            <CheckCircle2 className="w-3 h-3" />
                            Booked
                          </span>
                          {order.steadfastConsignmentId && (
                            <span className="text-[10px] text-[#6B7280] font-mono block mt-0.5">
                              #{order.steadfastConsignmentId}
                            </span>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={() => handleBookSteadfast(order)}
                          disabled={bookingOrderId === order.id}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#111827] bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Truck className="w-3.5 h-3.5 text-[#0F0F10]" />
                          <span>{bookingOrderId === order.id ? 'Booking...' : 'Send Steadfast'}</span>
                        </button>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => {
                            const numeric = (order.orderNumber || order.id).replace(/\D/g, '') || order.orderNumber;
                            window.open(`/api/invoice/view/${encodeURIComponent(numeric)}`, '_blank', 'noopener,noreferrer');
                          }}
                          title="View Receipt"
                          className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#0F0F10] hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEditModal(order)}
                          title="Edit Order"
                          className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#0F0F10] hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteOrderId === order.id ? (
                          <button
                            onClick={() => handleDeleteOrder(order.id)}
                            title="Confirm Delete"
                            className="px-2 py-1 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Confirm?
                          </button>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteOrderId(order.id)}
                            title="Delete Order"
                            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#DC2626] hover:bg-[#F3F4F6] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-xl border border-[#E5E7EB] p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB] mb-4">
              <h3 className="font-semibold text-[15px] text-[#0F0F10]">
                {editingOrder ? `Edit Order #${editingOrder.orderNumber}` : 'Create Manual Order'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#0F0F10] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOrder} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#6B7280] mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Farhana Ahmed"
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6B7280] mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    required
                    placeholder="017xxxxxxxx"
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#6B7280] mb-1">Delivery Address *</label>
                <textarea
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  rows={2}
                  required
                  placeholder="House, Road, Area, Thana, District"
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-medium text-[#6B7280] mb-1">Product Name *</label>
                  <input
                    type="text"
                    value={formProduct}
                    onChange={(e) => setFormProduct(e.target.value)}
                    required
                    placeholder="Classic Leather Ladies Wallet"
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6B7280] mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={formQty}
                    onChange={(e) => setFormQty(Number(e.target.value))}
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#6B7280] mb-1">Product Price (৳)</label>
                  <input
                    type="number"
                    value={formCod}
                    onChange={(e) => setFormCod(Number(e.target.value))}
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6B7280] mb-1">Delivery Zone</label>
                  <select
                    value={formLocation}
                    onChange={(e) => {
                      const loc = e.target.value as any;
                      setFormLocation(loc);
                      setFormDeliveryCharge(loc === 'inside_dhaka' ? 70 : 130);
                    }}
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  >
                    <option value="inside_dhaka">Inside Dhaka</option>
                    <option value="outside_dhaka">Outside Dhaka</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#6B7280] mb-1">Delivery Fee (৳)</label>
                  <input
                    type="number"
                    value={formDeliveryCharge}
                    onChange={(e) => setFormDeliveryCharge(Number(e.target.value))}
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between font-medium text-xs text-[#111827]">
                <span>Total Cash On Delivery (COD)</span>
                <span className="text-[#0F0F10] font-mono font-semibold text-base tabular-nums">
                  ৳{Number(formCod) + Number(formDeliveryCharge)} BDT
                </span>
              </div>

              <div>
                <label className="block font-medium text-[#6B7280] mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Call before delivery"
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F9FAFB] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg bg-[#0F0F10] hover:bg-[#1F2937] text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'Saving...' : editingOrder ? 'Update Order' : 'Save Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
