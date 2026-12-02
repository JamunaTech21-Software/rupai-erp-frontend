import { useState } from "react";
import { ChevronLeft, ChevronRight, Sprout } from "lucide-react";
import ViewModal, { Detail, ViewSection, ViewStats, ViewTable } from "../common/ViewModal";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { waitingTitle } from "../../lib/waitingTitle";

// The form's dropdown texts; a value that is not listed shows as saved.
const LABELS = {
  surveyor: { "md-faruk-hossain": "Md. Faruk Hossain", "abdul-karim": "Abdul Karim", "rahim-uddin": "Rahim Uddin", "jahangir-alam": "Jahangir Alam", "kamal-hossain": "Kamal Hossain" },
  bushStatus: { active: "Active", productive: "Productive", "under-maintenance": "Under Maintenance", "replant-required": "Replant Required", inactive: "Inactive" },
  bushHealth: { excellent: "Excellent", good: "Good", fair: "Fair", poor: "Poor", dead: "Dead" },
  productionZone: { "zone-a": "Zone A", "zone-b": "Zone B", "zone-c": "Zone C", "zone-d": "Zone D" },
  rowDirection: { "north-south": "North → South", "south-north": "South → North", "east-west": "East → West", "west-east": "West → East" },
};
const PER_PAGE = 10;
const num = (value) => (value === null || value === undefined || value === "" ? "-" : Number(value).toLocaleString("en-US"));
const fixed = (value, digits = 2) => (value === null || value === undefined || value === "" ? "-" : Number(value).toFixed(digits));
const dmy = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "-");
const ROW_COLUMNS = [
  { label: "Row No.", render: (row) => row.rowNo },
  { label: "From", align: "right", render: (row) => num(row.from) },
  { label: "To", align: "right", render: (row) => num(row.to) },
  { label: "Total", align: "right", render: (row) => num(row.totalBush) },
  { label: "Productive", align: "right", render: (row) => num(row.productive) },
  { label: "Dead", align: "right", render: (row) => num(row.dead) },
  { label: "Missing", align: "right", render: (row) => num(row.missing) },
  { label: "Gap %", align: "right", render: (row) => `${fixed(row.gap)}%` },
  { label: "Avg Height", align: "right", render: (row) => fixed(row.height) },
  { label: "Avg Spread", align: "right", render: (row) => fixed(row.spread) },
  { label: "Health", render: (row) => row.health },
  { label: "Remarks", align: "left", render: (row) => row.remarks },
];
const GAP_COLUMNS = [
  { label: "Gap Size", align: "left", render: (row) => row.size },
  { label: "Count", align: "right", render: (row) => num(row.count) },
  { label: "%", align: "right", render: (row) => `${fixed(row.percentage)}%` },
  { label: "Replant", align: "right", render: (row) => num(row.replant) },
];
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
const pageButton = "flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40";

