import { StarIcon } from "@/components/icons";

export function Stars({
  value,
  size = 16,
  showValue = false,
}: {
  value: number | null;
  size?: number;
  showValue?: boolean;
}) {
  const rounded = value === null ? 0 : Math.round(value);

  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-flex items-center gap-0.5 text-star">
        {[1, 2, 3, 4, 5].map((star) => (
          <StarIcon key={star} filled={star <= rounded} size={size} />
        ))}
      </span>
      {showValue && (
        <span className="text-sm font-bold text-cocoa-700">
          {value === null ? "—" : value.toFixed(1)}
        </span>
      )}
    </span>
  );
}
