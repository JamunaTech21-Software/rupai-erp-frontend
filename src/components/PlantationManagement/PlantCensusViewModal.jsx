import { FileText, Sprout } from "lucide-react";
import ViewModal, { Detail, ViewSection, ViewStats, ViewTable } from "../common/ViewModal";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { waitingTitle } from "../../lib/waitingTitle";

// The form's dropdown texts; a value that is not listed shows as saved.
const LABELS = {
  surveyType: { full: "Full Census", sample: "Sample Census", random: "Random Survey" },
  cloneVariety: { tv1: "TV-1", tv23: "TV-23", bt2: "BT-2", seedling: "Seedling" },
  supervisor: { "sup-1": "Md. Rahman", "sup-2": "Jahid Hasan", "sup-3": "Arif Hossain" },
  censusMethod: { manual: "Manual Counting", "mobile-app": "Mobile App", gps: "GPS Survey", drone: "Drone Survey" },
};
const STATUS_STYLE = {
  Completed: "bg-green-100 text-green-700",
  "In Progress": "bg-orange-100 text-orange-700",
  Pending: "bg-gray-100 text-gray-600",
};
const num = (value) => (value === null || value === undefined || value === "" ? "-" : Number(value).toLocaleString("en-US"));
const fixed = (value, digits = 2) => (value === null || value === undefined || value === "" ? "-" : Number(value).toFixed(digits));
const dmy = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "-");
// Same formula the census page and the server use.
const gapOf = (row) => (Number(row.expectedPlants) ? ((Number(row.deadPlants || 0) + Number(row.missingPlants || 0)) / Number(row.expectedPlants)) * 100 : 0);

const ROW_COLUMNS = [
  { label: "SL", render: (_, index) => index + 1 },
  { label: "Row No.", render: (row) => row.rowNo },
  { label: "Row Length (Mtr.)", align: "right", render: (row) => num(row.rowLength) },
  { label: "Plants / Meter (Avg.)", align: "right", render: (row) => num(row.plantsPerMeter) },
  { label: "Total Plants (Expected)", align: "right", render: (row) => num(row.expectedPlants) },
  { label: "Live Plants", align: "right", render: (row) => num(row.livePlants) },
  { label: "Dead Plants", align: "right", render: (row) => num(row.deadPlants) },
  { label: "Missing", align: "right", render: (row) => num(row.missingPlants) },
  { label: "Gap %", align: "right", render: (row) => `${fixed(gapOf(row))}%` },
];
const HISTORY_COLUMNS = [
  { label: "Date", render: (row) => row.censusDate },
  { label: "Action", align: "left", render: (row) => row.action },
  { label: "User", align: "left", render: (row) => row.user },
  { label: "Remarks", align: "left", render: (row) => row.remarks },
];
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

