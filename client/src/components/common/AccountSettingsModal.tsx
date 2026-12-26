import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { User, Lock, Eye, EyeOff, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../api';
import { Modal, Button, Input, ProgressBar, Badge } from '../ui';

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'profile' | 'security';
}

const isStrongPassword = (value: string) =>
  value.length >= 8 &&
  value.length <= 128 &&
  /[a-z]/.test(value) &&
  /[A-Z]/.test(value) &&
  /[0-9]/.test(value) &&
  /[^A-Za-z0-9]/.test(value);

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'profile',
}) => {
  const { currentUser, setCurrentUser } = useApp();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>(initialTab);

  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [securityError, setSecurityError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setFullName(currentUser?.fullName || '');
      setBio(currentUser?.bio || '');
      setSecurityError('');
    }
  }, [isOpen, initialTab, currentUser]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      toast.error('Full name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        fullName: trimmedName,
        bio: bio.trim(),
      });
      if (res?.user) {
        setCurrentUser(res.user);
      }
      toast.success(res?.message || 'Profile updated successfully.');
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityError('');
    if (!currentPassword) {
      setSecurityError('Please enter your current password.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setSecurityError('New password must be 8+ characters with uppercase, lowercase, number, and special character.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSecurityError('New password and confirmation do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success(res?.message || 'Password updated cleanly.');
      onClose();
    } catch (err: any) {
      setSecurityError(err?.message || 'Unable to change password right now.');
    } finally {
      setSavingPassword(false);
    }
  };

  const strengthChecks = [
    { ok: newPassword.length >= 8, label: '8+ chars' },
    { ok: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword), label: 'Upper & lower' },
    { ok: /[0-9]/.test(newPassword), label: 'Number' },
    { ok: /[^A-Za-z0-9]/.test(newPassword), label: 'Symbol' },
  ];
  const strengthScore = strengthChecks.filter((c) => c.ok).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Account & Security Settings"
      subtitle="Update your academic profile and manage password credentials."
      icon={<ShieldCheck size={20} />}
      maxWidth={560}
    >
      <div className="space-y-5">
        {/* Role & Email Summary */}
        {currentUser && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-border px-4 py-3 text-xs">
            <div className="min-w-0">
              <div className="font-bold text-foreground truncate">{currentUser.fullName}</div>
              <div className="text-muted-foreground truncate">{currentUser.email}</div>
            </div>
            <Badge variant="primary" size="sm">
              {currentUser.activeRole.replace(/_/g, ' ')}
            </Badge>
          </div>
        )}

        {/* Modal Tabs */}
        <div role="tablist" aria-label="Account settings tabs" className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted border border-border">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-card text-[#2563EB] dark:text-sky-300 shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <User size={14} />
            <span>Academic Profile</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'security'}
            onClick={() => setActiveTab('security')}
            className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'security'
                ? 'bg-card text-[#2563EB] dark:text-sky-300 shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Lock size={14} />
            <span>Password & Security</span>
          </button>
        </div>

        {activeTab === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="Full Legal Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              leftIcon={<User size={16} />}
              placeholder="Enter your full name"
              minLength={2}
              maxLength={100}
              required
            />

            <div>
              <label htmlFor="account-bio-input" className="block text-xs font-semibold text-foreground mb-1.5">
                Academic Bio / Learning Focus
              </label>
              <textarea
                id="account-bio-input"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Share your department, discipline, or academic objectives..."
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 resize-y"
              />
              <div className="text-[11px] text-muted-foreground mt-1 text-right">{bio.length}/500</div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="secondary" size="md" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" isLoading={savingProfile} icon={<CheckCircle2 size={15} />}>
                Save Profile
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-4">
            {securityError && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs font-medium text-red-700 dark:text-red-300">
                {securityError}
              </div>
            )}

            <Input
              label="Current Password"
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              leftIcon={<Lock size={16} />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                >
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              }
              placeholder="Enter current password"
              required
            />

            <Input
              label="New Password"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              leftIcon={<Lock size={16} />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                >
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              }
              placeholder="8+ chars, upper/lowercase, number & symbol"
              minLength={8}
              maxLength={128}
              required
            />

            {newPassword.length > 0 && (
              <div className="rounded-xl bg-surface-subtle border border-border p-3 space-y-2">
                <ProgressBar
                  value={strengthScore}
                  max={4}
                  label="Password Strength"
                  showValue
                  size="sm"
                  tone={strengthScore === 4 ? 'emerald' : strengthScore >= 2 ? 'amber' : 'primary'}
                />
                <div className="flex flex-wrap gap-1.5">
                  {strengthChecks.map((c) => (
                    <span
                      key={c.label}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                        c.ok
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-card text-muted-foreground border-border'
                      }`}
                    >
                      {c.ok ? '✓ ' : ''}{c.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <Input
              label="Confirm New Password"
              type={showConfirm ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              leftIcon={<Lock size={16} />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}
                  className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                >
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              }
              placeholder="Re-enter new password"
              required
            />

            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="secondary" size="md" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" isLoading={savingPassword} icon={<ShieldCheck size={15} />}>
                Update Password
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
