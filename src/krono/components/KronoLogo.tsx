import iceOptionLogo from '@/assets/art/iceoption-logo-v2.png.asset.json';

export function KronoLogo() {
  return (
    <span className="inline-flex items-center select-none">
      <img
        src={iceOptionLogo.url}
        alt="IceOption"
        width={1458}
        height={240}
        className="h-8 w-auto shrink-0 drop-shadow-[0_0_10px_rgba(56,189,248,0.28)]"
        onError={(event) => {
          event.currentTarget.onerror = null;
          event.currentTarget.src = '/brand/iceoption-logo.svg';
        }}
      />
    </span>
  );
}
