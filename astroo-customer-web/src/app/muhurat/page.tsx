"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { astrologyService } from "@/services/astrology";
import { openRazorpayStandardCheckout } from "@/lib/razorpay";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Loader2,
  CheckCircle,
  AlertCircle,
  X,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface MuhuratServiceItem {
  id: string;
  slug: string;
  name: string;
  telugu_name: string;
  description: string;
  fixed_price: number;
  icon: string;
}

const FALLBACK_MUHURAT_SERVICES: MuhuratServiceItem[] = [
  { id: "house_warming", slug: "house_warming", name: "House Warming", telugu_name: "గృహప్రవేశం", description: "Sacred Griha Pravesh Muhurat for entering your new home with peace and prosperity.", fixed_price: 1116, icon: "🏡" },
  { id: "travel", slug: "travel", name: "Travel Muhurat", telugu_name: "ప్రయాణ ముహూర్తం", description: "Safe Yatra departure timing avoiding Disha Shool and inauspicious yogas.", fixed_price: 516, icon: "✈️" },
  { id: "vehicle", slug: "vehicle", name: "Vehicle Opening", telugu_name: "వాహన ముహూర్తం", description: "Vahan Puja and delivery Muhurat for safety and longevity of your new vehicle.", fixed_price: 516, icon: "🚗" },
  { id: "religious", slug: "religious", name: "Religious Ceremony", telugu_name: "పూజలు, వ్రతాలు", description: "Havan, Satyanarayan Vratam, and sacred family ritual timings.", fixed_price: 516, icon: "🕉️" },
  { id: "naming", slug: "naming", name: "Naming Ceremony", telugu_name: "నామకరణం", description: "Namkaran Muhurat and Nakshatra-based auspicious syllables for your newborn.", fixed_price: 1116, icon: "👶" },
  { id: "childbirth", slug: "childbirth", name: "Childbirth Muhurat", telugu_name: "సంతాన సంబంధిత శుభకార్య ముహూర్తం", description: "Auspicious planetary windows for childbirth and pediatric samskaras.", fixed_price: 1116, icon: "🍼" },
  { id: "education", slug: "education", name: "Education Muhurat", telugu_name: "విద్యారంభం", description: "Vidyarambham and academic milestone timing for wisdom and focus.", fixed_price: 516, icon: "🎓" },
  { id: "job_business", slug: "job_business", name: "Job / Business Muhurat", telugu_name: "ఉద్యోగం / వ్యాపారం", description: "Shubh Muhurat for new venture launch, office opening, or career joining.", fixed_price: 1116, icon: "💼" },
  { id: "other_special", slug: "other_special", name: "Other Special Muhurat", telugu_name: "ఇతర ప్రత్యేక ముహూర్తాలు", description: "Bespoke Vedic Muhurat for bhoomi puja, agreements, and life milestones.", fixed_price: 1116, icon: "✨" },
];