// Read-only view of one bush register (Bush Register List → View). Rows come from the server a page at a time.
export default function BushRegisterViewModal({ id, onClose, onEdit }) {
  const [page, setPage] = useState(1);
  const register = useApi(() => Promise.all([api.get(`/bush-registers/${id}`), api.get(`/bush-registers/${id}/report`).catch(() => null)]), [id]);
  const rows = useApi(() => api.get(`/bush-registers/${id}/rows`, { page, perPage: PER_PAGE }), [id, page]);
  const [record, report] = register.data ?? [];
  const text = (key) => {
    const value = record?.[key];
    if (value === null || value === undefined || value === "") return "-";
    return LABELS[key]?.[value] ?? value;
  };
  const meta = rows.data?.meta;
  const totalPages = Math.max(meta?.totalPages ?? 1, 1);
  const gap = report?.gapSummary;

  return (
    <ViewModal
      title='Bush Register Details'
      icon={Sprout}
      onClose={onClose}
      onEdit={onEdit}
      editDisabled={Boolean(record?.pendingRequest)}
      editTitle={record ? waitingTitle(record, "Edit") : "Edit"}
      loading={register.loading && !register.data}
      error={register.error}
      onRetry={register.reload}
      size='max-w-5xl'
    >
      {record && (
        <>
          <div className='mb-4 flex flex-wrap items-center gap-2'>
            <h3 className='text-base font-bold text-gray-900'>{record.fieldBlockName ?? "Bush register"}</h3>
            <span className='rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'>
              Planted {record.plantingYear} · Survey {dmy(record.surveyDate)}
            </span>
            <span className='rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700'>{text("bushStatus")}</span>
            {record.pendingRequest && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Pending approval · {record.pendingRequest.requestNo}</span>}
          </div>

          {report?.summary?.length ? (
            <ViewStats items={report.summary.map((item) => [item.title, `${typeof item.value === "number" ? num(item.value) : item.value ?? "-"}${item.unit ? (item.unit === "%" ? "%" : ` ${item.unit}`) : ""}`])} />
          ) : (
            <ViewStats
              items={[
                ["Total Bushes", num(record.totalBush)],
                ["Productive", num(record.productive)],
                ["Dead / Missing", `${num(record.dead)} / ${num(record.missing)}`],
                ["Gap %", `${fixed(record.gap)}%`],
              ]}
            />
          )}

          <ViewSection title='Bush Register Information'>
            <div className={grid}>
              <Detail label='Estate'>{record.estateName}</Detail>
              <Detail label='Division'>{record.divisionName}</Detail>
              <Detail label='Section'>{record.sectionName}</Detail>
              <Detail label='Field / Block'>{record.fieldBlockName}</Detail>
              <Detail label='Planting Year'>{record.plantingYear}</Detail>
              <Detail label='Bush Age (Years)'>{record.bushAge}</Detail>
              <Detail label='Total Area (Acre)'>{fixed(record.totalArea)}</Detail>
              <Detail label='Row Spacing (Feet)'>{record.rowSpacing}</Detail>
              <Detail label='Plant Spacing (Feet)'>{record.plantSpacing}</Detail>
              <Detail label='Survey Date'>{dmy(record.surveyDate)}</Detail>
              <Detail label='Surveyor / In-charge'>{text("surveyor")}</Detail>
              <Detail label='Bush Status'>{text("bushStatus")}</Detail>
              <Detail label='Bush Health'>{text("bushHealth")}</Detail>
              <Detail label='Production Zone'>{text("productionZone")}</Detail>
              <Detail label='Row Direction'>{text("rowDirection")}</Detail>
            </div>
          </ViewSection>

          <ViewSection title={`Row-wise Bush Count (${num(meta?.total ?? record.rowCount)})`}>
            {rows.error ? (
              <p className='text-sm text-red-600'>{rows.error.message}</p>
            ) : (
              <div className={rows.loading ? "opacity-60" : ""}>
                <ViewTable columns={ROW_COLUMNS} rows={rows.data?.data ?? []} empty={rows.loading ? "Loading..." : "No rows entered yet"} />
              </div>
            )}
            {totalPages > 1 && (
              <div className='mt-2 flex items-center justify-end gap-2 text-sm text-gray-600'>
                <button type='button' className={pageButton} disabled={page <= 1 || rows.loading} onClick={() => setPage((current) => current - 1)} aria-label='Previous page'>
                  <ChevronLeft size={16} />
                </button>
                <span>
                  Page {page} of {totalPages}
                </span>
                <button type='button' className={pageButton} disabled={page >= totalPages || rows.loading} onClick={() => setPage((current) => current + 1)} aria-label='Next page'>
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </ViewSection>

          {report && (
            <ViewSection title='Gap Analysis'>
              <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
                <ViewTable columns={GAP_COLUMNS} rows={report.gapSizeDetails ?? []} empty='No gaps recorded' />
                {gap && (
                  <div className='grid grid-cols-2 gap-3 self-start'>
                    <Detail label='Total Gap'>{num(gap.totalGap)}</Detail>
                    <Detail label='Gap Area (Acre)'>{fixed(gap.gapArea)}</Detail>
                    <Detail label='Replant Required'>{num(gap.replantRequired)}</Detail>
                    <Detail label='Suggested Action'>{gap.suggestedAction}</Detail>
                    <Detail label='Recommended Clone'>{gap.recommendedClone}</Detail>
                    <Detail label='Best Time'>{gap.bestTime}</Detail>
                  </div>
                )}
              </div>
            </ViewSection>
          )}

          <p className='mt-5 text-xs text-gray-500'>
            Created by {record.createdByName ?? "-"} on {dmy(record.createdAt)}
            {record.updatedAt && ` · Last updated by ${record.updatedByName ?? "-"} on ${dmy(record.updatedAt)}`}
          </p>
        </>
      )}
    </ViewModal>
  );
}
