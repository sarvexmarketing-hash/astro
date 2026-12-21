'use client';

import React, { useEffect, useState } from 'react';
import { consultationsService } from '@/services/consultations';
import {
  X,
  Loader2,
  Sparkles,
  Clock,
  AlertTriangle,
  Calendar,
  MapPin,
  Edit3,
  CheckCircle2,
} from 'lucide-react';

interface CustomerKundliModalProps {
  consultationId: string;
  onClose: () => void;
}

const PLANET_ABBR: Record<string, string> = {
  Sun: 'Su',
  Moon: 'Mo',
  Mars: 'Ma',
  Mercury: 'Me',
  Jupiter: 'Ju',
  Venus: 'Ve',
  Saturn: 'Sa',
  Rahu: 'Ra',
  Ketu: 'Ke',
};

function NorthIndianDiamondChart({ d1Chart }: { d1Chart: Record<string, string[]> }) {
  const housePositions: Record<number, { x: number; y: number }> = {
    1: { x: 150, y: 82 },
    2: { x: 82, y: 42 },
    3: { x: 38, y: 85 },
    4: { x: 82, y: 150 },
    5: { x: 38, y: 215 },
    6: { x: 82, y: 258 },
    7: { x: 150, y: 218 },
    8: { x: 218, y: 258 },
    9: { x: 262, y: 215 },
    10: { x: 218, y: 150 },
    11: { x: 262, y: 85 },
    12: { x: 218, y: 42 },
  };

  return (
    <svg viewBox="0 0 300 300" className="w-64 h-64 mx-auto bg-[#FFFDF7] border-2 border-[#D97706] rounded-xl">
      <rect x="0" y="0" width="300" height="300" fill="none" stroke="#D97706" strokeWidth="2" />
      <line x1="0" y1="0" x2="300" y2="300" stroke="#D97706" strokeWidth="1.5" />
      <line x1="300" y1="0" x2="0" y2="300" stroke="#D97706" strokeWidth="1.5" />
      <polygon points="150,0 300,150 150,300 0,150" fill="none" stroke="#D97706" strokeWidth="1.5" />

      {Object.entries(housePositions).map(([houseNumStr, pos]) => {
        const hNum = Number(houseNumStr);
        const list = d1Chart?.[hNum] || d1Chart?.[houseNumStr] || [];
        const label = Array.isArray(list) ? list.map((p: string) => PLANET_ABBR[p] || p.slice(0, 2)).join(', ') : '';
        return (
          <g key={hNum}>
            <text
              x={pos.x}
              y={pos.y - 10}
              textAnchor="middle"
              className="fill-[#B45309] text-[9px] font-bold"
            >
              H{hNum}
            </text>
            <text
              x={pos.x}
              y={pos.y + 6}
              textAnchor="middle"
              className="fill-[#18181B] text-[10px] font-extrabold"
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function CustomerKundliModal({ consultationId, onClose }: CustomerKundliModalProps) {
  const [kundli, setKundli] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'chart' | 'planets' | 'dashas' | 'doshas'>('planets');

  // Editable / missing-time entry state (NEVER defaults birthTime to 12:00)
  const [showBirthForm, setShowBirthForm] = useState(false);
  const [birthDateInput, setBirthDateInput] = useState('');
  const [birthTimeInput, setBirthTimeInput] = useState('');
  const [birthPlaceInput, setBirthPlaceInput] = useState('');
  const [timezoneInput, setTimezoneInput] = useState('Asia/Kolkata');
  const [birthTimeUnknown, setBirthTimeUnknown] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadKundli = async (approximate = false) => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await consultationsService.getKundli(consultationId, approximate);
      setKundli(data);
      setBirthDateInput(data.birthDateIso || '');
      setBirthTimeInput(data.hasBirthTime && data.birthTime24 ? String(data.birthTime24).slice(0, 5) : '');
      setBirthPlaceInput(data.birthPlace && data.birthPlace !== 'Not provided' ? data.birthPlace : '');
      setTimezoneInput(data.timezone || 'Asia/Kolkata');
      setBirthTimeUnknown(Boolean(data.birthTimeUnknown));
      if (!data.hasBirthData || data.birthTimeMissing) {
        setShowBirthForm(true);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load Kundali details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadKundli();
  }, [consultationId]);

  const handleSaveBirthDetails = async (e: React.FormEvent, generateApproximate = false) => {
    e.preventDefault();
    setError(null);

    if (!birthDateInput) {
      setError('Birth date is required.');
      return;
    }
    if (!birthTimeUnknown && !birthTimeInput) {
      setError('Please enter the exact birth time (e.g. 06:30 AM) or mark birth time as unknown.');
      return;
    }

    try {
      setIsSaving(true);
      const updated = await consultationsService.saveKundliBirthDetails(consultationId, {
        birthDate: birthDateInput,
        birthTime: birthTimeUnknown ? null : birthTimeInput,
        birthPlace: birthPlaceInput || 'India',
        timezone: timezoneInput || 'Asia/Kolkata',
        birthTimeUnknown,
        generateApproximateIfUnknown: generateApproximate || birthTimeUnknown,
      });
      setKundli(updated);
      setShowBirthForm(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to save birth details.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-[#FDE68A] w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-4 text-[#18181B]">
        <div className="flex items-start justify-between border-b border-[#FDE68A] pb-3">
          <div>
            <h3 className="text-lg font-black text-[#D97706] flex items-center gap-2">
              <Sparkles className="w-5 h-5" />
              <span>Seeker Janam Kundali</span>
            </h3>
            {kundli && (
              <p className="text-xs text-[#71717A] mt-0.5">
                {kundli.customerName} • DOB: <strong className="text-[#18181B]">{kundli.dateOfBirth}</strong> • TOB:{' '}
                <strong className={kundli.birthTimeMissing ? 'text-rose-600' : 'text-[#18181B]'}>
                  {kundli.birthTime || 'Not provided (Missing)'}
                </strong>{' '}
                • {kundli.birthPlace}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {kundli && (
              <button
                type="button"
                onClick={() => setShowBirthForm((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#78350F] text-xs font-bold flex items-center gap-1 hover:bg-[#FEF08A]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{showBirthForm ? 'Close Edit' : 'Edit Birth Time'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-[#FFFBEB] text-[#71717A]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#FEE2E2] border border-red-300 text-xs font-semibold text-[#991B1B] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#DC2626]" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-[#D97706]" />
            <span className="text-xs text-[#71717A]">Calculating ephemeris & planetary longitudes...</span>
          </div>
        ) : (
          <>
            {/* Missing / Approximate Time Banner */}
            {kundli?.birthTimeMissing && !kundli?.isApproximateTime && (
              <div className="p-3.5 rounded-2xl bg-[#FFFBEB] border border-amber-400 text-xs text-amber-950 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#D97706]" />
                  <span>Exact Birth Time Missing</span>
                </p>
                <p className="text-[#78350F]">
                  Astrowave never silently replaces missing birth times with 12:00 PM. Enter the exact birth time below, or mark birth time as unknown to generate an approximate solar chart.
                </p>
              </div>
            )}

            {kundli?.isApproximateTime && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-900 font-semibold">
                Note: Birth time marked unknown — displaying approximate 12:00 PM solar Lagna chart.
              </div>
            )}

            {/* Birth Details Editor Form */}
            {showBirthForm && (
              <form
                onSubmit={(e) => handleSaveBirthDetails(e, birthTimeUnknown)}
                className="p-4 rounded-2xl bg-[#FFFDF7] border border-[#FDE68A] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#18181B] mb-1">
                      <Calendar className="w-3 h-3 inline mr-1" /> Birth Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={birthDateInput}
                      onChange={(e) => setBirthDateInput(e.target.value)}
                      className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs bg-white focus:outline-none focus:border-[#D97706]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#18181B] mb-1">
                      <Clock className="w-3 h-3 inline mr-1" /> Exact Birth Time {!birthTimeUnknown && '*'}
                    </label>
                    <input
                      type="time"
                      disabled={birthTimeUnknown}
                      required={!birthTimeUnknown}
                      value={birthTimeInput}
                      onChange={(e) => setBirthTimeInput(e.target.value)}
                      className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs bg-white focus:outline-none focus:border-[#D97706] disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#18181B] mb-1">
                      <MapPin className="w-3 h-3 inline mr-1" /> Birth Place
                    </label>
                    <input
                      type="text"
                      value={birthPlaceInput}
                      onChange={(e) => setBirthPlaceInput(e.target.value)}
                      placeholder="City, State"
                      className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs bg-white focus:outline-none focus:border-[#D97706]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#18181B] mb-1">Timezone</label>
                    <select
                      value={timezoneInput}
                      onChange={(e) => setTimezoneInput(e.target.value)}
                      className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs bg-white focus:outline-none focus:border-[#D97706]"
                    >
                      <option value="Asia/Kolkata">India Standard Time (Asia/Kolkata +05:30)</option>
                      <option value="UTC">UTC (+00:00)</option>
                      <option value="America/New_York">US Eastern (America/New_York)</option>
                      <option value="America/Los_Angeles">US Pacific (America/Los_Angeles)</option>
                      <option value="Europe/London">UK (Europe/London)</option>
                      <option value="Asia/Dubai">UAE (Asia/Dubai +04:00)</option>
                      <option value="Asia/Singapore">Singapore (Asia/Singapore +08:00)</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#78350F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={birthTimeUnknown}
                    onChange={(e) => setBirthTimeUnknown(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  <span>Customer does not know exact birth time (mark unknown & compute approximate chart)</span>
                </label>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full py-2.5 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] text-xs font-bold flex items-center justify-center gap-2"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Save Birth Details & Calculate Kundali</span>
                </button>
              </form>
            )}

            {/* Chart Results */}
            {kundli?.hasBirthData && (!kundli?.birthTimeMissing || kundli?.isApproximateTime) && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A]">
                    <span className="text-[10px] text-[#78350F] font-bold uppercase block">Lagna</span>
                    <span className="font-black text-[#18181B]">{kundli.lagna}</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A]">
                    <span className="text-[10px] text-[#78350F] font-bold uppercase block">Moon Rashi</span>
                    <span className="font-black text-[#18181B]">{kundli.rashi}</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A]">
                    <span className="text-[10px] text-[#78350F] font-bold uppercase block">Nakshatra</span>
                    <span className="font-black text-[#18181B]">{kundli.nakshatra}</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A]">
                    <span className="text-[10px] text-[#78350F] font-bold uppercase block">Sun Sign</span>
                    <span className="font-black text-[#18181B]">{kundli.sunSign}</span>
                  </div>
                </div>

                <div className="flex border-b border-[#FDE68A]">
                  {(['planets', 'chart', 'dashas', 'doshas'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setActiveTab(t)}
                      className={`flex-1 py-2 text-xs font-bold capitalize border-b-2 ${
                        activeTab === t
                          ? 'border-[#D97706] text-[#D97706]'
                          : 'border-transparent text-[#71717A]'
                      }`}
                    >
                      {t === 'chart' ? 'D1 Chart' : t}
                    </button>
                  ))}
                </div>

                {activeTab === 'planets' && (
                  <div className="overflow-x-auto rounded-2xl border border-[#FDE68A]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFFBEB] text-[#78350F] font-bold border-b border-[#FDE68A]">
                        <tr>
                          <th className="py-2 px-3">Planet</th>
                          <th className="py-2 px-3">Sign</th>
                          <th className="py-2 px-3">Degree</th>
                          <th className="py-2 px-3">House</th>
                          <th className="py-2 px-3">Nakshatra</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#FDE68A]/50">
                        {(kundli.planets || []).map((p: any) => (
                          <tr key={p.planet}>
                            <td className="py-2 px-3 font-bold">
                              {p.planet} {p.isRetrograde ? '(R)' : ''}
                            </td>
                            <td className="py-2 px-3 text-[#71717A]">{p.rashi}</td>
                            <td className="py-2 px-3 font-mono">{p.degree}</td>
                            <td className="py-2 px-3 font-bold">{p.house}</td>
                            <td className="py-2 px-3">{p.nakshatra} (P{p.pada})</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === 'chart' && (
                  <div className="p-4 rounded-2xl bg-[#FFFDF7] border border-[#FDE68A] text-center space-y-2">
                    <NorthIndianDiamondChart d1Chart={kundli.d1Chart || {}} />
                    <p className="text-[11px] text-[#71717A]">
                      Engine Verified Input: {kundli.birthInputMeta?.birthDate} {kundli.birthInputMeta?.birthTime12} ({kundli.birthInputMeta?.timezone})
                    </p>
                  </div>
                )}

                {activeTab === 'dashas' && (
                  <div className="space-y-2">
                    {(kundli.dashas || []).map((d: any, i: number) => (
                      <div
                        key={`${d.planet}-${i}`}
                        className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                          d.isCurrent ? 'bg-[#FFFBEB] border-[#F7C93E] font-bold' : 'bg-white border-[#FDE68A]'
                        }`}
                      >
                        <span>
                          {d.planet} Mahadasha {d.isCurrent && <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-[#FEF08A] text-[#78350F]">ACTIVE</span>}
                        </span>
                        <span className="font-mono text-[#71717A]">
                          {d.startDate} → {d.endDate}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'doshas' && (
                  <div className="space-y-2.5">
                    {(kundli.doshas || []).map((d: any) => (
                      <div key={d.name} className="p-3.5 rounded-2xl border border-[#FDE68A] bg-white space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#18181B]">{d.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              d.isPresent ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#DCFCE7] text-[#166534]'
                            }`}
                          >
                            {d.severity || (d.isPresent ? 'Present' : 'None')}
                          </span>
                        </div>
                        <p className="text-[#71717A]">{d.remedy}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
