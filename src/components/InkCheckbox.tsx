import { memo } from "react";

interface InkCheckboxProps {
  checked: boolean;
  label: string;
  onChange: () => void;
}

/**
 * Signature detail: a tactile, hand-drawn SVG ink checkmark stroke that draws
 * across the rounded checkbox over 140ms ease-out (respecting reduced motion).
 */
export const InkCheckbox = memo(function InkCheckbox({
  checked,
  label,
  onChange,
}: InkCheckboxProps) {
  return (
    <label className="ink-checkbox-wrap">
      <input
        type="checkbox"
        className="ink-checkbox-input"
        checked={checked}
        onChange={onChange}
        aria-label={label}
      />
      <span className="ink-checkbox-box" aria-hidden="true">
        <svg className="ink-checkbox-svg" viewBox="0 0 16 16" fill="none">
          <path
            className="ink-checkbox-path"
            d="M2.8 8.3C4.4 9.9 5.5 11.1 6.4 12.1C8.4 8.7 10.8 5.9 13.5 3.4"
          />
        </svg>
      </span>
    </label>
  );
});
