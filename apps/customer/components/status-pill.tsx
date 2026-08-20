import { Badge } from '@urban-assist/ui';
import { bookingStatusLabel, bookingStatusTone } from '../lib/booking-status';

/* Customer-facing overrides only. "Unmatched" is queue jargon — accurate for
   admins, alarming on a customer's booking card. The shared vocabulary in
   @urban-assist/domain stays untouched so admin/provider keep the exact term. */
const CUSTOMER_LABELS: Record<string, string> = {
  unmatched: 'Finding your pro',
};

export function StatusPill({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <Badge tone={bookingStatusTone(status)} className={className}>
      {CUSTOMER_LABELS[status] ?? bookingStatusLabel(status)}
    </Badge>
  );
}
