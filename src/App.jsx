import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout";
import PageError from "./components/layout/PageError";
import RequireAuth from "./components/layout/RequireAuth";
import PlantationLayout from "./components/plantationManagementTab/PlantationLayout";
import Login from "./pages/Login";
import { loadPage } from "./lib/pageFiles";

// Every page is its own chunk. They are all fetched shortly after start-up, so opening a page never waits for its code and never flashes a spinner first.
const loaders = [];
function lazyPage(load) {
  loaders.push(load);
  return lazy(() => loadPage(load));
}

const Dashboard = lazyPage(() => import("./pages/Dashboard"));
const UserManagement = lazyPage(() => import("./pages/UserAdministration/UserManagement"));
const LoginHistory = lazyPage(() => import("./pages/UserAdministration/LoginHistory"));
const EstateProfile = lazyPage(() => import("./pages/EstateManagement/EstateProfile"));
const EstateProfileList = lazyPage(() => import("./pages/EstateManagement/EstateProfileList"));
const ApprovalDashboard = lazyPage(() => import("./pages/Approval/ApprovalDashboard"));
const DivisionAndSection = lazyPage(() => import("./pages/EstateManagement/DivisionAndSection"));
const MapAndGISTracking = lazyPage(() => import("./pages/EstateManagement/MapAndGISTracking"));
const LandAndLeaseManagement = lazyPage(() => import("./pages/EstateManagement/LandAndLeaseManagement"));
const FieldOrBlockManagement = lazyPage(() => import("./pages/EstateManagement/FieldOrBlockManagement"));
const NurseryManagement = lazyPage(() => import("./pages/PlantationManagement/NurseryManagement"));
const ReplantingAndGapFilling = lazyPage(() => import("./pages/PlantationManagement/ReplantingAndGapFilling"));
const ReplantingList = lazyPage(() => import("./pages/PlantationManagement/ReplantingList"));
const BushRegisterList = lazyPage(() => import("./pages/PlantationManagement/BushRegisterList"));
const NurseryList = lazyPage(() => import("./pages/PlantationManagement/NurseryList"));
const PlantCensusList = lazyPage(() => import("./pages/PlantationManagement/PlantCensusList"));
const PlantCensus = lazyPage(() => import("./pages/PlantationManagement/PlantCensus"));
const BushRegister = lazyPage(() => import("./pages/PlantationManagement/BushRegister"));
const FieldPlantingList = lazyPage(() => import("./pages/PlantationManagement/FieldPlantingList"));
const FieldPlanting = lazyPage(() => import("./pages/PlantationManagement/FieldPlanting"));
const NotFound = lazyPage(() => import("./components/404Page/NotFound"));
const AddNewContractor = lazyPage(() => import("./pages/HrAndWorkforcedManagement/AddNewContractor"));
const AddNewEmployee = lazyPage(() => import("./pages/HrAndWorkforcedManagement/AddNewEmployee"));
const AddNewWorker = lazyPage(() => import("./pages/HrAndWorkforcedManagement/AddNewWorker"));
const AttendenceAndFaceRecognition = lazyPage(() => import("./pages/HrAndWorkforcedManagement/AttendenceAndFaceRecognition"));
const ContractorManagement = lazyPage(() => import("./pages/HrAndWorkforcedManagement/ContractorManagement"));
const WorkerManagement = lazyPage(() => import("./pages/HrAndWorkforcedManagement/WorkerManagement"));
const LabourAllocation = lazyPage(() => import("./pages/HrAndWorkforcedManagement/LabourAllocation"));
const LabourAllocationEntry = lazyPage(() => import("./pages/HrAndWorkforcedManagement/LabourAllocationEntry"));
const ShiftAndDutyRosterEntryProcess = lazyPage(() => import("./pages/HrAndWorkforcedManagement/ShiftAndDutyRosterEntryProcess"));
const ShiftAndDutyRoster = lazyPage(() => import("./pages/HrAndWorkforcedManagement/ShiftAndDutyRoster"));
const EmployeeManagement = lazyPage(() => import("./pages/HrAndWorkforcedManagement/EmployeeManagement"));
const ProductionEntry = lazyPage(() => import("./pages/FactoryAndManufacturing/ProductionEntry"));
const MasterDataDashboard = lazyPage(() => import("./pages/MasterData/MasterDataDashboard"));
const Season = lazyPage(() => import("./pages/MasterData/Season"));
const TeaGrade = lazyPage(() => import("./pages/MasterData/TeaGrade"));
const AuctionCenters = lazyPage(() => import("./pages/MasterData/AuctionCenters"));
const TeaWarehouse = lazyPage(() => import("./pages/MasterData/TeaWarehouse"));
const AuctionSchedule = lazyPage(() => import("./pages/MasterData/AuctionSchedule"));
const BrokerSalePositionSetup = lazyPage(() => import("./pages/MasterData/BrokerSalePositionSetup"));
const AddNewBroker = lazyPage(() => import("./pages/MasterData/AddNewBroker"));
const BuyerSetup = lazyPage(() => import("./pages/MasterData/BuyerSetup"));
const Association = lazyPage(() => import("./pages/MasterData/Association"));
const RegulatoryAuthority = lazyPage(() => import("./pages/MasterData/RegulatoryAuthority"));
const FinancialYear = lazyPage(() => import("./pages/MasterData/FinancialYear"));
const BudgetHead = lazyPage(() => import("./pages/MasterData/BudgetHead"));
const BudgetDepartment = lazyPage(() => import("./pages/MasterData/BudgetDepartment"));
const DocumentCategory = lazyPage(() => import("./pages/Documents/DocumentCategory"));
const DocumentType = lazyPage(() => import("./pages/Documents/DocumentType"));
const ExpiryRenewal = lazyPage(() => import("./pages/Documents/ExpiryRenewal"));
const DocumentRegister = lazyPage(() => import("./pages/Documents/DocumentRegister"));
const DocumentDashboard = lazyPage(() => import("./pages/Documents/DocumentDashboard"));
const WeatherDashboard = lazyPage(() => import("./pages/Weather/WeatherDashboard"));
const DailyWeatherEntry = lazyPage(() => import("./pages/Weather/DailyWeatherEntry"));
const WeatherEntries = lazyPage(() => import("./pages/Weather/WeatherEntries"));
const MonthlyRainfallSummary = lazyPage(() => import("./pages/Weather/MonthlyRainfallSummary"));
const MonthlyAverageRainfall = lazyPage(() => import("./pages/Weather/MonthlyAverageRainfall"));
const WeatherReports = lazyPage(() => import("./pages/Weather/WeatherReports"));
const WeatherForecast = lazyPage(() => import("./pages/Weather/WeatherForecast"));
const WeatherStationSetup = lazyPage(() => import("./pages/Weather/WeatherStationSetup"));
const BudgetSettings = lazyPage(() => import("./pages/Budget/BudgetSettings"));
const AnnualBudgetList = lazyPage(() => import("./pages/Budget/AnnualBudgetList"));
const AnnualBudgetPlanning = lazyPage(() => import("./pages/Budget/AnnualBudgetPlanning"));
const BudgetEntry = lazyPage(() => import("./pages/Budget/BudgetEntry"));
const BudgetApproval = lazyPage(() => import("./pages/Budget/BudgetApproval"));
const DepartmentBudget = lazyPage(() => import("./pages/Budget/DepartmentBudget"));
const AddDepartmentBudget = lazyPage(() => import("./pages/Budget/AddDepartmentBudget"));
const MonthlyAllocation = lazyPage(() => import("./pages/Budget/MonthlyAllocation"));
const ExpenseEntry = lazyPage(() => import("./pages/Budget/ExpenseEntry"));
const BudgetRevisionList = lazyPage(() => import("./pages/Budget/BudgetRevisionList"));
const BudgetRevision = lazyPage(() => import("./pages/Budget/BudgetRevision"));
const BudgetTransferList = lazyPage(() => import("./pages/Budget/BudgetTransferList"));
const BudgetTransfer = lazyPage(() => import("./pages/Budget/BudgetTransfer"));
const BudgetDashboard = lazyPage(() => import("./pages/Budget/BudgetDashboard"));
const BudgetVsActual = lazyPage(() => import("./pages/Budget/BudgetVsActual"));
const BudgetUtilization = lazyPage(() => import("./pages/Budget/BudgetUtilization"));
const ExpenseForecast = lazyPage(() => import("./pages/Budget/ExpenseForecast"));

