import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Database,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { OrgStatusBadge } from '@/components/ui/Badges';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { formatDateTime, formatNumber } from '@/lib/format';
import { datasetsApi } from '@/services/api';
import type { Dataset, DatasetDomain } from '@/types';

export function DataSilosPage() {
  const { user, organization } = useAuth();
  const toast = useToast();
  const canManageDatasets = user?.role === 'org_admin' || user?.role === 'consortium_admin';

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'all' | DatasetDomain>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Dataset | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCount, setFormCount] = useState(100);
  const [formCols, setFormCols] = useState('customer_ref, amount, merchant_category, channel, region, is_fraud, occurred_at');
  const [formStart, setFormStart] = useState('2025-01-01');
  const [formEnd, setFormEnd] = useState('2026-12-31');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await datasetsApi.list();
      setDatasets(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load datasets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () =>
      datasets.filter((d) => {
        const q = query.toLowerCase();
        const matchesQ =
          q === '' ||
          d.name.toLowerCase().includes(q) ||
          (d.organization_name ?? '').toLowerCase().includes(q);
        const matchesD = domainFilter === 'all' || d.domain === domainFilter;
        return matchesQ && matchesD;
      }),
    [datasets, query, domainFilter],
  );

  const openCreate = () => {
    setEditing(null);
    setFormName('');
    setFormDesc('');
    setFormCount(250);
    setFormCols(
      organization?.type === 'hospital'
        ? 'patient_ref, age_band, gender, diagnosis_group, length_of_stay, total_cost, readmitted_30d'
        : 'customer_ref, amount, merchant_category, channel, region, is_fraud, occurred_at',
    );
    setFormErr(null);
    setModalOpen(true);
  };

  const openEdit = (ds: Dataset) => {
    setEditing(ds);
    setFormName(ds.name);
    setFormDesc(ds.description ?? '');
    setFormCount(ds.record_count);
    const cols = Array.isArray(ds.schema_metadata)
      ? ds.schema_metadata.map((c) => (typeof c === 'string' ? c : c.name)).join(', ')
      : '';
    setFormCols(cols);
    setFormStart(ds.data_period_start);
    setFormEnd(ds.data_period_end);
    setFormErr(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const columns = formCols
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (formName.trim().length < 2 || columns.length === 0) {
      setFormErr('Dataset name and at least one schema column are required.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await datasetsApi.update(editing.id, {
          name: formName.trim(),
          description: formDesc.trim(),
          record_count: Number(formCount),
          schema_metadata: columns.map((name) => ({ name, type: 'string' })),
          data_period_start: formStart,
          data_period_end: formEnd,
        });
        toast.success(`Updated dataset "${formName.trim()}".`);
      } else {
        const domain: DatasetDomain =
          organization?.type === 'hospital' ? 'healthcare' : 'fraud';
        await datasetsApi.create({
          name: formName.trim(),
          description: formDesc.trim(),
          domain,
          record_count: Number(formCount),
          schema_metadata: columns.map((name) => ({ name, type: 'string' })),
          data_period_start: formStart,
          data_period_end: formEnd,
        });
        toast.success(`Registered dataset "${formName.trim()}".`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save dataset.';
      setFormErr(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ds: Dataset) => {
    try {
      await datasetsApi.remove(ds.id);
      toast.success(`Deleted dataset "${ds.name}".`);
      setDatasets((prev) => prev.filter((item) => item.id !== ds.id));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to delete dataset.');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400" data-testid="datasets-loading">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel p-8 text-center text-sm text-red-600" data-testid="datasets-error">
        {error}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 animate-fade-up" data-testid="datasets-page">
      {/* Privacy banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
          <div className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-teal-900">Data Catalog — Metadata only. Raw records are never shared.</p>
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-semibold text-white" data-testid="raw-never-exposed-badge">
                <Lock className="h-3 w-3" /> Raw records are never shared
              </span>
            </div>
            <p className="mt-0.5 text-xs text-teal-800">
              You see full metadata for your own organization&apos;s datasets and schema column names only for partner silos.
            </p>
          </div>
        </div>
        {canManageDatasets && organization && (
          <button
            type="button"
            className="btn-primary !px-3 !py-2 text-xs"
            onClick={openCreate}
            data-testid="add-dataset-btn"
          >
            <Plus className="h-4 w-4" /> Register Dataset
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search datasets or organizations..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="datasets-search-input"
          />
        </div>
        <select
          className="input sm:w-48"
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value as typeof domainFilter)}
          data-testid="datasets-domain-filter"
          aria-label="Filter by domain"
        >
          <option value="all">All domains</option>
          <option value="fraud">Fraud (Banks)</option>
          <option value="healthcare">Healthcare (Hospitals)</option>
        </select>
      </div>

      {/* Dataset Cards */}
      {filtered.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center gap-2 py-16 text-slate-400" data-testid="datasets-empty">
          <Database className="h-8 w-8" />
          <p className="text-sm">No datasets match your search.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((ds) => {
            const isOwn = Boolean(ds.is_own) || ds.organization_id === user?.organization_id;
            const colNames = isOwn && Array.isArray(ds.schema_metadata)
              ? ds.schema_metadata.map((c) => (typeof c === 'string' ? c : c.name))
              : ds.columns ?? [];

            return (
              <div key={ds.id} className="panel p-5 space-y-4" data-testid={`dataset-card-${ds.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                      <Database className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-navy-900">{ds.name}</h3>
                        {isOwn ? (
                          <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-700">
                            Own Silo
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Partner Catalog
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Building2 className="h-3.5 w-3.5" />
                        {ds.organization_name ?? organization?.name ?? `Org #${ds.organization_id}`} · {ds.domain}
                      </p>
                    </div>
                  </div>
                  <OrgStatusBadge status={ds.status} />
                </div>

                {isOwn && ds.description && (
                  <p className="text-xs text-slate-600">{ds.description}</p>
                )}

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Records</p>
                    <p className="font-mono font-semibold text-slate-800">{formatNumber(ds.record_count)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Period</p>
                    <p className="font-mono text-[11px] text-slate-700">{ds.data_period_start} → {ds.data_period_end}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Access</p>
                    <p className="font-mono text-[11px] text-emerald-700">{ds.access_level}</p>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Schema Columns (Names Only)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {colNames.map((col) => (
                      <span key={col} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700">
                        {col}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-400">
                  <span>{ds.last_refreshed_at ? `Refreshed ${formatDateTime(ds.last_refreshed_at)}` : 'Aggregate-only catalog'}</span>
                  {isOwn && canManageDatasets && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(ds)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                        data-testid={`dataset-edit-${ds.id}`}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(ds)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        data-testid={`dataset-delete-${ds.id}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dataset Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-testid="dataset-modal">
          <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl animate-fade-up">
            <div className="mb-4 flex items-start justify-between">
              <h3 className="text-lg font-bold text-navy-900">
                {editing ? 'Edit Dataset Metadata' : 'Register New Dataset'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {formErr && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                {formErr}
              </div>
            )}
            <form onSubmit={handleSave} className="space-y-3" data-testid="dataset-form">
              <div>
                <label className="label" htmlFor="ds-name">Dataset Name</label>
                <input id="ds-name" className="input" value={formName} onChange={(e) => setFormName(e.target.value)} data-testid="dataset-name-input" />
              </div>
              <div>
                <label className="label" htmlFor="ds-desc">Description</label>
                <input id="ds-desc" className="input" value={formDesc} onChange={(e) => setFormDesc(e.target.value)} data-testid="dataset-desc-input" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label" htmlFor="ds-count">Record Count</label>
                  <input id="ds-count" type="number" min={0} className="input" value={formCount} onChange={(e) => setFormCount(Number(e.target.value))} data-testid="dataset-count-input" />
                </div>
                <div>
                  <label className="label" htmlFor="ds-start">Period Start</label>
                  <input id="ds-start" type="date" className="input" value={formStart} onChange={(e) => setFormStart(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ds-end">Period End</label>
                  <input id="ds-end" type="date" className="input" value={formEnd} onChange={(e) => setFormEnd(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="ds-cols">Schema Column Names (comma separated)</label>
                <textarea id="ds-cols" rows={2} className="input" value={formCols} onChange={(e) => setFormCols(e.target.value)} data-testid="dataset-cols-input" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary" data-testid="dataset-submit-btn">
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editing ? 'Save Changes' : 'Register Dataset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
