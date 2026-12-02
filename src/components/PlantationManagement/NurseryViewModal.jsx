import { Sprout } from "lucide-react";
import ViewModal, { Detail, ViewSection, ViewStats, ViewTable } from "../common/ViewModal";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { waitingTitle } from "../../lib/waitingTitle";

const num = (value) => (value === null || value === undefined ? "-" : Number(value).toLocaleString("en-IN"));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateText = (iso) => {
  if (!iso) return "-";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
};
const STATUS_STYLE = {
  Active: "bg-green-100 text-green-700",
  Inactive: "bg-red-100 text-red-700",
  "Under Maintenance": "bg-orange-100 text-orange-700",
  Maintenance: "bg-yellow-100 text-yellow-700",
};
const Pill = ({ value }) => (value ? <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[value] ?? "bg-gray-100 text-gray-600"}`}>{value}</span> : "-");

const BED_COLUMNS = [
  { label: "SL", render: (_, index) => index + 1 },
  { label: "Bed / Section Name", align: "left", render: (row) => row.name },
  { label: "Bed Code", render: (row) => row.code },
  { label: "Clone / Seed", render: (row) => row.clone },
  { label: "Area (Acre)", align: "right", render: (row) => num(row.area) },
  { label: "No. of Plants", align: "right", render: (row) => num(row.plants) },
  { label: "Sowing / Planting Date", render: (row) => dateText(row.plantingDate) },
  { label: "Status", render: (row) => <Pill value={row.status} /> },
];
const STOCK_COLUMNS = [
  { label: "SL", render: (_, index) => index + 1 },
  { label: "Clone / Seed", align: "left", render: (row) => row.clone },
  { label: "Type", render: (row) => row.type },
  { label: "Total Plants", align: "right", render: (row) => num(row.totalPlants) },
  { label: "Available Plants", align: "right", render: (row) => num(row.availablePlants) },
  { label: "Reserved Plants", align: "right", render: (row) => num(row.reservedPlants) },
  { label: "Distributed Plants", align: "right", render: (row) => num(row.distributedPlants) },
  { label: "Unit", render: (row) => row.unit },
];

// Read-only view of one nursery (Nursery List → View).
export default function NurseryViewModal({ id, onClose, onEdit }) {
  const nursery = useApi(() => api.get(`/nurseries/${id}`), [id]);
  const record = nursery.data;

  return (
    <ViewModal
      title='Nursery Details'
      icon={Sprout}
      onClose={onClose}
      onEdit={onEdit}
      editDisabled={Boolean(record?.pendingRequest)}
      editTitle={record ? waitingTitle(record, "Edit") : "Edit"}
      loading={nursery.loading && !record}
      error={nursery.error}
      onRetry={nursery.reload}
    >
      {record && (
        <>
          <div className='mb-4 flex flex-wrap items-center gap-2'>
            <h3 className='text-base font-bold text-gray-900'>{record.nurseryName || record.nurseryCode}</h3>
            <span className='rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'>{record.nurseryCode}</span>
            <Pill value={record.status} />
            {record.pendingRequest && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Pending approval · {record.pendingRequest.requestNo}</span>}
          </div>

          <ViewStats
            items={[
              ["Beds", num(record.bedCount)],
              ["Plants in Beds", num(record.plantsInBeds)],
              ["Total Stock", num(record.totalStock)],
              ["Available Stock", num(record.availableStock)],
            ]}
          />

          <ViewSection title='Nursery Information'>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
              <Detail label='Estate'>{record.estateName}</Detail>
              <Detail label='Division'>{record.divisionName}</Detail>
              <Detail label='Nursery Code'>{record.nurseryCode}</Detail>
              <Detail label='Nursery Name'>{record.nurseryName}</Detail>
              <Detail label='Supervisor / In-charge'>{record.supervisor}</Detail>
              <Detail label='Nursery Type'>{record.nurseryType}</Detail>
              <Detail label='Location'>{record.location}</Detail>
              <Detail label='Irrigation Source'>{record.irrigationSource}</Detail>
              <Detail label='Established Year'>{record.establishedYear}</Detail>
              <Detail label='Total Area (Acre)'>{num(record.totalArea)}</Detail>
              <Detail label='Net Usable Area (Acre)'>{num(record.netUsableArea)}</Detail>
              <Detail label='Active'>{record.active}</Detail>
              <Detail label='Remarks' className='sm:col-span-2 lg:col-span-3'>
                {record.remarks}
              </Detail>
            </div>
          </ViewSection>

          <ViewSection title={`Nursery Beds / Sections (${record.beds?.length ?? 0})`}>
            <ViewTable columns={BED_COLUMNS} rows={record.beds ?? []} empty='No beds added' />
          </ViewSection>

          <ViewSection title={`Nursery Stock (${record.stock?.length ?? 0})`}>
            <ViewTable columns={STOCK_COLUMNS} rows={record.stock ?? []} empty='No stock added' />
          </ViewSection>

          <p className='mt-5 text-xs text-gray-500'>
            Created by {record.createdByName ?? "-"} on {dateText(record.createdAt)}
            {record.updatedAt && ` · Last updated by ${record.updatedByName ?? "-"} on ${dateText(record.updatedAt)}`}
          </p>
        </>
      )}
    </ViewModal>
  );
}