// Read-only view of one plant census (Plant Census List → View).
export default function PlantCensusViewModal({ id, onClose, onEdit }) {
  const census = useApi(() => Promise.all([api.get(`/plant-censuses/${id}`), api.get(`/plant-censuses/${id}/report`).catch(() => null)]), [id]);
  const [record, report] = census.data ?? [];
  const text = (key) => {
    const value = record?.[key];
    if (value === null || value === undefined || value === "") return "-";
    return LABELS[key]?.[value] ?? value;
  };
  const cards = report?.summaryCards;
  const photos = record?.photosUrl ?? [];
  const documents = record?.documentsUrl ?? [];

  return (
    <ViewModal
      title='Plant Census Details'
      icon={Sprout}
      onClose={onClose}
      onEdit={onEdit}
      editDisabled={Boolean(record?.pendingRequest)}
      editTitle={record ? waitingTitle(record, "Edit") : "Edit"}
      loading={census.loading && !census.data}
      error={census.error}
      onRetry={census.reload}
      size='max-w-5xl'
    >
      {record && (
        <>
          <div className='mb-4 flex flex-wrap items-center gap-2'>
            <h3 className='text-base font-bold text-gray-900'>{record.fieldBlockName ?? "Plant census"}</h3>
            <span className='rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'>
              {dmy(record.censusDate)} · {text("surveyType")}
            </span>
            {record.dataEntryStatus && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[record.dataEntryStatus] ?? "bg-gray-100 text-gray-600"}`}>{record.dataEntryStatus}</span>
            )}
            {record.pendingRequest && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Pending approval · {record.pendingRequest.requestNo}</span>}
          </div>

          <ViewStats
            items={[
              ["Expected Plants", num(record.expectedPlants)],
              ["Live Plants", num(record.livePlants)],
              ["Dead / Missing", `${num(record.deadPlants)} / ${num(record.missingPlants)}`],
              ["Survival %", `${fixed(record.survivalRate)}%`],
            ]}
          />

          <ViewSection title='Census Information'>
            <div className={grid}>
              <Detail label='Estate'>{record.estateName}</Detail>
              <Detail label='Division'>{record.divisionName}</Detail>
              <Detail label='Section'>{record.sectionName}</Detail>
              <Detail label='Field / Block'>{record.fieldBlockName}</Detail>
              <Detail label='Census Date'>{dmy(record.censusDate)}</Detail>
              <Detail label='Census Year'>{record.censusYear}</Detail>
              <Detail label='Survey Type'>{text("surveyType")}</Detail>
              <Detail label='Row No. From'>{record.rowFrom}</Detail>
              <Detail label='Row No. To'>{record.rowTo}</Detail>
              <Detail label='Total Selected Rows'>{record.totalSelectedRows}</Detail>
              <Detail label='Row Spacing (ft)'>{record.rowSpacing}</Detail>
              <Detail label='Plant Spacing (ft)'>{record.plantSpacing}</Detail>
              <Detail label='Planting Year'>{record.plantingYear}</Detail>
              <Detail label='Clone / Variety'>{text("cloneVariety")}</Detail>
              <Detail label='Elevation (m)'>{record.elevation}</Detail>
              <Detail label='Census By'>{record.censusBy}</Detail>
              <Detail label='Supervisor'>{text("supervisor")}</Detail>
              <Detail label='Census Method'>{text("censusMethod")}</Detail>
              <Detail label='Remarks' className='sm:col-span-2 lg:col-span-3'>
                {record.remarks}
              </Detail>
            </div>
          </ViewSection>

          {cards && (
            <ViewSection title='Census Summary'>
              <ViewStats
                items={[
                  ["Total Area (Acre)", fixed(cards.totalArea)],
                  ["Avg. Plants / Acre", num(cards.avgPlantsPerAcre)],
                  ["Plants / Meter", fixed(cards.plantsPerMeter)],
                  ["Gap %", `${fixed(report.censusSummary?.gapPercentage)}%`],
                ]}
              />
            </ViewSection>
          )}

          <ViewSection title={`Row-wise Census (${record.rows?.length ?? 0})`}>
            <ViewTable columns={ROW_COLUMNS} rows={record.rows ?? []} empty='No rows entered yet' />
          </ViewSection>

          <ViewSection title='Photos & Documents'>
            {photos.length === 0 && documents.length === 0 ? (
              <p className='text-sm text-gray-500'>No photos or documents</p>
            ) : (
              <div className='space-y-3'>
                {photos.length > 0 && (
                  <div className='flex flex-wrap gap-2'>
                    {photos.map((url, index) => (
                      <a key={url} href={url} target='_blank' rel='noreferrer' title='Open photo' className='block h-20 w-20 overflow-hidden rounded-md border border-gray-200 hover:ring-2 hover:ring-green-600 sm:h-24 sm:w-24'>
                        <img src={url} alt={`Photo ${index + 1}`} className='h-full w-full object-cover' />
                      </a>
                    ))}
                  </div>
                )}
                {documents.length > 0 && (
                  <div className='flex flex-wrap gap-2'>
                    {documents.map((url, index) => (
                      <a key={url} href={url} target='_blank' rel='noreferrer' className='inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100'>
                        <FileText className='h-4 w-4' />
                        Document {index + 1}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </ViewSection>

          {report?.censusHistory?.length > 0 && (
            <ViewSection title='Census History'>
              <ViewTable columns={HISTORY_COLUMNS} rows={report.censusHistory} />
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
