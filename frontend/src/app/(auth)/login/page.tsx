"use client";

import { localStaffLogin, resetStaffPassword } from "@/data/localAuth";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { authAPI, API_URL } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import {
    ShieldAlert,
    Shield,
    ConciergeBell,
    Stethoscope,
    HeartPulse,
    FlaskConical,
    Pill,
    Scissors,
    Package,
    Wallet,
    Users,
    Mail,
    Lock,
    User,
    Eye,
    EyeOff,
    PlusCircle,
    LogIn,
    ArrowRight,
    CheckCircle2,
    AlertCircle
} from "lucide-react";

const DEPARTMENTS = [
    { id: 'Super Admin', label: 'Super Admin', icon: ShieldAlert, desc: 'Root access & controls', role: 'superadmin', color: 'border-red-500/30 hover:border-red-500 text-red-400 bg-red-500/5 hover:bg-red-500/10' },
    { id: 'Administration', label: 'Administration', icon: Shield, desc: 'Central system controls', role: 'admin', color: 'border-blue-500/30 hover:border-blue-500 text-blue-400 bg-blue-500/5 hover:bg-blue-500/10' },
    { id: 'Reception', label: 'Reception & Front Office', icon: ConciergeBell, desc: 'Front desk & bookings', role: 'receptionist', color: 'border-pink-500/30 hover:border-pink-500 text-pink-400 bg-pink-500/5 hover:bg-pink-500/10' },
    { id: 'Clinical', label: 'Doctor', icon: Stethoscope, desc: 'Consultations & clinical care', role: 'doctor', color: 'border-emerald-500/30 hover:border-emerald-500 text-emerald-400 bg-emerald-500/5 hover:bg-emerald-500/10' },
    { id: 'Nursing', label: 'Nursing & Patient Care', icon: HeartPulse, desc: 'Ward & patient management', role: 'nurse', color: 'border-rose-500/30 hover:border-rose-500 text-rose-400 bg-rose-500/5 hover:bg-rose-500/10' },
    { id: 'Diagnostics', label: 'Diagnostics', icon: FlaskConical, desc: 'Testing & laboratory', role: 'laboratory', color: 'border-purple-500/30 hover:border-purple-500 text-purple-400 bg-purple-500/5 hover:bg-purple-500/10' },
    { id: 'OT & Critical Care', label: 'OT (Operation Theatre)', icon: Scissors, desc: 'Surgery checklist, start & complete', role: 'ot', color: 'border-orange-500/30 hover:border-orange-500 text-orange-400 bg-orange-500/5 hover:bg-orange-500/10' },
    { id: 'Pharmacy', label: 'Pharmacy', icon: Pill, desc: 'Medications & prescriptions', role: 'pharmacy', color: 'border-teal-500/30 hover:border-teal-500 text-teal-400 bg-teal-500/5 hover:bg-teal-500/10' },
    { id: 'Inventory', label: 'Inventory & Procurement', icon: Package, desc: 'Stocks & clinical supplies', role: 'inventory', color: 'border-amber-500/30 hover:border-amber-500 text-amber-400 bg-amber-500/5 hover:bg-amber-500/10' },
    { id: 'Finance', label: 'Finance & Accounts', icon: Wallet, desc: 'Billing & accounting', role: 'finance', color: 'border-green-500/30 hover:border-green-500 text-green-400 bg-green-500/5 hover:bg-green-500/10' },
    { id: 'HR', label: 'Human Resources', icon: Users, desc: 'Staff management', role: 'hr', color: 'border-indigo-500/30 hover:border-indigo-500 text-indigo-400 bg-indigo-500/5 hover:bg-indigo-500/10' },
];

/** Accent colour of each department's tile (demo logins and registration). */
const ACCENT: Record<string, string> = {
    superadmin: '#d64545', admin: '#0d59a0', receptionist: '#d6458f', doctor: '#1f9d63', nurse: '#e0536b', laboratory: '#7b4fd1', ot: '#df8a16', pharmacy: '#1796a8',
    inventory: '#c98a00', finance: '#2e9e4f', hr: '#4f5bd1', records: '#1796c8', crm: '#b142c8', facilities: '#7a746b', it: '#2b8fd6', executive: '#6b4fd1',
};
// Quick-login buttons shown first, in this order; every other department follows in its usual order.
const QUICK_LOGIN_FIRST = ['admin', 'superadmin', 'receptionist', 'doctor', 'nurse'];
const quickOrder = (role: string) => {
    const i = QUICK_LOGIN_FIRST.indexOf(String(role || '').toLowerCase());
    return i === -1 ? QUICK_LOGIN_FIRST.length : i;
};

