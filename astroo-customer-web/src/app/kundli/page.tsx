"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { astrologyService } from "@/services/astrology";
import { useAuth } from "@/context/AuthContext";
import KundliChart from "@/components/KundliChart";
import {
  BIRTH_PLACE_PRESETS,
  COMMON_TIMEZONES,
  matchBirthPlacePreset,
} from "@/lib/places";
import {
  ArrowLeft,
  Share2,
  MapPin,
  Loader2,
  AlertTriangle,
  Globe,
} from "lucide-react";

export default function KundliPage() {
  const router = useRouter();
  const { user } = useAuth();

  // Form State
  const [name, setName] = useState("");
  const [selectedGender, setSelectedGender] = useState<"Male" | "Female" | "Other">("Male");
  const [birthDate, setBirthDate] = useState("1995-08-15");
  const [birthTime, setBirthTime] = useState("");
  const [birthPlace, setBirthPlace] = useState("New Delhi, India");
  const [latitude, setLatitude] = useState<number>(28.6139);
  const [longitude, setLongitude] = useState<number>(77.209);
  const [timezone, setTimezone] = useState<string>("Asia/Kolkata");
  const [ayanamsha, setAyanamsha] = useState<"LAHIRI" | "KP" | "RAMAN">("LAHIRI");
  const [showPlaceSuggestions, setShowPlaceSuggestions] = useState(false);
  const [showAdvancedCoords, setShowAdvancedCoords] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [isGenerated, setIsGenerated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTab, setSelectedTab] = useState<"Planets" | "Charts" | "Dosha" | "Dasha">("Planets");
  const [chartType, setChartType] = useState<"d1" | "d9">("d1");
  const [chartData, setChartData] = useState<any>(null);

  // Pre-fill authenticated profile birth details when present (never substitutes 12:00)
  useEffect(() => {
    if (!user) return;
    if (!name && (user.fullName || user.full_name)) {
      setName(String(user.fullName || user.full_name));
    }
    const rawDob = (user as any).date_of_birth || (user as any).dateOfBirth;
    if (rawDob) setBirthDate(String(rawDob).split("T")[0]);
    const rawTob = (user as any).time_of_birth;
    if (rawTob && !birthTime) setBirthTime(String(rawTob).slice(0, 5));
    const rawPlace = (user as any).place_of_birth;
    if (rawPlace) {
      setBirthPlace(String(rawPlace));
      const matched = matchBirthPlacePreset(String(rawPlace));
      if (matched) {
        setLatitude(matched.latitude);
        setLongitude(matched.longitude);
        setTimezone(matched.timezone);
      }
    }
    if (typeof (user as any).latitude === "number" && typeof (user as any).longitude === "number") {
      setLatitude(Number((user as any).latitude));
      setLongitude(Number((user as any).longitude));
    }
    if ((user as any).timezone) {
      setTimezone(String((user as any).timezone));
    }
  }, [user]);

  const placeSuggestions = React.useMemo(() => {
    const q = birthPlace.trim().toLowerCase();
    if (!q) return BIRTH_PLACE_PRESETS.slice(0, 8);
    return BIRTH_PLACE_PRESETS.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8);
  }, [birthPlace]);

  const handlePlaceChange = (val: string) => {
    setBirthPlace(val);
    setShowPlaceSuggestions(true);
    const matched = matchBirthPlacePreset(val);
    if (matched) {
      setLatitude(matched.latitude);
      setLongitude(matched.longitude);
      setTimezone(matched.timezone);
    }
  };

  const handleSelectPreset = (preset: (typeof BIRTH_PLACE_PRESETS)[number]) => {
    setBirthPlace(preset.name);
    setLatitude(preset.latitude);
    setLongitude(preset.longitude);
    setTimezone(preset.timezone);
    setShowPlaceSuggestions(false);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Please enter full name.");
      return;
    }
    if (!birthDate) {
      setFormError("Please select your date of birth.");
      return;
    }
    if (!birthTime) {
      setFormError("Exact birth time is required to calculate Lagna and Nakshatra accurately (never defaulted to 12:00).");
      return;
    }
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setFormError("Please select a city or enter valid coordinates (Lat -90..90, Lng -180..180).");
      return;
    }

    setIsLoading(true);
    try {
      const data = await astrologyService.generateKundli({
        name: name.trim(),
        gender: selectedGender.toLowerCase() as any,
        birth_date: birthDate,
        birth_time: birthTime,
        birth_place: birthPlace.trim(),
        latitude,
        longitude,
        timezone,
        ayanamsha,
      });
      setChartData(data);
      setIsGenerated(true);
    } catch (err: any) {
      setFormError(err?.message || "Failed to generate Kundli chart.");
    } finally {
      setIsLoading(false);
    }
  };

  const livePlanets = React.useMemo(() => {
    const rawPlanets = chartData?.planets || {};
    const lagnaRashiNum = Number(chartData?.lagna?.rashiNumber || 1);
    return Object.entries(rawPlanets).map(([pName, p]: [string, any]) => {
      const degInSign = Number(p.siderealLongitude || 0) % 30;
      const d = Math.floor(degInSign);
      const minFloat = (degInSign - d) * 60;
      const m = Math.floor(minFloat);
      const s = Math.floor((minFloat - m) * 60);
      const house = (((Number(p.rashiNumber || 1) - lagnaRashiNum) + 12) % 12) + 1;
      return {
        name: pName,
        rashi: p.rashiEnglish ? `${p.rashi} (${p.rashiEnglish})` : p.rashi || "-",
        degree: p.degree || `${String(d).padStart(2, "0")}° ${String(m).padStart(2, "0")}' ${String(s).padStart(2, "0")}"`,
        house,
        nakshatra: p.nakshatra ? `${p.nakshatra}${p.pada ? ` P${p.pada}` : ""}` : "-",
        state: p.isRetrograde ? "Retrograde" : "Direct",
      };
    });
  }, [chartData]);

  const liveHouses = React.useMemo(() => {
    const rawChart =
      chartType === "d9"
        ? chartData?.charts?.d9 || {}
        : chartData?.charts?.d1 || {};
    const abbr: Record<string, string> = {
      Sun: "Su", Moon: "Mo", Mars: "Ma", Mercury: "Me",
      Jupiter: "Ju", Venus: "Ve", Saturn: "Sa", Rahu: "Ra", Ketu: "Ke",
    };
    const out: Record<number, string[]> = {};
    for (let h = 1; h <= 12; h++) {
      const arr = Array.isArray(rawChart[h] || rawChart[String(h)]) ? (rawChart[h] || rawChart[String(h)]) : [];
      if (arr.length > 0) out[h] = arr.map((n: string) => abbr[n] || n.slice(0, 2));
    }
    return out;
  }, [chartData, chartType]);

  return (
    <div className="min-h-screen bg-white text-[#18181B] pb-24">
      <div className="max-w-md sm:max-w-xl md:max-w-2xl mx-auto px-4 py-3 space-y-4">
        {/* Top App Bar (KundliScreen.kt lines 70-98) */}
        <div className="flex items-center justify-between py-2 border-b border-[#FDE68A]/60">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-[#FFFBEB] text-[#18181B] transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-[#18181B] leading-tight">Vedic Kundli</h1>
              <p className="text-[11px] text-[#71717A] leading-tight">జనన కుండలి • Birth Chart</p>
            </div>
          </div>

          {isGenerated && (
            <button
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: `Kundli for ${name}`, url: window.location.href });
                }
              }}
              className="p-2 rounded-full hover:bg-[#FFFBEB] text-[#B45309] transition-colors"
            >
              <Share2 className="w-5 h-5" />
            </button>
          )}
        </div>

        {!isGenerated ? (
          /* Birth Details Form (KundliScreen.kt lines 40-67) */
          <form onSubmit={handleGenerate} className="bg-white rounded-3xl border border-[#FDE68A] p-5 shadow-xs space-y-4">
            <div className="text-center space-y-1 pb-2">
              <span className="text-3xl select-none">☸️</span>
              <h2 className="text-base font-bold text-[#18181B]">Enter Birth Details</h2>
              <p className="text-xs text-[#71717A]">
                Precise time and place ensure authentic Vedic planetary calculations.
              </p>
            </div>

            {/* Name */}
            <div>
              <label className="block text-xs font-semibold text-[#18181B] mb-1">Full Name</label>
              <div className="relative">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Rahul Sharma"
                  className="w-full px-4 py-2.5 bg-[#FFFFFF] border border-[#FDE68A] rounded-xl text-sm text-[#18181B] focus:outline-none focus:border-[#D97706]"
                />
              </div>
            </div>

            {/* Gender Selection */}
            <div>
              <label className="block text-xs font-semibold text-[#18181B] mb-1">Gender</label>
              <div className="grid grid-cols-3 gap-2">
                {(["Male", "Female", "Other"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSelectedGender(g)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                      selectedGender === g
                        ? "bg-[#FEF08A] border-[#F7C93E] text-[#78350F]"
                        : "bg-[#FFFFFF] border-[#FDE68A] text-[#71717A] hover:bg-[#FFFBEB]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#18181B] mb-1">Birth Date</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#FDE68A] rounded-xl text-xs text-[#18181B] focus:outline-none focus:border-[#D97706]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#18181B] mb-1">Birth Time</label>
                <input
                  type="time"
                  value={birthTime}
                  onChange={(e) => setBirthTime(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#FDE68A] rounded-xl text-xs text-[#18181B] focus:outline-none focus:border-[#D97706]"
                />
              </div>
            </div>

            {/* Place + Exact Geo-Coordinates & Timezone */}
            <div className="relative space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[#18181B]">Birth Place (City)</label>
                <button
                  type="button"
                  onClick={() => setShowAdvancedCoords((v) => !v)}
                  className="text-[11px] font-semibold text-[#D97706] hover:underline flex items-center gap-1"
                >
                  <Globe className="w-3 h-3" />
                  <span>{showAdvancedCoords ? "Hide Coords & Ayanamsha" : "Edit Coords / Ayanamsha"}</span>
                </button>
              </div>
              <input
                type="text"
                value={birthPlace}
                onFocus={() => setShowPlaceSuggestions(true)}
                onChange={(e) => handlePlaceChange(e.target.value)}
                required
                placeholder="Type city (e.g. Hyderabad, Mumbai, Vijayawada, New Delhi)"
                className="w-full px-4 py-2.5 bg-[#FFFFFF] border border-[#FDE68A] rounded-xl text-sm text-[#18181B] focus:outline-none focus:border-[#D97706]"
              />

              {showPlaceSuggestions && placeSuggestions.length > 0 && (
                <div className="z-20 rounded-xl border border-[#FDE68A] bg-white shadow-lg max-h-48 overflow-y-auto divide-y divide-[#FDE68A]/50">
                  {placeSuggestions.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-[#FFFBEB] flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-[#18181B] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#D97706]" />
                        {preset.name}
                      </span>
                      <span className="text-[10px] font-mono text-[#71717A]">
                        {preset.latitude.toFixed(2)}, {preset.longitude.toFixed(2)} ({preset.timezone})
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-[#71717A] font-mono">
                Coords: {latitude.toFixed(4)}° N/S, {longitude.toFixed(4)}° E/W • TZ: {timezone} • {ayanamsha}
              </p>

              {showAdvancedCoords && (
                <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#78350F] mb-1">Latitude</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={latitude}
                        onChange={(e) => setLatitude(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#FDE68A] bg-white text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#78350F] mb-1">Longitude</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={longitude}
                        onChange={(e) => setLongitude(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#FDE68A] bg-white text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#78350F] mb-1">Timezone</label>
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#FDE68A] bg-white text-xs"
                      >
                        {COMMON_TIMEZONES.map((tz) => (
                          <option key={tz.value} value={tz.value}>{tz.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#78350F] mb-1">Ayanamsha</label>
                      <select
                        value={ayanamsha}
                        onChange={(e) => setAyanamsha(e.target.value as "LAHIRI" | "KP" | "RAMAN")}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#FDE68A] bg-white text-xs"
                      >
                        <option value="LAHIRI">Lahiri (Chitra Paksha)</option>
                        <option value="KP">KP (Krishnamurti)</option>
                        <option value="RAMAN">B.V. Raman</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] border border-red-300 text-xs text-[#991B1B] font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#DC2626]" />
                <span>{formError}</span>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Calculating Ephemeris...</span>
                </>
              ) : (
                <span>Generate Janam Kundli ➔</span>
              )}
            </button>
          </form>
        ) : (
          /* Generated Kundli View (KundliScreen.kt tabs: Planets, Charts, Dosha, Dasha) */
          <div className="space-y-4">
            {/* Person Banner & Key Vedic Summary */}
            <div className="p-4 bg-white rounded-2xl border border-[#FDE68A] space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#18181B] text-base">{name}</h3>
                  <p className="text-xs text-[#71717A]">
                    {chartData?.birthInputMeta?.birthDate || birthDate} at{" "}
                    {chartData?.birthInputMeta?.birthTime12 || birthTime} ({chartData?.birthInputMeta?.timezone || timezone}) • {birthPlace}
                  </p>
                  <p className="text-[10px] font-mono text-[#71717A] mt-0.5">
                    Lat {Number(latitude).toFixed(4)}, Lng {Number(longitude).toFixed(4)} • Ayanamsha: {chartData?.ayanamshaSystem || ayanamsha} ({Number(chartData?.ayanamshaValue || 0).toFixed(4)}°)
                  </p>
                </div>
                <button
                  onClick={() => setIsGenerated(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#FDE68A] text-xs font-bold text-[#D97706] hover:bg-[#FFFBEB] shrink-0"
                >
                  Edit
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#FDE68A]/50 text-center text-xs">
                <div className="p-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]/60">
                  <span className="text-[10px] text-[#78350F] block font-semibold">Lagna (Ascendant)</span>
                  <span className="font-bold text-[#18181B]">
                    {chartData?.lagna?.rashiSanskrit} ({chartData?.lagna?.rashiEnglish})
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]/60">
                  <span className="text-[10px] text-[#78350F] block font-semibold">Moon Rashi</span>
                  <span className="font-bold text-[#18181B]">
                    {chartData?.moonDetails?.rashiSanskrit} ({chartData?.moonDetails?.rashiEnglish})
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]/60">
                  <span className="text-[10px] text-[#78350F] block font-semibold">Janma Nakshatra</span>
                  <span className="font-bold text-[#18181B]">
                    {chartData?.moonDetails?.nakshatra} (P{chartData?.moonDetails?.pada})
                  </span>
                </div>
              </div>
            </div>

            {/* Tab Row (KundliScreen.kt line 51) */}
            <div className="flex border-b border-[#FDE68A]/60">
              {(["Planets", "Charts", "Dosha", "Dasha"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setSelectedTab(tab)}
                  className={`flex-1 py-2.5 text-center text-xs font-bold transition-all border-b-2 ${
                    selectedTab === tab
                      ? "border-[#D97706] text-[#D97706]"
                      : "border-transparent text-[#71717A] hover:text-[#18181B]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Tab 1: Planets Table */}
            {selectedTab === "Planets" && (
              <div className="bg-white rounded-2xl border border-[#FDE68A] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FFFBEB] border-b border-[#FDE68A] text-[#78350F] font-bold">
                      <tr>
                        <th className="py-2.5 px-3">Planet</th>
                        <th className="py-2.5 px-3">Rashi</th>
                        <th className="py-2.5 px-3">Degree</th>
                        <th className="py-2.5 px-3">Nakshatra</th>
                        <th className="py-2.5 px-3">House</th>
                        <th className="py-2.5 px-3">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#FDE68A]/40 text-[#18181B]">
                      {livePlanets.map((p) => (
                        <tr key={p.name} className="hover:bg-[#FFFFFF]">
                          <td className="py-2 px-3 font-bold">{p.name}</td>
                          <td className="py-2 px-3 text-[#71717A]">{p.rashi}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">{p.degree}</td>
                          <td className="py-2 px-3 text-[11px] text-[#78350F]">{p.nakshatra}</td>
                          <td className="py-2 px-3 font-bold">{p.house}</td>
                          <td className="py-2 px-3">
                            <span className="px-1.5 py-0.5 rounded-md bg-[#FEF08A] text-[#78350F] text-[10px] font-semibold">
                              {p.state}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 2: North Indian Diamond Chart (KundliChart D1 / D9) */}
            {selectedTab === "Charts" && (
              <div className="bg-white rounded-2xl border border-[#FDE68A] p-4 text-center shadow-2xs space-y-3">
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setChartType("d1")}
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      chartType === "d1" ? "bg-[#F7C93E] border-[#F7C93E] text-[#18181B]" : "border-[#FDE68A] text-[#71717A]"
                    }`}
                  >
                    D1 Lagna
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType("d9")}
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      chartType === "d9" ? "bg-[#F7C93E] border-[#F7C93E] text-[#18181B]" : "border-[#FDE68A] text-[#71717A]"
                    }`}
                  >
                    D9 Navamsha
                  </button>
                </div>
                <h4 className="text-sm font-bold text-[#18181B]">
                  {chartType === "d9" ? "D9 Navamsha" : "D1 Lagna"}: {chartData?.lagna?.rashiEnglish} ({chartData?.lagna?.rashiSanskrit})
                </h4>
                <div className="flex justify-center">
                  <KundliChart houses={liveHouses} />
                </div>
              </div>
            )}

            {/* Tab 3: Dosha Analysis */}
            {selectedTab === "Dosha" && (
              <div className="space-y-3">
                <div className="p-4 bg-white rounded-2xl border border-[#FDE68A] space-y-1 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#18181B]">Manglik Dosha</h4>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${chartData?.doshas?.mangalDosha?.hasMangalDosha ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#DCFCE7] text-[#166534]"}`}>
                      {chartData?.doshas?.mangalDosha?.hasMangalDosha ? chartData?.doshas?.mangalDosha?.severity || "Present" : "No Dosha"}
                    </span>
                  </div>
                  <p className="text-xs text-[#71717A]">
                    Mars placed in house {chartData?.doshas?.mangalDosha?.houseFromLagna || "-"} from Lagna.
                  </p>
                </div>

                <div className="p-4 bg-white rounded-2xl border border-[#FDE68A] space-y-1 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#18181B]">Kaal Sarp Dosha</h4>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${chartData?.doshas?.kaalSarpDosha?.hasKaalSarpDosha ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#DCFCE7] text-[#166534]"}`}>
                      {chartData?.doshas?.kaalSarpDosha?.hasKaalSarpDosha ? "Active" : "Not Present"}
                    </span>
                  </div>
                  <p className="text-xs text-[#71717A]">
                    {chartData?.doshas?.kaalSarpDosha?.description}
                  </p>
                </div>
              </div>
            )}

            {/* Tab 4: Dasha Timeline */}
            {selectedTab === "Dasha" && (
              <div className="bg-white rounded-2xl border border-[#FDE68A] p-4 shadow-2xs space-y-3">
                <h4 className="text-sm font-bold text-[#18181B]">Vimshottari Dasha Periods</h4>
                <div className="space-y-2 text-xs">
                  {(chartData?.dashas?.timeline || []).map((d: any, idx: number) => {
                    const isCurrent =
                      chartData?.dashas?.currentDasha?.lord === d.lord &&
                      chartData?.dashas?.currentDasha?.startDate === d.startDate;
                    return (
                      <div
                        key={`${d.lord}-${idx}`}
                        className={`p-3 rounded-xl border flex justify-between items-center ${
                          isCurrent ? "bg-[#FFFBEB] border-[#F7C93E]" : "bg-white border-[#FDE68A]"
                        }`}
                      >
                        <div>
                          <span className="font-bold text-[#18181B]">{d.lord} Mahadasha</span>
                          <p className="text-[10px] text-[#71717A]">{isCurrent ? "Active Current Period" : "Mahadasha"}</p>
                        </div>
                        <span className={`font-bold ${isCurrent ? "text-[#D97706]" : "text-[#71717A]"}`}>
                          {d.startDate} – {d.endDate}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
