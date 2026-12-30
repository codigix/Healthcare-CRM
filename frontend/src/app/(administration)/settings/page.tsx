"use client";

import { useState, useEffect } from "react";

import { authAPI } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import { Eye, EyeOff, Save } from "lucide-react";

export default function SettingsPage() {
    const { user, setUser } = useAuthStore();
    // Doctors and nurses with their own login: name and password are kept on the Staff page.
    const staffLogin = Boolean(user?.id.startsWith("local-staff:"));
    const [formData, setFormData] = useState({ name: "", email: "" });
    const [passwordData, setPasswordData] = useState({
        oldPassword: "",
        newPassword: "",
        confirmPassword: "",
    });
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [activeTab, setActiveTab] = useState("profile");

    useEffect(() => {
        if (user) {
            setFormData({ name: user.name, email: user.email });
        }
    }, [user]);

    // Department logins: the same password the login page fills in. Where that page does not show it, this stays empty.
    const email = user?.email;
    const [showCurrent, setShowCurrent] = useState(false);
    useEffect(() => {
        if (!email) return;
        authAPI.getDummyLogins().then(({ data }) => {
            const password = data.find((login: any) => login.email === email)?.password;
            if (password) setPasswordData((prev) => ({ ...prev, oldPassword: prev.oldPassword || password }));
        }).catch(() => { /* the user can still type it */ });
    }, [email]);

    const handleProfileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setPasswordData((prev) => ({ ...prev, [name]: value }));
    };

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setMessage("");
        setError("");

        try {
            const response = await authAPI.updateProfile({ name: formData.name, avatar: user?.avatar });
            setUser(response.data);
            setMessage("Profile updated successfully!");
        } catch (err: any) {
            setError(err.response?.data?.error || "Failed to update profile");
        } finally {
            setLoading(false);
        }
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setMessage("");
        setError("");

        if (passwordData.newPassword !== passwordData.confirmPassword) {
            setError("Passwords do not match");
            setLoading(false);
            return;
        }

        try {
            await authAPI.changePassword({
                oldPassword: passwordData.oldPassword,
                newPassword: passwordData.newPassword,
            });
            setMessage("Password changed successfully!");
            setPasswordData({
                oldPassword: "",
                newPassword: "",
                confirmPassword: "",
            });
        } catch (err: any) {
            setError(err.response?.data?.error || "Failed to change password");
        } finally {
            setLoading(false);
        }
    };

    const currentPassword = (locked: boolean) => (
        <div className="relative">
            <input
                type={showCurrent ? "text" : "password"}
                name="oldPassword"
                value={passwordData.oldPassword}
                onChange={handlePasswordChange}
                disabled={locked}
                className="input-field w-full disabled:opacity-50"
                placeholder="••••••••"
                autoComplete="current-password"
                required
            />
            <button type="button" onClick={() => setShowCurrent(!showCurrent)} aria-label={showCurrent ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
        </div>
    );

    return (
        <>
            <div className="space-y-6">
                <div>
                    <h1 className="text-3xl  mb-2">Settings</h1>
                    <p className="text-gray-400">Manage your profile and preferences</p>
                </div>

                <div className="card">
                    <div className="flex gap-4 mb-6 border-b border-dark-tertiary">
                        <button
                            onClick={() => setActiveTab("profile")}
                            className={`py-3 px-4 font-medium transition-colors ${activeTab === "profile"
                                ? "text-emerald-500 border-b-2 border-emerald-500"
                                : "text-gray-400 hover:text-gray-300"
                                }`}
                        >
                            Profile
                        </button>
                        <button
                            onClick={() => setActiveTab("security")}
                            className={`py-3 px-4 font-medium transition-colors ${activeTab === "security"
                                ? "text-emerald-500 border-b-2 border-emerald-500"
                                : "text-gray-400 hover:text-gray-300"
                                }`}
                        >
                            Security
                        </button>
                        <button
                            onClick={() => setActiveTab("preferences")}
                            className={`py-3 px-4 font-medium transition-colors ${activeTab === "preferences"
                                ? "text-emerald-500 border-b-2 border-emerald-500"
                                : "text-gray-400 hover:text-gray-300"
                                }`}
                        >
                            Preferences
                        </button>
                    </div>

                    {activeTab === "profile" && (
                        <form onSubmit={handleUpdateProfile} className="space-y-4 max-w-md">
                            <div>
                                <label className="block text-mdfont-medium text-gray-300 mb-2">
                                    Full Name
                                </label>
                                <input
                                    type="text"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleProfileChange}
                                    disabled={staffLogin}
                                    className="input-field w-full disabled:opacity-50"
                                />
                            </div>

                            <div>
                                <label className="block text-mdfont-medium text-gray-300 mb-2">
                                    Email
                                </label>
                                <input
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    disabled
                                    className="input-field w-full opacity-50"
                                />
                            </div>

                            <div>
                                <label className="block text-mdfont-medium text-gray-300 mb-2">
                                    Role
                                </label>
                                <input
                                    type="text"
                                    value={user?.role || ""}
                                    disabled
                                    className="input-field w-full opacity-50"
                                />
                            </div>

                            {passwordData.oldPassword && (
                                <div>
                                    <label className="block text-mdfont-medium text-gray-300 mb-2">
                                        Current Password
                                    </label>
                                    {currentPassword(true)}
                                </div>
                            )}

                            {message && (
                                <div className="p-3 bg-green-500 bg-opacity-20 border border-green-500 rounded text-green-300 text-sm">
                                    {message}
                                </div>
                            )}

                            {error && (
                                <div className="p-3 bg-red-500 bg-opacity-20 border border-red-500 rounded text-red-300 text-sm">
                                    {error}
                                </div>
                            )}

                            {staffLogin ? <p className="text-sm text-gray-400">To change your name, ask the administrator (Staff page).</p> : <button
                                type="submit"
                                disabled={loading}
                                className="btn-primary flex items-center gap-2 w-full"
                            >
                                <Save size={20} />
                                {loading ? "Saving..." : "Save Changes"}
                            </button>}
                        </form>
                    )}

                    {activeTab === "security" && staffLogin && <p className="text-sm text-gray-400">To change your password, ask the administrator (Staff page).</p>}
                    {activeTab === "security" && !staffLogin && (
                        <form
                            onSubmit={handleChangePassword}
                            className="space-y-4 max-w-md"
                        >
                            <div>
                                <label className="block text-mdfont-medium text-gray-300 mb-2">
                                    Current Password
                                </label>
                                {currentPassword(false)}
                            </div>

                            <div>
                                <label className="block text-mdfont-medium text-gray-300 mb-2">
                                    New Password
                                </label>
                                <input
                                    type="password"
                                    name="newPassword"
                                    autoComplete="new-password"
                                    value={passwordData.newPassword}
                                    onChange={handlePasswordChange}
                                    className="input-field w-full"
                                    placeholder="••••••••"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-mdfont-medium text-gray-300 mb-2">
                                    Confirm Password
                                </label>
                                <input
                                    type="password"
                                    name="confirmPassword"
                                    autoComplete="new-password"
                                    value={passwordData.confirmPassword}
                                    onChange={handlePasswordChange}
                                    className="input-field w-full"
                                    placeholder="••••••••"
                                    required
                                />
                            </div>

                            {message && (
                                <div className="p-3 bg-green-500 bg-opacity-20 border border-green-500 rounded text-green-300 text-sm">
                                    {message}
                                </div>
                            )}

                            {error && (
                                <div className="p-3 bg-red-500 bg-opacity-20 border border-red-500 rounded text-red-300 text-sm">
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={loading}
                                className="btn-primary w-full"
                            >
                                {loading ? "Updating..." : "Update Password"}
                            </button>
                        </form>
                    )}

                    {activeTab === "preferences" && (
                        <div className="space-y-4 max-w-md">
                            <div className="flex items-center justify-between p-4 bg-dark-tertiary rounded">
                                <div>
                                    <p className="font-medium">Email Notifications</p>
                                    <p className="text-mdtext-gray-400">
                                        Receive appointment reminders
                                    </p>
                                </div>
                                <input type="checkbox" defaultChecked className="w-5 h-5" />
                            </div>

                            <div className="flex items-center justify-between p-4 bg-dark-tertiary rounded">
                                <div>
                                    <p className="font-medium">Two-Factor Authentication</p>
                                    <p className="text-mdtext-gray-400">Enhanced security</p>
                                </div>
                                <input type="checkbox" className="w-5 h-5" />
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
