import { PageHeader } from "@/components/ui";

export function ComingSoon({
  title,
  description,
  icon = "✨",
}: {
  title: string;
  description: string;
  icon?: string;
}) {
  return (
    <>
      <PageHeader title={title} />
      <div className="anim-scale-in mx-auto mt-16 max-w-md text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[26px] bg-azure-50 text-4xl shadow-sm">
          {icon}
        </div>
        <h2 className="mt-6 text-[22px] font-extrabold tracking-tight text-navy-900">
          Coming soon
        </h2>
        <p className="mt-2 text-[15px] font-semibold leading-relaxed text-mute-400">
          {description}
        </p>
        <div className="mx-auto mt-8 h-1.5 w-40 overflow-hidden rounded-full bg-slate-100">
          <div className="anim-fill h-full w-2/3 rounded-full bg-azure-500" />
        </div>
        <p className="mt-2 text-[12px] font-bold text-mute-300">In development</p>
      </div>
    </>
  );
}
