"use client";

import { usePathname, useSearchParams } from "next/navigation";
import DashboardLayout from "./DashboardLayout";
import React, { useEffect, useState, Suspense } from "react";
import { FirstUser, useAuthStore, useUIStore, type User } from "@/lib/store";

function NavigationEvents() {
 const pathname = usePathname();
 const searchParams = useSearchParams();
 const setPendingPath = useUIStore((state) => state.setPendingPath);

 useEffect(() => {
 setPendingPath(null);
 }, [pathname, searchParams, setPendingPath]);

 return null;
}

export default function ClientLayout({ children, firstUser }: { children: React.ReactNode; firstUser: User | null }) {
 // Before the first paint in the browser, so the menu the server sent stays on screen. DashboardLayout asks the server who it really is.
 useState(() => {
 if (typeof window !== 'undefined' && firstUser && localStorage.getItem('token') && !useAuthStore.getState().user) useAuthStore.setState({ user: firstUser });
 });
 const pathname = usePathname();
 const pendingPath = useUIStore((state) => state.pendingPath);
 const setPendingPath = useUIStore((state) => state.setPendingPath);
 const [failed, setFailed] = useState(false);

 // Any link to another page, in the menu or inside a page: Next.js has taken the click (default prevented) and fetches that page.
 useEffect(() => {
 const onClick = (e: MouseEvent) => {
 const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
 if (!a || !e.defaultPrevented || a.target === '_blank' || a.origin !== window.location.origin) return;
 setPendingPath(a.pathname === window.location.pathname ? null : a.pathname + a.search);
 };
 const onBack = () => setPendingPath(null);
 window.addEventListener('click', onClick);
 window.addEventListener('popstate', onBack);
 return () => { window.removeEventListener('click', onClick); window.removeEventListener('popstate', onBack); };
 }, [setPendingPath]);

 // A page that never arrives must not leave the loading screen on: the earlier page comes back with a message.
 useEffect(() => {
 if (!pendingPath) return;
 setFailed(false);
 // Long enough for a first-time page compile in dev (observed up to ~20 s).
 const timer = setTimeout(() => { setPendingPath(null); setFailed(true); }, 30000);
 return () => clearTimeout(timer);
 }, [pendingPath, setPendingPath]);

 // The login page and the base redirecting page have no layout, and no data: nobody is signed in yet
 if (pathname === '/login' || pathname === '/') {
 return <>{children}</>;
 }

 return (
 <FirstUser.Provider value={firstUser}>
 <Suspense fallback={null}>
 <NavigationEvents />
 </Suspense>
 {pendingPath && (
 <div className="fixed top-0 left-0 right-0 h-1 z-[100] bg-dark-secondary overflow-hidden">
 <div className="h-full w-1/3 bg-emerald-500 transition-all duration-300 animate-[pulse_1s_ease-in-out_infinite] rounded-r-full" />
 </div>
 )}
 {failed && (
 <div role="alert" data-testid="nav-failed" className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded px-4 py-2 text-sm" style={{ background: '#b45309', color: '#fff' }}>
 The page did not open. Check the connection and try again.
 <button type="button" onClick={() => setFailed(false)} className="underline">Close</button>
 </div>
 )}
 <DashboardLayout needsData={pathname !== '/dashboard'}>{children}</DashboardLayout>
 </FirstUser.Provider>
 );
}
