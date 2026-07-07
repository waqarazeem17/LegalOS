import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { changeOwnPassword } from "@/lib/account-actions";
import { Field, SubmitButton, inputCls } from "@/components/ui";

export default async function ChangePasswordPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { error } = await props.searchParams;
  const forced = Boolean((session.user as { mustChangePassword?: boolean }).mustChangePassword);

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-900 px-4">
      <div className="anim-scale-in w-full max-w-md rounded-[28px] bg-white p-9 shadow-panel">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-azure-500 to-azure-700 text-2xl shadow-lift">
          🔑
        </div>
        <h1 className="text-center text-[24px] font-black tracking-tight text-navy-900">
          {forced ? "Set a new password" : "Change your password"}
        </h1>
        <p className="mt-1.5 text-center text-[14px] font-semibold text-mute-400">
          {forced
            ? "For your security, choose a new password before continuing."
            : "Update the password you use to sign in."}
        </p>

        <form action={changeOwnPassword} className="mt-7 space-y-4">
          {error && (
            <p className="anim-fade-up flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-500">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[11px] text-white">!</span>
              {error}
            </p>
          )}
          <Field label="Current password">
            <input name="currentPassword" type="password" required className={inputCls} />
          </Field>
          <Field label="New password">
            <input name="newPassword" type="password" required minLength={8} className={inputCls} />
          </Field>
          <Field label="Confirm new password">
            <input name="confirmPassword" type="password" required minLength={8} className={inputCls} />
          </Field>
          <SubmitButton>Save password</SubmitButton>
        </form>
      </div>
    </main>
  );
}
