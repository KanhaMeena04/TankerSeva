import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  Crosshair,
  Edit3,
  Layers,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrencyMinor, type CityDTO } from '@tankerseva/shared-types';
import { PageHeader, StatusPill, type PillTone } from '../components/AdminUi';
import {
  INDORE_DEFAULT,
  ServiceAreaMapPicker,
  type GeoPickedAddress,
} from '../components/ServiceAreaMapPicker';
import { adminApi, adminHttpClient } from '../services/api';

interface ZoneRow {
  id: string;
  cityId: string;
  cityName?: string;
  cityCode?: string;
  cityState?: string;
  name: string;
  code: string;
  state?: string;
  district?: string;
  village?: string;
  pincode?: string;
  baseFeeMinor?: number;
  minOrderMinor?: number;
  peakSurgeMinor?: number;
  isActive: boolean;
  radiusKm: number;
  maxBookingsPerSlot: number;
  center?: { type: 'Point'; coordinates: [number, number] };
  geofencePolygon?: { type: 'Polygon'; coordinates: number[][][] };
}

type PageTab = 'zones' | 'cities' | 'slots';

function stateTone(state: string): PillTone {
  const s = (state || '').toLowerCase();
  if (s.includes('karnataka')) return 'blue';
  if (s.includes('madhya')) return 'purple';
  if (s.includes('rajasthan')) return 'amber';
  if (s.includes('haryana')) return 'green';
  return 'green';
}

function makeCode(prefix: string, fallback = 'AREA') {
  const clean = prefix
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 14);
  return clean || `${fallback}-${Math.floor(100 + Math.random() * 899)}`;
}

