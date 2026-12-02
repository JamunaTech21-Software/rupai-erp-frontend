import { FileText, Sprout } from "lucide-react";
import ViewModal, { Detail, ViewSection, ViewStats, ViewTable } from "../common/ViewModal";
import { waitingTitle } from "../../lib/waitingTitle";
import { fieldPlantingText } from "../../data/PlantationManagementData/fieldPlantingLabels";


const num = (value) => (value === null || value === undefined || value === "" ? "-" : Number(value).toLocaleString("en-IN"));
const fixed = (value) => (value === null || value === undefined || value === "" ? "-" : Number(value).toFixed(2));
const dmy = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "-");
const STATUS_CLASS = {
  Planned: "bg-gray-100 text-gray-600",
  "In Progress": "bg-yellow-100 text-yellow-700",
  Completed: "bg-green-100 text-green-700",
};
const FERTILIZER_COLUMNS = [
  { label: "SL", render: (_, index) => index + 1 },
  { label: "Fertilizer", align: "left", render: (row) => row.fertilizer },
  { label: "Amount", align: "right", render: (row) => num(row.amount) },
  { label: "Unit", render: (row) => row.unit },
];
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

// Read-only view of one field planting (Field Planting History → View). The page loads the record.
export default function FieldPlantingViewModal({ record, loading, error, onRetry, onClose, onEdit }) {
  const text = (key) => fieldPlantingText(key, record?.[key]);
  const progress = record?.plantingProgress;
  const photos = record?.photosUrl ?? [];
  const documents = record?.documentsUrl ?? [];

  return (
    <ViewModal
      title='Field Planting Details'
      icon={Sprout}
      onClose={onClose}
      onEdit={onEdit}
      editDisabled={Boolean(record?.pendingRequest)}
      editTitle={record ? waitingTitle(record, "Edit") : "Edit"}
      loading={loading}
      error={error}
      onRetry={onRetry}
      size='max-w-5xl'
    >
      {record && (
        <>
          <div className='mb-4 flex flex-wrap items-center gap-2'>
            <h3 className='text-base font-bold text-gray-900'>{record.fieldBlockName ?? "Field planting"}</h3>
            <span className='rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'>{record.plantingYear}</span>
            {record.plantingStatus && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLASS[record.plantingStatus] ?? "bg-gray-100 text-gray-600"}`}>{record.plantingStatus}</span>
            )}
            {record.pendingRequest && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Pending approval · {record.pendingRequest.requestNo}</span>}
          </div>

          <ViewStats
            items={[
              ["Completion", progress ? `${progress.percentage}%` : record.completion != null ? `${record.completion}%` : "-"],
              ["Plants Planted", num(progress?.plantsPlanted ?? record.plantedPlants)],
              ["Remaining Plants", num(progress?.remainingPlants)],
              ["Area Done / Left (Acre)", progress ? `${fixed(progress.areaCompleted)} / ${fixed(progress.remainingArea)}` : "-"],
            ]}
          />

          <ViewSection title='Field Planting Information'>
            <div className={grid}>
              <Detail label='Estate'>{record.estateName}</Detail>
              <Detail label='Division'>{record.divisionName}</Detail>
              <Detail label='Section'>{record.sectionName}</Detail>
              <Detail label='Field / Block'>{record.fieldBlockName}</Detail>
              <Detail label='Planting Year'>{record.plantingYear}</Detail>
              <Detail label='Planting Season'>{text("plantingSeason")}</Detail>
              <Detail label='Planting Date'>{dmy(record.plantingDate)}</Detail>
              <Detail label='Planting Method'>{text("plantingMethod")}</Detail>
              <Detail label='Plant Source'>{text("plantSource")}</Detail>
              <Detail label='Nursery Bed'>{record.nurseryBed}</Detail>
              <Detail label='Clone / Variety'>{text("cloneVariety")}</Detail>
              <Detail label='Plant Type'>{text("plantType")}</Detail>
              <Detail label='Total Area (Acre)'>{fixed(record.totalArea)}</Detail>
              <Detail label='Net Plantable Area (Acre)'>{fixed(record.netPlantableArea)}</Detail>
              <Detail label='Previous Crop'>{record.previousCrop}</Detail>
            </div>
          </ViewSection>

          <ViewSection title='Spacing & Plants'>
            <div className={grid}>
              <Detail label='Row Spacing (ft)'>{record.rowSpacing}</Detail>
              <Detail label='Plant Spacing (ft)'>{record.plantSpacing}</Detail>
              <Detail label='Pit Size'>{record.pitSize}</Detail>
              <Detail label='Expected Plants'>{num(record.expectedPlants)}</Detail>
              <Detail label='Target Plants'>{num(record.targetPlants)}</Detail>
              <Detail label='Planted Plants'>{num(record.plantedPlants)}</Detail>
              <Detail label='Signal Plant %'>{record.signalPlant}</Detail>
            </div>
          </ViewSection>

          <ViewSection title='Soil & Irrigation'>
            <div className={grid}>
              <Detail label='Soil Type'>{text("soilType")}</Detail>
              <Detail label='Soil pH'>{record.soilPH}</Detail>
              <Detail label='Elevation (ft)'>{record.elevation}</Detail>
              <Detail label='Slope'>{record.slope}</Detail>
              <Detail label='Drainage'>{text("drainage")}</Detail>
              <Detail label='Irrigation Source'>{text("irrigationSource")}</Detail>
              <Detail label='Irrigation Method'>{text("irrigationMethod")}</Detail>
            </div>
          </ViewSection>

          <ViewSection title='Fertilizer'>
            <div className={`${grid} mb-3`}>
              <Detail label='Basal Fertilizer'>{text("basalFertilizer")}</Detail>
              <Detail label='Organic Manure'>{record.organicManure}</Detail>
            </div>
            <ViewTable columns={FERTILIZER_COLUMNS} rows={record.fertilizerSchedule ?? []} empty='No fertilizer schedule' />
          </ViewSection>

          <ViewSection title='Shade Trees'>
            <div className={grid}>
              <Detail label='Shade Tree Planned'>{record.shadeTreePlanned ? "Yes" : "No"}</Detail>
              {record.shadeTreePlanned && (
                <>
                  <Detail label='Species'>{text("shadeTreeSpecies")}</Detail>
                  <Detail label='Spacing'>{record.shadeTreeSpacing}</Detail>
                  <Detail label='Number of Trees'>{num(record.shadeTreeCount)}</Detail>
                  <Detail label='Purpose'>{record.shadePurpose}</Detail>
                  <Detail label='Planting Date'>{dmy(record.shadePlantingDate)}</Detail>
                  <Detail label='Shade Remarks' className='sm:col-span-2 lg:col-span-3'>
                    {record.shadeRemarks}
                  </Detail>
                </>
              )}
            </div>
          </ViewSection>

          <ViewSection title='Labour & Supervision'>
            <div className={grid}>
              <Detail label='Field Officer'>{text("fieldOfficer")}</Detail>
              <Detail label='Assistant Supervisor'>{text("assistantSupervisor")}</Detail>
              <Detail label='Labour Source'>{text("labourSource")}</Detail>
              <Detail label='Total Labour'>{num(record.totalLabour)}</Detail>
              <Detail label='Male Labour'>{num(record.maleLabour)}</Detail>
              <Detail label='Female Labour'>{num(record.femaleLabour)}</Detail>
            </div>
          </ViewSection>

          <ViewSection title='Remarks'>
            <p className='whitespace-pre-line break-words text-sm text-gray-800'>{record.remarks || "-"}</p>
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

          <p className='mt-5 text-xs text-gray-500'>
            Created by {record.createdByName ?? "-"} on {dmy(record.createdAt)}
            {record.updatedAt && ` · Last updated by ${record.updatedByName ?? "-"} on ${dmy(record.updatedAt)}`}
          </p>
        </>
      )}
    </ViewModal>
  );
}
