'use client';

import { useEffect, useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useKitchenStore, KitchenOrder, KitchenOrderStatus, playNotificationSound } from '@/stores/kitchenStore';
import { useAuthStore } from '@/stores/authStore';
import { useSocket } from '@/lib/socket';
import { OrderCard } from '@/components/kitchen';
import ConnectionIndicator from '@/components/ConnectionIndicator';
import {
    Volume2,
    VolumeX,
    RefreshCw,
    ChefHat,
    Printer,
    Maximize,
    Minimize,
    LogOut
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';

export default function AdminKitchenPage() {
    const router = useRouter();
    const { logout } = useAuthStore();
    const {
        orders,
        selectedOrderId,
        soundEnabled,
        isLoading,
        lastUpdated,
        fetchOrders,
        updateOrderStatus,
        addOrder,
        updateOrder,
        removeOrder,
        selectOrder,
        toggleSound,
    } = useKitchenStore();

    const socket = useSocket();
    const refreshIntervalRef = useRef<NodeJS.Timeout | undefined>(undefined);
    const isClient = useSyncExternalStore(() => () => {}, () => true, () => false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const handleNewOrder = useCallback((order: KitchenOrder) => {
        addOrder(order);
        if (soundEnabled) {
            playNotificationSound().catch(console.error);
        }
        toast.success(`Yeni sipariş: #${order.orderNumber}`, {
            icon: '🔔',
            duration: 5000,
        });
    }, [soundEnabled, addOrder]);

    const handleStatusUpdate = useCallback((data: { orderId: number; status: KitchenOrderStatus }) => {
        if (data.status === 'completed' || data.status === 'cancelled') {
            removeOrder(data.orderId);
        } else {
            updateOrder(data.orderId, { status: data.status });
        }
    }, [updateOrder, removeOrder]);

    useEffect(() => {
        fetchOrders();
        refreshIntervalRef.current = setInterval(() => {
            fetchOrders();
        }, 30000);

        return () => {
            if (refreshIntervalRef.current) {
                clearInterval(refreshIntervalRef.current);
            }
        };
    }, [fetchOrders]);

    useEffect(() => {
        if (!socket || !socket.connected) return;

        socket.on('new_order', handleNewOrder);
        socket.on('order_status_updated', handleStatusUpdate);
        socket.on('connect', () => {
            fetchOrders();
        });

        return () => {
            socket.off('new_order', handleNewOrder);
            socket.off('order_status_updated', handleStatusUpdate);
            socket.off('connect');
        };
    }, [socket, handleNewOrder, handleStatusUpdate, fetchOrders]);

    // Section 6.5: Butonlar: Yeni -> Kabul (confirmed), Hazirlaniyor -> Hazir (ready), Hazir -> Teslim (completed)
    const handleStatusUpdateClick = useCallback(async (orderId: number, currentStatus: KitchenOrderStatus) => {
        let nextStatus: KitchenOrderStatus | null = null;
        if (currentStatus === 'pending') {
            nextStatus = 'confirmed';
        } else if (currentStatus === 'confirmed' || currentStatus === 'preparing') {
            nextStatus = 'ready';
        } else if (currentStatus === 'ready') {
            nextStatus = 'completed';
        }

        if (!nextStatus) return;

        const success = await updateOrderStatus(orderId, nextStatus);
        if (success) {
            toast.success('Sipariş durumu güncellendi');
        }
    }, [updateOrderStatus]);

    const onDragEnd = async (result: DropResult) => {
        const { destination, source, draggableId } = result;
        if (!destination) return;
        if (destination.droppableId === source.droppableId && destination.index === source.index) return;

        const orderId = parseInt(draggableId);
        const targetColumn = destination.droppableId;
        let newStatus: KitchenOrderStatus = 'confirmed';

        if (targetColumn === 'pending') newStatus = 'pending';
        else if (targetColumn === 'preparing') newStatus = 'preparing';
        else if (targetColumn === 'ready') newStatus = 'ready';

        await updateOrderStatus(orderId, newStatus);
    };

    const handleEnableAudio = async () => {
        try {
            await playNotificationSound();
            if (!soundEnabled) {
                toggleSound();
            }
            toast.success('Sesli uyarılar açıldı 🔊');
        } catch {
            toast.error('Ses başlatılamadı');
        }
    };

    const handleLogout = () => {
        logout();
        router.push('/admin/login');
    };

    // Section 6.5: Üç kolon: Yeni (pending), Hazırlanıyor (confirmed+preparing), Hazır (ready)
    const pendingOrders = orders.filter(o => o.status === 'pending');
    const preparingOrders = orders.filter(o => o.status === 'confirmed' || o.status === 'preparing');
    const readyOrders = orders.filter(o => o.status === 'ready');

    const formatTime = (date: Date | null) => {
        if (!date) return '--:--';
        return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    };

    const handlePrint = () => {
        const allOrders = [...pendingOrders, ...preparingOrders, ...readyOrders];
        if (allOrders.length === 0) {
            toast.error('Yazdırılacak sipariş yok');
            return;
        }

        const statusLabels: Record<string, string> = {
            pending: 'YENİ', confirmed: 'HAZIRLANIYOR',
            preparing: 'HAZIRLANIYOR', ready: 'HAZIR'
        };

        const now = new Date().toLocaleString('tr-TR');
        const printContent = `
            <!DOCTYPE html>
            <html><head><meta charset="utf-8">
            <title>Mutfak Siparişleri</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: 'Courier New', monospace; font-size: 12px; padding: 10px; }
                h1 { font-size: 16px; text-align: center; margin-bottom: 4px; }
                .date { text-align: center; font-size: 10px; margin-bottom: 12px; color: #666; }
                .order { border: 2px solid #000; margin-bottom: 10px; padding: 8px; page-break-inside: avoid; }
                .order-header { display: flex; justify-content: space-between; font-weight: bold; font-size: 14px; border-bottom: 1px dashed #000; padding-bottom: 4px; margin-bottom: 6px; }
                .status { padding: 2px 6px; border: 1px solid #000; font-size: 10px; }
                .items { list-style: none; }
                .items li { padding: 2px 0; font-size: 13px; }
                .items .qty { font-weight: bold; }
                .items .note { font-size: 10px; color: #555; padding-left: 20px; }
                .time { font-size: 10px; color: #666; margin-top: 4px; }
                @media print { body { padding: 0; } }
            </style></head><body>
            <h1>MUTFAK SİPARİŞLERİ</h1>
            <div class="date">${now}</div>
            ${allOrders.map(order => `
                <div class="order">
                    <div class="order-header">
                        <span>#${order.orderNumber} - Masa ${order.tableNumber}</span>
                        <span class="status">${statusLabels[order.status] || order.status}</span>
                    </div>
                    <ul class="items">
                        ${order.orderItems.map(item => `
                            <li><span class="qty">${item.quantity}x</span> ${item.itemName}</li>
                            ${item.notes ? `<li class="note">Not: ${item.notes}</li>` : ''}
                        `).join('')}
                    </ul>
                    <div class="time">${new Date(order.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</div>
                </div>
            `).join('')}
            </body></html>
        `;

        const printWindow = window.open('', '_blank', 'width=400,height=600');
        if (printWindow) {
            printWindow.document.write(printContent);
            printWindow.document.close();
            printWindow.focus();
            printWindow.print();
            printWindow.close();
        }
    };

    if (!isClient) {
        return <div className="flex items-center justify-center min-h-[50vh]">Yükleniyor...</div>;
    }

    return (
        <div className={isFullscreen ? 'fixed inset-0 z-50 bg-gray-900 overflow-y-auto flex flex-col' : '-m-4 lg:-m-6'}>
            {/* Audio Unlock Banner if sound is not yet enabled */}
            {!soundEnabled && (
                <div className="bg-amber-500 text-black px-4 py-2 text-xs font-semibold flex items-center justify-between">
                    <span>🔔 Yeni siparişlerde sesli uyarı almak için lütfen sesi açın:</span>
                    <button
                        onClick={handleEnableAudio}
                        className="bg-black text-white px-3 py-1 rounded text-xs hover:bg-gray-800 transition"
                    >
                        Sesi Aç 🔊
                    </button>
                </div>
            )}

            {/* Kitchen Header */}
            <div className="bg-gray-900 text-white px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-gray-800">
                <div className="flex items-center gap-3">
                    <ChefHat className="w-6 h-6 text-orange-500" />
                    <div>
                        <h2 className="text-lg font-bold">Mutfak Ekranı</h2>
                        {isFullscreen && <span className="text-[10px] text-gray-400">Tam Ekran Modu</span>}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:gap-3">
                    {/* Badge counts */}
                    <div className="flex items-center gap-2">
                        <div className="bg-red-600 text-white px-2.5 py-1 rounded-lg">
                            <span className="text-base font-bold">{pendingOrders.length}</span>
                            <span className="text-xs ml-1 hidden sm:inline">Yeni</span>
                        </div>
                        <div className="bg-orange-600 text-white px-2.5 py-1 rounded-lg">
                            <span className="text-base font-bold">{preparingOrders.length}</span>
                            <span className="text-xs ml-1 hidden sm:inline">Hazırlanıyor</span>
                        </div>
                        <div className="bg-green-600 text-white px-2.5 py-1 rounded-lg">
                            <span className="text-base font-bold">{readyOrders.length}</span>
                            <span className="text-xs ml-1 hidden sm:inline">Hazır</span>
                        </div>
                    </div>

                    <div className="text-gray-400 text-xs hidden md:block">
                        Son: {formatTime(lastUpdated)}
                    </div>

                    <ConnectionIndicator showText={false} />

                    {/* Sound button */}
                    <button
                        onClick={soundEnabled ? toggleSound : handleEnableAudio}
                        className={`p-2 rounded-lg transition-colors ${soundEnabled ? 'bg-green-600 hover:bg-green-700' : 'bg-gray-700 hover:bg-gray-600'}`}
                        title={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
                    >
                        {soundEnabled ? <Volume2 className="w-5 h-5 text-white" /> : <VolumeX className="w-5 h-5 text-gray-400" />}
                    </button>

                    {/* Refresh button */}
                    <button
                        onClick={() => fetchOrders()}
                        className="p-2 bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors"
                        title="Yenile"
                    >
                        <RefreshCw className={`w-5 h-5 text-gray-300 ${isLoading ? 'animate-spin' : ''}`} />
                    </button>

                    {/* Print button */}
                    <button
                        onClick={handlePrint}
                        className="p-2 bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors"
                        title="Yazdır"
                    >
                        <Printer className="w-5 h-5 text-gray-300" />
                    </button>

                    {/* Fullscreen Toggle */}
                    <button
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        className="p-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg transition-colors flex items-center gap-1.5 text-xs font-medium"
                        title={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran (Sidebar Gizle)'}
                    >
                        {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                        <span className="hidden sm:inline">{isFullscreen ? 'Çık' : 'Tam Ekran'}</span>
                    </button>

                    {/* Fullscreen Logout button */}
                    {isFullscreen && (
                        <button
                            onClick={handleLogout}
                            className="p-2 bg-red-600/80 hover:bg-red-600 text-white rounded-lg transition-colors"
                            title="Çıkış Yap"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>

            {/* Kanban Board */}
            <DragDropContext onDragEnd={onDragEnd}>
                <div className="p-3 lg:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 flex-1">
                    {/* Column 1: New (pending) */}
                    <div className="flex flex-col min-h-[300px]">
                        <div className="bg-red-600 text-white px-4 py-3 rounded-t-xl flex items-center justify-between">
                            <h3 className="text-base font-bold tracking-wide">YENİ SİPARİŞLER</h3>
                            <span className="bg-white text-red-600 w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                                {pendingOrders.length}
                            </span>
                        </div>
                        <Droppable droppableId="pending">
                            {(provided) => (
                                <div
                                    ref={provided.innerRef}
                                    {...provided.droppableProps}
                                    className="bg-red-50/50 flex-1 p-3 rounded-b-xl overflow-y-auto space-y-3 border-2 border-t-0 border-red-200"
                                >
                                    {pendingOrders.map((order, index) => (
                                        <Draggable key={order.id} draggableId={order.id.toString()} index={index}>
                                            {(provided) => (
                                                <div
                                                    ref={provided.innerRef}
                                                    {...provided.draggableProps}
                                                    {...provided.dragHandleProps}
                                                    style={{ ...provided.draggableProps.style }}
                                                >
                                                    <OrderCard
                                                        order={order}
                                                        isSelected={selectedOrderId === order.id}
                                                        onSelect={() => selectOrder(order.id)}
                                                        onStatusUpdate={() => handleStatusUpdateClick(order.id, order.status)}
                                                    />
                                                </div>
                                            )}
                                        </Draggable>
                                    ))}
                                    {provided.placeholder}
                                    {pendingOrders.length === 0 && (
                                        <div className="text-center text-gray-400 py-12 text-sm">
                                            Yeni sipariş yok
                                        </div>
                                    )}
                                </div>
                            )}
                        </Droppable>
                    </div>

                    {/* Column 2: Preparing (confirmed + preparing) */}
                    <div className="flex flex-col min-h-[300px]">
                        <div className="bg-orange-500 text-white px-4 py-3 rounded-t-xl flex items-center justify-between">
                            <h3 className="text-base font-bold tracking-wide">HAZIRLANIYOR</h3>
                            <span className="bg-white text-orange-600 w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                                {preparingOrders.length}
                            </span>
                        </div>
                        <Droppable droppableId="preparing">
                            {(provided) => (
                                <div
                                    ref={provided.innerRef}
                                    {...provided.droppableProps}
                                    className="bg-orange-50/50 flex-1 p-3 rounded-b-xl overflow-y-auto space-y-3 border-2 border-t-0 border-orange-200"
                                >
                                    {preparingOrders.map((order, index) => (
                                        <Draggable key={order.id} draggableId={order.id.toString()} index={index}>
                                            {(provided) => (
                                                <div
                                                    ref={provided.innerRef}
                                                    {...provided.draggableProps}
                                                    {...provided.dragHandleProps}
                                                    style={{ ...provided.draggableProps.style }}
                                                >
                                                    <OrderCard
                                                        order={order}
                                                        isSelected={selectedOrderId === order.id}
                                                        onSelect={() => selectOrder(order.id)}
                                                        onStatusUpdate={() => handleStatusUpdateClick(order.id, order.status)}
                                                    />
                                                </div>
                                            )}
                                        </Draggable>
                                    ))}
                                    {provided.placeholder}
                                    {preparingOrders.length === 0 && (
                                        <div className="text-center text-gray-400 py-12 text-sm">
                                            Hazırlanan sipariş yok
                                        </div>
                                    )}
                                </div>
                            )}
                        </Droppable>
                    </div>

                    {/* Column 3: Ready (ready) */}
                    <div className="flex flex-col min-h-[300px]">
                        <div className="bg-green-600 text-white px-4 py-3 rounded-t-xl flex items-center justify-between">
                            <h3 className="text-base font-bold tracking-wide">HAZIR</h3>
                            <span className="bg-white text-green-600 w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                                {readyOrders.length}
                            </span>
                        </div>
                        <Droppable droppableId="ready">
                            {(provided) => (
                                <div
                                    ref={provided.innerRef}
                                    {...provided.droppableProps}
                                    className="bg-green-50/50 flex-1 p-3 rounded-b-xl overflow-y-auto space-y-3 border-2 border-t-0 border-green-200"
                                >
                                    {readyOrders.map((order, index) => (
                                        <Draggable key={order.id} draggableId={order.id.toString()} index={index}>
                                            {(provided) => (
                                                <div
                                                    ref={provided.innerRef}
                                                    {...provided.draggableProps}
                                                    {...provided.dragHandleProps}
                                                    style={{ ...provided.draggableProps.style }}
                                                >
                                                    <OrderCard
                                                        order={order}
                                                        isSelected={selectedOrderId === order.id}
                                                        onSelect={() => selectOrder(order.id)}
                                                        onStatusUpdate={() => handleStatusUpdateClick(order.id, order.status)}
                                                    />
                                                </div>
                                            )}
                                        </Draggable>
                                    ))}
                                    {provided.placeholder}
                                    {readyOrders.length === 0 && (
                                        <div className="text-center text-gray-400 py-12 text-sm">
                                            Servis bekleyen yok
                                        </div>
                                    )}
                                </div>
                            )}
                        </Droppable>
                    </div>
                </div>
            </DragDropContext>
        </div>
    );
}
