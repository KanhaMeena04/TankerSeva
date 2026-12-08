import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { CityDTO } from '@tankerseva/shared-types';
import { DataTable } from '../components/DataTable';
import { adminApi } from '../services/api';

export function CitiesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [stateName, setStateName] = useState('');
  const [lon, setLon] = useState('75.7873');
  const [lat, setLat] = useState('26.9124');
  const [instantAdv, setInstantAdv] = useState('20');
  const [schedAdv, setSchedAdv] = useState('50');
  const [commPct, setCommPct] = useState('10');
  const [selectedCityId, setSelectedCityId] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [zoneCode, setZoneCode] = useState('');
  const [zoneRadiusKm, setZoneRadiusKm] = useState('12');
  const [zonePolygonInput, setZonePolygonInput] = useState('');
  const [maxSlotCap, setMaxSlotCap] = useState('50');
  const [blackoutDatesInput, setBlackoutDatesInput] = useState('');
  const [cutoffMins, setCutoffMins] = useState('120');

  const { data } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });
  const citiesList = data?.data ?? [];
  const activeCityId = selectedCityId || citiesList[0]?.id || '';

  const { data: zonesRes } = useQuery({
    queryKey: ['admin-city-zones', activeCityId],
    queryFn: () => adminApi.cities.listZones(activeCityId),
    enabled: Boolean(activeCityId),
  });

  const createZoneMutation = useMutation({
    mutationFn: () => {
      const target = citiesList.find((c) => c.id === activeCityId) ?? citiesList[0];
      const parsedCoords = zonePolygonInput
        .split(';')
        .map((pair) => pair.trim().split(',').map(Number))
        .filter((pair): pair is [number, number] => pair.length === 2 && !Number.isNaN(pair[0]) && !Number.isNaN(pair[1]));

      const geofencePolygon =
        parsedCoords.length >= 3
          ? {
              type: 'Polygon' as const,
              coordinates: [[...parsedCoords, parsedCoords[0]]],
            }
          : undefined;

      return adminApi.admin.createZone({
        cityId: target.id,
        name: zoneName,
        code: zoneCode.toUpperCase(),
        center: target.center,
        radiusKm: Number(zoneRadiusKm) || 10,
        maxBookingsPerSlot: Number(maxSlotCap) || 50,
        geofencePolygon,
      });
    },
    onSuccess: () => {
      setZoneName('');
      setZoneCode('');
      setZonePolygonInput('');
      void queryClient.invalidateQueries({ queryKey: ['admin-city-zones', activeCityId] });
    },
  });

  const saveSlotsMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.saveCitySlotConfig({
        cityId: activeCityId,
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
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.createCity({
        name,
        code: code.toUpperCase(),
        state: stateName,
        center: { type: 'Point', coordinates: [Number(lon), Number(lat)] },
        instantAdvancePercent: Number(instantAdv),
        scheduledAdvancePercent: Number(schedAdv),
        supplierCommissionPercent: Number(commPct),
      }),
    onSuccess: () => {
      setName('');
      setCode('');
      setStateName('');
      void queryClient.invalidateQueries({ queryKey: ['admin-cities'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (city: CityDTO) =>
      adminApi.admin.updateCity(city.id, { isActive: !city.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-cities'] }),
  });

  const columns: ColumnDef<CityDTO, unknown>[] = [
    { accessorKey: 'code', header: 'Code' },
    { accessorKey: 'name', header: 'City' },
    { accessorKey: 'state', header: 'State' },
    {
      header: 'Advance % (Inst / Sched)',
      cell: ({ row }) =>
        `${row.original.instantAdvancePercent ?? 20}% / ${row.original.scheduledAdvancePercent ?? 50}%`,
    },
    {
      header: 'Commission %',
      cell: ({ row }) => `${row.original.supplierCommissionPercent ?? 10}%`,
    },
    {
      header: 'Status',
      cell: ({ row }) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            row.original.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
          }`}
        >
          {row.original.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      header: 'Action',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => toggleMutation.mutate(row.original)}
          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium hover:bg-slate-100"
        >
          {row.original.isActive ? 'Deactivate' : 'Activate'}
        </button>
      ),
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-[#123456]">Add / Configure City (Zero Code Expansion)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <input required placeholder="City Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Code (e.g. DEL)" value={code} onChange={(e) => setCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase" />
          <input required placeholder="State" value={stateName} onChange={(e) => setStateName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Longitude" value={lon} onChange={(e) => setLon(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Latitude" value={lat} onChange={(e) => setLat(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Instant Adv %" value={instantAdv} onChange={(e) => setInstantAdv(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Sched Adv %" value={schedAdv} onChange={(e) => setSchedAdv(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Commission %" value={commPct} onChange={(e) => setCommPct(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button type="submit" disabled={createMutation.isPending} className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white">
          Create City
        </button>
      </form>

      <DataTable columns={columns} data={data?.data ?? []} searchPlaceholder="Search cities..." />

      {citiesList.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createZoneMutation.mutate();
            }}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
          >
            <h3 className="text-base font-bold text-[#123456]">Add Service Zone & Geofence</h3>
            <div className="grid grid-cols-2 gap-3">
              <select value={activeCityId} onChange={(e) => setSelectedCityId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {citiesList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input required placeholder="Zone Name" value={zoneName} onChange={(e) => setZoneName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required placeholder="Zone Code (JPR-SOUTH)" value={zoneCode} onChange={(e) => setZoneCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase" />
              <input type="number" placeholder="Radius Km" value={zoneRadiusKm} onChange={(e) => setZoneRadiusKm(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input
                placeholder="Geofence Polygon (lon,lat; lon,lat; lon,lat) optional"
                value={zonePolygonInput}
                onChange={(e) => setZonePolygonInput(e.target.value)}
                className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            {(zonesRes?.data ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(zonesRes?.data ?? []).map((z) => (
                  <span key={z.id} className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">
                    {z.name} ({z.radiusKm}km{z.geofencePolygon ? ' + Polygon' : ''})
                  </span>
                ))}
              </div>
            )}
            <button type="submit" disabled={createZoneMutation.isPending} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
              Create Service Zone
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSlotsMutation.mutate();
            }}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
          >
            <h3 className="text-base font-bold text-[#123456]">Scheduled Slots, Cutoff & Blackout Dates</h3>
            <div className="grid grid-cols-2 gap-3">
              <select value={activeCityId} onChange={(e) => setSelectedCityId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {citiesList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input type="number" placeholder="Max Bookings / Slot" value={maxSlotCap} onChange={(e) => setMaxSlotCap(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="number" placeholder="Cutoff Minutes" value={cutoffMins} onChange={(e) => setCutoffMins(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="Blackout Dates (YYYY-MM-DD, ...)" value={blackoutDatesInput} onChange={(e) => setBlackoutDatesInput(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" disabled={saveSlotsMutation.isPending} className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white">
              Save Slot & Blackout Rules
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
