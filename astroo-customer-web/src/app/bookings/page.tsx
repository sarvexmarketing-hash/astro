"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { consultationsService } from "@/services/consultations";
import { poojaService } from "@/services/pooja";
import { astrologyService } from "@/services/astrology";
import { Consultation, PoojaBooking } from "@/lib/types";
import {
  ArrowLeft,
  Calendar,
  Clock,
  MessageCircle,
  Phone,
  RefreshCw,
  Loader2,
  Sparkles,
} from "lucide-react";

function BookingsAndHistoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = String(searchParams.get("tab") || "").toLowerCase();
  const defaultMainTab: "Consultations" | "Muhurat" | "Pooja" =
    initialTabParam === "muhurat"
      ? "Muhurat"
      : initialTabParam === "pooja"
      ? "Pooja"
      : "Consultations";

  const [selectedMainTab, setSelectedMainTab] = useState<"Consultations" | "Muhurat" | "Pooja">(defaultMainTab);
  const [selectedPoojaTab, setSelectedPoojaTab] = useState<"Upcoming" | "Completed" | "Cancelled">("Upcoming");

  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [muhuratOrders, setMuhuratOrders] = useState<any[]>([]);
  const [poojaBookings, setPoojaBookings] = useState<PoojaBooking[]>([]);
  const [startingCallId, setStartingCallId] = useState<string | null>(null);
  const [callActionError, setCallActionError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [selectedMainTab]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      if (selectedMainTab === "Consultations") {
        const list = await consultationsService.getHistory();
        setConsultations(list || []);
      } else if (selectedMainTab === "Muhurat") {
        const orders = await astrologyService.getMyMuhuratOrders();
        setMuhuratOrders(orders || []);
      } else {
        const bookings = await poojaService.getMyBookings();
        setPoojaBookings(bookings || []);
      }
    } catch (err) {
      console.error("Failed to load history:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredPoojaBookings = React.useMemo(() => {
    return poojaBookings.filter((b) => {
      if (selectedPoojaTab === "Upcoming") return b.status === "pending" || b.status === "confirmed";
      if (selectedPoojaTab === "Completed") return b.status === "completed";
      if (selectedPoojaTab === "Cancelled") return b.status === "cancelled" || b.status === "rejected";
      return true;
    });
  }, [poojaBookings, selectedPoojaTab]);

  return (
    <div className="min-h-screen bg-white text-[#18181B] pb-24">
      <div className="max-w-md sm:max-w-xl md:max-w-2xl mx-auto px-4 py-3 space-y-4">
        <div className="flex items-center justify-between py-2 border-b border-[#FDE68A]/60">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-[#FFFBEB] text-[#18181B] transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-bold text-[#18181B]">
              {selectedMainTab === "Consultations"
                ? "Consultation History"
                : selectedMainTab === "Muhurat"
                ? "My Muhurat Bookings"
                : "My Pooja Bookings"}
            </h1>
          </div>

          <button
            onClick={loadData}
            className="p-2 rounded-full hover:bg-[#FFFBEB] text-[#18181B] transition-colors"
          >
            <RefreshCw className="w-5 h-5 text-[#D97706]" />
          </button>
        </div>

        {/* Main Tab Switcher */}
        <div className="flex border-b border-[#FDE68A]">
          {(["Consultations", "Muhurat", "Pooja"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSelectedMainTab(tab)}
              className={`flex-1 py-2.5 text-center text-xs font-bold border-b-2 transition-all ${
                selectedMainTab === tab
                  ? "border-[#D97706] text-[#D97706]"
                  : "border-transparent text-[#71717A] hover:text-[#18181B]"
              }`}
            >
              {tab === "Muhurat" ? "Muhurat Bookings" : tab === "Pooja" ? "Pooja Bookings" : "Consultations"}
            </button>
          ))}
        </div>

        {selectedMainTab === "Pooja" && (
          <div className="flex items-center gap-2">
            {(["Upcoming", "Completed", "Cancelled"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSelectedPoojaTab(tab)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  selectedPoojaTab === tab
                    ? "bg-[#FEF08A] border-[#F7C93E] text-[#78350F]"
                    : "bg-white border-[#FDE68A] text-[#71717A] hover:bg-[#FFFBEB]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#D97706]" />
            <span className="text-xs text-[#71717A] mt-2">Loading records...</span>
          </div>
        ) : selectedMainTab === "Consultations" ? (
          consultations.length === 0 ? (
            <div className="py-20 text-center space-y-2">
              <Clock className="w-12 h-12 text-[#D97706]/40 mx-auto" />
              <h3 className="text-sm font-bold text-[#18181B]">No history found</h3>
              <p className="text-xs text-[#71717A]">
                Your past chat and call consultations will be recorded here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {consultations.map((c) => {
                const canResume = c.state === "ACTIVE" || c.state === "REQUESTED" || c.state === "ACCEPTED";
                return (
                  <div
                    key={c.id}
                    className="bg-white rounded-2xl border border-[#FDE68A] p-4 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-[#FEF08A] flex items-center justify-center text-[#78350F]">
                          {c.type === "call" || c.type === "video" ? (
                            <Phone className="w-4 h-4" />
                          ) : (
                            <MessageCircle className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#18181B]">
                            {c.astrologer_name || "Vedic Astrologer"}
                          </h4>
                          <span className="text-[10px] text-[#71717A] capitalize">
                            {c.type} consultation
                          </span>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          c.state === "ENDED"
                            ? "bg-slate-100 text-slate-700"
                            : c.state === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {c.state}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-[#FDE68A]/60 text-[#71717A]">
                      <span>{new Date(c.created_at).toLocaleDateString()}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#18181B]">
                          {c.total_amount ? `₹${Number(c.total_amount).toFixed(2)}` : `₹${c.rate_per_minute}/min`}
                        </span>
                        {canResume && c.astrologer_id && (
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                c.type === "call" || c.type === "video"
                                  ? `/call/${c.astrologer_id}?type=${c.type}`
                                  : `/chat/${c.astrologer_id}`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#FEF08A] text-[#78350F] font-bold text-[11px] hover:bg-[#FACC15]"
                          >
                            Resume
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : selectedMainTab === "Muhurat" ? (
          muhuratOrders.length === 0 ? (
            <div className="py-20 text-center space-y-2">
              <Sparkles className="w-12 h-12 text-[#D97706]/40 mx-auto" />
              <h3 className="text-sm font-bold text-[#18181B]">No Muhurat bookings yet</h3>
              <p className="text-xs text-[#71717A]">
                Book an auspicious Muhurat timing prepared by verified Vedic Pandits.
              </p>
              <button
                onClick={() => router.push("/muhurat")}
                className="mt-2 px-5 py-2 rounded-xl bg-[#F7C93E] text-[#18181B] font-bold text-xs shadow-xs"
              >
                Explore Muhurat Services
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {callActionError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
                  {callActionError}
                </div>
              )}
              {muhuratOrders.map((m) => {
                const remainingIncluded = Number(m.remaining_included_seconds ?? (m.included_duration_seconds ?? 300) - (m.consumed_duration_seconds ?? 0));
                const remMins = Math.floor(Math.max(0, remainingIncluded) / 60);
                const remSecs = Math.max(0, remainingIncluded) % 60;
                const remLabel = `${String(remMins).padStart(2, "0")}:${String(remSecs).padStart(2, "0")}`;
                const hasDetails = m.muhurat_submission_status === "SUBMITTED" || Boolean(m.recommended_muhurat_date);
                return (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-[#FDE68A] p-4 shadow-2xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#18181B]">
                        {m.service_icon || "🕉️"} {m.event_name || m.service_name}
                      </h4>
                      {m.telugu_name && (
                        <p className="text-xs font-semibold text-[#B45309] mt-0.5">{m.telugu_name}</p>
                      )}
                      <p className="text-xs text-[#71717A] mt-1">
                        {m.place ? `Place: ${m.place} • ` : ""}Preferred Date: {String(m.start_date || "").slice(0, 10)}
                        {m.requested_time ? ` (${m.requested_time})` : ""}
                      </p>
                      {m.astrologer_name ? (
                        <div className="flex items-center gap-2 mt-1.5">
                          {m.astrologer_avatar && (
                            <img src={m.astrologer_avatar} alt={m.astrologer_name} className="w-5 h-5 rounded-full object-cover" />
                          )}
                          <p className="text-xs text-[#166534] font-semibold">
                            Assigned Pandit: {m.astrologer_name}
                          </p>
                        </div>
                      ) : m.payment_status === "paid" ? (
                        <p className="text-[11px] text-[#B45309] font-medium mt-1">
                          Awaiting astrologer assignment by Admin
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          m.payment_status === "paid"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {m.payment_status === "paid" ? "PAID" : "PAYMENT PENDING"}
                      </span>
                      <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-md ${
                        String(m.status).toUpperCase() === "ACCEPTED" || String(m.status).toUpperCase() === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-700"
                          : String(m.status).toUpperCase() === "REJECTED" || String(m.status).toUpperCase() === "CANCELLED"
                          ? "bg-rose-50 text-rose-700"
                          : String(m.status).toUpperCase() === "ASSIGNED" || String(m.status).toUpperCase() === "IN_PROGRESS"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-amber-50 text-amber-700"
                      }`}>
                        {String(m.status || "CONFIRMED").replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>

                  {/* Complimentary 5-Min Consultation Bar */}
                  {m.payment_status === "paid" && m.astrologer_id && (
                    <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        <span className="font-bold text-[#78350F] block">
                          🎁 Complimentary 5-Min Voice Call
                        </span>
                        <span className="text-[11px] text-[#71717A]">
                          Status: {String(m.consultation_status || "READY").replace(/_/g, " ")} •{" "}
                          {remainingIncluded > 0 ? `${remLabel} remaining (Free)` : "5:00 Completed"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {remainingIncluded > 0 && (
                          <button
                            type="button"
                            disabled={startingCallId === m.id}
                            onClick={async () => {
                              try {
                                setCallActionError(null);
                                setStartingCallId(m.id);
                                const res = await astrologyService.startMuhuratIncludedCall(m.id);
                                if (res?.consultation?.id) {
                                  router.push(`/call/${res.consultation.id}?caller=true&muhuratOrderId=${m.id}`);
                                }
                              } catch (err: any) {
                                setCallActionError(err?.message || "Unable to start included Muhurat call");
                              } finally {
                                setStartingCallId(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>
                              {startingCallId === m.id
                                ? "Starting..."
                                : Number(m.consumed_duration_seconds || 0) > 0
                                ? `Resume Call (${remLabel})`
                                : "Start Free 5-Min Call"}
                            </span>
                          </button>
                        )}
                        {m.muhurat_chat_consultation_id && (
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `/chat/${m.astrologer_id}?consultationId=${m.muhurat_chat_consultation_id}&mode=history`
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#FEF08A] hover:bg-[#FACC15] text-[#78350F] text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>View Chat</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Finalized Muhurat Details Card */}
                  {hasDetails && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-emerald-900">
                          🕉️ Finalized Muhurat Details
                        </span>
                        {m.submitted_at && (
                          <span className="text-[10px] text-emerald-700">
                            Submitted {new Date(m.submitted_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#18181B]">
                        <div><strong>Date:</strong> {String(m.recommended_muhurat_date || "").slice(0, 10)}</div>
                        <div><strong>Time:</strong> {m.recommended_time || "—"}</div>
                        <div><strong>Tithi:</strong> {m.tithi || "—"}</div>
                        <div><strong>Nakshatra:</strong> {m.nakshatra || "—"}</div>
                      </div>
                      {m.suitable_timings && (
                        <div className="text-[11px] text-[#18181B]">
                          <strong>Suitable Timings:</strong> {m.suitable_timings}
                        </div>
                      )}
                      {m.additional_instructions && (
                        <div className="text-[11px] text-[#18181B]">
                          <strong>Instructions:</strong> {m.additional_instructions}
                        </div>
                      )}
                      {m.astrologer_remarks && (
                        <div className="text-[11px] text-[#78350F]">
                          <strong>Astrologer Remarks:</strong> {m.astrologer_remarks}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[#FDE68A]/60 text-[#71717A]">
                    <span className="font-mono text-[11px]">
                      {m.razorpay_payment_id ? `Pay ID: ${m.razorpay_payment_id}` : `Ref: ${String(m.id).slice(0, 8)}`}
                    </span>
                    <span className="font-bold text-[#18181B] text-sm">
                      ₹{Number(m.amount).toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
                );
              })}
            </div>
          )
        ) : filteredPoojaBookings.length === 0 ? (
          <div className="py-20 text-center space-y-2">
            <Calendar className="w-12 h-12 text-[#D97706]/40 mx-auto" />
            <h3 className="text-sm font-bold text-[#18181B]">No {selectedPoojaTab.toLowerCase()} bookings</h3>
            <p className="text-xs text-[#71717A]">
              Book a personalized ritual with verified Vedic Pandits.
            </p>
            <button
              onClick={() => router.push("/pooja")}
              className="mt-2 px-5 py-2 rounded-xl bg-[#F7C93E] text-[#18181B] font-bold text-xs shadow-xs"
            >
              Browse Poojas
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPoojaBookings.map((b) => (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-[#FDE68A] p-4 shadow-2xs space-y-2.5"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-[#18181B]">{b.service_name || "Vedic Pooja"}</h4>
                    <p className="text-xs text-[#71717A] mt-0.5">Gotra: {b.gotra || "Kashyapa"}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      b.status === "completed" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {b.status}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#FDE68A]/60 text-[#71717A]">
                  <span>Scheduled: {b.booking_date}</span>
                  <span className="font-bold text-[#18181B]">₹{b.total_amount}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function BookingsAndHistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#D97706]" />
        </div>
      }
    >
      <BookingsAndHistoryContent />
    </Suspense>
  );
}
