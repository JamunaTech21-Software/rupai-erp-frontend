import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, BarChart3, Bell, Check, GripVertical, Hash, Info, Layers, Link2, Network, Pencil, RotateCcw, Save, Settings, Shield } from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { api, notifySaved } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import budgetSettingsData from "../../data/Budget/budgetSettingsData";

const ICONS = { Settings, Shield, Network, Bell, BarChart3, Layers, Hash, Link2 };

// What the API sends but does not take back on save.
// RP1-289: the Default Financial Year is the current year of Master Data → Financial Year (shown, not sent).
const READ_ONLY = ["id", "updatedAt", "updatedBy", "updatedByName", "pendingRequest", "financialYearRange", "integrationStatus", "auditTrail", "defaultFinancialYear", "defaultFinancialYearReadOnly", "financialYear", "yearStartMonth", "currentYears", "estate"];

const boxClass = (error) =>
  `h-10 w-full rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${error ? "border-red-500" : "border-slate-300"}`;
const switchTrack =
  "h-5 w-9 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-300 peer-disabled:cursor-not-allowed peer-disabled:opacity-60 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition after:content-[''] peer-checked:after:translate-x-4";

// "BUD-YYYY-####" and "BUD-2026-0001", the same way the server makes them.
const formatOf = (row) => `${row.prefix || "…"}-YYYY-${"#".repeat(row.digits || 4)}`;
const previewOf = (row) => `${row.prefix || "…"}-${new Date().getFullYear()}-${"1".padStart(row.digits || 4, "0")}`;

const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);

// The label fills the spare height of its grid row, so the boxes in a row line up even when a long label wraps.
const Field = ({ label, required, error, children }) => (
  <div className='flex min-w-0 flex-col'>
    <label className='mb-1 flex flex-1 items-end text-xs font-semibold text-slate-700'>
      <span>
        {label} {required && <span className='text-red-500'>*</span>}
      </span>
    </label>
    {children}
    <FieldError message={error} />
  </div>
);

const Switch = ({ checked, onChange, label, disabled = false }) => (
  <span className='relative inline-flex shrink-0'>
    <input type='checkbox' aria-label={label} checked={Boolean(checked)} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className='peer sr-only' />
    <span className={switchTrack} />
  </span>
);

