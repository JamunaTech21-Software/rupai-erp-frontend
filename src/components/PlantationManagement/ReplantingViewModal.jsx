import { Sprout } from "lucide-react";
import ViewModal, { Detail, ViewSection, ViewStats, ViewTable } from "../common/ViewModal";
import { replantingAndGapFillingData } from "../../data/PlantationManagementData/replantingAndGapFillingData";
import { buildForms } from "../../lib/replantingForms";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { waitingTitle } from "../../lib/waitingTitle";

const STEP_COUNT = 8;
const STATUS_STYLE = {
  Completed: "bg-green-100 text-green-700",
  Running: "bg-blue-100 text-blue-700",
  Pending: "bg-gray-100 text-gray-600",
};
// Row field of each table column, in the order of the data file's column titles ("Action" is left out).
const ROW_KEYS = {
  gapSurvey: ["gapId", "gapSize", "plants", "gapType"],
  landPreparation: ["activity", "startDate", "endDate", "status"],
  materialPlanning: ["material", "unit", "requiredQty", "unitCost", "totalCost"],
  labourAllocation: ["labourType", "male", "female", "rate", "amount"],
  plantingExecution: ["rowNo", "fromPlant", "toPlant", "plants", "plantedBy"],
  progressMonitoring: ["date", "areaCompleted", "plantsPlanted", "survival", "remarks"],
  approvalCompletion: ["level", "name", "designation", "status", "date", "signature"],
};
const RIGHT = new Set(["gapSize", "plants", "requiredQty", "unitCost", "totalCost", "male", "female", "rate", "amount", "fromPlant", "toPlant", "areaCompleted", "plantsPlanted"]);
const LEFT = new Set(["activity", "material", "labourType", "plantedBy", "remarks", "name"]);
const columnsOf = (form, keys) =>
  keys.map((key, index) => ({ label: form.columns[index], align: RIGHT.has(key) ? "right" : LEFT.has(key) ? "left" : undefined, render: (row) => row[key] }));
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

const Fields = ({ fields }) => (
  <div className={grid}>
    {fields.map((field) => (
      <Detail key={field.id} label={field.label} className={field.type === "textarea" ? "sm:col-span-2 lg:col-span-3" : ""}>
        {field.value}
      </Detail>
    ))}
  </div>
);
const Total = ({ label, children }) => (
  <p className='mt-2 text-right text-sm text-gray-700'>
    {label}: <strong className='text-green-800'>{children}</strong>
  </p>
);

