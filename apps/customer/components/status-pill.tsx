import { Badge } from '@urban-assist/ui';
import { bookingStatusLabel, bookingStatusTone } from '../lib/booking-status';
import { customerBookingStatusLabel } from '../lib/customer-display';

/* Customer-facing overrides only. "Unmatched" is queue jargon — accurate for
   admins, alarming on a customer's booking card. The shared vocabulary in
   @urban-assist/domain stays untouched so admin/provider keep the exact term. */
export function StatusPill({
  status,
  scheduledAt,
  className,
}: {
  status: string;
  scheduledAt?: string | Date;
  className?: string;
}) {
  return (
    <Badge tone={bookingStatusTone(status)} className={className}>
      {customerBookingStatusLabel(status, scheduledAt) ?? bookingStatusLabel(status)}
    </Badge>
  );
}