const ToggleLine = ({ checked, onChange, label, disabled, note, hint }) => (
  <label className={`flex items-start gap-3 py-1 text-sm text-slate-700 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
    <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
    <span className='min-w-0 flex-1'>
      {label}
      {note && <span className='ml-2 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500'>{note}</span>}
    </span>
    {hint && (
      <span title={hint} className='shrink-0 text-slate-400'>
        <Info className='h-4 w-4' />
      </span>
    )}
  </label>
);

const Card = ({ id, icon: Icon, title, subtitle, action, children, className = "" }) => (
  <section id={`budget-settings-${id}`} className={`scroll-mt-4 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex items-start justify-between gap-3 rounded-t-xl bg-emerald-50/70 px-4 py-2.5'>
      <div className='min-w-0'>
        <h3 className='flex items-center gap-2 text-base font-bold text-slate-900'>
          <Icon className='h-5 w-5 shrink-0 text-emerald-700' />
          {title}
        </h3>
        {subtitle && <p className='mt-0.5 text-xs text-slate-600'>{subtitle}</p>}
      </div>
      {action}
    </div>
    <div className='p-4'>{children}</div>
  </section>
);

const PercentInput = ({ value, onChange, error, disabled, label }) => (
  <div className={`flex h-10 overflow-hidden rounded-md border ${error ? "border-red-500" : "border-slate-300"} ${disabled ? "bg-slate-100" : "bg-white"}`}>
    <input
      type='number'
      min='0'
      step='any'
      aria-label={label}
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className='min-w-0 flex-1 bg-transparent px-3 text-sm outline-none disabled:cursor-not-allowed disabled:text-slate-500'
    />
    <span className='flex items-center border-l border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600'>%</span>
  </div>
);

const BudgetSettings = () => {
  const settings = useApi(() => api.get("/budget-settings"), []);
  const options = useApi(() => api.get("/budget-settings/filter-options"), []);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editingLevels, setEditingLevels] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [activeTab, setActiveTab] = useState("general");

  // The form starts from the saved settings, and again after every save or reset.
  useEffect(() => {
    if (settings.data) setForm(structuredClone(settings.data));
  }, [settings.data]);

  const opts = options.data ?? {};
  const pending = settings.data?.pendingRequest ?? null;
  const locked = Boolean(pending) || busy;

  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };
  const setNested = (key, sub, value) => setForm((current) => ({ ...current, [key]: { ...current[key], [sub]: value } }));
  const setLevel = (index, patch) => {
    setForm((current) => ({ ...current, approvalLevels: current.approvalLevels.map((level, i) => (i === index ? { ...level, ...patch } : level)) }));
    setErrors((current) => ({ ...current, approvalLevels: undefined }));
  };
  const moveLevel = (from, to) => {
    if (to < 0 || to >= form.approvalLevels.length || from === to) return;
    setForm((current) => {
      const levels = [...current.approvalLevels];
      const [moved] = levels.splice(from, 1);
      levels.splice(to, 0, moved);
      return { ...current, approvalLevels: levels };
    });
  };
  const setPrefix = (index, prefix) => {
    setForm((current) => ({ ...current, numbering: current.numbering.map((row, i) => (i === index ? { ...row, prefix: prefix.toUpperCase() } : row)) }));
    setErrors((current) => ({ ...current, [`numbering.${index}.prefix`]: undefined }));
  };

  const goTo = (id) => {
    setActiveTab(id);
    document.getElementById(`budget-settings-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Field errors go under their fields; one that has no field on the page is shown as a toast.
  const ON_PAGE = /^(defaultFinancialYear|defaultCategory|budgetPeriod|currency|decimalPlaces|overspendingLimit|approvalLevels.*|warningThreshold|criticalThreshold|overBudgetThreshold|abnormalPercent|forecastMethod|trendMonths|forecastFrequency|allocationMethod|allocationRounding|numbering.*)$/;
  const showError = (error) => {
    const fields = error?.fields ?? {};
    setErrors(fields);
    const offPage = Object.entries(fields).find(([key]) => !ON_PAGE.test(key));
    if (offPage) toast.error(offPage[1]);
    else if (!Object.keys(fields).length) toast.error(error?.message ?? "Something went wrong");
    else toast.error(error.message);
  };

  const finish = (result, message) => {
    notifySaved(result, message);
    setEditingLevels(false);
    setErrors({});
    settings.reload();
  };

  const save = async () => {
    const body = Object.fromEntries(Object.entries(form).filter(([key]) => !READ_ONLY.includes(key)));
    body.numbering = form.numbering.map(({ docType, prefix, digits }) => ({ docType, prefix, digits }));
    ["decimalPlaces", "trendMonths", "allocationRounding"].forEach((key) => (body[key] = Number(body[key])));
    ["overspendingLimit", "warningThreshold", "criticalThreshold", "overBudgetThreshold", "abnormalPercent"].forEach((key) => (body[key] = body[key] === "" ? null : Number(body[key])));
    setBusy(true);
    try {
      finish(await api.put("/budget-settings", body), "Budget settings saved successfully!");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      finish(await api.post("/budget-settings/reset"), "Budget settings reset to default!");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      setConfirmReset(false);
    }
  };

  const selectOf = (key, list, { disabled = false } = {}) => (
    <Select value={String(form[key] ?? "")} onChange={(event) => set(key, event.target.value)} disabled={disabled || locked} className={`${boxClass(errors[key])} cursor-pointer`}>
      {(list ?? []).map((item) => (
        <option key={String(item.value)} value={String(item.value)}>
          {item.label}
        </option>
      ))}
    </Select>
  );

  // =========================================================
  // LOADING / ERROR
  // =========================================================

  if (settings.error && !settings.data) return <ErrorState message={settings.error.message} onRetry={settings.reload} />;
  if (!form)
    return (
      <div className='w-full space-y-4'>
        <div className='h-20 animate-pulse rounded-xl bg-slate-100' />
        <div className='grid grid-cols-1 gap-4 lg:grid-cols-3'>
          {[1, 2, 3, 4, 5, 6].map((key) => (
            <div key={key} className='h-56 animate-pulse rounded-xl bg-slate-100' />
          ))}
        </div>
      </div>
    );

  const integrationStatus = form.integrationStatus ?? {};

  return (
    <div className='w-full space-y-4'>
      {/* =====================================================
          HEADER BANNER
      ====================================================== */}

      <div className='flex flex-col gap-3 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-center gap-3'>
          <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
            <Settings className='h-7 w-7' />
          </span>
          <div>
            <h2 className='text-xl font-bold text-blue-900'>{budgetSettingsData.title}</h2>
            <p className='text-sm text-slate-600'>{budgetSettingsData.subtitle}</p>
          </div>
        </div>
        {pending && (
          <span title={`Waiting for approval (${pending.requestNo})`} className='self-start whitespace-nowrap rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700 sm:self-center'>
            Pending approval · {pending.requestNo}
          </span>
        )}
      </div>

      {/* =====================================================
          TABS
      ====================================================== */}

      {/* Each tab keeps its text on one line; the tabs share the row by their text width (it scrolls if it cannot fit). */}
      <div className='flex gap-2 overflow-x-auto pb-1 lg:gap-1.5 2xl:gap-2'>
        {budgetSettingsData.tabs.map((tab) => {
          const Icon = ICONS[tab.icon];
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type='button'
              onClick={() => goTo(tab.id)}
              className={`flex h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-4 text-sm font-semibold transition lg:flex-auto lg:justify-center lg:gap-1.5 lg:px-2.5 lg:text-[13px] 2xl:gap-2 2xl:px-4 2xl:text-sm ${
                active ? "border-emerald-700 bg-emerald-700 text-white shadow-sm" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className='h-4 w-4 shrink-0' />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* =====================================================
          ROW 1: GENERAL / BUDGET CONTROL / APPROVAL WORKFLOW
      ====================================================== */}

      <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'>
        <Card id='general' icon={Settings} title='General Settings'>
          {/* Same look on every large screen: one line per estate and per label, two columns of settings. */}
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 [&_label>span]:min-w-0 [&_label>span]:truncate [&_select]:truncate'>
            {/* RP1-292 read only: each estate's current year, from Master Data → Financial Year. */}
            <div className='sm:col-span-2'>
            <Field label='Current Financial Year (per Estate)' error={errors.defaultFinancialYear}>
              <ul className='max-h-32 space-y-1 overflow-y-auto whitespace-nowrap rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600'>
                {(form.currentYears ?? []).length === 0 && <li>{form.financialYear ? `${form.financialYear.name} (${form.financialYear.code})` : "-"}</li>}
                {(form.currentYears ?? []).map((item) => (
                  <li key={item.estate} className='flex min-w-0 items-center justify-between gap-2'>
                    <span className='min-w-0 truncate font-semibold text-slate-700' title={item.estateName}>{item.estateName}</span>
                    <span className='shrink-0' title={item.financialYear ? `${item.financialYear.startDate} to ${item.financialYear.endDate}` : undefined}>
                      {item.financialYear ? `${item.financialYear.name} (${item.financialYear.code})` : "No current year"}
                    </span>
                  </li>
                ))}
              </ul>
              <Link to='/master-data-financial-year' className='mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline'>
                Set in Master Data → Financial Year
              </Link>
            </Field>
            </div>
            <Field label='Default Budget Category' error={errors.defaultCategory}>
              {selectOf("defaultCategory", opts.categories)}
            </Field>
            <Field label='Budget Period' error={errors.budgetPeriod}>
              {selectOf("budgetPeriod", opts.budgetPeriods)}
            </Field>
            <Field label='Currency' error={errors.currency}>
              {selectOf("currency", opts.currencies)}
            </Field>
            <Field label='Decimal Places' error={errors.decimalPlaces}>
              {selectOf("decimalPlaces", opts.decimalPlaces)}
            </Field>
          </div>
        </Card>

        <Card id='control' icon={Shield} title='Budget Control Rules'>
          <div className='space-y-1.5'>
            {budgetSettingsData.controlToggles.map((item) => (
              <ToggleLine key={item.key} label={item.label} checked={form[item.key]} disabled={locked} onChange={(value) => set(item.key, value)} />
            ))}
          </div>
          <div className='mt-3 flex flex-wrap items-center gap-3'>
            <span className='text-sm font-semibold text-slate-700'>Overspending Limit (if allowed)</span>
            <div className='w-32'>
              <PercentInput label='Overspending Limit' value={form.overspendingLimit} error={errors.overspendingLimit} disabled={locked || !form.allowOverspending} onChange={(value) => set("overspendingLimit", value)} />
            </div>
          </div>
          <FieldError message={errors.overspendingLimit} />
        </Card>

        <Card
          id='approval'
          icon={Network}
          title='Approval Workflow'
          subtitle='Set approval levels for budget, revision, transfer and allocation.'
          className='md:col-span-2 xl:col-span-1'
          action={
            <button
              type='button'
              disabled={locked}
              onClick={() => setEditingLevels((current) => !current)}
              className='flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50'
            >
              {editingLevels ? <Check className='h-3.5 w-3.5' /> : <Pencil className='h-3.5 w-3.5' />}
              {editingLevels ? "Done" : "Edit"}
            </button>
          }
        >
          <div className='overflow-x-auto'>
            <table className='w-full min-w-[420px] text-sm'>
              <thead>
                <tr className='bg-slate-50 text-left text-xs font-semibold text-slate-700'>
                  <th className='w-8 px-1 py-2' />
                  <th className='w-6 px-1 py-2'>#</th>
                  <th className='px-2 py-2'>Approval Level</th>
                  <th className='px-2 py-2'>Role / Position</th>
                  <th className='px-2 py-2 text-right'>Required</th>
                </tr>
              </thead>
              <tbody>
                {form.approvalLevels.map((level, index) => (
                  <tr
                    key={level.key}
                    draggable={editingLevels}
                    onDragStart={() => setDragIndex(index)}
                    onDragOver={(event) => editingLevels && event.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null) moveLevel(dragIndex, index);
                      setDragIndex(null);
                    }}
                    onDragEnd={() => setDragIndex(null)}
                    className={`border-b border-slate-100 ${dragIndex === index ? "opacity-50" : ""} ${editingLevels ? "cursor-move" : ""}`}
                  >
                    <td className='px-1 py-2 text-slate-400'>
                      {editingLevels ? (
                        <div className='flex items-center'>
                          <GripVertical className='hidden h-4 w-4 sm:block' />
                          <div className='flex flex-col sm:hidden'>
                            <button type='button' aria-label='Move up' disabled={index === 0} onClick={() => moveLevel(index, index - 1)} className='cursor-pointer disabled:opacity-30'>
                              <ArrowUp className='h-3.5 w-3.5' />
                            </button>
                            <button type='button' aria-label='Move down' disabled={index === form.approvalLevels.length - 1} onClick={() => moveLevel(index, index + 1)} className='cursor-pointer disabled:opacity-30'>
                              <ArrowDown className='h-3.5 w-3.5' />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <GripVertical className='h-4 w-4 opacity-40' />
                      )}
                    </td>
                    <td className='px-1 py-2 text-slate-700'>{index + 1}</td>
                    <td className='px-2 py-2 text-slate-800'>{level.name}</td>
                    <td className='px-2 py-2 text-slate-700'>
                      {editingLevels ? (
                        <input
                          type='text'
                          maxLength={60}
                          aria-label={`${level.name} role`}
                          value={level.role}
                          onChange={(event) => setLevel(index, { role: event.target.value })}
                          className='h-8 w-full rounded-md border border-slate-300 px-2 text-sm outline-none focus:border-emerald-600'
                        />
                      ) : (
                        level.role
                      )}
                      <FieldError message={errors[`approvalLevels.${index}.role`]} />
                    </td>
                    <td className='px-2 py-2 text-right'>
                      {/* The label makes a click on the drawn switch reach its hidden checkbox. */}
                      <label className={`inline-flex ${!editingLevels || locked ? "cursor-not-allowed" : "cursor-pointer"}`}>
                        <Switch label={`${level.name} required`} checked={level.required} disabled={!editingLevels || locked} onChange={(value) => setLevel(index, { required: value })} />
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editingLevels && <p className='mt-2 text-xs text-slate-500'>Drag a row to change the order (use the arrows on a phone). Save Settings keeps the change.</p>}
          <FieldError message={errors.approvalLevels} />
        </Card>
      </div>

      {/* =====================================================
          ROW 2: THRESHOLD / FORECAST / ALLOCATION
      ====================================================== */}

      <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'>
        <Card id='threshold' icon={Bell} title='Threshold & Alert Settings' subtitle='Set budget utilization thresholds and alert notifications.'>
          {/* Short labels (the card title says Threshold) so each stays on one line in the narrow card. */}
          <div className='grid grid-cols-1 items-start gap-3 sm:grid-cols-3 [&_label>span]:min-w-0 [&_label>span]:truncate'>
            <Field label='Warning' required error={errors.warningThreshold}>
              <PercentInput label='Warning Threshold' value={form.warningThreshold} error={errors.warningThreshold} disabled={locked} onChange={(value) => set("warningThreshold", value)} />
            </Field>
            <Field label='Critical' required error={errors.criticalThreshold}>
              <PercentInput label='Critical Threshold' value={form.criticalThreshold} error={errors.criticalThreshold} disabled={locked} onChange={(value) => set("criticalThreshold", value)} />
            </Field>
            <Field label='Over Budget' required error={errors.overBudgetThreshold}>
              <PercentInput label='Over Budget Threshold' value={form.overBudgetThreshold} error={errors.overBudgetThreshold} disabled={locked} onChange={(value) => set("overBudgetThreshold", value)} />
            </Field>
          </div>
          <p className='mt-4 text-sm font-bold text-slate-800'>Alert Notifications</p>
          <div className='mt-1 space-y-1.5'>
            {(opts.alertNotifications ?? []).map((item) => (
              <label key={item.key} className='flex cursor-pointer items-center gap-2 text-sm text-slate-700'>
                <input
                  type='checkbox'
                  checked={Boolean(form.alertNotifications?.[item.key])}
                  disabled={locked}
                  onChange={(event) => setNested("alertNotifications", item.key, event.target.checked)}
                  className='h-4 w-4 cursor-pointer accent-blue-600'
                />
                <span>
                  {item.label}
                  {item.key === "abnormalConsumption" && " (± "}
                  {item.key === "abnormalConsumption" && (
                    <input
                      type='number'
                      min='1'
                      max='100'
                      aria-label='Abnormal consumption %'
                      value={form.abnormalPercent ?? ""}
                      disabled={locked}
                      onClick={(event) => event.preventDefault()}
                      onChange={(event) => set("abnormalPercent", event.target.value)}
                      className={`mx-0.5 h-6 w-12 rounded border px-1 text-center text-sm outline-none focus:border-emerald-600 ${errors.abnormalPercent ? "border-red-500" : "border-slate-300"}`}
                    />
                  )}
                  {item.key === "abnormalConsumption" && "%)"}
                </span>
              </label>
            ))}
          </div>
          <FieldError message={errors.abnormalPercent} />
        </Card>

        <Card id='forecast' icon={BarChart3} title='Forecast Settings' subtitle='Configure expense forecasting method and parameters.'>
          <Field label='Default Forecast Method' required error={errors.forecastMethod}>
            {selectOf("forecastMethod", opts.forecastMethods)}
          </Field>
          <p className='mt-3 text-sm font-bold text-slate-800'>Trend Calculation</p>
          <div className='mt-1 flex items-center gap-2 text-sm text-slate-700'>
            <span>Use average of last</span>
            <div className='w-24'>{selectOf("trendMonths", opts.trendMonths)}</div>
            <span>month(s)</span>
          </div>
          <FieldError message={errors.trendMonths} />
          <div className='mt-2 space-y-1'>
            {budgetSettingsData.forecastToggles.map((item) => (
              <ToggleLine key={item.key} label={item.label} checked={form[item.key]} disabled={locked} onChange={(value) => set(item.key, value)} />
            ))}
          </div>
          <div className='mt-3 grid grid-cols-1 items-center gap-2 sm:grid-cols-[auto_1fr]'>
            <span className='text-sm font-semibold text-slate-700'>Forecast Update Frequency</span>
            {selectOf("forecastFrequency", opts.forecastFrequencies)}
          </div>
          <FieldError message={errors.forecastFrequency} />
        </Card>

        <Card id='allocation' icon={Layers} title='Budget Allocation Settings' subtitle='Configure monthly allocation rules.' className='md:col-span-2 xl:col-span-1'>
          <Field label='Default Allocation Method' required error={errors.allocationMethod}>
            {selectOf("allocationMethod", opts.allocationMethods)}
          </Field>
          <div className='mt-3 space-y-1.5'>
            {budgetSettingsData.allocationToggles.map((item) => (
              <ToggleLine key={item.key} label={item.label} hint={item.hint} checked={form[item.key]} disabled={locked} onChange={(value) => set(item.key, value)} />
            ))}
          </div>
          <div className='mt-3 grid grid-cols-1 items-center gap-2 sm:grid-cols-[auto_1fr]'>
            <span className='text-sm font-semibold text-slate-700'>Allocation Rounding</span>
            {selectOf("allocationRounding", opts.allocationRoundings)}
          </div>
          <FieldError message={errors.allocationRounding} />
        </Card>
      </div>

      {/* =====================================================
          ROW 3: NUMBERING / INTEGRATION & OPTIONS
      ====================================================== */}

      <div className='grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.3fr]'>
        <Card id='numbering' icon={Hash} title='Numbering Settings' subtitle='Set document number formats for budget-related transactions.'>
          <div className='overflow-x-auto'>
            <table className='w-full min-w-[460px] text-sm'>
              <thead>
                <tr className='bg-slate-50 text-left text-xs font-semibold text-slate-700'>
                  <th className='px-2 py-2'>Document Type</th>
                  <th className='px-2 py-2'>Prefix</th>
                  <th className='px-2 py-2'>Format</th>
                  <th className='px-2 py-2'>Preview</th>
                </tr>
              </thead>
              <tbody>
                {form.numbering.map((row, index) => {
                  const error = errors[`numbering.${index}.prefix`] ?? errors[`numbering.${index}`];
                  return (
                    <tr key={row.docType} className='border-b border-slate-100 align-top'>
                      <td className='px-2 py-2 text-slate-800'>{row.label}</td>
                      <td className='px-2 py-2'>
                        <input
                          type='text'
                          maxLength={10}
                          aria-label={`${row.label} prefix`}
                          value={row.prefix}
                          disabled={locked}
                          onChange={(event) => setPrefix(index, event.target.value)}
                          className={`h-8 w-24 rounded-md border px-2 text-sm uppercase outline-none focus:border-emerald-600 disabled:bg-slate-100 ${error ? "border-red-500" : "border-slate-300"}`}
                        />
                        <FieldError message={error} />
                      </td>
                      <td className='px-2 py-2 text-slate-600'>{formatOf(row)}</td>
                      <td className='px-2 py-2 text-slate-600'>{previewOf(row)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <FieldError message={errors.numbering} />
        </Card>

        <Card id='integration' icon={Link2} title='Integration & Options' subtitle='Other budget-related system options.'>
          <div className='grid grid-cols-1 gap-x-6 gap-y-1.5 md:grid-cols-2 md:divide-x md:divide-slate-200'>
            <div className='space-y-1.5'>
              {budgetSettingsData.integrationToggles.map((item) => (
                <ToggleLine key={item.key} label={item.label} note={integrationStatus[item.key]} checked={form[item.key]} disabled={locked} onChange={(value) => set(item.key, value)} />
              ))}
            </div>
            <div className='space-y-1.5 md:pl-6'>
              {budgetSettingsData.optionToggles.map((item) =>
                item.always ? (
                  <ToggleLine key={item.key} label={item.label} checked disabled onChange={() => {}} />
                ) : (
                  <ToggleLine
                    key={item.key}
                    label={item.label}
                    note={item.integration ? integrationStatus[item.key] : undefined}
                    checked={form[item.key]}
                    disabled={locked}
                    onChange={(value) => set(item.key, value)}
                  />
                ),
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* =====================================================
          FOOTER
      ====================================================== */}

      <div className='flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between'>
        <p className='text-xs text-slate-500'>{form.updatedByName ? `Last saved by ${form.updatedByName}${form.updatedAt ? ` on ${new Date(form.updatedAt).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""}` : "Default settings (not saved yet)."}</p>
        <div className='flex flex-col-reverse gap-2 sm:flex-row'>
          <button
            type='button'
            disabled={locked}
            onClick={() => setConfirmReset(true)}
            className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
          >
            <RotateCcw className='h-4 w-4' />
            Reset to Default
          </button>
          <button
            type='button'
            disabled={locked}
            onClick={save}
            className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-7 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'
          >
            <Save className='h-4 w-4' />
            {busy ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title={budgetSettingsData.resetTitle}
        message={budgetSettingsData.resetMessage}
        confirmLabel='Reset to Default'
        confirmClass='bg-emerald-700 hover:bg-emerald-800'
        loading={busy}
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};

export default BudgetSettings;
