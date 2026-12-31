"use client";

import { ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { useAuthStore, useUIStore } from "@/lib/store";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import PageTitleBar from "./PageTitleBar";
import dynamic from "next/dynamic";
import DataServerGate, { PageLoading } from "@/components/DataServerGate";

// Its code comes after the page.
const DashboardTour = dynamic(() => import("@/components/DashboardTour"), { ssr: false });

export default function DashboardLayout({ children, needsData }: { children: ReactNode; needsData: boolean }) {
    const router = useRouter();
    const { user, token, setAuth, logout } = useAuthStore();
    // After a click on a link the old page is hidden (not removed: it comes back if the new one cannot be opened).
    const leaving = useUIStore((s) => !!s.pendingPath);
    const main = useRef<HTMLElement>(null);
    useLayoutEffect(() => { if (leaving) main.current?.scrollTo(0, 0); }, [leaving]);
    useEffect(() => { try { const v = localStorage.getItem("sidebarRail"); if (v !== null) useUIStore.setState({ sidebarRail: v === "1" }); } catch { /* ignore */ } }, []);

    useEffect(() => {
        const storedToken = localStorage.getItem("token");
        if (!token && !storedToken) {
            router.push("/login");
            return;
        }

        // After a page refresh the user is unknown, or only remembered from the last sign-in: ask the server.
        if (storedToken && !token) {
            let attempts = 0;
            const hydrateSession = async () => {
                try {
                    const { authAPI } = await import("@/lib/api");
                    const response = await authAPI.getProfile();
                    setAuth(response.data, storedToken);
                } catch (error) {
                    console.error("Failed to re-hydrate user session:", error);
                    const status = (error as { response?: { status?: number } })?.response?.status;
                    if (status === 401 || status === 403 || status === 404) {
                        // The server says this login is not valid any more.
                        localStorage.removeItem("token");
                        logout();
                        router.push("/login");
                    } else if (localStorage.getItem("token") === storedToken) {
                        // Temporary problem (server busy, network): keep the session and retry. Nothing is shown without the user.
                        setTimeout(hydrateSession, Math.min(10000, 2000 * ++attempts));
                    }
                }
            };
            hydrateSession();
        }
    }, [token, user, setAuth, logout, router]);

    // The menu depends on the user: until it is known nothing shows, not another department's menu.
    if (!user) return <div className="p-4"><DataServerGate><PageLoading /></DataServerGate></div>;

    return (
        <div className="erp-shell flex flex-col h-screen bg-dark-primary">
            <Topbar />
            <div className="flex flex-1 min-h-0 overflow-clip">
                <Sidebar />
                <div className="flex-1 flex flex-col overflow-clip min-w-0 min-h-0">
                    <PageTitleBar />
                    {leaving && <div className="flex-1 min-h-0 overflow-hidden p-4"><PageLoading /></div>}
                    <main ref={main} className="flex-1 overflow-auto p-4" style={leaving ? { display: "none" } : undefined}>
                        <DataServerGate needsData={needsData}>{children}</DataServerGate>
                    </main>
                </div>
            </div>
            <DashboardTour showStartButton={true} />
        </div>
    );
}
