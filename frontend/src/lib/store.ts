import { createContext, useContext, useMemo } from 'react';
import { create, useStore } from 'zustand';

export interface User {
 id: string;
 name: string;
 email: string;
 role: string;
 department?: string;
 doctorId?: string;
 avatar?: string;
}

interface AuthStore {
 user: User | null;
 token: string | null;
 isAuthenticated: boolean;
 setUser: (user: User) => void;
 setToken: (token: string) => void;
 setAuth: (user: User, token: string) => void;
 logout: () => void;
}

const resolveUserDepartment = (user: User | null): User | null => {
 if (!user) return null;
 if (!user.department) {
 const email = user.email.toLowerCase();
 const name = user.name.toLowerCase();
 
 if (user.role === 'admin') {
 user.department = 'Admin';
 } else if (user.role === 'doctor') {
 user.department = 'Doctor';
 } else if (email.includes('inventory') || name.includes('inventory')) {
 user.department = 'Inventory';
 } else if (email.includes('lab') || name.includes('lab') || email.includes('laboratory') || name.includes('laboratory')) {
 user.department = 'Laboratory';
 } else if (email.includes('reception') || name.includes('reception')) {
 user.department = 'Receptionist';
 } else {
 user.department = 'Admin';
 }
 }
 return user;
};

const auth = create<AuthStore>((set) => ({
 user: null,
 token: null,
 isAuthenticated: false,
 setUser: (user) => set({ user: resolveUserDepartment(user) }),
 setToken: (token) => set({ token }),
 setAuth: (user, token) => set({ user: resolveUserDepartment(user), token, isAuthenticated: true }),
 logout: () => set({ user: null, token: null, isAuthenticated: false }),
}));

/**
 * The signed-in user is remembered in a cookie, so after a refresh the server can send the page with the right menu at once
 * (src/app/layout.tsx). It is used for the menu only: what a user may see or change is decided by the login token on the backend.
 */
export const USER_COOKIE = 'medixpro_user';
if (typeof document !== 'undefined') {
  auth.subscribe(({ user }, before) => {
    if (user === before.user) return;
    const { id, name, email, role, department, doctorId } = user ?? ({} as User);
    document.cookie = user
      ? `${USER_COOKIE}=${encodeURIComponent(JSON.stringify({ id, name, email, role, department, doctorId }))}; path=/; max-age=604800; samesite=lax`
      : `${USER_COOKIE}=; path=/; max-age=0`;
  });
}

/** The user from the cookie of this page request. The store itself is shared by all requests on the server, so it must stay empty there. */
export const FirstUser = createContext<User | null>(null);
function useAuth(): AuthStore;
function useAuth<T>(selector: (s: AuthStore) => T): T;
function useAuth(selector: (s: AuthStore) => unknown = (s) => s) {
  const user = useContext(FirstUser);
  const api = useMemo(() => { const first = { ...auth.getInitialState(), user }; return { ...auth, getInitialState: () => first }; }, [user]);
  return useStore(api, selector);
}
export const useAuthStore = Object.assign(useAuth, auth);

interface UIStore {
 sidebarOpen: boolean;
 sidebarRail: boolean;
 /** The address of a clicked link until its page is shown. */
 pendingPath: string | null;
 /** The page whose own data could not be loaded, and why (src/lib/api.ts). */
 loadError: { path: string; message: string } | null;
 setSidebarOpen: (open: boolean) => void;
 setSidebarRail: (rail: boolean) => void;
 setPendingPath: (path: string | null) => void;
}

export const useUIStore = create<UIStore>((set) => ({
 sidebarOpen: true,
 sidebarRail: true,
 pendingPath: null,
 loadError: null,
 setSidebarOpen: (open) => set({ sidebarOpen: open }),
 setSidebarRail: (rail) => { try { localStorage.setItem('sidebarRail', rail ? '1' : '0'); } catch { /* storage unavailable */ } set({ sidebarRail: rail }); },
 setPendingPath: (path) => set({ pendingPath: path }),
}));
