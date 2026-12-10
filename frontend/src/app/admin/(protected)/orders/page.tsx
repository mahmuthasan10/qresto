'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useOrderStore, Order, OrderStatus } from '@/stores/orderStore';
import { useTableStore } from '@/stores/tableStore';
import { Button, Card, CardBody, Modal, Tabs, Input } from '@/components/ui';
import {
    Search,
    Eye,
    ChevronLeft,
    ChevronRight,
    CheckCircle,
    XCircle,
    ChefHat,
    Bell
} from 'lucide-react';
import { useSocket } from '@/lib/socket';
import toast from 'react-hot-toast';

const statusLabels: Record<OrderStatus, string> = {
    pending: 'Beklemede',
    confirmed: 'Onaylandı',
    preparing: 'Hazırlanıyor',
    ready: 'Hazır',
    completed: 'Tamamlandı',
    cancelled: 'İptal',
};

const statusColors: Record<OrderStatus, string> = {
    pending: 'bg-yellow-100 text-yellow-800',
    confirmed: 'bg-blue-100 text-blue-800',
    preparing: 'bg-orange-100 text-orange-800',
    ready: 'bg-green-100 text-green-800',
    completed: 'bg-gray-100 text-gray-800',
    cancelled: 'bg-red-100 text-red-800',
};

