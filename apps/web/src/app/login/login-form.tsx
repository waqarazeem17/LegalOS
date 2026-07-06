"use client";

import { useFormStatus } from "react-dom";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="group relative w-full overflow-hidden rounded-2xl bg-azure-500 py-3.5 text-[15px] font-extrabold text-white shadow-[0_14px_30px_-10px_var(--color-azure-500)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-azure-600 hover:shadow-[0_18px_36px_-10px_var(--color-azure-500)] active:translate-y-0 active:scale-[0.985] disabled:cursor-wait disabled:opacity-80"
    >
      <span
        className={`flex items-center justify-center gap-2 transition-transform duration-300 ${
          pending ? "translate-y-0" : ""
        }`}
      >
        {pending ? (
          <>
            <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            Signing in…
          </>
        ) : (
          <>
            Sign in
            <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </>
        )}
      </span>
    </button>
  );
}

// Floating label driven purely by CSS (:placeholder-shown / :autofill), so it
// also rises when the browser autofills credentials — JS state can't see that.
function FloatingInput({
  name,
  type,
  label,
  autoComplete,
}: {
  name: string;
  type: string;
  label: string;
  autoComplete?: string;
}) {
  return (
    <div className="relative">
      <input
        name={name}
        type={type}
        required
        placeholder=" "
        autoComplete={autoComplete}
        className="peer w-full rounded-2xl border-2 border-slate-100 bg-slate-50/60 px-4 pb-2.5 pt-6 text-[15px] font-bold text-navy-900 outline-none transition-all duration-300 focus:border-azure-500 focus:bg-white focus:shadow-[0_0_0_5px_var(--color-azure-100)]"
      />
      <label
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-extrabold text-mute-400 transition-all duration-200 ease-out peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:tracking-wide peer-focus:text-azure-600 peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:tracking-wide peer-autofill:top-2 peer-autofill:translate-y-0 peer-autofill:text-[11px] peer-autofill:tracking-wide"
      >
        {label}
      </label>
    </div>
  );
}

export function LoginForm({
  action,
  error,
}: {
  action: (formData: FormData) => Promise<void>;
  error?: string;
}) {
  return (
    <form action={action} className={`space-y-4 ${error ? "anim-shake" : ""}`}>
      {error && (
        <p className="anim-fade-up flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-500">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[11px] text-white">!</span>
          Invalid email or password — try again.
        </p>
      )}
      <FloatingInput name="email" type="email" label="Email address" autoComplete="email" />
      <FloatingInput name="password" type="password" label="Password" autoComplete="current-password" />
      <div className="pt-1">
        <SubmitButton />
      </div>
    </form>
  );
}
