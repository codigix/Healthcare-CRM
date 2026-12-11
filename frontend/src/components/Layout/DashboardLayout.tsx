"use client";

import { ReactNode, useEffect } from "react";
import { useAuthStore, useUIStore } from "@/lib/store";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import PageTitleBar from "./PageTitleBar";
import DashboardTour from "@/components/DashboardTour";
import { LOCAL_TOKEN_PREFIX, localUserFromToken } from "@/data/localAuth";

export default function DashboardLayout({ children }: { children: ReactNode }) {
    const router = useRouter();
    const { user, token, setAuth, logout } = useAuthStore();
    useEffect(() => { try { const v = localStorage.getItem("sidebarRail"); if (v !== null) useUIStore.setState({ sidebarRail: v === "1" }); } catch { /* ignore */ } }, []);

    useEffect(() => {
        const storedToken = localStorage.getItem("token");
        if (!token && !storedToken) {
            router.push("/login");
            return;
        }

        // A staff login created in Hospital Administration lives in the browser data: rebuild the user from it, no server call.
        if (storedToken && !user && storedToken.startsWith(LOCAL_TOKEN_PREFIX)) {
            const local = localUserFromToken(storedToken);
            if (local) setAuth(local, storedToken);
            else { localStorage.removeItem("token"); logout(); router.push("/login"); }
            return;
        }

        // Hydrate user session if token exists but user profile is null (e.g., on page refresh)
        if (storedToken && !user) {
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
                    } else if (++attempts < 3) {
                        // Temporary problem (server busy, network): keep the session and retry.
                        setTimeout(hydrateSession, 2000 * attempts);
                    }
                }
            };
            hydrateSession();
        }
    }, [token, user, setAuth, logout, router]);

    if (
        !token &&
        typeof window !== "undefined" &&
        !localStorage.getItem("token")
    ) {
        return null;
    }

    return (
        <div className="erp-shell flex flex-col h-screen bg-dark-primary">
            <Topbar />
            <div className="flex flex-1 min-h-0 overflow-clip">
                <Sidebar />
                <div className="flex-1 flex flex-col overflow-clip min-w-0 min-h-0">
                    <PageTitleBar />
                    <main className="flex-1 overflow-auto p-4">{children}</main>
                </div>
            </div>
            <DashboardTour showStartButton={true} />
        </div>
    );
}
