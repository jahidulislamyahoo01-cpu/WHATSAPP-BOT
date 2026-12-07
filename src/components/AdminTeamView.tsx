import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  UserCheck,
  Mail,
  UserX,
  Lock,
  Edit2,
  Clock,
  Phone,
  X,
} from 'lucide-react';
import { TeamMember, UserRole } from '../types';

interface AdminTeamViewProps {
  authToken: string;
  teamMembers: TeamMember[];
  onRefreshTeam: () => void;
  showToast: (msg: string) => void;
  currentUser?: {
    id: string;
    name: string;
    email: string;
    role: string;
    permissions?: any;
  } | null;
}

export const AdminTeamView: React.FC<AdminTeamViewProps> = ({
  authToken,
  teamMembers,
  onRefreshTeam,
  showToast,
  currentUser,
}) => {
  const [authMethod, setAuthMethod] = useState<'google' | 'password'>('google');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('moderator');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);

  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editPassword, setEditPassword] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const [permOrders, setPermOrders] = useState(true);
  const [permChat, setPermChat] = useState(true);
  const [permProducts, setPermProducts] = useState(true);
  const [permKnowledge, setPermKnowledge] = useState(false);

  useEffect(() => {
    if (!confirmDeleteMemberId) return;
    const t = setTimeout(() => setConfirmDeleteMemberId(null), 4000);
    return () => clearTimeout(t);
  }, [confirmDeleteMemberId]);

  if (currentUser && currentUser.role !== 'superadmin') {
    return (
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-8 text-center space-y-3 max-w-md mx-auto my-12">
        <div className="w-11 h-11 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-[#0F0F10] flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="font-semibold text-[15px] text-[#0F0F10]">Super Admin Access Required</h3>
        <p className="text-xs text-[#6B7280] leading-relaxed">
          Role: <span className="font-mono text-[#111827]">{currentUser.role}</span>
        </p>
      </div>
    );
  }

  const handleRoleChange = (role: UserRole) => {
    setNewRole(role);
    if (role === 'support') {
      setPermOrders(true);
      setPermChat(true);
      setPermProducts(false);
      setPermKnowledge(false);
    } else if (role === 'moderator') {
      setPermOrders(true);
      setPermChat(true);
      setPermProducts(true);
      setPermKnowledge(true);
    } else {
      setPermOrders(true);
      setPermChat(true);
      setPermProducts(true);
      setPermKnowledge(true);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!newEmail.trim()) {
      setErrorMsg('ইমেইল অ্যাড্রেস দিন।');
      return;
    }

    if (authMethod === 'password' && newPassword.trim().length < 4) {
      setErrorMsg('পাসওয়ার্ড ন্যূনতম ৪ অক্ষরের হতে হবে।');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin/team', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: newName.trim() || newEmail.split('@')[0],
          email: newEmail.trim().toLowerCase(),
          phone: newPhone.trim(),
          password: authMethod === 'password' ? newPassword.trim() : undefined,
          authProvider: authMethod,
          role: newRole,
          permissions: {
            canManageOrders: permOrders,
            canChat: permChat,
            canManageProducts: newRole === 'support' ? false : permProducts,
            canManageKnowledge: newRole === 'support' ? false : permKnowledge,
            canManageSettings: newRole === 'superadmin',
            canManageTeam: newRole === 'superadmin',
          },
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(`${data.member.name} (${data.member.email}) added.`);
        showToast(`Access granted: ${data.member.email}`);
        setNewEmail('');
        setNewName('');
        setNewPhone('');
        setNewPassword('');
        setNewRole('moderator');
        handleRoleChange('moderator');
        onRefreshTeam();
      } else {
        setErrorMsg(data.error || 'Failed to add member');
      }
    } catch {
      setErrorMsg('Network error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMember = async (id: string, name: string) => {
    setConfirmDeleteMemberId(null);
    try {
      const res = await fetch(`/api/admin/team/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Access removed for ${name}`);
        onRefreshTeam();
      } else {
        showToast(data.error || 'Failed to delete member');
      }
    } catch {
      showToast('Error deleting team member');
    }
  };

  const handleToggleStatus = async (member: TeamMember) => {
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    try {
      const res = await fetch(`/api/admin/team/${member.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`${member.name} is now ${nextStatus}`);
        onRefreshTeam();
      } else {
        showToast(data.error || 'Failed to update member status');
      }
    } catch {
      showToast('Error updating status');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setIsUpdating(true);

    try {
      const payload: any = {
        name: editingMember.name,
        phone: editingMember.phone || '',
        role: editingMember.role,
        permissions: editingMember.permissions,
        status: editingMember.status,
      };
      if (editPassword.trim().length >= 4) {
        payload.password = editPassword.trim();
      }

      const res = await fetch(`/api/admin/team/${editingMember.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Updated ${editingMember.name}`);
        setEditingMember(null);
        setEditPassword('');
        onRefreshTeam();
      } else {
        showToast(data.error || 'Failed to update member');
      }
    } catch {
      showToast('Error updating team member');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#0F0F10]">
          Team &amp; Access
        </h2>
        <div className="text-xs font-mono text-[#6B7280] tabular-nums">
          {teamMembers.length + 1} accounts
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Add Member */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] p-5 h-fit space-y-4">
          <div className="border-b border-[#E5E7EB] pb-3">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F0F10]">Add Member</h3>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[#DC2626] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[#10B981] text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleAddMember} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-[#6B7280] mb-1.5">Login Method</label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F3F4F6]">
                <button
                  type="button"
                  onClick={() => setAuthMethod('google')}
                  className={`py-2 px-2 rounded-md text-center transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    authMethod === 'google'
                      ? 'bg-white text-[#0F0F10] border border-[#E5E7EB] font-semibold'
                      : 'text-[#6B7280] hover:text-[#111827] font-medium'
                  }`}
                >
                  <span>Google OAuth</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAuthMethod('password')}
                  className={`py-2 px-2 rounded-md text-center transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    authMethod === 'password'
                      ? 'bg-white text-[#0F0F10] border border-[#E5E7EB] font-semibold'
                      : 'text-[#6B7280] hover:text-[#111827] font-medium'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>Password</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#6B7280] mb-1">Full Name</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Tanvir Ahmed"
                className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-[#6B7280] mb-1">Email *</label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                  placeholder="member@gmail.com"
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg pl-9 pr-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#6B7280] mb-1">Phone</label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-2.5" />
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="017xxxxxxxx"
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg pl-9 pr-3 py-2 text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                />
              </div>
            </div>

            {authMethod === 'password' && (
              <div>
                <label className="block font-medium text-[#6B7280] mb-1">Password *</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-2.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    placeholder="Min 4 characters"
                    className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg pl-9 pr-9 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2.5 text-[#6B7280] hover:text-[#111827]"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block font-medium text-[#6B7280] mb-1.5">Role</label>
              <div className="grid grid-cols-3 gap-2">
                {(['support', 'moderator', 'superadmin'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleChange(r)}
                    className={`py-2 px-2 rounded-lg border text-center transition-colors cursor-pointer capitalize ${
                      newRole === r
                        ? 'bg-[#0F0F10] border-[#0F0F10] text-white font-semibold'
                        : 'bg-white border-[#E5E7EB] text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827]'
                    }`}
                  >
                    <span className="text-[11px]">{r === 'superadmin' ? 'Admin' : r}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB] space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280] block">
                Permissions
              </span>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#111827]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permOrders}
                    onChange={(e) => setPermOrders(e.target.checked)}
                    className="rounded accent-[#0F0F10]"
                  />
                  <span>Orders</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permChat}
                    onChange={(e) => setPermChat(e.target.checked)}
                    className="rounded accent-[#0F0F10]"
                  />
                  <span>Live Chat</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permProducts}
                    onChange={(e) => setPermProducts(e.target.checked)}
                    disabled={newRole === 'support'}
                    className="rounded accent-[#0F0F10] disabled:opacity-40"
                  />
                  <span className={newRole === 'support' ? 'text-[#6B7280]' : ''}>Products</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permKnowledge}
                    onChange={(e) => setPermKnowledge(e.target.checked)}
                    disabled={newRole === 'support'}
                    className="rounded accent-[#0F0F10] disabled:opacity-40"
                  />
                  <span className={newRole === 'support' ? 'text-[#6B7280]' : ''}>Knowledge</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 rounded-lg font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving...' : 'Grant Access'}</span>
            </button>
          </form>
        </div>

        {/* Right Column: Team Accounts */}
        <div className="lg:col-span-7 space-y-4">
          {/* Owner Card */}
          {(() => {
            const ownerMember = teamMembers.find((m) => m.isOwner || m.role === 'superadmin');
            return (
              <div className="bg-[#F9FAFB] rounded-xl border border-[#E5E7EB] p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#0F0F10] flex items-center justify-center text-white">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-sm text-[#0F0F10]">{ownerMember?.name || 'Primary Owner'}</h4>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white border border-[#E5E7EB] text-[#0F0F10]">
                        Owner
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6B7280] font-mono mt-0.5">
                      {ownerMember?.email ? `${ownerMember.email} · Google OAuth` : 'Superadmin · Server Verified'}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-[#10B981]">Active</span>
              </div>
            );
          })()}

          {/* Staff List */}
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F0F10]">
                Accounts ({teamMembers.length})
              </h3>
            </div>

            {teamMembers.length === 0 ? (
              <div className="p-8 text-center bg-[#F9FAFB] rounded-xl border border-dashed border-[#E5E7EB] space-y-1.5">
                <UserCheck className="w-7 h-7 text-[#D1D5DB] mx-auto" />
                <p className="font-medium text-xs text-[#6B7280]">No team members added</p>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] -mx-5">
                {teamMembers.map((member) => {
                  const accessList = [
                    member.permissions?.canManageOrders && 'Orders',
                    member.permissions?.canChat && 'Live Chat',
                    member.permissions?.canManageProducts && 'Products',
                    member.permissions?.canManageKnowledge && 'Knowledge',
                    member.permissions?.canManageSettings && 'Settings',
                    member.permissions?.canManageTeam && 'Team',
                  ].filter(Boolean);

                  return (
                    <div
                      key={member.id}
                      className={`px-5 py-4 transition-colors hover:bg-[#F9FAFB] ${
                        member.status === 'suspended' ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[#0F0F10] flex items-center justify-center font-mono font-semibold text-xs shrink-0">
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-[13px] text-[#0F0F10]">{member.name}</span>
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#F9FAFB] border border-[#E5E7EB] text-[#6B7280]">
                                {member.isOwner ? 'owner' : member.role}
                              </span>
                              {member.status === 'suspended' && (
                                <span className="text-[10px] font-mono uppercase text-[#DC2626]">
                                  Suspended
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#6B7280] font-mono flex items-center gap-2 mt-0.5 flex-wrap">
                              <span>{member.email}</span>
                              {member.phone && (
                                <>
                                  <span>·</span>
                                  <span>{member.phone}</span>
                                </>
                              )}
                              <span>·</span>
                              <span>{member.authProvider === 'password' ? 'Password' : 'Google'}</span>
                            </div>
                          </div>
                        </div>

                        {!member.isOwner && (
                          <div className="flex items-center gap-1.5 self-end sm:self-center">
                            <button
                              onClick={() => handleToggleStatus(member)}
                              title={member.status === 'active' ? 'Suspend' : 'Activate'}
                              className="p-1.5 rounded-lg bg-white border border-[#E5E7EB] text-[#6B7280] hover:text-[#0F0F10] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
                            >
                              {member.status === 'active' ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5 text-[#10B981]" />}
                            </button>

                            <button
                              onClick={() => {
                                setEditingMember(member);
                                setEditPassword('');
                              }}
                              title="Edit"
                              className="p-1.5 rounded-lg bg-white border border-[#E5E7EB] text-[#6B7280] hover:text-[#0F0F10] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {confirmDeleteMemberId === member.id ? (
                              <button
                                onClick={() => handleDeleteMember(member.id, member.name)}
                                className="px-2 py-1 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                Confirm?
                              </button>
                            ) : (
                              <button
                                onClick={() => setConfirmDeleteMemberId(member.id)}
                                title="Delete"
                                className="p-1.5 rounded-lg bg-white border border-[#E5E7EB] text-[#6B7280] hover:text-[#DC2626] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-mono text-[#6B7280]">
                        <span className="truncate">{accessList.join(' · ') || 'No permissions'}</span>
                        {member.lastLoginAt && (
                          <span className="shrink-0 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {new Date(member.lastLoginAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="font-semibold text-[15px] text-[#0F0F10]">Edit Member</h3>
                <p className="text-xs text-[#6B7280] font-mono">{editingMember.email}</p>
              </div>
              <button
                onClick={() => setEditingMember(null)}
                className="p-1 rounded-lg text-[#6B7280] hover:text-[#0F0F10] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-[#6B7280] mb-1">Name</label>
                <input
                  type="text"
                  value={editingMember.name}
                  onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-medium text-[#6B7280] mb-1">Phone</label>
                <input
                  type="tel"
                  value={editingMember.phone || ''}
                  onChange={(e) => setEditingMember({ ...editingMember, phone: e.target.value })}
                  placeholder="017xxxxxxxx"
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-medium text-[#6B7280] mb-1">New Password (Optional)</label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-medium text-[#6B7280] mb-1">Role</label>
                <select
                  value={editingMember.role}
                  onChange={(e) => setEditingMember({ ...editingMember, role: e.target.value as UserRole })}
                  className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                >
                  <option value="support">Support</option>
                  <option value="moderator">Moderator</option>
                </select>
              </div>

              <div className="p-3 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB] space-y-2">
                <span className="font-semibold text-[#6B7280] uppercase tracking-[0.06em] block text-[11px]">
                  Permissions
                </span>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#111827]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.permissions?.canManageOrders}
                      onChange={(e) =>
                        setEditingMember({
                          ...editingMember,
                          permissions: { ...editingMember.permissions, canManageOrders: e.target.checked },
                        })
                      }
                      className="accent-[#0F0F10]"
                    />
                    <span>Orders</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.permissions?.canChat}
                      onChange={(e) =>
                        setEditingMember({
                          ...editingMember,
                          permissions: { ...editingMember.permissions, canChat: e.target.checked },
                        })
                      }
                      className="accent-[#0F0F10]"
                    />
                    <span>Live Chat</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.permissions?.canManageProducts}
                      onChange={(e) =>
                        setEditingMember({
                          ...editingMember,
                          permissions: { ...editingMember.permissions, canManageProducts: e.target.checked },
                        })
                      }
                      className="accent-[#0F0F10]"
                    />
                    <span>Products</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.permissions?.canManageKnowledge}
                      onChange={(e) =>
                        setEditingMember({
                          ...editingMember,
                          permissions: { ...editingMember.permissions, canManageKnowledge: e.target.checked },
                        })
                      }
                      className="accent-[#0F0F10]"
                    />
                    <span>Knowledge</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="flex-1 py-2 rounded-lg border border-[#E5E7EB] bg-white text-[#111827] font-medium hover:bg-[#F9FAFB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="flex-1 py-2 rounded-lg bg-[#0F0F10] hover:bg-[#1F2937] text-white font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUpdating ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