export default function LoginPage() {
    const [isRegister, setIsRegister] = useState(false);
    const [forgot, setForgot] = useState(false); const [fpEmail, setFpEmail] = useState(""); const [fpPw, setFpPw] = useState(""); const [fpPw2, setFpPw2] = useState("");

    // Login State
    const [loginEmail, setLoginEmail] = useState("");
    const [loginPassword, setLoginPassword] = useState("");

    // Register State
    const [regName, setRegName] = useState("");
    const [regEmail, setRegEmail] = useState("");
    const [regPassword, setRegPassword] = useState("");
    const [regConfirmPassword, setRegConfirmPassword] = useState("");
    const [selectedDept, setSelectedDept] = useState("Clinical");

    // General State
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [loading, setLoading] = useState(false);
    const [dummyUsers, setDummyUsers] = useState<any[]>([]);
    const [dummyLoaded, setDummyLoaded] = useState(false);
    const [dummyFailed, setDummyFailed] = useState(false);

    useEffect(() => {
        const fetchDummyLogins = async () => {
            try {
                const response = await authAPI.getDummyLogins();
                setDummyUsers(response.data);
            } catch (err) {
                console.error("Failed to fetch dummy logins", err);
                setDummyFailed(true);
            } finally {
                setDummyLoaded(true);
            }
        };
        fetchDummyLogins();
    }, []);

    const router = useRouter();
    const { setAuth } = useAuthStore();

    const executeLogin = async (emailToUse: string, passwordToUse: string) => {
        setLoading(true);
        setError("");
        setSuccess("");

        // Doctors and nurses created in Hospital Administration sign in with the login set there (browser data, no server).
        const local = localStaffLogin(emailToUse, passwordToUse);
        if (local.ok) {
            localStorage.setItem("token", local.token);
            setAuth(local.user, local.token);
            setSuccess("Logged in successfully! Redirecting...");
            setTimeout(() => router.push("/dashboard"), 800);
            setLoading(false);
            return;
        }
        const reason = (local as { reason?: string }).reason;
        if (reason !== 'no-account') {
            setError(reason === 'wrong-password' ? "Invalid credentials. Please try again." : reason === 'disabled' ? "This login has been switched off. Ask the administrator." : "This staff member is marked Inactive. Ask the administrator.");
            setLoading(false);
            return;
        }

        try {
            const response = await authAPI.login(emailToUse, passwordToUse);
            const { token, user } = response.data;

            localStorage.setItem("token", token);
            setAuth(user, token);
            setSuccess("Logged in successfully! Redirecting...");
            setTimeout(() => {
                router.push("/dashboard");
            }, 1000);
        } catch (err: any) {
            if (!err.response) {
                setError(`Unable to connect to the backend server (${API_URL}). Please verify that your backend server is running and accessible.`);
            } else {
                setError(err.response?.data?.error || "Invalid credentials. Please try again.");
            }
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        await executeLogin(loginEmail, loginPassword);
    };

    const handleForgot = (e: React.FormEvent) => {
        e.preventDefault(); setError(""); setSuccess("");
        if (fpPw !== fpPw2) { setError("The two passwords do not match."); return; }
        try { resetStaffPassword(fpEmail, fpPw); setSuccess("Password changed. Sign in with the new password."); setLoginEmail(fpEmail); setLoginPassword(""); setForgot(false); setFpPw(""); setFpPw2(""); }
        catch (x) { setError(x instanceof Error ? x.message : "Could not reset the password."); }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setSuccess("");

        if (!regName || !regEmail || !regPassword || !selectedDept) {
            setError("Please fill in all fields.");
            return;
        }

        if (regPassword !== regConfirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setLoading(true);

        try {
            const deptDetails = DEPARTMENTS.find(d => d.id === selectedDept);
            const payload: any = {
                name: regName,
                email: regEmail,
                password: regPassword,
                role: deptDetails?.role || 'staff',
                department: selectedDept
            };

            const response = await authAPI.register(payload);
            const { token, user } = response.data;

            localStorage.setItem("token", token);
            setAuth(user, token);
            setSuccess("Account registered successfully! Welcome aboard.");
            setTimeout(() => {
                router.push("/dashboard");
            }, 1500);
        } catch (err: any) {
            if (!err.response) {
                setError(`Unable to connect to the backend server (${API_URL}). Please verify that your backend server is running and accessible.`);
            } else {
                setError(err.response?.data?.error || "Registration failed. Try using another email.");
            }
        } finally {
            setLoading(false);
        }
    };

    const toggleView = () => {
        setIsRegister(!isRegister);
        setError("");
        setSuccess("");
    };

    const sortedDemo = dummyUsers.filter((u) => DEPARTMENTS.some((d) => d.role === u.role)).sort((a, b) => quickOrder(a.role) - quickOrder(b.role));

    return (
        <div className="ecl-login ecl-login2 min-h-screen relative overflow-hidden flex items-center justify-center p-4 md:p-8">
            <span className="ecl-bg-shape s1" /><span className="ecl-bg-shape s2" /><span className="ecl-bg-shape s3" />
            <div className={`relative z-10 w-full ${isRegister ? "max-w-3xl" : "max-w-6xl"}`}>
                <header className="text-center mb-6 ecl-rise">
                    <div className="flex items-center justify-center gap-3">
                        <span className="ecl-logo" style={{ transform: "scale(1.15)" }} aria-hidden="true"><i /><i /></span>
                        <div className="text-left leading-tight"><h1 className="text-3xl font-semibold tracking-tight" style={{ color: "#0d3c6e" }}>MedixPro</h1><p className="text-xs uppercase tracking-[0.18em] text-gray-500">Hospital Management System</p></div>
                    </div>
                </header>

                <div className={isRegister ? "" : "grid gap-6 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)] items-start"}>
                    {/* ------------------------------------------------ sign in / register */}
                    <section className="ecl-card ecl-rise" data-testid="login-card">
                        <div className="ecl-card-band">
                            <h2>{isRegister ? "Create Clinical Account" : "Access Portal"}</h2>
                            <button onClick={toggleView} suppressHydrationWarning type="button" className="ecl-link-btn">
                                {isRegister ? <><LogIn size={16} /> Already registered? Sign In</> : <><PlusCircle size={16} /> Register new user</>}
                            </button>
                        </div>
                        <div className="ecl-card-body">
                            {error && <div className="ecl-alert ecl-alert-err" role="alert"><AlertCircle size={18} className="shrink-0" /><span>{error}</span></div>}
                            {success && <div className="ecl-alert ecl-alert-ok" role="status"><CheckCircle2 size={18} className="shrink-0" /><span>{success}</span></div>}

                            {!isRegister && forgot ? (
                                <form onSubmit={handleForgot} className="space-y-4" data-testid="forgot-form">
                                    <p className="text-sm text-gray-500">Enter the email of your login and choose a new password.</p>
                                    <div><label className="ecl-label">Email Address</label><div className="relative"><Mail className="ecl-field-icon" size={15} /><input type="email" required value={fpEmail} onChange={(e) => setFpEmail(e.target.value)} placeholder="you@hospital.com" className="ecl-input" /></div></div>
                                    <div><label className="ecl-label">New Password</label><div className="relative"><Lock className="ecl-field-icon" size={15} /><input type={showPassword ? "text" : "password"} required value={fpPw} onChange={(e) => setFpPw(e.target.value)} placeholder="New password" className="ecl-input" autoComplete="new-password" /></div></div>
                                    <div><label className="ecl-label">Confirm Password</label><div className="relative"><Lock className="ecl-field-icon" size={15} /><input type={showPassword ? "text" : "password"} required value={fpPw2} onChange={(e) => setFpPw2(e.target.value)} placeholder="Repeat the new password" className="ecl-input" autoComplete="new-password" /></div></div>
                                    <button type="submit" className="ecl-primary-btn">Reset Password</button>
                                    <p className="text-center"><button type="button" onClick={() => { setForgot(false); setError(""); }} className="text-sm text-blue-700 hover:underline">Back to sign in</button></p>
                                </form>
                            ) : !isRegister ? (
                                <form onSubmit={handleLogin} className="space-y-4">
                                    <p className="text-sm text-gray-500">Sign in with your hospital email and password.</p>
                                    <div>
                                        <label className="ecl-label">Email Address</label>
                                        <div className="relative"><Mail className="ecl-field-icon" size={15} />
                                            <input type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="you@hospital.com" className="ecl-input" autoComplete="username" /></div>
                                    </div>
                                    <div>
                                        <label className="ecl-label">Password</label>
                                        <div className="relative"><Lock className="ecl-field-icon" size={15} />
                                            <input type={showPassword ? "text" : "password"} required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Password" className="ecl-input pr-10" autoComplete="current-password" />
                                            <button type="button" onClick={() => setShowPassword(!showPassword)} suppressHydrationWarning className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
                                        <div className="text-right mt-1"><button type="button" onClick={() => { setForgot(true); setError(""); setSuccess(""); setFpEmail(loginEmail); }} className="text-sm text-blue-700 hover:underline" data-testid="forgot-link">Forgot password?</button></div>
                                    </div>
                                    <button type="submit" disabled={loading} className="ecl-primary-btn">
                                        {loading ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span> : <><LogIn size={18} /> Access Dashboard</>}
                                    </button>
                                    <p className="text-[11px] text-gray-400 text-center">Doctors and nurses sign in with the login the administrator created for them.</p>
                                </form>
                            ) : (
                                <form onSubmit={handleRegister} className="space-y-5">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div><label className="ecl-label">Full Name</label><div className="relative"><User className="ecl-field-icon" size={15} /><input type="text" required value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="e.g. Dr. Arthur Conan" className="ecl-input" /></div></div>
                                        <div><label className="ecl-label">Email Address</label><div className="relative"><Mail className="ecl-field-icon" size={15} /><input type="email" required value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="e.g. arthur@medixpro.com" className="ecl-input" /></div></div>
                                        <div><label className="ecl-label">Create Password</label><div className="relative"><Lock className="ecl-field-icon" size={15} /><input type={showPassword ? "text" : "password"} required value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="Create a password" className="ecl-input pr-10" />
                                            <button type="button" onClick={() => setShowPassword(!showPassword)} suppressHydrationWarning className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700" aria-label="Show or hide password">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></div>
                                        <div><label className="ecl-label">Confirm Password</label><div className="relative"><Lock className="ecl-field-icon" size={15} /><input type={showPassword ? "text" : "password"} required value={regConfirmPassword} onChange={(e) => setRegConfirmPassword(e.target.value)} placeholder="Repeat the password" className="ecl-input" /></div></div>
                                    </div>
                                    <div>
                                        <label className="ecl-label">Assign Department <span className="text-red-500">*</span></label>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                                            {DEPARTMENTS.map((dept) => { const Icon = dept.icon; const on = selectedDept === dept.id; const ac = ACCENT[dept.role] || "#0d59a0"; return (
                                                <button key={dept.id} type="button" onClick={() => setSelectedDept(dept.id)} className={`ecl-dept ${on ? "ecl-dept-on" : ""}`} style={{ ["--ac" as any]: ac }}>
                                                    <span className="ecl-dept-icon"><Icon size={16} /></span>
                                                    <span className="text-left min-w-0"><span className="block text-[13px] font-semibold leading-tight">{dept.label}</span><span className="block text-[11px] text-gray-500 leading-tight">{dept.desc}</span></span>
                                                    {on && <CheckCircle2 size={16} className="ml-auto shrink-0" style={{ color: ac }} />}
                                                </button>); })}
                                        </div>
                                    </div>
                                    <button type="submit" disabled={loading} className="ecl-primary-btn">{loading ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span> : <><PlusCircle size={18} /> Create Account</>}</button>
                                </form>
                            )}
                        </div>
                    </section>

                    {/* ------------------------------------------------ demo logins */}
                    {!isRegister && (
                        <aside className="ecl-card ecl-rise" style={{ animationDelay: "120ms" }} data-testid="demo-panel">
                            <div className="ecl-card-band"><h2>Quick Department Logins</h2><span className="ecl-badge">Demo</span></div>
                            <div className="ecl-card-body">
                                <p className="text-sm text-gray-500 mb-4">Pick a department to sign in as its demo user. Every demo account uses the password <b className="text-gray-700">password123</b>.</p>
                                {sortedDemo.length > 0 ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="demo-grid">
                                        {sortedDemo.map((user, i) => {
                                            const dept = DEPARTMENTS.find((d) => d.role === user.role) || DEPARTMENTS[0];
                                            const Icon = dept.icon; const ac = ACCENT[dept.role] || "#0d59a0";
                                            return (
                                                <button key={user.id} type="button" disabled={loading} data-demo={dept.label}
                                                    onClick={() => { setLoginEmail(user.email); setLoginPassword("password123"); executeLogin(user.email, "password123"); }}
                                                    className="ecl-demo-card" style={{ ["--ac" as any]: ac, ["--i" as any]: i }}>
                                                    <span className="ecl-demo-icon"><Icon size={20} /></span>
                                                    <span className="min-w-0 text-left flex-1">
                                                        <span className="block text-[13px] font-semibold leading-tight ecl-demo-name">{dept.label}</span>
                                                        <span className="block text-[11px] text-gray-500 leading-tight mt-0.5">{dept.desc}</span>
                                                        <span className="block text-[10px] text-gray-400 mt-1 truncate" title={user.email}>{user.email}</span>
                                                    </span>
                                                    <ArrowRight size={15} className="ecl-demo-arrow" />
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : dummyFailed ? (
                                    <div className="ecl-alert ecl-alert-warn"><AlertCircle size={18} className="shrink-0" /><span>Cannot reach the server, so the demo logins cannot load. Start the backend (<b>npm run dev</b>) and refresh.</span></div>
                                ) : (
                                    <p className="text-gray-500 text-sm text-center animate-pulse py-6">Loading demo logins...</p>
                                )}
                            </div>
                        </aside>
                    )}
                </div>
            </div>
        </div>
    );
}
