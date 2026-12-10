'use client';

import React, { useState } from 'react';
import { Cake, Clock, MapPin, Loader2, X, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usersService } from '../services/users';
import { deriveNameFromEmail } from '../lib/types';

interface BirthDetailsModalProps {
  isOpen: boolean;
  mode: 'chat' | 'call' | 'video';
  onClose: () => void;
  onComplete: () => void;
}

export default function BirthDetailsModal({
  isOpen,
  mode,
  onClose,
  onComplete,
}: BirthDetailsModalProps) {
  const { user, refreshUser } = useAuth();
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('male');
  const [timeOfBirth, setTimeOfBirth] = useState('');
  const [placeOfBirth, setPlaceOfBirth] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateOfBirth) {
      setError('Please select your Date of Birth before connecting.');
      return;
    }

    try {
      setIsSaving(true);
      setError(null);
      const fallbackName =
        user?.fullName ||
        user?.full_name ||
        (user?.email ? deriveNameFromEmail(user.email) : '') ||
        'Seeker';

      await usersService.updateProfile({
        fullName: fallbackName,
        dateOfBirth,
        gender: gender || undefined,
        timeOfBirth: timeOfBirth || undefined,
        placeOfBirth: placeOfBirth.trim() || undefined,
      });
      await refreshUser();
      onComplete();
    } catch (err: any) {
      setError(err?.message || 'Unable to save Date of Birth. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 border border-[#FDE68A] shadow-2xl relative animate-in fade-in zoom-in-95 duration-150">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-zinc-100 text-[#71717A] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FEF08A] text-[#78350F] border border-[#F7C93E] flex items-center justify-center shrink-0">
            <Cake className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#18181B]">Your Date of Birth</h3>
            <p className="text-xs text-[#71717A]">
              Shared automatically with the astrologer for your {mode} reading.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-[#FEE2E2] border border-red-300 text-[#991B1B] text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-1.5 flex items-center gap-1.5">
                <Cake className="w-3.5 h-3.5 text-[#D97706]" />
                <span>
                  Date of Birth <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                type="date"
                value={dateOfBirth}
                max={new Date().toISOString().split('T')[0]}
                onChange={(e) => setDateOfBirth(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] text-sm focus:outline-none focus:border-[#F7C93E] focus:ring-2 focus:ring-[#FEF08A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-1.5">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] text-sm focus:outline-none focus:border-[#F7C93E] cursor-pointer"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Birth Time (Optional)</span>
              </label>
              <input
                type="time"
                value={timeOfBirth}
                onChange={(e) => setTimeOfBirth(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] text-sm focus:outline-none focus:border-[#F7C93E]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181B] mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Birth Place (Optional)</span>
              </label>
              <input
                type="text"
                value={placeOfBirth}
                onChange={(e) => setPlaceOfBirth(e.target.value)}
                placeholder="City / Town"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#FDE68A] text-[#18181B] placeholder-[#A1A1AA] text-sm focus:outline-none focus:border-[#F7C93E]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 font-black text-xs shadow-md shadow-amber-400/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{isSaving ? 'Saving...' : `Save & Start ${mode === 'chat' ? 'Chat' : 'Call'}`}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