export default function OrdersPage() {
    const searchParams = useSearchParams();
    const queryOrderId = searchParams.get('id');

    const {
        orders,
        isLoading,
        filters,
        pagination,
        fetchOrders,
        updateOrderStatus,
        cancelOrder,
        setFilters,
        setPage,
        addOrder,
        updateOrder,
    } = useOrderStore();

    const { tables, fetchTables } = useTableStore();
    const socket = useSocket();

    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
    const [showCancelModal, setShowCancelModal] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [dateRange, setDateRange] = useState<'all' | 'today' | '7days' | '30days'>('all');

    useEffect(() => {
        fetchOrders();
        fetchTables();
    }, [fetchOrders, fetchTables, filters, pagination.page]);

    // Handle incoming URL ?id= parameter
    useEffect(() => {
        if (queryOrderId && orders.length > 0) {
            const found = orders.find(o => o.id.toString() === queryOrderId);
            if (found) {
                const timer = setTimeout(() => {
                    setSelectedOrder(found);
                    setShowDetailModal(true);
                }, 0);
                return () => clearTimeout(timer);
            }
        }
    }, [queryOrderId, orders]);

    // WebSocket listeners
    useEffect(() => {
        if (!socket) return;

        socket.on('new_order', (order: Order) => {
            addOrder(order);
            toast.success(`Yeni sipariş: ${order.orderNumber}`, {
                icon: '🔔',
            });
        });

        socket.on('order_status_updated', (data: { orderId: number; status: OrderStatus }) => {
            updateOrder(data.orderId, { status: data.status });
            if (selectedOrder && selectedOrder.id === data.orderId) {
                setSelectedOrder(prev => prev ? { ...prev, status: data.status } : null);
            }
        });

        return () => {
            socket.off('new_order');
            socket.off('order_status_updated');
        };
    }, [socket, addOrder, updateOrder, selectedOrder]);

    const handleSearch = () => {
        setFilters({ search: searchTerm });
    };

    const handleDateRangeChange = (range: 'all' | 'today' | '7days' | '30days') => {
        setDateRange(range);
        const now = new Date();
        let startDate: string | undefined = undefined;

        if (range === 'today') {
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            startDate = today.toISOString();
        } else if (range === '7days') {
            const past7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            startDate = past7.toISOString();
        } else if (range === '30days') {
            const past30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            startDate = past30.toISOString();
        }

        setFilters({
            startDate,
            endDate: startDate ? now.toISOString() : undefined,
        });
    };

    const openDetailModal = (order: Order) => {
        setSelectedOrder(order);
        setShowDetailModal(true);
    };

    const handleStatusUpdate = async (status: OrderStatus) => {
        if (!selectedOrder) return;

        const success = await updateOrderStatus(selectedOrder.id, status);
        if (success) {
            toast.success(`Sipariş durumu güncellendi: ${statusLabels[status]}`);
            setSelectedOrder({ ...selectedOrder, status });
        } else {
            toast.error(useOrderStore.getState().error || 'Durum güncellenemedi');
        }
    };

    const openCancelModal = () => {
        setCancelReason('');
        setShowCancelModal(true);
    };

    const handleCancel = async () => {
        if (!selectedOrder) return;

        const trimmed = cancelReason.trim();
        if (trimmed.length < 3) {
            toast.error('İptal nedeni en az 3 karakter olmalıdır');
            return;
        }

        const success = await cancelOrder(selectedOrder.id, trimmed);
        if (success) {
            toast.success('Sipariş iptal edildi');
            setShowCancelModal(false);
            setShowDetailModal(false);
        } else {
            toast.error(useOrderStore.getState().error || 'İptal işlemi başarısız');
        }
    };

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('tr-TR', {
            style: 'currency',
            currency: 'TRY',
            minimumFractionDigits: 0,
        }).format(amount);
    };

    const formatDateTime = (dateString?: string) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleString('tr-TR');
    };

    const formatTimeOnly = (dateString?: string) => {
        if (!dateString) return '';
        return new Date(dateString).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    };

    const getNextStatus = (currentStatus: OrderStatus): OrderStatus | null => {
        const flow: Partial<Record<OrderStatus, OrderStatus>> = {
            pending: 'confirmed',
            confirmed: 'preparing',
            preparing: 'ready',
            ready: 'completed',
        };
        return flow[currentStatus] || null;
    };

    const canCancel = (status: OrderStatus) => {
        return ['pending', 'confirmed', 'preparing'].includes(status);
    };

    const totalPages = Math.ceil(pagination.total / pagination.limit);

    const statusTabs = [
        { id: 'all', label: 'Tümü' },
        { id: 'pending', label: 'Beklemede' },
        { id: 'confirmed', label: 'Onaylandı' },
        { id: 'preparing', label: 'Hazırlanıyor' },
        { id: 'ready', label: 'Hazır' },
        { id: 'completed', label: 'Tamamlandı' },
        { id: 'cancelled', label: 'İptal' },
    ];

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h2 className="text-xl font-semibold text-gray-900">Sipariş Yönetimi</h2>
            </div>

            {/* Filters Row */}
            <div className="space-y-3">
                {/* Status Tabs */}
                <div className="overflow-x-auto">
                    <Tabs
                        tabs={statusTabs}
                        activeTab={filters.status || 'all'}
                        onTabChange={(id) => setFilters({ status: id as OrderStatus | 'all' })}
                        variant="pills"
                    />
                </div>

                {/* Sub Filters: Search, Table, Date Range */}
                <div className="flex flex-wrap items-center gap-3">
                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                            placeholder="Sipariş no..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                            className="pl-9 w-44 text-sm"
                        />
                    </div>

                    {/* Table Select */}
                    <select
                        value={filters.tableId || ''}
                        onChange={(e) => setFilters({ tableId: e.target.value ? parseInt(e.target.value) : undefined })}
                        className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    >
                        <option value="">Tüm Masalar</option>
                        {tables.map(table => (
                            <option key={table.id} value={table.id}>
                                Masa {table.tableNumber}
                            </option>
                        ))}
                    </select>

                    {/* Date Range Select */}
                    <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg text-xs font-medium text-gray-600">
                        <button
                            type="button"
                            onClick={() => handleDateRangeChange('all')}
                            className={`px-2.5 py-1.5 rounded-md transition ${dateRange === 'all' ? 'bg-white text-gray-900 shadow-sm' : 'hover:text-gray-900'}`}
                        >
                            Tüm Zamanlar
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDateRangeChange('today')}
                            className={`px-2.5 py-1.5 rounded-md transition ${dateRange === 'today' ? 'bg-white text-gray-900 shadow-sm' : 'hover:text-gray-900'}`}
                        >
                            Bugün
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDateRangeChange('7days')}
                            className={`px-2.5 py-1.5 rounded-md transition ${dateRange === '7days' ? 'bg-white text-gray-900 shadow-sm' : 'hover:text-gray-900'}`}
                        >
                            Son 7 Gün
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDateRangeChange('30days')}
                            className={`px-2.5 py-1.5 rounded-md transition ${dateRange === '30days' ? 'bg-white text-gray-900 shadow-sm' : 'hover:text-gray-900'}`}
                        >
                            Son 30 Gün
                        </button>
                    </div>
                </div>
            </div>

            {/* Orders Table */}
            <Card>
                <CardBody className="p-0 overflow-x-auto">
                    {isLoading && orders.length === 0 ? (
                        <div className="p-8 text-center text-gray-400">Yükleniyor...</div>
                    ) : orders.length === 0 ? (
                        <div className="p-8 text-center text-gray-500">
                            <Bell className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                            <p>Sipariş bulunamadı</p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-gray-200 bg-gray-50 text-gray-500 uppercase text-xs">
                                    <th className="py-3 px-4 font-semibold">Sipariş No</th>
                                    <th className="py-3 px-4 font-semibold">Masa</th>
                                    <th className="py-3 px-4 font-semibold">Tutar</th>
                                    <th className="py-3 px-4 font-semibold">Durum</th>
                                    <th className="py-3 px-4 font-semibold">Tarih</th>
                                    <th className="py-3 px-4 font-semibold text-right">İşlemler</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {orders.map((order) => (
                                    <tr key={order.id} className="hover:bg-gray-50/70 transition">
                                        <td className="py-3 px-4 font-mono font-medium text-gray-900">
                                            {order.orderNumber}
                                        </td>
                                        <td className="py-3 px-4 font-semibold text-gray-700">
                                            Masa {order.tableNumber}
                                        </td>
                                        <td className="py-3 px-4 font-semibold text-gray-900">
                                            {formatCurrency(order.totalAmount)}
                                        </td>
                                        <td className="py-3 px-4">
                                            <span
                                                className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                                    statusColors[order.status]
                                                }`}
                                            >
                                                {statusLabels[order.status]}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-gray-500">
                                            {formatDateTime(order.createdAt)}
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            <button
                                                onClick={() => openDetailModal(order)}
                                                className="inline-flex items-center gap-1 px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md text-xs font-medium transition"
                                            >
                                                <Eye className="w-3.5 h-3.5" />
                                                Detay
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </CardBody>
            </Card>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                    <p className="text-sm text-gray-500">
                        Toplam {pagination.total} sipariş
                    </p>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={pagination.page === 1}
                            onClick={() => setPage(pagination.page - 1)}
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <span className="text-sm font-medium text-gray-700">
                            {pagination.page} / {totalPages}
                        </span>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={pagination.page >= totalPages}
                            onClick={() => setPage(pagination.page + 1)}
                        >
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
            )}

            {/* Order Detail Modal / Drawer with Timeline */}
            <Modal
                isOpen={showDetailModal}
                onClose={() => setShowDetailModal(false)}
                title={`Sipariş ${selectedOrder?.orderNumber}`}
            >
                {selectedOrder && (
                    <div className="space-y-6">
                        {/* Status & Info */}
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-base font-bold text-gray-900">Masa {selectedOrder.tableNumber}</p>
                                <p className="text-xs text-gray-400">{formatDateTime(selectedOrder.createdAt)}</p>
                            </div>
                            <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full ${statusColors[selectedOrder.status]}`}>
                                {statusLabels[selectedOrder.status]}
                            </span>
                        </div>

                        {/* Visual Timeline */}
                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Zaman Çizelgesi</h4>
                            {selectedOrder.status === 'cancelled' ? (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-xs text-gray-600">
                                        <span>Sipariş Alındı</span>
                                        <span>{formatTimeOnly(selectedOrder.createdAt)}</span>
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-red-600 font-semibold border-t pt-2">
                                        <span>İptal Edildi: {selectedOrder.cancellationReason || 'Sebep belirtilmedi'}</span>
                                        <span>{formatTimeOnly(selectedOrder.cancelledAt)}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                                    <div className={`p-2 rounded-lg border ${selectedOrder.createdAt ? 'bg-green-50 border-green-200 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                                        <p className="font-semibold">Alındı</p>
                                        <p className="text-[10px] mt-0.5">{formatTimeOnly(selectedOrder.createdAt)}</p>
                                    </div>
                                    <div className={`p-2 rounded-lg border ${selectedOrder.confirmedAt ? 'bg-green-50 border-green-200 text-green-700' : selectedOrder.status === 'confirmed' ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-gray-100 text-gray-400'}`}>
                                        <p className="font-semibold">Onaylandı</p>
                                        <p className="text-[10px] mt-0.5">{formatTimeOnly(selectedOrder.confirmedAt)}</p>
                                    </div>
                                    <div className={`p-2 rounded-lg border ${selectedOrder.readyAt ? 'bg-green-50 border-green-200 text-green-700' : selectedOrder.status === 'preparing' ? 'bg-orange-50 border-orange-200 text-orange-700' : 'bg-gray-100 text-gray-400'}`}>
                                        <p className="font-semibold">Hazırlandı</p>
                                        <p className="text-[10px] mt-0.5">{formatTimeOnly(selectedOrder.readyAt)}</p>
                                    </div>
                                    <div className={`p-2 rounded-lg border ${selectedOrder.completedAt ? 'bg-green-50 border-green-200 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                                        <p className="font-semibold">Teslim</p>
                                        <p className="text-[10px] mt-0.5">{formatTimeOnly(selectedOrder.completedAt)}</p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Items */}
                        <div>
                            <h4 className="font-medium text-gray-900 mb-2">Sipariş Kalemleri</h4>
                            <div className="bg-gray-50 rounded-lg divide-y border border-gray-100">
                                {selectedOrder.orderItems.map((item) => (
                                    <div key={item.id} className="p-3 flex justify-between items-start">
                                        <div>
                                            <p className="font-medium text-gray-900 text-sm">
                                                {item.quantity}x {item.itemName}
                                            </p>
                                            {item.notes && (
                                                <p className="text-xs text-orange-600 mt-0.5">Not: {item.notes}</p>
                                            )}
                                        </div>
                                        <p className="font-semibold text-gray-800 text-sm">
                                            {formatCurrency(item.subtotal)}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Customer Notes */}
                        {selectedOrder.customerNotes && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                                <p className="text-xs font-semibold text-amber-800 uppercase">Müşteri Notu</p>
                                <p className="text-sm text-amber-900 mt-1">{selectedOrder.customerNotes}</p>
                            </div>
                        )}

                        {/* Total */}
                        <div className="flex justify-between items-center pt-3 border-t">
                            <span className="font-medium text-gray-700">Toplam Tutar</span>
                            <span className="text-xl font-bold text-orange-600">
                                {formatCurrency(selectedOrder.totalAmount)}
                            </span>
                        </div>

                        {/* Status Action Buttons */}
                        {!['completed', 'cancelled'].includes(selectedOrder.status) && (
                            <div className="flex gap-2 pt-2">
                                {getNextStatus(selectedOrder.status) && (
                                    <Button
                                        className="flex-1"
                                        onClick={() => handleStatusUpdate(getNextStatus(selectedOrder.status)!)}
                                    >
                                        {selectedOrder.status === 'pending' && <CheckCircle className="w-4 h-4 mr-2" />}
                                        {selectedOrder.status === 'confirmed' && <ChefHat className="w-4 h-4 mr-2" />}
                                        {selectedOrder.status === 'preparing' && <Bell className="w-4 h-4 mr-2" />}
                                        {selectedOrder.status === 'ready' && <CheckCircle className="w-4 h-4 mr-2" />}
                                        İlerlet: {statusLabels[getNextStatus(selectedOrder.status)!]}
                                    </Button>
                                )}
                                {canCancel(selectedOrder.status) && (
                                    <Button variant="danger" onClick={openCancelModal}>
                                        <XCircle className="w-4 h-4 mr-2" />
                                        İptal Et
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Cancel Reason Modal */}
            <Modal
                isOpen={showCancelModal}
                onClose={() => setShowCancelModal(false)}
                title="Siparişi İptal Et"
            >
                <div className="space-y-4">
                    <p className="text-sm text-gray-600">
                        <strong>{selectedOrder?.orderNumber}</strong> numaralı siparişi iptal etmek istediğinize emin misiniz? İptal işlemi geri alınamaz.
                    </p>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            İptal Nedeni * (en az 3 karakter)
                        </label>
                        <input
                            type="text"
                            required
                            minLength={3}
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Örn: Müşteri ayrıldı, ürün tükendi..."
                            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-none text-sm"
                        />
                    </div>
                    <div className="flex justify-end gap-3 pt-2">
                        <Button variant="ghost" onClick={() => setShowCancelModal(false)}>
                            Vazgeç
                        </Button>
                        <Button
                            variant="danger"
                            disabled={cancelReason.trim().length < 3}
                            onClick={handleCancel}
                        >
                            İptali Onayla
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
