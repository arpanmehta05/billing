/** Mark + wordmark. logo.svg lives in public/ so index.html favicon and this share one file.
 *  compact: mark only (sidebar rail). size 0: wordmark only (topbar). */
export default function Logo({ size = 34, compact = false }: { size?: number; compact?: boolean }) {
  return (
    <div className="logo">
      {size > 0 && <img src={`${import.meta.env.BASE_URL}logo.svg`} width={size} height={size} alt="BillSarthi" />}
      {!compact && <span className="logo-text">Bill<b>Sarthi</b></span>}
    </div>
  );
}
