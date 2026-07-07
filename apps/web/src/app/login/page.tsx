import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { auth, signIn } from "@/auth";
import { LoginForm } from "./login-form";
import { LoginVideo } from "./login-video";

const FIRM_NAME = process.env.FIRM_NAME || "LegalOS";

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string; callbackUrl?: string; passwordChanged?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/");
  const { error, passwordChanged } = await props.searchParams;

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        email: formData.get("email"),
        password: formData.get("password"),
        redirectTo: "/",
      });
    } catch (e) {
      if (e instanceof AuthError) {
        redirect("/login?error=invalid");
      }
      throw e; // NEXT_REDIRECT etc.
    }
  }

  return (
    <main className="flex min-h-screen bg-ink-900">
      {/* ══ video panel ══ */}
      <section className="relative hidden overflow-hidden lg:flex lg:w-[56%]">
        <LoginVideo />
        {/* legibility overlays */}
        <div className="absolute inset-0 bg-ink-950/40" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/85 via-ink-950/15 to-ink-950/55" />

        <div className="relative z-10 flex w-full flex-col justify-between p-14">
          {/* brand */}
          <div className="anim-fade-up flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-azure-500 to-azure-700 text-xl shadow-lift">
              ⚖️
            </div>
            <div>
              <div className="text-[17px] font-black tracking-tight text-white">LegalOS</div>
              <div className="text-[12px] font-bold tracking-wide text-mute-400">
                Practice Management Platform
              </div>
            </div>
          </div>

          {/* statement */}
          <div className="max-w-lg">
            <h1 className="anim-fade-up d-2 text-[40px] font-black leading-[1.12] tracking-tight text-white">
              Every case. Every hearing.
              <br />
              Every deadline. <span className="text-azure-500">Under control.</span>
            </h1>
            <p className="anim-fade-up d-3 mt-5 max-w-md text-[15.5px] font-semibold leading-relaxed text-mute-300">
              The secure workspace for {FIRM_NAME} — case files, court calendar,
              team assignments and client records in one place.
            </p>
          </div>

          {/* trust line */}
          <div className="anim-fade-up d-5 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-white/10 pt-6">
            {[
              ["🔒", "Private, per-firm deployment"],
              ["🛡", "Encrypted in transit & at rest"],
              ["📋", "Full audit trail"],
            ].map(([icon, label]) => (
              <span key={label} className="flex items-center gap-2 text-[13px] font-bold text-mute-300">
                <span className="text-[15px]">{icon}</span>
                {label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ══ form panel ══ */}
      <section className="flex flex-1 items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-[400px]">
          {/* mobile-only brand (video panel hidden) */}
          <div className="anim-fade-up mb-10 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-azure-500 to-azure-700 text-lg shadow-lift">
              ⚖️
            </div>
            <div>
              <div className="text-[16px] font-black tracking-tight text-navy-900">LegalOS</div>
              <div className="text-[11.5px] font-bold text-mute-400">Practice Management Platform</div>
            </div>
          </div>

          <div className="anim-fade-up d-1">
            <div className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-azure-600">
              {FIRM_NAME}
            </div>
            <h2 className="mt-2 text-[30px] font-black tracking-tight text-navy-900">Sign in</h2>
            <p className="mt-1.5 text-[15px] font-semibold text-mute-400">
              Use your firm credentials to access the workspace.
            </p>
          </div>

          {passwordChanged && (
            <p className="anim-fade-up mt-6 flex items-center gap-2 rounded-2xl bg-mint-100 px-4 py-3 text-sm font-bold text-mint-600">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-mint-500 text-[11px] text-white">✓</span>
              Password updated — sign in with your new password.
            </p>
          )}

          <div className="anim-fade-up d-3 mt-9">
            <LoginForm action={login} error={error} />
          </div>

          <div className="anim-fade-up d-5 mt-7 rounded-2xl bg-slate-50 px-5 py-4">
            <p className="text-[13px] font-bold leading-relaxed text-mute-500">
              Trouble signing in? Accounts are provisioned by your firm
              administrator — contact them to reset your password or request
              access.
            </p>
          </div>

          <div className="anim-fade-up d-6 mt-10 flex items-center justify-between border-t border-slate-100 pt-5 text-[12px] font-bold text-mute-300">
            <span>© {new Date().getFullYear()} LegalOS</span>
            <span>Authorized users only</span>
          </div>
        </div>
      </section>
    </main>
  );
}