// Only in the built site: while developing, Vite would load all pages one by one and slow the first screen down.
if (import.meta.env.PROD) setTimeout(() => loaders.forEach((load) => load().catch(() => {})), 500);

// Nothing is shown while a page's code loads (no spinner), so the screen does not flash.
function Page({ children }) {
  return (
    <Suspense fallback={null}>
      {children}
    </Suspense>
  );
}

const router = createBrowserRouter([
  { path: "/login", element: <Login />, errorElement: <PageError /> },
  {
    element: <RequireAuth />,
    errorElement: <PageError />,
    children: [
  {
    path: "/",
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <Page><Dashboard /></Page>,
        handle: {
          title: "Dashboard",
        },
      },
      {
        path: "approval-dashboard",
        element: <Page><ApprovalDashboard /></Page>,
        handle: {
          title: "Approval Dashboard (All Modules)",
        },
      },
      // Estate Management
      {
        path: "estate-profile-list",
        element: <Page><EstateProfileList /></Page>,
        handle: {
          title: "Estate Profile List",
        },
      },
      {
        path: "estate-profile",
        element: <Page><EstateProfile /></Page>,
        handle: {
          title: "Estate Profile",
        },
      },
      {
        path: "division-&-section",
        element: <Page><DivisionAndSection /></Page>,
        handle: {
          title: "Division & Section",
        },
      },
      {
        path: "field-or-block-management",
        element: <Page><FieldOrBlockManagement /></Page>,
        handle: {
          title: "Field/Block Management",
        },
      },

      {
        path: "map-&-gis-tracking",
        element: <Page><MapAndGISTracking /></Page>,
        handle: {
          title: "Map & GIS Tracking",
        },
      },
      {
        path: "land-&-lease-management",
        element: <Page><LandAndLeaseManagement /></Page>,
        handle: {
          title: "Land & Lease Management",
        },
      },

      // Plantation Management: one shared tab bar above all five pages
      {
        element: <PlantationLayout />,
        children: [
        {
          path: "nursery-list",
          element: <Page><NurseryList /></Page>,
          handle: {
            title: "Nursery List",
          },
        },
        {
          path: "nursery-management",
          element: <Page><NurseryManagement /></Page>,
          handle: {
            title: "Nursery Management",
          },
        },
        {
          path: "field-planting-list",
          element: <Page><FieldPlantingList /></Page>,
          handle: {
            title: "Field Planting List",
          },
        },
        {
          path: "field-planting",
          element: <Page><FieldPlanting /></Page>,
          handle: {
            title: "Field Planting",
          },
        },
        {
          path: "replanting-list",
          element: <Page><ReplantingList /></Page>,
          handle: {
            title: "Replanting Project List",
          },
        },
        {
          path: "replanting-&-gap-filling",
          element: <Page><ReplantingAndGapFilling /></Page>,
          handle: {
            title: "Replanting & Gap Filling",
          },
        },
        {
          path: "plant-census-list",
          element: <Page><PlantCensusList /></Page>,
          handle: {
            title: "Plant Census List",
          },
        },
        {
          path: "plant-census",
          element: <Page><PlantCensus /></Page>,
          handle: {
            title: "Plant Census",
          },
        },
        {
          path: "bush-register-list",
          element: <Page><BushRegisterList /></Page>,
          handle: {
            title: "Bush Register List",
          },
        },
        {
          path: "bush-register",
          element: <Page><BushRegister /></Page>,
          handle: {
            title: "Bush register",
          },
        },
        ],
      },

      // HR AND WORKFORCE MANAGEMENT
      {
        path: "add-new-contractor",
        element: <Page><AddNewContractor /></Page>,
        handle: {
          title: "Add New Contractor",
        },
      },
      {
        path: "add-new-employee",
        element: <Page><AddNewEmployee /></Page>,
        handle: {
          title: "Add New Employee",
        },
      },
      {
        path: "add-new-worker",
        element: <Page><AddNewWorker /></Page>,
        handle: {
          title: "Add New Worker",
        },
      },
      {
        path: "attendance-and-face-recognition",
        element: <Page><AttendenceAndFaceRecognition /></Page>,
        handle: {
          title: "Attendance ( Face  ID)",
        },
      },
      {
        path: "contractor-management",
        element: <Page><ContractorManagement /></Page>,
        handle: {
          title: "Contractor Management",
        },
      },
      {
        path: "worker-management",
        element: <Page><WorkerManagement /></Page>,
        handle: {
          title: "Worker Management",
        },
      },
      {
        path: "labour-allocation",
        element: <Page><LabourAllocation /></Page>,
        handle: {
          title: "Labour Allocation",
        },
      },
      {
        path: "labour-allocation-entry",
        element: <Page><LabourAllocationEntry /></Page>,
        handle: {
          title: "Labour Allocation Entry",
        },
      },
      {
        path: "shift-and-duty-roster-entry-process",
        element: <Page><ShiftAndDutyRosterEntryProcess /></Page>,
        handle: {
          title: "Shift and Duty Roster Process",
        },
      },
      {
        path: "shift-and-duty-roster",
        element: <Page><ShiftAndDutyRoster /></Page>,
        handle: {
          title: "Shift and Duty Roster",
        },
      },
      {
        path: "employee-management",
        element: <Page><EmployeeManagement /></Page>,
        handle: {
          title: "Employee Management",
        },
      },

      // Factory And Manufacturing

      {
        path: "production-entry",
        element: <Page><ProductionEntry /></Page>,
        handle: {
          title: "Production Entry",
        },
      },

      // Master Data Dashboard

      {
        path: "master-data-dashboard",
        element: <Page><MasterDataDashboard /></Page>,
        handle: {
          title: "Master Data Dashboard",
        },
      },

      {
        path: "documents-category",
        element: <Page><DocumentCategory /></Page>,
        handle: {
          title: "Document Category Setup",
        },
      },

      {
        path: "documents-type",
        element: <Page><DocumentType /></Page>,
        handle: {
          title: "Document Type Setup",
        },
      },

      {
        path: "documents-expiry-renewal",
        element: <Page><ExpiryRenewal /></Page>,
        handle: {
          title: "Expiry & Renewal Setting",
        },
      },

      // Weather Management
      {
        path: "weather-dashboard",
        element: <Page><WeatherDashboard /></Page>,
        handle: {
          title: "Weather Management – Dashboard",
        },
      },
      {
        path: "weather-daily-entry",
        element: <Page><DailyWeatherEntry /></Page>,
        handle: {
          title: "Daily Weather Entry",
        },
      },
      {
        path: "weather-entries",
        element: <Page><WeatherEntries /></Page>,
        handle: {
          title: "Weather Entries",
        },
      },
      {
        path: "weather-monthly-rainfall-summary",
        element: <Page><MonthlyRainfallSummary /></Page>,
        handle: {
          title: "Monthly Rainfall Summary",
        },
      },
      {
        path: "weather-monthly-average-rainfall",
        element: <Page><MonthlyAverageRainfall /></Page>,
        handle: {
          title: "Monthly Average Rainfall",
        },
      },
      {
        path: "weather-reports",
        element: <Page><WeatherReports /></Page>,
        handle: {
          title: "Weather Reports & Analytics",
        },
      },
      {
        path: "weather-forecast",
        element: <Page><WeatherForecast /></Page>,
        handle: {
          title: "Weather Forecast",
        },
      },
      {
        path: "weather-station-setup",
        element: <Page><WeatherStationSetup /></Page>,
        handle: {
          title: "Weather Station Setup",
        },
      },
      {
        path: "budget-settings",
        element: <Page><BudgetSettings /></Page>,
        handle: {
          title: "Budget Settings",
        },
      },
      {
        path: "budget-planning",
        element: <Page><AnnualBudgetList /></Page>,
        handle: {
          title: "Annual Budget Planning",
        },
      },
      {
        path: "budget-planning/form",
        element: <Page><AnnualBudgetPlanning /></Page>,
        handle: {
          title: "Annual Budget Planning",
        },
      },
      {
        path: "budget-entry",
        element: <Page><BudgetEntry /></Page>,
        handle: {
          title: "Budget Entry",
        },
      },
      {
        path: "budget-department",
        element: <Page><DepartmentBudget /></Page>,
        handle: {
          title: "Department Budget",
        },
      },
      {
        path: "budget-department/new",
        element: <Page><AddDepartmentBudget /></Page>,
        handle: {
          title: "Add Department Budget",
        },
      },
      {
        path: "budget-monthly-allocation",
        element: <Page><MonthlyAllocation /></Page>,
        handle: {
          title: "Monthly Allocation",
        },
      },
      {
        path: "budget-expenses",
        element: <Page><ExpenseEntry /></Page>,
        handle: {
          title: "Expense Entry",
        },
      },
      {
        path: "budget-revision",
        element: <Page><BudgetRevisionList /></Page>,
        handle: {
          title: "Budget Revision",
        },
      },
      {
        path: "budget-revision/form",
        element: <Page><BudgetRevision /></Page>,
        handle: {
          title: "Budget Revision",
        },
      },
      {
        path: "budget-transfer",
        element: <Page><BudgetTransferList /></Page>,
        handle: {
          title: "Budget Transfer",
        },
      },
      {
        path: "budget-transfer/form",
        element: <Page><BudgetTransfer /></Page>,
        handle: {
          title: "Budget Transfer",
        },
      },
      {
        path: "budget-dashboard",
        element: <Page><BudgetDashboard /></Page>,
        handle: {
          title: "Budget Dashboard",
        },
      },
      {
        path: "budget-vs-actual",
        element: <Page><BudgetVsActual /></Page>,
        handle: {
          title: "Budget vs Actual",
        },
      },
      {
        path: "budget-utilization",
        element: <Page><BudgetUtilization /></Page>,
        handle: {
          title: "Budget Utilization",
        },
      },
      {
        path: "budget-expense-forecast",
        element: <Page><ExpenseForecast /></Page>,
        handle: {
          title: "Expense Forecast",
        },
      },
      {
        path: "budget-approval",
        element: <Page><BudgetApproval /></Page>,
        handle: {
          title: "Budget Approval",
        },
      },

      // RP1-200: the Add New Document page is gone; the old address opens the Register's Add pop-up.
      {
        path: "documents-add-new",
        element: <Navigate to='/documents-register?add=1' replace />,
      },

      {
        path: "documents-dashboard",
        element: <Page><DocumentDashboard /></Page>,
        handle: {
          title: "Documents Management – Dashboard",
        },
      },

      {
        path: "documents-register",
        element: <Page><DocumentRegister /></Page>,
        handle: {
          title: "Document Register",
        },
      },

      {
        path: "master-data-season",
        element: <Page><Season /></Page>,
        handle: {
          title: "Season Setup",
        },
      },
      {
        path: "master-data-tea-grade",
        element: <Page><TeaGrade /></Page>,
        handle: {
          title: "Tea Grade",
        },
      },
      {
        path: "master-data-add-new-broker",
        element: <AddNewBroker></AddNewBroker>,
        handle: {
          title: "Add New Broker Setup",
        },
      },
      {
        path: "master-data-brokers-sale-position",
        element: <BrokerSalePositionSetup></BrokerSalePositionSetup>,
        handle: {
          title: "Broker Sale Position Setup",
        },
      },
      {
        path: "master-data-auction-centers",
        element: <AuctionCenters></AuctionCenters>,
        handle: {
          title: "Add New Auction Center",
        },
      },
      {
        path: "master-data-auction-schedule",
        element: <AuctionSchedule></AuctionSchedule>,
        handle: {
          title: "Add New Auction Schedule",
        },
      },
      {
        path: "master-data-tea-warehouse",
        element: <TeaWarehouse></TeaWarehouse>,
        handle: {
          title: "Add New Warehouse",
        },
      },
      {
        // RP1-209: Tea Type is a fixed list on Tea Grade now; the old page link goes there.
        path: "master-data-tea-type",
        element: <Navigate to='/master-data-tea-grade' replace />,
      },
      {
        path: "master-data-buyer-setup",
        element: <BuyerSetup></BuyerSetup>,
        handle: {
          title: "Buyer Setup",
        },
      },
      {
        path: "master-data-association",
        element: <Page><Association /></Page>,
        handle: {
          title: "Association Setup",
        },
      },
      {
        path: "master-data-regulatory-authority",
        element: <Page><RegulatoryAuthority /></Page>,
        handle: {
          title: "Regulatory Authority Setup",
        },
      },
      {
        path: "master-data-financial-year",
        element: <Page><FinancialYear /></Page>,
        handle: {
          title: "Financial Year",
        },
      },
      {
        path: "master-data-budget-head",
        element: <Page><BudgetHead /></Page>,
        handle: {
          title: "Budget Head",
        },
      },
      {
        path: "master-data-department",
        element: <Page><BudgetDepartment /></Page>,
        handle: {
          title: "Department",
        },
      },
      // User Administration
      {
        path: "user-management",
        element: <Page><UserManagement /></Page>,
        handle: {
          title: "User Management",
        },
      },
      // RP1-309
      {
        path: "login-history",
        element: <Page><LoginHistory /></Page>,
        handle: {
          title: "Login History",
        },
      },
    ],
  },
    ],
  },
  {
    path: "*",
    element: <Page><NotFound /></Page>,
    errorElement: <PageError />,
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
