import type { Language } from "@/types/database";
import { UI_COPY } from "@/lib/i18n/messages";

interface VegMarkProps {
  isVeg: boolean;
  lang: Language;
  showLabel?: boolean;
}

/**
 * Indian FSSAI-style dietary mark:
 * - Veg: green square with green circle
 * - Non-Veg: deep red square with filled triangle
 */
export function VegMark({ isVeg, lang, showLabel = false }: VegMarkProps) {
  const copy = UI_COPY[lang];
  const label = isVeg ? copy.veg : copy.nonVeg;

  return (
    <span
      className="inline-flex items-center gap-1.5"
      aria-label={label}
      title={label}
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border-2 bg-white shadow-sm ${
          isVeg ? "border-[#15803d]" : "border-[#b91c1c]"
        }`}
      >
        {isVeg ? (
          <span className="h-2.5 w-2.5 rounded-full bg-[#15803d]" />
        ) : (
          <span
            className="h-0 w-0 border-x-[5px] border-b-[9px] border-x-transparent border-b-[#b91c1c]"
            aria-hidden="true"
          />
        )}
      </span>
      {showLabel ? (
        <span
          className={`text-xs font-bold ${
            isVeg ? "text-[#15803d]" : "text-[#b91c1c]"
          }`}
        >
          {label}
        </span>
      ) : null}
    </span>
  );
}
