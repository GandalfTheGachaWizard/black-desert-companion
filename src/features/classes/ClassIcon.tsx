import { cx } from "@/components/ui";
import { classIcon } from "@/services/garmoth/core";
import { imgSrc } from "@/services/http";

/** Class icon tinted gold with a CSS mask (Garmoth's icons are white SVGs). */
export function ClassIcon({ paId, size = 22, className }: { paId: number; size?: number; className?: string }) {
  const u = imgSrc(classIcon(paId));
  return (
    <span className={cx("inline-block shrink-0 bg-gold", className)}
      style={{ width: size, height: size, WebkitMaskImage: `url("${u}")`, maskImage: `url("${u}")`, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center" }} />
  );
}
