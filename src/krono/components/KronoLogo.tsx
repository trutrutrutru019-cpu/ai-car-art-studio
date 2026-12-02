import logoMark from '@/assets/art/logo-mark.png.asset.json';

export function KronoLogo() {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <img src={logoMark.url} alt="" width={26} height={26} className="h-[26px] w-[26px] shrink-0 drop-shadow-[0_0_8px_rgba(56,189,248,0.45)]" />
      <span className="font-mono text-sm font-bold tracking-[0.14em] text-white">
        ICE<span className="text-[#38BDF8]">OPTION</span>
      </span>
    </span>
  );
}
