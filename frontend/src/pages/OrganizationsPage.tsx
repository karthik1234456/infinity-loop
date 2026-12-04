import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarDays,
  ChevronRight,
  Landmark,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { CategoryBadge, OrgStatusBadge } from '@/components/ui/Badges';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { organizationsApi } from '@/services/api';
import type { OrgCategory, Organization, User } from '@/types';

export function OrganizationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isConsortiumAdmin = user?.role === 'consortium_admin';

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | OrgCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | Organization['status']>('all');

  const [selected, setSelected] = useState<Organization | null>(null);
  const [orgUsers, setOrgUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Edit org profile state
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Create org modal
  const [showAdd, setShowAdd] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    type: 'bank' as OrgCategory,
    registration_number: '',
    country: 'India',
    city: '',
    description: '',
  });
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadOrgs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await organizationsApi.list();
      setOrgs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load organizations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrgs();
  }, [loadOrgs]);

  const canManageOrg = (org: Organization) =>
    isConsortiumAdmin || (user?.role === 'org_admin' && user.organization_id === org.id);

  const openDrawer = async (org: Organization) => {
    setSelected(org);
    setEditMode(false);
    setOrgUsers([]);
    const canFetchPrivate =
      isConsortiumAdmin || user?.organization_id === org.id;

    if (canFetchPrivate) {
      try {
        const full = await organizationsApi.get(org.id);
        setSelected({ ...full, is_own: user?.organization_id === org.id });
        setEditName(full.name);
        setEditCity(full.city);
        setEditDesc(full.description ?? '');
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'Unable to load org details.');
      }

      if (canManageOrg(org)) {
        setLoadingUsers(true);
        try {
          const users = await organizationsApi.listUsers(org.id);
          setOrgUsers(users);
        } catch {
          setOrgUsers([]);
        } finally {
          setLoadingUsers(false);
        }
      }
    }
  };

  const filtered = useMemo(
    () =>
      orgs.filter((o) => {
        const q = query.toLowerCase();
        const matchesQuery =
          q === '' ||
          o.name.toLowerCase().includes(q) ||
          o.city.toLowerCase().includes(q);
        const matchesCategory = categoryFilter === 'all' || o.type === categoryFilter;
        const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
        return matchesQuery && matchesCategory && matchesStatus;
      }),
    [orgs, query, categoryFilter, statusFilter],
  );

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErr(null);
    if (!createForm.name.trim() || !createForm.registration_number.trim() || !createForm.city.trim()) {
      setCreateErr('All required organization fields must be filled.');
      return;
    }
    const slug = createForm.registration_number
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-') || 'member';
    setSubmitting(true);
    try {
      const created = await organizationsApi.create({
        name: createForm.name.trim(),
        type: createForm.type,
        registration_number: createForm.registration_number.trim(),
        country: createForm.country.trim() || 'India',
        city: createForm.city.trim(),
        contact_email: `contact+${slug}@consortium.local`,
        description: createForm.description.trim(),
      });
      setOrgs((prev) => [...prev, created]);
      setShowAdd(false);
      setCreateForm({
        name: '',
        type: 'bank',
        registration_number: '',
        country: 'India',
        city: '',
        description: '',
      });
      toast.success(`Registered ${created.name}.`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to create organization.';
      setCreateErr(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSavingEdit(true);
    try {
      const updated = await organizationsApi.update(selected.id, {
        name: editName.trim(),
        city: editCity.trim(),
        description: editDesc.trim(),
      });
      setSelected({ ...updated, is_own: selected.is_own });
      setOrgs((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
      setEditMode(false);
      toast.success('Organization profile updated.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update organization.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (org: Organization) => {
    const nextStatus = org.status === 'active' ? 'suspended' : 'active';
    try {
      const updated = await organizationsApi.updateStatus(org.id, nextStatus);
      setSelected({ ...updated, is_own: org.is_own });
      setOrgs((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
      toast.success(`${updated.name} marked as ${updated.status}.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to change status.');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="orgs-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600" data-testid="orgs-error">
        {error}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 animate-fade-up" data-testid="organizations-page">
      {/* Toolbar */}
      <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search by name or city..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="orgs-search-input"
          />
        </div>
        <select
          className="input sm:w-44"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
          data-testid="orgs-type-filter"
          aria-label="Filter by organization type"
        >
          <option value="all">All types</option>
          <option value="bank">Banks</option>
          <option value="hospital">Hospitals</option>
        </select>
        <select
          className="input sm:w-44"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          data-testid="orgs-status-filter"
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        {isConsortiumAdmin && (
          <button
            type="button"
            className="btn-primary"
            onClick={() => setShowAdd(true)}
            data-testid="add-org-btn"
          >
            <Plus className="h-4 w-4" /> Add organization
          </button>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Showing {filtered.length} of {orgs.length} organizations
      </p>

      {/* Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((org) => (
          <button
            type="button"
            key={org.id}
            onClick={() => void openDrawer(org)}
            data-testid={`org-card-${org.id}`}
            className="stat-card group text-left hover:border-primary-300"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                    org.type === 'bank' ? 'bg-primary-50 text-primary-600' : 'bg-teal-soft text-teal-600'
                  }`}
                >
                  {org.type === 'bank' ? <Landmark className="h-5 w-5" /> : <Stethoscope className="h-5 w-5" />}
                </div>
                <div>
                  <p className="font-semibold leading-tight text-navy-900">{org.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {org.id === user?.organization_id ? 'Your organization' : 'Consortium directory'}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-500" />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <CategoryBadge category={org.type} />
              <OrgStatusBadge status={org.status} />
            </div>
            <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{org.city}</span>
            </div>
          </button>
        ))}
        {filtered.length === 0 && (
          <div className="panel col-span-full flex flex-col items-center justify-center gap-2 py-16 text-slate-400" data-testid="orgs-empty">
            <Search className="h-8 w-8" />
            <p className="text-sm">No organizations match your filters.</p>
          </div>
        )}
      </div>

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50" data-testid="org-detail-drawer">
          <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={() => setSelected(null)} />
          <div className="absolute inset-y-0 right-0 flex w-full max-w-lg flex-col bg-white shadow-2xl animate-fade-up">
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                    selected.type === 'bank' ? 'bg-primary-50 text-primary-600' : 'bg-teal-soft text-teal-600'
                  }`}
                >
                  {selected.type === 'bank' ? <Landmark className="h-6 w-6" /> : <Stethoscope className="h-6 w-6" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy-900">{selected.name}</h3>
                  <div className="mt-1 flex gap-2">
                    <CategoryBadge category={selected.type} />
                    <OrgStatusBadge status={selected.status} />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Close details"
                data-testid="org-drawer-close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {editMode ? (
                <form onSubmit={handleSaveEdit} className="space-y-3" data-testid="org-edit-form">
                  <div>
                    <label className="label" htmlFor="edit-org-name">Name</label>
                    <input id="edit-org-name" className="input" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="edit-org-city">City</label>
                    <input id="edit-org-city" className="input" value={editCity} onChange={(e) => setEditCity(e.target.value)} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="edit-org-desc">Description</label>
                    <textarea id="edit-org-desc" className="input" rows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" disabled={savingEdit} className="btn-primary" data-testid="org-save-edit-btn">
                      {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />} Save
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setEditMode(false)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <dl className="space-y-3">
                    <div className="flex items-center gap-3">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      <span className="text-sm text-slate-700">{selected.city}{selected.country ? `, ${selected.country}` : ''}</span>
                    </div>
                    {selected.registration_number && (
                      <div className="flex items-center gap-3">
                        <Building2 className="h-4 w-4 text-slate-400" />
                        <span className="font-mono text-xs text-slate-600">{selected.registration_number}</span>
                      </div>
                    )}
                    {selected.created_at && (
                      <div className="flex items-center gap-3">
                        <CalendarDays className="h-4 w-4 text-slate-400" />
                        <span className="text-xs text-slate-500">Joined {formatDate(selected.created_at)}</span>
                      </div>
                    )}
                  </dl>
                  {selected.description && <p className="text-xs leading-relaxed text-slate-600">{selected.description}</p>}

                  {canManageOrg(selected) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        className="btn-secondary !px-3 !py-1.5 text-xs"
                        onClick={() => setEditMode(true)}
                        data-testid="org-edit-btn"
                      >
                        Edit Profile
                      </button>
                      {isConsortiumAdmin && (
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(selected)}
                          data-testid="org-toggle-status-btn"
                          className={
                            selected.status === 'active'
                              ? 'btn-danger-ghost !px-3 !py-1.5 text-xs'
                              : 'btn-primary !px-3 !py-1.5 text-xs'
                          }
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {selected.status === 'active' ? 'Suspend Org' : 'Activate Org'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Users Section for own org_admin / consortium_admin */}
              {canManageOrg(selected) && (
                <div className="space-y-3 border-t border-slate-100 pt-5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-primary-600" />
                    <h4 className="text-sm font-bold text-navy-900">Organization Users ({orgUsers.length})</h4>
                  </div>

                  {loadingUsers ? (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                  ) : (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {orgUsers.map((u) => (
                        <li key={u.id} className="flex items-center justify-between px-3 py-2 text-xs">
                          <div>
                            <p className="font-semibold text-slate-800">{u.name}</p>
                            <p className="text-slate-500">{u.is_active ? 'Active member' : 'Inactive'}</p>
                          </div>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                            {u.role}
                          </span>
                        </li>
                      ))}
                      {orgUsers.length === 0 && (
                        <li className="px-3 py-4 text-center text-xs text-slate-400">No users in this organization.</li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add organization modal (consortium_admin) */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-testid="add-org-modal">
          <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={() => setShowAdd(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl animate-fade-up">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-navy-900">Register organization</h3>
                <p className="text-xs text-slate-500">Creates a new active bank or hospital member.</p>
              </div>
              <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {createErr && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                {createErr}
              </div>
            )}
            <form className="space-y-3" onSubmit={handleCreateOrg} data-testid="add-org-form">
              <div>
                <label className="label" htmlFor="org-name">Name</label>
                <input id="org-name" className="input" value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} placeholder="e.g. Summit Commercial Bank" data-testid="org-name-input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="org-type">Type</label>
                  <select id="org-type" className="input" value={createForm.type} onChange={(e) => setCreateForm({ ...createForm, type: e.target.value as OrgCategory })} data-testid="org-type-select">
                    <option value="bank">Bank</option>
                    <option value="hospital">Hospital</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="org-reg">Reg. Number</label>
                  <input id="org-reg" className="input" value={createForm.registration_number} onChange={(e) => setCreateForm({ ...createForm, registration_number: e.target.value })} placeholder="IN-BNK-1099" data-testid="org-reg-input" />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="org-city">City</label>
                <input id="org-city" className="input" value={createForm.city} onChange={(e) => setCreateForm({ ...createForm, city: e.target.value })} placeholder="Hyderabad" data-testid="org-city-input" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={submitting} data-testid="org-create-submit">
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />} Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