// Read-only view of one replanting project, all 8 steps (Replanting List → View).
export default function ReplantingViewModal({ project, onClose, onEdit }) {
  const detail = useApi(() => Promise.all(Array.from({ length: STEP_COUNT }, (_, n) => api.get(`/replanting-projects/${project.id}/steps/${n + 1}`))), [project.id]);
  const forms = detail.data ? buildForms(replantingAndGapFillingData.stepForms, detail.data) : null;
  const stepsDone = project.stepsDone ?? 0;
  const stepTitle = (n, form) => `Step ${n} · ${form.title}${n > stepsDone ? " (not done yet)" : ""}`;

  return (
    <ViewModal
      title='Replanting Project Details'
      icon={Sprout}
      onClose={onClose}
      onEdit={onEdit}
      editDisabled={Boolean(project.pendingRequest)}
      editTitle={waitingTitle(project, "Edit")}
      loading={detail.loading && !detail.data}
      error={detail.error}
      onRetry={detail.reload}
      size='max-w-5xl'
    >
      {forms && (
        <>
          <div className='mb-4 flex flex-wrap items-center gap-2'>
            <h3 className='text-base font-bold text-gray-900'>{project.projectName ?? "Replanting project"}</h3>
            <span className='rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'>{project.projectCode}</span>
            {project.projectStatus && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[project.projectStatus] ?? "bg-gray-100 text-gray-600"}`}>{project.projectStatus}</span>
            )}
            {project.pendingRequest && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Pending approval · {project.pendingRequest.requestNo}</span>}
          </div>

          {/* Step progress */}
          <div className='mb-1 flex items-center justify-between text-xs text-gray-600'>
            <span>
              Current step: <strong className='text-gray-800'>{project.currentStepTitle ?? "-"}</strong>
            </span>
            <span>
              {stepsDone} of {STEP_COUNT} steps done
            </span>
          </div>
          <div className='grid grid-cols-8 gap-1' aria-hidden='true'>
            {Array.from({ length: STEP_COUNT }, (_, index) => (
              <span key={index} className={`h-1.5 rounded-full ${index < stepsDone ? "bg-green-600" : "bg-gray-200"}`} />
            ))}
          </div>

          <ViewSection title={stepTitle(1, forms.projectInformation)}>
            <Fields fields={forms.projectInformation.fields} />
          </ViewSection>

          <ViewSection title={stepTitle(2, forms.gapSurvey)}>
            <Fields fields={forms.gapSurvey.fields.slice(1)} />
            <div className='mt-3'>
              <ViewTable columns={columnsOf(forms.gapSurvey, ROW_KEYS.gapSurvey)} rows={forms.gapSurvey.rows} empty='No gaps recorded' />
            </div>
          </ViewSection>

          <ViewSection title={stepTitle(3, forms.landPreparation)}>
            <ViewTable columns={columnsOf(forms.landPreparation, ROW_KEYS.landPreparation)} rows={forms.landPreparation.rows} empty='No activities recorded' />
          </ViewSection>

          <ViewSection title={stepTitle(4, forms.materialPlanning)}>
            <Fields fields={forms.materialPlanning.fields.slice(1)} />
            <div className='mt-3'>
              <ViewTable columns={columnsOf(forms.materialPlanning, ROW_KEYS.materialPlanning)} rows={forms.materialPlanning.rows} empty='No materials planned' />
            </div>
            <Total label={forms.materialPlanning.summary.label}>{forms.materialPlanning.summary.value}</Total>
          </ViewSection>

          <ViewSection title={stepTitle(5, forms.labourAllocation)}>
            <Fields fields={forms.labourAllocation.fields} />
            <div className='mt-3'>
              <ViewTable columns={columnsOf(forms.labourAllocation, ROW_KEYS.labourAllocation)} rows={forms.labourAllocation.rows} empty='No labour allocated' />
            </div>
            <Total label={`${forms.labourAllocation.summary.label} (Male ${forms.labourAllocation.summary.male} · Female ${forms.labourAllocation.summary.female})`}>
              {forms.labourAllocation.summary.value}
            </Total>
          </ViewSection>

          <ViewSection title={stepTitle(6, forms.plantingExecution)}>
            <Fields fields={forms.plantingExecution.fields} />
            <div className='mt-3'>
              <ViewTable columns={columnsOf(forms.plantingExecution, ROW_KEYS.plantingExecution)} rows={forms.plantingExecution.rows} empty='No planting recorded' />
            </div>
            <Total label={forms.plantingExecution.summary.label}>{forms.plantingExecution.summary.value}</Total>
          </ViewSection>

          <ViewSection title={stepTitle(7, forms.progressMonitoring)}>
            <Fields fields={forms.progressMonitoring.fields.slice(1)} />
            <div className='my-3'>
              <ViewStats items={forms.progressMonitoring.summaryCards.map((card) => [card.title, card.value])} />
            </div>
            <ViewTable columns={columnsOf(forms.progressMonitoring, ROW_KEYS.progressMonitoring)} rows={forms.progressMonitoring.rows} empty='No progress recorded' />
          </ViewSection>

          <ViewSection title={stepTitle(8, forms.approvalCompletion)}>
            <ViewTable columns={columnsOf(forms.approvalCompletion, ROW_KEYS.approvalCompletion)} rows={forms.approvalCompletion.rows} empty='No approvals yet' />
            <h4 className='mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-gray-500'>{forms.approvalCompletion.completion.title}</h4>
            <Fields fields={forms.approvalCompletion.completion.fields} />
          </ViewSection>
        </>
      )}
    </ViewModal>
  );
}
