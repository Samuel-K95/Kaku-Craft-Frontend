'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { CheckCircle2, LogOut, Send, UploadCloud } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { normalizeError } from '@/lib/api';
import type { User } from '@/types/auth';
import type { ApiTelegramLink } from '@/types/notifications';

export function ProfileSection({
  user,
  telegramLink,
  telegramError,
  onRetryTelegram,
  onDisconnectTelegram,
  disconnectPending,
  onSaveProfile,
  onChangePassword,
  onSignOut,
  showMobileSignOut,
}: {
  user: User;
  telegramLink?: ApiTelegramLink;
  telegramError: boolean;
  onRetryTelegram: () => void;
  onDisconnectTelegram: () => void;
  disconnectPending: boolean;
  onSaveProfile: (payload: { fullName: string; avatarFile: File | null }) => Promise<void>;
  onChangePassword: (payload: {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<void>;
  onSignOut: () => void;
  showMobileSignOut?: boolean;
}) {
  const [editName, setEditName] = useState(user.fullName);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    setEditName(user.fullName);
  }, [user.fullName]);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const displayAvatar = avatarPreview || user.avatarUrl;

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileMsg('');
    setProfileSaving(true);
    try {
      await onSaveProfile({ fullName: editName, avatarFile });
      setProfileMsg('Profile updated successfully.');
      setAvatarFile(null);
    } catch (err) {
      setProfileError(normalizeError(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordMsg('');
    setPasswordSaving(true);
    try {
      await onChangePassword({ oldPassword, newPassword, confirmPassword });
      setPasswordMsg('Password changed successfully.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : String(err));
    } finally {
      setPasswordSaving(false);
    }
  };

  const cardClass =
    'rounded-[24px] sm:rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-5 sm:p-7 lg:p-8 space-y-5 sm:space-y-6';
  const labelClass = 'text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/60';
  const inputClass =
    'w-full bg-[#EFEBE4]/40 border border-[#EFEBE4] rounded-2xl px-4 sm:px-5 py-3.5 focus:outline-none focus:border-[#D4A373] transition-colors text-sm font-medium text-[#2C302E]';

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h2 className="font-serif text-2xl sm:text-3xl text-[#2C302E]">My Profile</h2>
        <p className="text-sm font-medium text-[#2C302E]/60 mt-1">
          Update your details, password, and notification preferences.
        </p>
      </div>

      {profileMsg ? (
        <div className="rounded-2xl bg-[#52796F]/10 border border-[#52796F]/20 px-5 py-3 text-xs font-bold text-[#52796F]">
          {profileMsg}
        </div>
      ) : null}
      {profileError ? (
        <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-5 py-3 text-xs font-bold text-[#B85D43]">
          {profileError}
        </div>
      ) : null}

      <div className={cardClass}>
        <div className="pb-4 sm:pb-5 border-b border-[#EFEBE4]">
          <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#2C302E]">
            Personal Details
          </p>
        </div>

        <form className="space-y-5 sm:space-y-6" onSubmit={handleProfileSubmit}>
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-[#D4A373]/40 shadow-sm shrink-0 bg-[#EFEBE4]">
              {displayAvatar ? (
                <Image src={displayAvatar} alt="Avatar" fill sizes="64px" className="object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center font-serif text-2xl text-[#2C302E]">
                  {user.fullName.charAt(0)}
                </div>
              )}
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <label className="cursor-pointer inline-flex items-center justify-center gap-2 border border-[#2C302E]/15 text-[#2C302E] px-5 py-3 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#EFEBE4] transition-colors">
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Change Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) setAvatarFile(e.target.files[0]);
                  }}
                />
              </label>
              {avatarFile ? (
                <span className="text-xs font-mono text-[#52796F] truncate">{avatarFile.name}</span>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            <div className="space-y-2">
              <label className={labelClass} htmlFor="account-full-name">
                Full Name
              </label>
              <input
                id="account-full-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className={`${inputClass} font-serif text-lg`}
              />
            </div>
            <div className="space-y-2">
              <label className={labelClass} htmlFor="account-email">
                Email (Read-only)
              </label>
              <input
                id="account-email"
                type="email"
                value={user.email}
                disabled
                className="w-full bg-[#EFEBE4]/60 border border-[#EFEBE4] rounded-2xl px-4 sm:px-5 py-3.5 text-[#2C302E]/50 font-mono text-sm cursor-not-allowed"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={profileSaving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#2C302E] text-white px-8 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#B85D43] transition-colors disabled:opacity-50"
          >
            {profileSaving ? <LoadingSpinner size="sm" className="text-white" /> : null}
            Save Changes
          </button>
        </form>
      </div>

      {passwordMsg ? (
        <div className="rounded-2xl bg-[#52796F]/10 border border-[#52796F]/20 px-5 py-3 text-xs font-bold text-[#52796F]">
          {passwordMsg}
        </div>
      ) : null}
      {passwordError ? (
        <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-5 py-3 text-xs font-bold text-[#B85D43]">
          {passwordError}
        </div>
      ) : null}

      <div className={cardClass}>
        <div className="pb-4 sm:pb-5 border-b border-[#EFEBE4]">
          <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#2C302E]">
            Change Password
          </p>
        </div>

        <form className="space-y-4 sm:space-y-5" onSubmit={handlePasswordSubmit}>
          <div className="space-y-2">
            <label className={labelClass} htmlFor="account-old-password">
              Current Password
            </label>
            <input
              id="account-old-password"
              type="password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="Current password"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            <div className="space-y-2">
              <label className={labelClass} htmlFor="account-new-password">
                New Password (min 8 chars)
              </label>
              <input
                id="account-new-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password"
                className={inputClass}
              />
            </div>
            <div className="space-y-2">
              <label className={labelClass} htmlFor="account-confirm-password">
                Confirm New Password
              </label>
              <input
                id="account-confirm-password"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className={inputClass}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={passwordSaving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#B85D43] text-white px-8 py-3.5 rounded-full text-[10px] font-bold tracking-widest uppercase hover:bg-[#9c4d37] transition-colors disabled:opacity-50"
          >
            {passwordSaving ? <LoadingSpinner size="sm" className="text-white" /> : null}
            Update Password
          </button>
        </form>
      </div>

      <div className={cardClass}>
        <div className="flex items-start justify-between gap-4 pb-4 sm:pb-5 border-b border-[#EFEBE4]">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#2C302E]">
              Telegram Instant Alerts
            </p>
            <p className="text-xs font-medium text-[#2C302E]/60 mt-1">
              Get push alerts for order placement, payment, making, and delivery updates.
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-[#229ED9]/10 text-[#229ED9] flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
        </div>

        {telegramLink?.is_active ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#52796F]/10 border border-[#52796F]/20 text-xs">
            <div className="space-y-1 min-w-0">
              <p className="font-bold text-[#52796F] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Connected (@{telegramLink.bot_username})
              </p>
              <p className="text-[11px] text-[#2C302E]/60">
                Order progress alerts go straight to your Telegram.
              </p>
            </div>
            <button
              type="button"
              onClick={onDisconnectTelegram}
              disabled={disconnectPending}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full border border-[#B85D43]/30 text-[#B85D43] text-[10px] font-bold tracking-widest uppercase hover:bg-[#B85D43] hover:text-white transition-colors shrink-0 disabled:opacity-50"
            >
              {disconnectPending ? <LoadingSpinner size="sm" /> : null}
              Disconnect
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-[#EFEBE4]/60 border border-[#EFEBE4]">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold text-[#2C302E]">Connect Telegram</p>
              <p className="text-[11px] text-[#2C302E]/60">
                Open Telegram and start @{telegramLink?.bot_username || 'KakuCraftBot'}.
              </p>
            </div>
            {telegramError ? (
              <button
                type="button"
                onClick={onRetryTelegram}
                className="w-full sm:w-auto px-6 py-3 rounded-full border border-[#B85D43]/30 text-[#B85D43] text-[10px] font-bold uppercase tracking-widest"
              >
                Retry link
              </button>
            ) : telegramLink?.deep_link ? (
              <a
                href={telegramLink.deep_link}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#229ED9] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#1E8BC3] transition-colors shadow-sm shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Open in Telegram
              </a>
            ) : (
              <button
                type="button"
                disabled
                aria-label="Loading Telegram link"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#2C302E]/20 text-white"
              >
                <LoadingSpinner size="sm" className="text-white" />
              </button>
            )}
          </div>
        )}
      </div>

      {showMobileSignOut ? (
        <button
          type="button"
          onClick={onSignOut}
          className="lg:hidden w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full border border-[#B85D43]/25 text-[#B85D43] text-[10px] uppercase tracking-widest font-bold hover:bg-[#B85D43]/10 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      ) : null}
    </div>
  );
}