export default function MuhuratPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();

  const [services, setServices] = useState<MuhuratServiceItem[]>(FALLBACK_MUHURAT_SERVICES);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [muhuratData, setMuhuratData] = useState<any>(null);
  const [isLoadingPanchang, setIsLoadingPanchang] = useState(false);

  const [bookingService, setBookingService] = useState<MuhuratServiceItem | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split("T")[0]);
  const [requestedTime, setRequestedTime] = useState("");
  const [availableAstrologers, setAvailableAstrologers] = useState<any[]>([]);
  const [selectedAstrologerId, setSelectedAstrologerId] = useState<string>("");
  const [place, setPlace] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthTime, setBirthTime] = useState("");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [startingCallOrderId, setStartingCallOrderId] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<any | null>(null);

  useEffect(() => {
    astrologyService
      .getMuhuratServices()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          const filtered = list.filter((s: any) => String(s.slug || "").toLowerCase() !== "marriage");
          if (filtered.length > 0) setServices(filtered);
        }
      })
      .catch(() => {});
    astrologyService
      .getMuhuratAstrologers()
      .then((list) => {
        if (Array.isArray(list)) {
          setAvailableAstrologers(list);
          if (list.length > 0) {
            setSelectedAstrologerId((prev) => prev || list[0].id);
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.fullName || (user as any).full_name || "");
      setCustomerPhone((prev) => prev || user.phone || "");
      setCustomerEmail((prev) => prev || user.email || "");
    }
  }, [user]);

  useEffect(() => {
    loadMuhurat(selectedDate);
  }, [selectedDate]);

  const loadMuhurat = async (date: string) => {
    try {
      setIsLoadingPanchang(true);
      const data = await astrologyService.calculateMuhurat({ date });
      setMuhuratData(data);
    } catch (err) {
      console.error("Failed to calculate muhurat:", err);
    } finally {
      setIsLoadingPanchang(false);
    }
  };

  const handleOpenBooking = (svc: MuhuratServiceItem) => {
    if (!isAuthenticated) {
      router.push("/login?redirect=/muhurat");
      return;
    }
    setBookingError(null);
    setBookingService(svc);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingService) return;
    if (!customerName.trim() || !customerPhone.trim() || !place.trim() || !startDate) {
      setBookingError("Please fill in name, phone, ceremony location, and preferred date.");
      return;
    }
    if (availableAstrologers.length > 0 && !selectedAstrologerId) {
      setBookingError("Please select your preferred astrologer for this Muhurat & included 5-min consultation.");
      return;
    }

    try {
      setIsSubmitting(true);
      setBookingError(null);

      // Authoritative pricing is controlled by backend (client never passes price)
      const created = await astrologyService.createMuhuratOrder({
        serviceId: bookingService.id.includes("-") ? bookingService.id : undefined,
        eventType: bookingService.slug,
        eventName: bookingService.name,
        startDate,
        endDate: endDate || startDate,
        requestedTime: requestedTime || undefined,
        astrologerId: selectedAstrologerId || undefined,
        place: place.trim(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        birthDate: birthDate || undefined,
        birthTime: birthTime || undefined,
        notes: notes.trim() || undefined,
        initiatePayment: true,
      });

      const orderRecord = created?.id ? created : created?.data;
      const paymentOrder = created?.paymentOrder;

      if (!orderRecord?.id) {
        throw new Error("Could not create Muhurat booking order.");
      }

      const authoritativeAmountPaise = Math.round(
        Number(paymentOrder?.amount || bookingService.fixed_price) * 100
      );

      await openRazorpayStandardCheckout({
        amount: authoritativeAmountPaise,
        muhuratOrderId: orderRecord.id,
        currency: "INR",
        name: "Astrowave Muhurat",
        description: `${bookingService.name} (${bookingService.telugu_name})`,
        prefill: {
          name: customerName.trim(),
          email: customerEmail.trim() || user?.email || "",
          contact: customerPhone.trim(),
        },
        notes: {
          userId: user?.id || "",
          purpose: "muhurat_booking",
          muhurat_order_id: orderRecord.id,
        },
        themeColor: "#F7C93E",
        onSuccess: (payRes) => {
          const pickedAstro = availableAstrologers.find((a) => a.id === selectedAstrologerId);
          setIsSubmitting(false);
          setBookingService(null);
          setConfirmedOrder({
            id: orderRecord.id,
            serviceName: bookingService.name,
            teluguName: bookingService.telugu_name,
            fixedPrice: Number(orderRecord.amount || bookingService.fixed_price),
            startDate,
            endDate: endDate || startDate,
            requestedTime: requestedTime || null,
            astrologerName: pickedAstro?.display_name || null,
            place: place.trim(),
            paymentId: payRes.payment_id,
            orderId: payRes.order_id,
            invoiceNumber: payRes.invoice_number,
          });
        },
        onError: (errMsg) => {
          setBookingError(errMsg);
          setIsSubmitting(false);
        },
        onDismiss: () => {
          setIsSubmitting(false);
        },
      });
    } catch (err: any) {
      setBookingError(err.message || "Failed to process Muhurat booking.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#18181B] pb-24">
      <div className="max-w-md sm:max-w-2xl md:max-w-4xl mx-auto px-4 py-3 space-y-5">
        {/* Top App Bar */}
        <div className="flex items-center justify-between py-2 border-b border-[#FDE68A]/60">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-[#FFFBEB] text-[#18181B] transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-[#18181B]">Book Muhurtham</h1>
              <p className="text-[11px] text-[#71717A]">శుభ ముహూర్త సేవలు • Fixed Vedic Pricing</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => router.push("/bookings?tab=muhurat")}
            className="px-3 py-1.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs font-bold text-[#78350F] hover:bg-[#FEF08A]"
          >
            My Muhurat Bookings
          </button>
        </div>

        {/* Headline */}
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-[#18181B]">
            Choose Your Auspicious Muhurat Service
          </h2>
          <p className="text-xs sm:text-sm text-[#71717A] leading-relaxed">
            Transparent fixed Vedic consultation pricing prepared by verified Muhurtham Pandits according to Panchang & Janma Nakshatra.
          </p>
        </div>

        {/* Confirmation Modal / Banner */}
        {confirmedOrder && (
          <div className="rounded-3xl bg-[#DCFCE7] border border-emerald-300 p-5 space-y-3 text-[#166534] shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-6 h-6 text-[#16A34A] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-base font-bold">Muhurat Booking Confirmed!</h3>
                  <p className="text-xs">
                    <strong>{confirmedOrder.serviceName}</strong> ({confirmedOrder.teluguName}) —{" "}
                    <strong>₹{confirmedOrder.fixedPrice.toLocaleString("en-IN")}</strong> paid successfully.
                  </p>
                  <p className="text-xs">
                    Preferred Date: {confirmedOrder.startDate}
                    {confirmedOrder.requestedTime ? ` (${confirmedOrder.requestedTime})` : ""} • Place: {confirmedOrder.place}
                  </p>
                  {confirmedOrder.astrologerName && (
                    <p className="text-xs font-semibold">
                      Assigned Pandit: {confirmedOrder.astrologerName} (Includes complimentary 5-minute voice consultation)
                    </p>
                  )}
                  <p className="text-[11px] font-mono">
                    Booking ID: {confirmedOrder.id} • Payment: {confirmedOrder.paymentId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                className="p-1 rounded-full hover:bg-emerald-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {confirmedOrder.astrologerName && (
                <button
                  type="button"
                  disabled={startingCallOrderId === confirmedOrder.id}
                  onClick={async () => {
                    try {
                      setStartingCallOrderId(confirmedOrder.id);
                      const started = await astrologyService.startMuhuratIncludedCall(confirmedOrder.id);
                      if (started?.consultation?.id) {
                        router.push(`/call/${started.consultation.id}?caller=true&muhuratOrderId=${confirmedOrder.id}`);
                      }
                    } catch (err: any) {
                      setBookingError(err?.message || "Unable to start included 5-minute call");
                    } finally {
                      setStartingCallOrderId(null);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {startingCallOrderId === confirmedOrder.id
                    ? "Connecting Included Call..."
                    : "Start Included 5-Min Voice Call"}
                </button>
              )}
              <button
                type="button"
                onClick={() => router.push("/bookings?tab=muhurat")}
                className="px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D]"
              >
                View in My Bookings
              </button>
            </div>
          </div>
        )}

        {/* Daily Panchang Preview */}
        <div className="p-4 bg-white rounded-2xl border border-[#FDE68A] shadow-2xs space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs font-bold text-[#18181B]">Daily Shubh Choghadiya Preview</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 bg-white border border-[#FDE68A] rounded-xl text-xs font-semibold text-[#18181B] focus:outline-none"
            />
          </div>

          {isLoadingPanchang ? (
            <div className="py-5 flex justify-center text-xs text-[#71717A] gap-2 items-center">
              <Loader2 className="w-4 h-4 animate-spin text-[#D97706]" />
              <span>Consulting Vedic Panchang...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="p-3 rounded-xl bg-[#DCFCE7] border border-emerald-200">
                <span className="text-[10px] text-[#166534] font-bold block uppercase tracking-wider">
                  Abhijit Muhurat (Auspicious)
                </span>
                <span className="text-sm font-bold text-[#15803D] mt-0.5 block">
                  {muhuratData?.auspiciousWindows?.abhijitMuhurat || "11:45 - 12:35"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#FEE2E2] border border-red-200">
                <span className="text-[10px] text-[#991B1B] font-bold block uppercase tracking-wider">
                  Rahu Kaal (Avoid)
                </span>
                <span className="text-sm font-bold text-[#B91C1C] mt-0.5 block">
                  {muhuratData?.inauspiciousWindows?.rahuKaalam || "12:00 - 13:30"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* All 10 Fixed-Price Muhurat Service Cards */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-[#18181B]">
            Muhurat Services ({services.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="p-4 bg-white rounded-2xl border border-[#FDE68A] shadow-2xs hover:border-[#F7C93E] hover:shadow-sm transition-all flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-[#FEF08A] border border-[#F7C93E] flex items-center justify-center text-2xl shrink-0">
                    {svc.icon || "🕉️"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm sm:text-base font-bold text-[#18181B]">{svc.name}</h4>
                        <p className="text-xs font-semibold text-[#B45309] mt-0.5">{svc.telugu_name}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-[#FEF08A] border border-[#F7C93E] text-sm font-extrabold text-[#78350F] shrink-0">
                        ₹{Number(svc.fixed_price).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <p className="text-xs text-[#71717A] mt-2 leading-relaxed">{svc.description}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#FDE68A]/50">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A]">
                    <Sparkles className="w-3.5 h-3.5 text-[#D97706]" /> Personalized Report
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenBooking(svc)}
                    className="px-4 py-2 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                  >
                    Book Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Booking Form Modal */}
      {bookingService && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#FDE68A] w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between border-b border-[#FDE68A] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#FEF08A] border border-[#F7C93E] flex items-center justify-center text-2xl">
                  {bookingService.icon || "🕉️"}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#18181B]">{bookingService.name}</h3>
                  <p className="text-xs font-semibold text-[#B45309]">{bookingService.telugu_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBookingService(null)}
                className="p-1.5 rounded-full hover:bg-[#FFFBEB]"
              >
                <X className="w-5 h-5 text-[#71717A]" />
              </button>
            </div>

            {bookingError && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] border border-red-300 text-xs text-[#991B1B] font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#DC2626]" />
                <span>{bookingError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmBooking} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1">Preferred Start Date *</label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-[#D97706] absolute left-3 top-2.5" />
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                      }}
                      className="w-full pl-8 pr-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1">Preferred End Date</label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181B] mb-1">
                  Preferred Consultation / Ceremony Time (Optional)
                </label>
                <input
                  type="time"
                  value={requestedTime}
                  onChange={(e) => setRequestedTime(e.target.value)}
                  className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                />
              </div>

              {/* Customer Astrologer Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-[#18181B]">
                    Select Your Preferred Astrologer / Pandit *
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Includes Free 5-Min Call
                  </span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-2 pr-1">

                  {availableAstrologers.map((astro) => {
                    const isPicked = selectedAstrologerId === astro.id;
                    const avail = astro.availability_state || (astro.is_online ? "ONLINE" : "OFFLINE");
                    return (
                      <button
                        type="button"
                        key={astro.id}
                        onClick={() => setSelectedAstrologerId(astro.id)}
                        className={`w-full text-left p-2.5 rounded-xl border text-xs transition-all flex items-center gap-3 ${
                          isPicked
                            ? "bg-[#FFFBEB] border-[#D97706] ring-1 ring-[#D97706]"
                            : "bg-white border-[#FDE68A] hover:bg-[#FFFBEB]/50"
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-[#FEF08A] overflow-hidden shrink-0 flex items-center justify-center font-bold text-[#78350F]">
                          {astro.avatar_url ? (
                            <img src={astro.avatar_url} alt={astro.display_name} className="w-full h-full object-cover" />
                          ) : (
                            String(astro.display_name || "A").slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#18181B] truncate">{astro.display_name}</span>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                                avail === "ONLINE"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : avail === "BUSY"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {avail}
                            </span>
                            <span className="text-[10px] font-semibold text-[#B45309]">
                              ★ {Number(astro.rating || 5).toFixed(1)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#71717A] truncate">
                            {astro.experience_years || 0} yrs exp •{" "}
                            {(astro.specializations || []).slice(0, 2).join(", ") || "Vedic Muhurat"}
                          </p>
                          <p className="text-[10px] text-[#71717A] truncate">
                            Languages: {(astro.languages || []).join(", ") || "Telugu, English"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181B] mb-1">Ceremony City / Location *</label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-[#D97706] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={place}
                    onChange={(e) => setPlace(e.target.value)}
                    placeholder="e.g. Hyderabad, Telangana"
                    className="w-full pl-8 pr-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1">Birth Date (Optional)</label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#18181B] mb-1">Birth Time (Optional)</label>
                  <input
                    type="time"
                    value={birthTime}
                    onChange={(e) => setBirthTime(e.target.value)}
                    className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181B] mb-1">
                  Ceremony Details & Gothram / Nakshatra Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share names, Nakshatra/Rashi, or specific ceremony questions..."
                  className="w-full px-3 py-2 border border-[#FDE68A] rounded-xl text-xs focus:outline-none focus:border-[#D97706]"
                />
              </div>

              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#78350F] block">Authoritative Fixed Price</span>
                  <span className="text-[11px] text-[#71717A] flex items-center gap-1 mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" /> Verified by Astrowave Backend
                  </span>
                </div>
                <span className="text-xl font-extrabold text-[#18181B]">
                  ₹{Number(bookingService.fixed_price).toLocaleString("en-IN")}
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#18181B] font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Initiating Payment...</span>
                  </>
                ) : (
                  <span>Pay ₹{Number(bookingService.fixed_price).toLocaleString("en-IN")} & Confirm Booking</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
