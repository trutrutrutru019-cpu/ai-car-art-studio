import iceOptionLogo from '@/assets/art/iceoption-logo.png.asset.json';

export function KronoLogo() {
  return (
    <span className="inline-flex items-center select-none">
      <img
        src={iceOptionLogo.url}
        alt="IceOption"
        width={1061}
        height={240}
        className="h-8 w-auto shrink-0 drop-shadow-[0_0_10px_rgba(56,189,248,0.28)]"
      />
    </span>
  );
}
