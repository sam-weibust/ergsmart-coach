import { cn } from "@/lib/utils";

interface DeviceFrameProps {
  /** Image path under public/, e.g. "/landing/coach-today.png". */
  src: string;
  alt: string;
  className?: string;
}

/**
 * A plain, thin phone frame around a real app screenshot. No chrome, no
 * notch art: a hairline border and rounded corners so the capture reads as a
 * phone screen without pretending to be hardware.
 */
const DeviceFrame = ({ src, alt, className }: DeviceFrameProps) => (
  <div
    className={cn(
      "mx-auto w-full max-w-[300px] rounded-[28px] border border-border-strong bg-surface-1 p-2",
      className,
    )}
  >
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className="block h-auto w-full rounded-[20px] border border-border"
    />
  </div>
);

export default DeviceFrame;
