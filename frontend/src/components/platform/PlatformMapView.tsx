'use client';

import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import Link from 'next/link';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet marker icon issue in Next.js bundler
const DefaultIcon = L.icon({
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

export interface MapRestaurant {
    id: number;
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    subscriptionPlan: string;
    isActive: boolean;
}

interface MapProps {
    restaurants: MapRestaurant[];
}

function MapBoundsUpdater({ restaurants }: { restaurants: MapRestaurant[] }) {
    const map = useMap();

    useEffect(() => {
        const timer = setTimeout(() => {
            map.invalidateSize();
            const validCoords = restaurants
                .filter(r => r.latitude !== null && r.longitude !== null && (r.latitude !== 0 || r.longitude !== 0))
                .map(r => [r.latitude as number, r.longitude as number] as [number, number]);

            if (validCoords.length > 0) {
                const bounds = L.latLngBounds(validCoords);
                map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
            } else {
                // Default Turkey bounds
                map.fitBounds([[36, 26], [42, 45]]);
            }
        }, 100);

        return () => clearTimeout(timer);
    }, [restaurants, map]);

    return null;
}

export default function PlatformMapView({ restaurants }: MapProps) {
    const validRestaurants = restaurants.filter(
        r => r.latitude !== null && r.longitude !== null && (r.latitude !== 0 || r.longitude !== 0)
    );

    return (
        <div className="w-full h-[520px] rounded-2xl overflow-hidden border border-slate-800 relative z-0">
            <MapContainer
                center={[39.0, 35.0]}
                zoom={6}
                scrollWheelZoom={true}
                className="w-full h-full"
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <MapBoundsUpdater restaurants={validRestaurants} />

                {validRestaurants.map((r) => (
                    <Marker
                        key={r.id}
                        position={[r.latitude as number, r.longitude as number]}
                    >
                        <Popup className="qresto-map-popup">
                            <div className="p-1 space-y-1 text-slate-900">
                                <p className="font-bold text-sm">{r.name}</p>
                                <p className="text-xs text-slate-600">Plan: <span className="font-semibold uppercase">{r.subscriptionPlan}</span></p>
                                <p className="text-xs">
                                    Durum:{' '}
                                    <span className={`font-semibold ${r.isActive ? 'text-emerald-600' : 'text-red-600'}`}>
                                        {r.isActive ? 'Aktif' : 'Askıda'}
                                    </span>
                                </p>
                                {r.address && <p className="text-[11px] text-slate-500 truncate max-w-[200px]">{r.address}</p>}
                                <div className="pt-1.5 border-t border-slate-200">
                                    <Link
                                        href={`/platform/restaurants/${r.id}`}
                                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                                    >
                                        İşletmeye Git →
                                    </Link>
                                </div>
                            </div>
                        </Popup>
                    </Marker>
                ))}
            </MapContainer>
        </div>
    );
}
