import { CircleHelp, Monitor, Smartphone, Tablet } from "lucide-react";
import { deviceName } from "../../lib/loginHistory";

const ICONS = { DESKTOP: Monitor, MOBILE: Smartphone, TABLET: Tablet };

// The device of a login: icon, what it is, and its type (Desktop / Mobile / Tablet / Other).
export default function DeviceCell({ row }) {
  const Icon = ICONS[row.deviceType] ?? CircleHelp;
  return (
    <div className='inline-flex items-center gap-2 text-left' title={row.userAgent ?? undefined}>
      <Icon className='h-4 w-4 shrink-0 text-emerald-700' />
      <div className='leading-tight'>
        <p className='font-semibold text-slate-800'>{deviceName(row)}</p>
        <p className='text-xs text-slate-500'>{row.deviceTypeLabel ?? "-"}</p>
      </div>
    </div>
  );
}