export function CitiesPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<PageTab>('zones');
  const [toast, setToast] = useState<string | null>(null);

  // Zone / Service Area modal
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<ZoneRow | null>(null);
  const [zoneGpsSignal, setZoneGpsSignal] = useState(0);
  const [zCityId, setZCityId] = useState('');
  const [zState, setZState] = useState('');
  const [zDistrict, setZDistrict] = useState('');
  const [zCityName, setZCityName] = useState('');
  const [zName, setZName] = useState('');
  const [zCode, setZCode] = useState('');
  const [zVillage, setZVillage] = useState('');
  const [zPincode, setZPincode] = useState('');
  const [zLat, setZLat] = useState(INDORE_DEFAULT.lat);
  const [zLng, setZLng] = useState(INDORE_DEFAULT.lng);
  const [zRadiusKm, setZRadiusKm] = useState(25);
  const [zBaseFeeInr, setZBaseFeeInr] = useState('30');
  const [zMinOrderInr, setZMinOrderInr] = useState('100');
  const [zPeakSurgeInr, setZPeakSurgeInr] = useState('0');
  const [zMaxSlotCap, setZMaxSlotCap] = useState('50');

  // City modal
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<CityDTO | null>(null);
  const [cityGpsSignal, setCityGpsSignal] = useState(0);
  const [cName, setCName] = useState('');
  const [cCode, setCCode] = useState('');
  const [cState, setCState] = useState('');
  const [cLat, setCLat] = useState(INDORE_DEFAULT.lat);
  const [cLng, setCLng] = useState(INDORE_DEFAULT.lng);
  const [cRadiusKm, setCRadiusKm] = useState(25);
  const [cInstantAdv, setCInstantAdv] = useState('20');
  const [cSchedAdv, setCSchedAdv] = useState('50');
  const [cCommPct, setCCommPct] = useState('10');
  const [cPlatformFeeEnabled, setCPlatformFeeEnabled] = useState(true);
  const [cPlatformFeePct, setCPlatformFeePct] = useState('3');
  const [cGstEnabled, setCGstEnabled] = useState(true);
  const [cTaxPct, setCTaxPct] = useState('18');
  const [cDistEnabled, setCDistEnabled] = useState(true);
  const [cQuickBidPlatformFee, setCQuickBidPlatformFee] = useState(false);
  const [cQuickBidDistCharge, setCQuickBidDistCharge] = useState(false);

  // Slot rules state
  const [slotCityId, setSlotCityId] = useState('');
  const [maxSlotCap, setMaxSlotCap] = useState('50');
  const [cutoffMins, setCutoffMins] = useState('120');
  const [blackoutDatesInput, setBlackoutDatesInput] = useState('');

  const {
    data: citiesRes,
    isFetching: fetchingCities,
    refetch: refetchCities,
  } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });
  const citiesList = citiesRes?.data ?? [];

  const {
    data: zonesRes,
    isFetching: fetchingZones,
    refetch: refetchZones,
  } = useQuery({
    queryKey: ['admin-all-zones'],
    queryFn: async () => (await adminHttpClient.get<ZoneRow[]>('/admin/zones')).data,
  });
  const zonesList = zonesRes ?? [];

  const activeSlotCityId = slotCityId || citiesList[0]?.id || '';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const getErrorMessage = (err: unknown) => {
    const e = err as { response?: { data?: { message?: string }; status?: number }; message?: string };
    if (e?.response?.status === 401) {
      return 'Session expired (401). Please logout and login again.';
    }
    return e?.response?.data?.message || e?.message || 'Request failed. Please check all fields.';
  };

  // --- Zone Modal Helpers ---
  const openCreateZone = () => {
    setEditingZone(null);
    const indoreCity = citiesList.find((c) => c.name.toLowerCase() === 'indore');
    setZCityId(indoreCity?.id ?? '');
    setZCityName(INDORE_DEFAULT.city);
    setZState(INDORE_DEFAULT.state);
    setZDistrict(INDORE_DEFAULT.district);
    setZName('');
    setZCode('');
    setZVillage('');
    setZPincode('');
    setZLat(INDORE_DEFAULT.lat);
    setZLng(INDORE_DEFAULT.lng);
    setZRadiusKm(25);
    setZBaseFeeInr('30');
    setZMinOrderInr('100');
    setZPeakSurgeInr('0');
    setZMaxSlotCap('50');
    setZoneModalOpen(true);
  };

  const openEditZone = (z: ZoneRow) => {
    setEditingZone(z);
    setZCityId(z.cityId);
    setZCityName(z.cityName ?? '');
    setZState(z.state || z.cityState || '');
    setZDistrict(z.district ?? '');
    setZName(z.name);
    setZCode(z.code);
    setZVillage(z.village ?? '');
    setZPincode(z.pincode ?? '');
    setZLat(z.center?.coordinates?.[1] ?? 22.7533);
    setZLng(z.center?.coordinates?.[0] ?? 75.8937);
    setZRadiusKm(z.radiusKm ?? 25);
    setZBaseFeeInr(String(Math.round((z.baseFeeMinor ?? 0) / 100)));
    setZMinOrderInr(String(Math.round((z.minOrderMinor ?? 0) / 100)));
    setZPeakSurgeInr(String(Math.round((z.peakSurgeMinor ?? 0) / 100)));
    setZMaxSlotCap(String(z.maxBookingsPerSlot ?? 50));
    setZoneModalOpen(true);
  };

  const handleZoneMapPick = (picked: GeoPickedAddress) => {
    setZLat(picked.lat);
    setZLng(picked.lng);
    if (picked.state) setZState(picked.state);
    if (picked.district) setZDistrict(picked.district);
    if (picked.city) {
      setZCityName(picked.city);
      const matched = citiesList.find(
        (c) => c.name.toLowerCase() === picked.city!.toLowerCase()
      );
      if (matched) setZCityId(matched.id);
    }
    if (picked.area) {
      setZName(picked.area);
      if (!editingZone) setZCode(makeCode(picked.area, 'ZONE'));
    }
    if (picked.village) setZVillage(picked.village);
    if (picked.pincode) setZPincode(picked.pincode);
  };

  const saveZoneMutation = useMutation({
    mutationFn: async () => {
      let targetCityId = zCityId;
      // If no matching city selected, auto-create city from picked location!
      if (!targetCityId) {
        const cityLabel = (zCityName || zDistrict || zName).trim();
        if (!cityLabel) throw new Error('Please select or enter a City.');
        const created = await adminApi.admin.createCity({
          name: cityLabel,
          code: makeCode(cityLabel, 'CTY').slice(0, 8),
          state: zState || 'India',
          center: { type: 'Point', coordinates: [Number(zLng), Number(zLat)] },
          defaultDeliveryRadiusKm: Number(zRadiusKm) || 25,
          instantAdvancePercent: 20,
          scheduledAdvancePercent: 50,
          supplierCommissionPercent: 10,
        });
        targetCityId = created.data.id;
      }

      const payload = {
        cityId: targetCityId,
        name: zName.trim(),
        code: (zCode.trim() || makeCode(zName, 'ZONE')).toUpperCase(),
        state: zState.trim() || undefined,
        district: zDistrict.trim() || undefined,
        village: zVillage.trim() || undefined,
        pincode: zPincode.trim() || undefined,
        baseFeeMinor: Math.round(Number(zBaseFeeInr || 0) * 100),
        minOrderMinor: Math.round(Number(zMinOrderInr || 0) * 100),
        peakSurgeMinor: Math.round(Number(zPeakSurgeInr || 0) * 100),
        radiusKm: Number(zRadiusKm) || 25,
        maxBookingsPerSlot: Number(zMaxSlotCap) || 50,
        center: { type: 'Point' as const, coordinates: [Number(zLng), Number(zLat)] },
      };

      if (editingZone) {
        return adminHttpClient.patch(`/admin/zones/${editingZone.id}`, payload);
      }
      return adminHttpClient.post('/admin/zones', payload);
    },
    onSuccess: () => {
      setZoneModalOpen(false);
      showToast(editingZone ? 'Service area updated!' : 'New service area created!');
      void queryClient.invalidateQueries({ queryKey: ['admin-all-zones'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-cities'] });
    },
    onError: (err) => {
      showToast(`Error: ${getErrorMessage(err)}`);
    },
  });

  const toggleZoneMutation = useMutation({
    mutationFn: (z: ZoneRow) =>
      adminHttpClient.patch(`/admin/zones/${z.id}`, { isActive: !z.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-all-zones'] }),
  });

  const deleteZoneMutation = useMutation({
    mutationFn: (id: string) => adminHttpClient.delete(`/admin/zones/${id}`),
    onSuccess: () => {
      showToast('Service area deleted.');
      void queryClient.invalidateQueries({ queryKey: ['admin-all-zones'] });
    },
  });

  // --- City Modal Helpers ---
  const openCreateCity = () => {
    setEditingCity(null);
    setCName(INDORE_DEFAULT.city);
    setCCode('IDR');
    setCState(INDORE_DEFAULT.state);
    setCLat(INDORE_DEFAULT.lat);
    setCLng(INDORE_DEFAULT.lng);
    setCRadiusKm(25);
    setCInstantAdv('20');
    setCSchedAdv('50');
    setCCommPct('10');
    setCPlatformFeeEnabled(true);
    setCPlatformFeePct('3');
    setCGstEnabled(true);
    setCTaxPct('18');
    setCDistEnabled(true);
    setCQuickBidPlatformFee(false);
    setCQuickBidDistCharge(false);
    setCityModalOpen(true);
  };

  const openEditCity = (city: CityDTO) => {
    const cAny = city as unknown as {
      platformFeeEnabled?: boolean;
      platformFeePercent?: number;
      gstEnabled?: boolean;
      taxPercent?: number;
      distanceChargeEnabled?: boolean;
      quickBidPlatformFeeEnabled?: boolean;
      quickBidDistanceChargeEnabled?: boolean;
    };
    setEditingCity(city);
    setCName(city.name);
    setCCode(city.code);
    setCState(city.state);
    setCLat(city.center?.coordinates?.[1] ?? INDORE_DEFAULT.lat);
    setCLng(city.center?.coordinates?.[0] ?? INDORE_DEFAULT.lng);
    setCRadiusKm(city.defaultDeliveryRadiusKm ?? 25);
    setCInstantAdv(String(city.instantAdvancePercent ?? 20));
    setCSchedAdv(String(city.scheduledAdvancePercent ?? 50));
    setCCommPct(String(city.supplierCommissionPercent ?? 10));
    setCPlatformFeeEnabled(cAny.platformFeeEnabled ?? true);
    setCPlatformFeePct(String(cAny.platformFeePercent ?? 3));
    setCGstEnabled(cAny.gstEnabled ?? true);
    setCTaxPct(String(cAny.taxPercent ?? 18));
    setCDistEnabled(cAny.distanceChargeEnabled ?? true);
    setCQuickBidPlatformFee(cAny.quickBidPlatformFeeEnabled ?? false);
    setCQuickBidDistCharge(cAny.quickBidDistanceChargeEnabled ?? false);
    setCityModalOpen(true);
  };

  const handleCityMapPick = (picked: GeoPickedAddress) => {
    setCLat(picked.lat);
    setCLng(picked.lng);
    if (picked.city) {
      setCName(picked.city);
      setCCode(makeCode(picked.city, 'CTY').slice(0, 6));
    }
    if (picked.state) setCState(picked.state);
  };

  const createCityMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: cName.trim(),
        code: (cCode.trim() || makeCode(cName, 'CTY').slice(0, 6)).toUpperCase(),
        state: cState.trim(),
        center: { type: 'Point' as const, coordinates: [Number(cLng), Number(cLat)] as [number, number] },
        defaultDeliveryRadiusKm: Number(cRadiusKm) || 25,
        instantAdvancePercent: Number(cInstantAdv) || 20,
        scheduledAdvancePercent: Number(cSchedAdv) || 50,
        supplierCommissionPercent: Number(cCommPct) || 10,
        platformFeeEnabled: cPlatformFeeEnabled,
        platformFeePercent: Number(cPlatformFeePct) || 0,
        gstEnabled: cGstEnabled,
        taxPercent: Number(cTaxPct) || 0,
        distanceChargeEnabled: cDistEnabled,
        quickBidPlatformFeeEnabled: cQuickBidPlatformFee,
        quickBidDistanceChargeEnabled: cQuickBidDistCharge,
      };
      if (editingCity) {
        return adminHttpClient.patch(`/admin/cities/${editingCity.id}`, payload);
      }
      return adminApi.admin.createCity(payload);
    },
    onSuccess: () => {
      setCityModalOpen(false);
      setEditingCity(null);
      showToast(editingCity ? 'City billing & details updated!' : 'City created successfully!');
      void queryClient.invalidateQueries({ queryKey: ['admin-cities'] });
    },
    onError: (err) => {
      showToast(`Error: ${getErrorMessage(err)}`);
    },
  });

  const toggleCityMutation = useMutation({
    mutationFn: (city: CityDTO) =>
      adminApi.admin.updateCity(city.id, { isActive: !city.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-cities'] }),
  });

  const deleteCityMutation = useMutation({
    mutationFn: (id: string) => adminHttpClient.delete(`/admin/cities/${id}`),
    onSuccess: () => {
      showToast('City deleted.');
      void queryClient.invalidateQueries({ queryKey: ['admin-cities'] });
    },
  });

  // --- Slots ---
  const saveSlotsMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.saveCitySlotConfig({
        cityId: activeSlotCityId,
        cutoffMinutesBeforeSlot: Number(cutoffMins) || 120,
        blackoutDates: blackoutDatesInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        slots: [
          { code: 'MORNING_1', label: '6 AM – 8 AM', startHour: 6, endHour: 8, maxCapacity: Number(maxSlotCap) || 30, isActive: true },
          { code: 'MORNING_2', label: '8 AM – 10 AM', startHour: 8, endHour: 10, maxCapacity: Number(maxSlotCap) || 30, isActive: true },
          { code: 'MORNING_3', label: '10 AM – 12 PM', startHour: 10, endHour: 12, maxCapacity: Number(maxSlotCap) || 30, isActive: true },
          { code: 'AFTERNOON_1', label: '12 PM – 2 PM', startHour: 12, endHour: 14, maxCapacity: Number(maxSlotCap) || 25, isActive: true },
          { code: 'EVENING_1', label: '4 PM – 6 PM', startHour: 16, endHour: 18, maxCapacity: Number(maxSlotCap) || 30, isActive: true },
        ],
      }),
    onSuccess: () => showToast('Scheduled slot & blackout rules saved!'),
  });

  const handleRefresh = () => {
    void refetchCities();
    void refetchZones();
  };

  return (
    <div className="space-y-5">
      {/* Header matching ecdadmin/service-areas */}
      <PageHeader
        title="Service Area Radius & Coverage Control"
        subtitle="Configure Pincode-wise, City-wise & 25 KM Radius Service Zones with Google Maps Location Search & Geocoding (Default: Indore, MP)."
        icon={MapPin}
        breadcrumb="Cities & Zones"
        actions={
          <>
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6E2] bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${fetchingCities || fetchingZones ? 'animate-spin' : ''}`}
              />
              Refresh List
            </button>
            <button
              type="button"
              onClick={openCreateCity}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#064E3B] bg-white px-3.5 py-2 text-xs font-bold text-[#064E3B] shadow-sm transition hover:bg-[#EAFBF1]"
            >
              <Building2 className="h-3.5 w-3.5" />+ Add City
            </button>
            <button
              type="button"
              onClick={openCreateZone}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#053E2F]"
            >
              <Plus className="h-4 w-4" />
              Add Service Area
            </button>
          </>
        }
      />

      {toast && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#065F46]">
          ✓ {toast}
        </div>
      )}

      {/* Clean Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DCE6E2] pb-2.5">
        {[
          { id: 'zones' as const, label: `Service Areas & Zones (${zonesList.length})`, icon: MapPin },
          { id: 'cities' as const, label: `Cities Config (${citiesList.length})`, icon: Building2 },
          { id: 'slots' as const, label: 'Scheduled Slots & Blackouts', icon: Calendar },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-[#E8F6EE] hover:text-[#064E3B]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SERVICE AREAS & ZONES (exact ecdadmin/service-areas table style) */}
      {tab === 'zones' && (
        <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">
                    Hierarchy &amp; Zone Location
                  </th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Pincode</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">
                    Coordinates (Lat, Lng)
                  </th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Service Radius</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Base Fee</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Min Order</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white">
                {zonesList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="border border-[#CBD8D2] px-5 py-12 text-center text-slate-400">
                      No service areas configured yet. Click <strong>+ Add Service Area</strong> to
                      drop a pin on the map and define a delivery radius.
                    </td>
                  </tr>
                ) : (
                  zonesList.map((z) => {
                    const lat = z.center?.coordinates?.[1];
                    const lng = z.center?.coordinates?.[0];
                    const stateLabel = z.state || z.cityState || '';
                    return (
                      <tr key={z.id} className="transition-colors hover:bg-[#F5FBF8]">
                        <td className="border border-[#CBD8D2] px-4 py-3">
                          <div className="flex items-start gap-2">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                            <div>
                              <div className="font-bold text-[#0F172A]">
                                {z.name}
                                {z.cityName ? `, ${z.cityName}` : ''}
                                {z.district ? `, ${z.district}` : ''}
                                {stateLabel ? ` (${stateLabel})` : ''}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                <span className="font-mono font-semibold text-slate-400">
                                  {z.code}
                                </span>
                                {z.village && <span>Village: {z.village}</span>}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3">
                          {z.pincode ? (
                            <span className="inline-flex rounded-full border border-[#86EFAC] bg-[#EAFBF1] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#047857]">
                              {z.pincode}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3 font-mono text-[11px] text-slate-600">
                          {lat !== undefined && lng !== undefined
                            ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
                            : '—'}
                        </td>
                        <td className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3">
                          <span className="inline-flex rounded-full border border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                            {z.radiusKm} km Radius
                          </span>
                        </td>
                        <td className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3 font-bold text-[#0F172A]">
                          {formatCurrencyMinor(z.baseFeeMinor ?? 0)}
                        </td>
                        <td className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3 font-semibold text-slate-700">
                          {formatCurrencyMinor(z.minOrderMinor ?? 0)}
                        </td>
                        <td className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3">
                          <StatusPill
                            label={z.isActive ? 'ACTIVE' : 'INACTIVE'}
                            tone={z.isActive ? 'green' : 'slate'}
                          />
                        </td>
                        <td className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={z.isActive}
                              title={z.isActive ? 'Deactivate' : 'Activate'}
                              onClick={() => toggleZoneMutation.mutate(z)}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                                z.isActive ? 'bg-[#059669]' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 translate-y-0.5 transform rounded-full bg-white shadow transition-transform ${
                                  z.isActive ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              title="Edit Area"
                              onClick={() => openEditZone(z)}
                              className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-blue-600 hover:bg-blue-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete Area"
                              onClick={() => {
                                if (window.confirm(`Delete service area "${z.name}"?`)) {
                                  deleteZoneMutation.mutate(z.id);
                                }
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CITIES CONFIG */}
      {tab === 'cities' && (
        <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Code</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">City</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">State</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">
                    Coordinates (Lat, Lng)
                  </th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">
                    Advance % (Inst / Sched)
                  </th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Commission %</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white">
                {citiesList.map((c) => {
                  const lat = c.center?.coordinates?.[1];
                  const lng = c.center?.coordinates?.[0];
                  return (
                    <tr key={c.id} className="hover:bg-[#F5FBF8]">
                      <td className="border border-[#CBD8D2] px-4 py-3 font-mono font-extrabold text-[#0F172A]">
                        {c.code}
                      </td>
                      <td className="border border-[#CBD8D2] px-4 py-3 font-bold text-[#0F172A]">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#059669]" />
                          {c.name}
                        </span>
                      </td>
                      <td className="border border-[#CBD8D2] px-4 py-3">
                        <StatusPill label={c.state} tone={stateTone(c.state)} dot={false} />
                      </td>
                      <td className="border border-[#CBD8D2] px-4 py-3 font-mono text-[11px] text-slate-600">
                        {lat !== undefined && lng !== undefined
                          ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
                          : '—'}
                      </td>
                      <td className="border border-[#CBD8D2] px-4 py-3 font-semibold text-[#0F172A]">
                        {c.instantAdvancePercent ?? 20}% / {c.scheduledAdvancePercent ?? 50}%
                      </td>
                      <td className="border border-[#CBD8D2] px-4 py-3 font-semibold text-[#0F172A]">
                        {c.supplierCommissionPercent ?? 10}%
                      </td>
                      <td className="border border-[#CBD8D2] px-4 py-3">
                        <StatusPill
                          label={c.isActive ? 'ACTIVE' : 'INACTIVE'}
                          tone={c.isActive ? 'green' : 'slate'}
                        />
                      </td>
                      <td className="border border-[#CBD8D2] px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={c.isActive}
                            onClick={() => toggleCityMutation.mutate(c)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                              c.isActive ? 'bg-[#059669]' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 translate-y-0.5 transform rounded-full bg-white shadow transition-transform ${
                                c.isActive ? 'translate-x-4' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            title="Edit City & Billing Rules"
                            onClick={() => openEditCity(c)}
                            className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-bold text-[#123456] hover:bg-slate-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            title="Delete City"
                            onClick={() => {
                              if (window.confirm(`Delete city "${c.name}"?`)) {
                                deleteCityMutation.mutate(c.id);
                              }
                            }}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SCHEDULED SLOTS & BLACKOUT DATES */}
      {tab === 'slots' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSlotsMutation.mutate();
          }}
          className="max-w-2xl space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-6 shadow-card"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DFF6EA] text-[#059669]">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Scheduled Slots, Cutoff &amp; Blackout Dates
              </h3>
              <p className="text-xs text-slate-500">
                Set booking slot capacity, cutoff time and blackout dates for a selected city.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Select City</label>
              <select
                value={activeSlotCityId}
                onChange={(e) => setSlotCityId(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              >
                {citiesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Max Slots per Day *
              </label>
              <input
                type="number"
                value={maxSlotCap}
                onChange={(e) => setMaxSlotCap(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cutoff Time (minutes) *
              </label>
              <input
                type="number"
                value={cutoffMins}
                onChange={(e) => setCutoffMins(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Blackout Dates
              </label>
              <input
                placeholder="YYYY-MM-DD, ..."
                value={blackoutDatesInput}
                onChange={(e) => setBlackoutDatesInput(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saveSlotsMutation.isPending || !activeSlotCityId}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#053E2F]"
          >
            <Save className="h-3.5 w-3.5" /> Save Slot &amp; Blackout Rules
          </button>
        </form>
      )}

      {/* MODAL: ADD / EDIT SERVICE AREA (ZONE) WITH INTERACTIVE MAP */}
      {zoneModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#DCE6E2] bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3F0] bg-[#F6FCF9] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#064E3B] text-white">
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A]">
                    {editingZone
                      ? `Edit Service Area — ${editingZone.name}`
                      : `Add New Service Area (${zRadiusKm} KM Radius)`}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Search, click, or drag marker to configure geofenced coverage radius.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoneGpsSignal((s) => s + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBEAD9] bg-white px-3 py-1.5 text-[11px] font-bold text-[#064E3B] hover:bg-[#EAFBF1]"
                >
                  <Crosshair className="h-3.5 w-3.5" /> Fetch Live GPS Location
                </button>
                <button
                  type="button"
                  onClick={() => setZoneModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveZoneMutation.mutate();
              }}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <ServiceAreaMapPicker
                  lat={zLat}
                  lng={zLng}
                  radiusKm={zRadiusKm}
                  onPick={handleZoneMapPick}
                  gpsSignal={zoneGpsSignal}
                />

                {/* Service Radius Slider */}
                <div className="grid gap-3 rounded-2xl border border-[#CBEAD9] bg-[#F4FBF7] p-4 sm:grid-cols-12 sm:items-center">
                  <div className="sm:col-span-8">
                    <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="h-4 w-4 text-[#059669]" />
                        Service Delivery Radius: {zRadiusKm} KM
                      </span>
                      <span className="text-[11px] text-slate-500">1 – 100 KM</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={zRadiusKm}
                      onChange={(e) => setZRadiusKm(Number(e.target.value))}
                      className="mt-2 w-full accent-[#064E3B]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Delivery Radius (KM)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={150}
                      value={zRadiusKm}
                      onChange={(e) => setZRadiusKm(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-xl px-3 py-1.5 text-xs font-bold"
                    />
                  </div>
                </div>

                {/* 2-column form fields */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      State *
                    </label>
                    <input
                      value={zState}
                      onChange={(e) => setZState(e.target.value)}
                      placeholder="e.g. Madhya Pradesh"
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      District
                    </label>
                    <input
                      value={zDistrict}
                      onChange={(e) => setZDistrict(e.target.value)}
                      placeholder="e.g. Indore Division"
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      City (Select Existing or Auto-Create) *
                    </label>
                    <select
                      value={zCityId}
                      onChange={(e) => {
                        setZCityId(e.target.value);
                        const c = citiesList.find((x) => x.id === e.target.value);
                        if (c) {
                          setZCityName(c.name);
                          if (!zState) setZState(c.state);
                        }
                      }}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="">
                        + Auto-create "{zCityName || zDistrict || 'New City'}"
                      </option>
                      {citiesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.state})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Zone / Area Name *
                    </label>
                    <input
                      required
                      value={zName}
                      onChange={(e) => setZName(e.target.value)}
                      placeholder="e.g. Vijay Nagar"
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Zone Code *
                    </label>
                    <input
                      required
                      value={zCode}
                      onChange={(e) => setZCode(e.target.value.toUpperCase())}
                      placeholder="e.g. IDR-VIJAY"
                      className="w-full rounded-xl px-3 py-2 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Village (Optional)
                    </label>
                    <input
                      value={zVillage}
                      onChange={(e) => setZVillage(e.target.value)}
                      placeholder="Optional comma-separated villages"
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Pincode
                    </label>
                    <input
                      value={zPincode}
                      onChange={(e) => setZPincode(e.target.value)}
                      placeholder="e.g. 452010"
                      className="w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Max Bookings / Slot
                    </label>
                    <input
                      type="number"
                      value={zMaxSlotCap}
                      onChange={(e) => setZMaxSlotCap(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Latitude (Lat) *
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={zLat}
                      onChange={(e) => setZLat(Number(e.target.value))}
                      className="w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Longitude (Lng) *
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={zLng}
                      onChange={(e) => setZLng(Number(e.target.value))}
                      className="w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Base Delivery Fee (₹)
                    </label>
                    <input
                      type="number"
                      value={zBaseFeeInr}
                      onChange={(e) => setZBaseFeeInr(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Min Order Value (₹)
                    </label>
                    <input
                      type="number"
                      value={zMinOrderInr}
                      onChange={(e) => setZMinOrderInr(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Peak Surge Charge (₹)
                    </label>
                    <input
                      type="number"
                      value={zPeakSurgeInr}
                      onChange={(e) => setZPeakSurgeInr(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 border-t border-[#EEF3F0] bg-[#F8FBFA] px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setZoneModalOpen(false)}
                  className="rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-bold uppercase text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveZoneMutation.isPending}
                  className="rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold uppercase text-white shadow-sm hover:bg-[#053E2F] disabled:opacity-50"
                >
                  {saveZoneMutation.isPending
                    ? 'Saving...'
                    : editingZone
                      ? 'Save Changes'
                      : 'Create Service Area'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD CITY WITH INTERACTIVE MAP */}
      {cityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DCE6E2] bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[#EEF3F0] bg-[#F6FCF9] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#064E3B] text-white">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A]">
                    Add New City (Interactive Map)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Search city or drop pin to auto-fill Name, State &amp; Coordinates.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCityGpsSignal((s) => s + 1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CBEAD9] bg-white px-3 py-1.5 text-[11px] font-bold text-[#064E3B] hover:bg-[#EAFBF1]"
                >
                  <Crosshair className="h-3.5 w-3.5" /> GPS
                </button>
                <button
                  type="button"
                  onClick={() => setCityModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCityMutation.mutate();
              }}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <ServiceAreaMapPicker
                  lat={cLat}
                  lng={cLng}
                  radiusKm={cRadiusKm}
                  onPick={handleCityMapPick}
                  gpsSignal={cityGpsSignal}
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      City Name *
                    </label>
                    <input
                      required
                      value={cName}
                      onChange={(e) => setCName(e.target.value)}
                      placeholder="e.g. Indore"
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      City Code *
                    </label>
                    <input
                      required
                      value={cCode}
                      onChange={(e) => setCCode(e.target.value.toUpperCase())}
                      placeholder="e.g. IDR"
                      className="w-full rounded-xl px-3 py-2 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      State *
                    </label>
                    <input
                      required
                      value={cState}
                      onChange={(e) => setCState(e.target.value)}
                      placeholder="e.g. Madhya Pradesh"
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Default Radius (KM)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={150}
                      value={cRadiusKm}
                      onChange={(e) => setCRadiusKm(Number(e.target.value) || 25)}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Latitude *
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={cLat}
                      onChange={(e) => setCLat(Number(e.target.value))}
                      className="w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Longitude *
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={cLng}
                      onChange={(e) => setCLng(Number(e.target.value))}
                      className="w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Instant Adv % / Sched Adv %
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={cInstantAdv}
                        onChange={(e) => setCInstantAdv(e.target.value)}
                        className="rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        value={cSchedAdv}
                        onChange={(e) => setCSchedAdv(e.target.value)}
                        className="rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Supplier Commission %
                    </label>
                    <input
                      type="number"
                      value={cCommPct}
                      onChange={(e) => setCCommPct(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 grid gap-3 rounded-xl border border-[#DCE6E2] bg-[#F8FAFC] p-3 sm:grid-cols-3">
                    <div>
                      <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                        <input
                          type="checkbox"
                          checked={cPlatformFeeEnabled}
                          onChange={(e) => setCPlatformFeeEnabled(e.target.checked)}
                        />
                        Platform Fee ON
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        disabled={!cPlatformFeeEnabled}
                        value={cPlatformFeePct}
                        onChange={(e) => setCPlatformFeePct(e.target.value)}
                        placeholder="Fee %"
                        className="mt-1.5 w-full rounded-lg px-2.5 py-1.5 text-xs disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                        <input
                          type="checkbox"
                          checked={cGstEnabled}
                          onChange={(e) => setCGstEnabled(e.target.checked)}
                        />
                        GST / Tax ON
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        disabled={!cGstEnabled}
                        value={cTaxPct}
                        onChange={(e) => setCTaxPct(e.target.value)}
                        placeholder="GST %"
                        className="mt-1.5 w-full rounded-lg px-2.5 py-1.5 text-xs disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                        <input
                          type="checkbox"
                          checked={cDistEnabled}
                          onChange={(e) => setCDistEnabled(e.target.checked)}
                        />
                        Distance Charge ON
                      </label>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        {cDistEnabled ? 'Per-KM distance fee active' : 'Distance fee waived (₹0)'}
                      </p>
                    </div>
                  </div>
                  <div className="sm:col-span-2 grid gap-3 rounded-xl border border-[#DCE6E2] bg-[#F8FAFC] p-3 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                      <input
                        type="checkbox"
                        checked={cQuickBidPlatformFee}
                        onChange={(e) => setCQuickBidPlatformFee(e.target.checked)}
                      />
                      Quick Bid: Apply Platform Fee ({cPlatformFeePct || 0}%)
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                      <input
                        type="checkbox"
                        checked={cQuickBidDistCharge}
                        onChange={(e) => setCQuickBidDistCharge(e.target.checked)}
                      />
                      Quick Bid: Apply Distance Charge
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#EEF3F0] bg-[#F8FBFA] px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setCityModalOpen(false)}
                  className="rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-bold uppercase text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCityMutation.isPending}
                  className="rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold uppercase text-white shadow-sm hover:bg-[#053E2F] disabled:opacity-50"
                >
                  {createCityMutation.isPending ? 'Creating...' : 'Create City'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
