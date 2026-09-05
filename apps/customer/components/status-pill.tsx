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
  const override = customerBookingStatusLabel(status, scheduledAt);
  // "Finding a professional" is reassurance, so it must not wear the danger
  // tone the shared vocabulary gives `unmatched`. "Not matched" (past slot)
  // keeps the alarm colour — that one does need attention.
  const tone = override === 'Finding a professional' ? 'accent' : bookingStatusTone(status);
  return (
    <Badge tone={tone} className={className}>
      {override ?? bookingStatusLabel(status)}
    </Badge>
  );
}
