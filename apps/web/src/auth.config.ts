import type { NextAuthConfig } from "next-auth";

// Edge-safe config (no Prisma import) — used by middleware.
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: { strategy: "jwt" },
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = !!auth?.user;
      const isLoginPage = request.nextUrl.pathname.startsWith("/login");
      if (isLoginPage) return true;
      return isLoggedIn;
    },
    jwt({ token, user }) {
      if (user) {
        const u = user as {
          id?: string;
          role?: string;
          clientId?: string | null;
          mustChangePassword?: boolean;
        };
        token.id = u.id;
        token.role = u.role;
        token.clientId = u.clientId ?? null;
        token.mustChangePassword = u.mustChangePassword ?? false;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        const su = session.user as {
          id?: string;
          role?: string;
          clientId?: string | null;
          mustChangePassword?: boolean;
        };
        su.id = token.id as string;
        su.role = token.role as string;
        su.clientId = (token.clientId as string | null) ?? null;
        su.mustChangePassword = Boolean(token.mustChangePassword);
      }
      return session;
    },
  },
  providers: [], // filled in auth.ts (server-only)
} satisfies NextAuthConfig;
