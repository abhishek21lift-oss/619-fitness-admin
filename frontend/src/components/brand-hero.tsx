export function BrandHero({
  title,
  brand = false
}: {
  title?: string;
  brand?: boolean;
}) {
  return (
    <section className="brand-hero print:hidden">
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-5 text-center md:gap-x-4 md:px-7 md:py-6">
        {brand ? (
          <>
            <span className="text-[36px] font-bold leading-none tracking-[-0.03em] text-white md:text-[44px]">
              619
            </span>
            <span className="whitespace-nowrap text-[36px] font-bold uppercase leading-none tracking-[-0.03em] text-white md:text-[44px]">
              Fitness Studio
            </span>
          </>
        ) : (
          <span className="text-[30px] font-bold uppercase leading-none tracking-[-0.03em] text-white md:text-[40px]">
            {title}
          </span>
        )}
      </div>
    </section>
  );
}
